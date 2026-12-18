//! Members-only passkey access (`COSYWORLD_PASSKEYS=members`).
//!
//! The `.dev` test server is for existing passkey holders. In members mode it
//! refuses new sign-ups and every play, text, and shared-world request that
//! lacks a valid passkey session. The page, its static files, health,
//! metadata, sign-in, moderation (own token), and internal process calls stay
//! reachable. The default mode, `open`, changes nothing.

use std::{io, sync::Arc};

use axum::{
    extract::{Request, State},
    http::{header, Method, StatusCode},
    middleware::Next,
    response::{IntoResponse, Response},
    Json,
};

use crate::account_auth::AccountAuth;

pub(crate) const PASSKEYS_ENV: &str = "COSYWORLD_PASSKEYS";
pub(crate) const SIGNUPS_CLOSED: &str = "Sign-ups are closed on this test server.";
pub(crate) const MEMBERS_ONLY: &str =
    "This test server is for invited players. Sign in with your passkey.";

/// Whether this process runs members-only. Unknown values stop startup so a
/// typo never opens a server that was meant to be closed.
pub(crate) fn members_only_from_env() -> io::Result<bool> {
    parse_mode(std::env::var(PASSKEYS_ENV).ok().as_deref())
}

fn parse_mode(value: Option<&str>) -> io::Result<bool> {
    match value.map(str::trim).unwrap_or("") {
        "" | "open" => Ok(false),
        "members" => Ok(true),
        other => Err(io::Error::other(format!(
            "{PASSKEYS_ENV} must be \"open\" or \"members\", not {other:?}"
        ))),
    }
}

fn under(path: &str, prefix: &str) -> bool {
    path.strip_prefix(prefix)
        .is_some_and(|rest| rest.is_empty() || rest.starts_with('/'))
}

fn public_path(method: &Method, path: &str) -> bool {
    if path.starts_with("/auth/")
        || path.starts_with("/internal/")
        || under(path, "/health")
        || under(path, "/moderation")
        || path.starts_with("/discord/")
        || method == Method::OPTIONS
    {
        return true;
    }
    if method != Method::GET && method != Method::HEAD {
        return false;
    }
    matches!(path, "/" | "/meta" | "/licenses" | "/content-packs")
        || path.starts_with("/assets/")
        || under(path, "/embed")
        || (under(path, "/card-game")
            && !path.starts_with("/card-game/shared/")
            && !under(path, "/card-game/local"))
}

pub(crate) fn lookup_session(
    conn: &rusqlite::Connection,
    token_hash: &str,
    now: i64,
) -> rusqlite::Result<Option<crate::account_auth::AccountSessionRecord>> {
    use rusqlite::{params, OptionalExtension};
    let session = conn
        .query_row(
            "SELECT users.id, users.username, users.display_name, auth_sessions.verified_at_unix, auth_sessions.last_seen_at_unix
             FROM auth_sessions
             JOIN auth_users AS users ON users.id = auth_sessions.user_id
             WHERE auth_sessions.token_hash = ?1
               AND auth_sessions.expires_at_unix > ?2
               AND auth_sessions.revoked_at_unix IS NULL
               AND users.status = 'active'",
            params![token_hash, now],
            |row| {
                Ok((
                    crate::account_auth::AccountSessionRecord {
                        user_id: row.get(0)?,
                        username: row.get(1)?,
                        display_name: row.get(2)?,
                        verified_at_unix: row.get::<_, i64>(3)?.max(0) as u64,
                    },
                    row.get::<_, i64>(4)?,
                ))
            },
        )
        .optional()?;
    if let Some((_, last_seen)) = &session {
        if now.saturating_sub(*last_seen) >= 60 {
            let gate = conn
                .path()
                .filter(|p| !p.is_empty())
                .map(|p| crate::canonical_journal::sqlite_write_gate(p.as_ref()));
            let lock = gate.as_ref().map(|g| g.try_lock());
            if !matches!(lock, Some(Err(std::sync::TryLockError::WouldBlock))) {
                let res = conn.execute(
                    "UPDATE auth_sessions SET last_seen_at_unix = ?2 WHERE token_hash = ?1",
                    params![token_hash, now],
                );
                if let Err(rusqlite::Error::SqliteFailure(f, _)) = &res {
                    use rusqlite::ErrorCode::{DatabaseBusy, DatabaseLocked};
                    if matches!(f.code, DatabaseBusy | DatabaseLocked) {
                        return Ok(session.map(|(record, _)| record));
                    }
                }
                res?;
            }
        }
    }
    Ok(session.map(|(record, _)| record))
}

