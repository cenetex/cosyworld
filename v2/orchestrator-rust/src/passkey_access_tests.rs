use super::*;
use crate::routes::card_app_router;
use axum::body::{to_bytes, Body};
use tower::ServiceExt;

pub(super) fn members_state() -> (AppState, PathBuf) {
    let path =
        std::env::temp_dir().join(format!("cosyworld-passkey-access-{}.sqlite", random_hex(8)));
    let mut state = test_app_state(Some(path.clone()));
    state.account_auth = AccountAuth::for_test_with_access(Some(Arc::new(path.clone())), true);
    (state, path)
}

// Account ids are UUIDs.
const MEMBER: &str = "7d3f4b9e-2c1a-4e8b-9f60-1a2b3c4d5e6f";

fn member_cookie(state: &AppState) -> String {
    let conn = open_event_store(state.account_auth.path().unwrap()).unwrap();
    conn.execute(
        "INSERT INTO auth_users
         (id, username, display_name, status, created_at_unix, updated_at_unix)
         VALUES (?1, 'member', 'Member', 'active', ?2, ?2)",
        params![MEMBER, now_unix_secs() as i64],
    )
    .unwrap();
    let cookie = state.account_auth.issue_session(MEMBER).unwrap().1;
    cookie.split(';').next().unwrap().to_string()
}

async fn send(
    state: &AppState,
    method: &str,
    path: &str,
    cookie: Option<&str>,
) -> (u16, serde_json::Value) {
    let (status, body, _) = send_json(state, method, path, serde_json::json!({}), cookie).await;
    (status, body)
}

/// One request through the router; returns status, JSON body, and the
/// `name=value` part of any session cookie it sets.
pub(super) async fn send_json(
    state: &AppState,
    method: &str,
    path: &str,
    body: serde_json::Value,
    cookie: Option<&str>,
) -> (u16, serde_json::Value, Option<String>) {
    let mut builder = axum::http::Request::builder()
        .method(method)
        .uri(path)
        .header(header::CONTENT_TYPE, "application/json");
    if let Some(cookie) = cookie {
        builder = builder.header(header::COOKIE, cookie);
    }
    let body = if method == "GET" {
        Body::empty()
    } else {
        Body::from(body.to_string())
    };
    let mut request = builder.body(body).unwrap();
    request
        .extensions_mut()
        .insert(ConnectInfo("127.0.0.1:8841".parse::<SocketAddr>().unwrap()));
    let response = card_app_router(state.clone(), crate::shutdown::ShutdownSubscription::idle())
        .oneshot(request)
        .await
        .unwrap();
    let status = response.status().as_u16();
    let cookie = response
        .headers()
        .get(header::SET_COOKIE)
        .and_then(|value| value.to_str().ok())
        .map(|value| value.split(';').next().unwrap().to_string());
    let bytes = to_bytes(response.into_body(), 4 * 1024 * 1024)
        .await
        .unwrap();
    (
        status,
        serde_json::from_slice(&bytes).unwrap_or(serde_json::Value::Null),
        cookie,
    )
}

#[tokio::test]
async fn members_mode_refuses_sign_ups_and_signed_out_play() {
    let (state, path) = members_state();

    let (status, body) = send(&state, "POST", "/auth/passkey/register/start", None).await;
    assert_eq!(status, 403);
    assert_eq!(body["error"], passkey_access::SIGNUPS_CLOSED);

    let (status, body) = send(&state, "GET", "/auth/account", None).await;
    assert_eq!(status, 200);
    assert_eq!(body["authenticated"], false);
    assert_eq!(body["members_only"], true);

    // Existing passkeys still start sign-in, and the page stays public.
    let (status, _) = send(&state, "POST", "/auth/passkey/login/start", None).await;
    assert_eq!(status, 200);
    assert_eq!(send(&state, "GET", "/meta", None).await.0, 200);
    assert_eq!(
        send(&state, "GET", "/card-game/shared-auth.mjs", None)
            .await
            .0,
        200
    );

    for (method, route) in [
        ("POST", "/card-game/text"),
        ("POST", "/card-game/memory-summaries"),
        ("GET", "/card-game/shared/worlds"),
        ("GET", "/card-game/local"),
    ] {
        let (status, body) = send(&state, method, route, None).await;
        assert_eq!(status, 401, "{method} {route}");
        assert_eq!(body["members_only"], true, "{method} {route}");
    }

    // A signed-in member passes the gate and may add a passkey.
    let cookie = member_cookie(&state);
    let (status, body) = send(&state, "GET", "/card-game/shared/worlds", Some(&cookie)).await;
    assert_eq!(status, 200, "{body}");
    let (status, body) = send(
        &state,
        "POST",
        "/auth/passkey/register/start",
        Some(&cookie),
    )
    .await;
    assert_eq!(status, 200, "{body}");

    drop(state);
    let _ = fs::remove_file(path);
}