pub(crate) async fn session_from_headers_async(
    auth: &Arc<AccountAuth>,
    headers: &axum::http::HeaderMap,
) -> std::io::Result<Option<crate::account_auth::AccountSessionRecord>> {
    let Some(token) = auth.session_cookie_token(headers) else {
        return Ok(None);
    };
    let auth = Arc::clone(auth);
    tokio::task::spawn_blocking(move || {
        auth.session_from_token(&token)
            .map_err(|error| std::io::Error::other(error.to_string()))
    })
    .await
    .map_err(|error| std::io::Error::other(error.to_string()))?
}

pub(crate) async fn authenticated_user_id_async(
    auth: &Arc<AccountAuth>,
    headers: &axum::http::HeaderMap,
) -> std::io::Result<Option<String>> {
    Ok(session_from_headers_async(auth, headers)
        .await?
        .map(|record| record.user_id))
}

pub(crate) async fn members_only_gate(
    State(auth): State<Arc<AccountAuth>>,
    request: Request,
    next: Next,
) -> Response {
    if !auth.members_only() || public_path(request.method(), request.uri().path()) {
        return next.run(request).await;
    }
    match authenticated_user_id_async(&auth, request.headers()).await {
        Ok(Some(_)) => next.run(request).await,
        Ok(None) => (
            StatusCode::UNAUTHORIZED,
            [(header::CACHE_CONTROL, "no-store")],
            Json(serde_json::json!({
                "ok": false,
                "error": MEMBERS_ONLY,
                "members_only": true,
            })),
        )
            .into_response(),
        Err(error) => {
            tracing::warn!(error = %error, "members-only auth check failed");
            (
                StatusCode::SERVICE_UNAVAILABLE,
                [(header::CACHE_CONTROL, "no-store")],
                Json(serde_json::json!({
                    "ok": false,
                    "error": "Authentication service is temporarily unavailable.",
                })),
            )
                .into_response()
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn mode_defaults_open_and_rejects_typos() {
        assert!(!parse_mode(None).unwrap());
        assert!(!parse_mode(Some("open")).unwrap());
        assert!(parse_mode(Some(" members ")).unwrap());
        assert!(parse_mode(Some("closed")).is_err());
    }

    #[test]
    fn page_and_sign_in_stay_public_but_play_does_not() {
        for (method, path) in [
            (Method::GET, "/"),
            (Method::GET, "/embed"),
            (Method::GET, "/embed/pip"),
            (Method::GET, "/meta"),
            (Method::GET, "/card-game/app.mjs"),
            (Method::GET, "/card-game/shared-auth.mjs"),
            (Method::GET, "/card-game/local-service.mjs"),
            (Method::GET, "/assets/packs/x/y.png"),
            (Method::GET, "/auth/account"),
            (Method::POST, "/auth/passkey/login/start"),
            (Method::POST, "/internal/canonical/commands"),
            (Method::POST, "/discord/lines"),
            (Method::GET, "/discord/cast"),
        ] {
            assert!(public_path(&method, path), "{method} {path}");
        }
        for (method, path) in [
            (Method::POST, "/card-game/text"),
            (Method::POST, "/card-game/text/prepare"),
            (Method::GET, "/card-game/shared/worlds"),
            (Method::GET, "/card-game/local"),
            (Method::POST, "/commands"),
            (Method::GET, "/state"),
            (Method::GET, "/stream"),
            (Method::GET, "/health-spoof"),
            (Method::GET, "/embed-spoof"),
            (Method::POST, "/moderation-spoof"),
            (Method::GET, "/card-game-spoof"),
        ] {
            assert!(!public_path(&method, path), "{method} {path}");
        }
    }

    #[test]
    fn lookup_session_throttles_last_seen_writes_to_once_per_minute() {
        let conn = rusqlite::Connection::open_in_memory().unwrap();
        conn.execute_batch(
            "CREATE TABLE auth_users(id TEXT PRIMARY KEY, username TEXT NOT NULL, display_name TEXT NOT NULL, status TEXT NOT NULL);
             CREATE TABLE auth_sessions(token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL, created_at_unix INTEGER NOT NULL, verified_at_unix INTEGER NOT NULL, last_seen_at_unix INTEGER NOT NULL, expires_at_unix INTEGER NOT NULL, revoked_at_unix INTEGER);
             INSERT INTO auth_users VALUES('u1','ann','Ann','active');
             INSERT INTO auth_sessions VALUES('tok','u1',100,100,100,500,NULL);",
        )
        .unwrap();
        let found = lookup_session(&conn, "tok", 130).unwrap().unwrap();
        assert_eq!(found.user_id, "u1");
        let last_seen: i64 = conn
            .query_row(
                "SELECT last_seen_at_unix FROM auth_sessions WHERE token_hash='tok'",
                [],
                |r| r.get(0),
            )
            .unwrap();
        assert_eq!(last_seen, 100);
        let found = lookup_session(&conn, "tok", 160).unwrap().unwrap();
        assert_eq!(found.user_id, "u1");
        let last_seen: i64 = conn
            .query_row(
                "SELECT last_seen_at_unix FROM auth_sessions WHERE token_hash='tok'",
                [],
                |r| r.get(0),
            )
            .unwrap();
        assert_eq!(last_seen, 160);
    }

    #[test]
    fn lookup_session_skips_last_seen_write_when_locked_or_busy() {
        let p = std::env::temp_dir().join(format!("pk-{}.sqlite", crate::random_hex(8)));
        let c = rusqlite::Connection::open(&p).unwrap();
        c.pragma_update(None, "journal_mode", "WAL").unwrap();
        c.execute_batch("CREATE TABLE auth_users(id TEXT PRIMARY KEY,username TEXT,display_name TEXT,status TEXT); CREATE TABLE auth_sessions(token_hash TEXT PRIMARY KEY,user_id TEXT,created_at_unix INT,verified_at_unix INT,last_seen_at_unix INT,expires_at_unix INT,revoked_at_unix INT); INSERT INTO auth_users VALUES('u1','a','A','active'); INSERT INTO auth_sessions VALUES('t','u1',100,100,100,500,NULL);").unwrap();
        let uid = |c| lookup_session(c, "t", 160).unwrap().unwrap().user_id;
        let gate = crate::canonical_journal::sqlite_write_gate(&p);
        let guard = gate.lock().unwrap();
        assert_eq!(uid(&c), "u1");
        let q = "SELECT last_seen_at_unix FROM auth_sessions WHERE token_hash='t'";
        assert_eq!(c.query_row(q, [], |r| r.get::<_, i64>(0)).unwrap(), 100);
        drop(guard);
        {
            let mut w = rusqlite::Connection::open(&p).unwrap();
            let _tx = w
                .transaction_with_behavior(rusqlite::TransactionBehavior::Immediate)
                .unwrap();
            c.busy_timeout(std::time::Duration::from_millis(1)).unwrap();
            assert_eq!(uid(&c), "u1");
        }
        drop(c);
        let _ = std::fs::remove_file(&p);
    }
}