#[tokio::test]
async fn open_mode_keeps_sign_ups_and_signed_out_reads() {
    let path =
        std::env::temp_dir().join(format!("cosyworld-passkey-open-{}.sqlite", random_hex(8)));
    let state = test_app_state(Some(path.clone()));
    let (status, body) = send(&state, "POST", "/auth/passkey/register/start", None).await;
    assert_eq!(status, 200, "{body}");
    let (_, body) = send(&state, "GET", "/auth/account", None).await;
    assert!(body.get("members_only").is_none());
    assert_ne!(send(&state, "GET", "/card-game/local", None).await.0, 401);
    drop(state);
    let _ = fs::remove_file(path);
}

#[tokio::test]
async fn identity_reports_data_revision_without_changing_sign_in() {
    let (state, path) = members_state();
    let cookie = member_cookie(&state);
    let (status, before) = send(&state, "GET", "/auth/account", Some(&cookie)).await;
    assert_eq!(status, 200);
    assert_eq!(before["account_revision"], 0);
    let c = open_event_store(&path).unwrap();
    c.execute("INSERT INTO account_revisions VALUES(?1,1)", [MEMBER])
        .unwrap();
    drop(c);
    let (status, after) = send(&state, "GET", "/auth/account", Some(&cookie)).await;
    assert_eq!(status, 200);
    assert_eq!(after["account_revision"], 1);
    for field in ["user_id", "authenticated", "passkeys", "wallets"] {
        assert_eq!(before[field], after[field], "{field}");
    }
    assert_eq!(after["user_id"], MEMBER);
    let (_, out) = send(&state, "GET", "/auth/account", None).await;
    assert!(out["account_revision"].is_null());
    drop(state);
    let _ = fs::remove_file(path);
}

#[test]
fn bot_token_resolves_a_linked_account() {
    let (state, path) = members_state();
    let auth = &state.account_auth;
    let account_id = auth
        .create_discord_account("du-bot", "botuser", Some("Bot"), None)
        .unwrap();
    let mut headers = HeaderMap::new();
    headers.insert("authorization", HeaderValue::from_static("Bearer secret"));
    headers.insert(
        "x-cosyworld-discord-user",
        HeaderValue::from_static("du-bot"),
    );
    assert_eq!(
        auth.account_for_bot_request_with(&headers, "secret")
            .as_deref(),
        Some(account_id.as_str())
    );
    assert_eq!(auth.account_for_bot_request_with(&headers, "wrong"), None);
    headers.remove("x-cosyworld-discord-user");
    assert_eq!(auth.account_for_bot_request_with(&headers, "secret"), None);
    drop(state);
    let _ = fs::remove_file(path);
}

#[test]
fn discord_redirect_accepts_only_local_paths() {
    assert!(valid_redirect("/"));
    assert!(valid_redirect("/cards"));
    assert!(valid_redirect("/ok"));
    assert!(!valid_redirect("/\\x"));
    assert!(!valid_redirect("/%5Cx"));
    assert!(!valid_redirect("/%5cx"));
    assert!(!valid_redirect("//evil.example"));
    assert!(!valid_redirect("https://evil.example"));
    assert!(!valid_redirect("javascript:alert(1)"));
    assert!(!valid_redirect(""));
    assert!(!valid_redirect("/bad\u{7f}path"));
}

#[tokio::test]
async fn server_auth_errors_are_sanitized_and_discord_state_is_capped() {
    let response = auth_error(
        StatusCode::SERVICE_UNAVAILABLE,
        "sqlite error: no such table: auth_users",
    );
    let body = to_bytes(response.into_body(), 4096).await.unwrap();
    let payload: serde_json::Value = serde_json::from_slice(&body).unwrap();
    assert!(!payload["error"].as_str().unwrap().contains("sqlite"));
    let (state, path) = members_state();
    let auth = &state.account_auth;
    {
        let mut states = auth.discord_states.lock().unwrap();
        let expires_at = Instant::now() + CEREMONY_TTL;
        for i in 0..MAX_PENDING_CEREMONIES {
            states.insert(
                format!("s-{i}"),
                DiscordOauthAttempt {
                    expires_at,
                    redirect: "/".into(),
                    code_verifier: "v".into(),
                    browser: "b".into(),
                },
            );
        }
    }
    assert!(auth
        .store_discord_state("/".into(), "v".into(), "b".into())
        .is_err());
    drop(state);
    let _ = fs::remove_file(path);
}
