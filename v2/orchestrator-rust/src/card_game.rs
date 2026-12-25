#[path = "card_local.rs"]
pub(crate) mod local;
#[path = "card_media_http.rs"]
mod media_http;
#[path = "card_radio.rs"]
mod radio;

#[path = "card_game_metadata.rs"]
pub(crate) mod metadata;
#[path = "card_narrative.rs"]
pub(crate) mod narrative;

pub(super) fn text_router<S: Clone + Send + Sync + 'static>(
    ai: std::sync::Arc<Option<crate::ai_gateway::AiConfig>>,
    primary: bool,
) -> Router<S> {
    if primary {
        narrative::router(ai)
    } else {
        Router::new()
    }
}

use axum::{
    extract::{Path, RawQuery},
    http::{header, HeaderMap, Method, StatusCode, Uri},
    response::{IntoResponse, Redirect, Response},
    routing::get,
    Router,
};

const CSP: &str = "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self'; img-src 'self' data:; connect-src 'self'; media-src 'self' blob:; object-src 'none'; base-uri 'self'; frame-ancestors 'self'; form-action 'self'";
const EMBED_FRAME_ANCESTORS: &str =
    "frame-ancestors 'self' https://x.com https://*.x.com https://twitter.com https://*.twitter.com";

fn valid_embed_param(value: &str) -> bool {
    (1..=64).contains(&value.len())
        && value
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'-' | b'_'))
}

fn embed_player_path(path: &str, query: Option<&str>) -> String {
    let base = if matches!(path, "/pip" | "/pip/" | "/embed/pip" | "/embed/pip/") {
        "/embed/pip"
    } else {
        "/embed"
    };
    let Some(query) = query else {
        return base.to_string();
    };
    let mut forwarded = Vec::new();
    let mut seen_pack = false;
    let mut seen_table = false;
    for pair in query.split('&') {
        let Some((key, value)) = pair.split_once('=') else {
            continue;
        };
        if key == "pack" && !seen_pack && valid_embed_param(value) {
            seen_pack = true;
            forwarded.push(format!("pack={value}"));
        } else if key == "table" && !seen_table && valid_embed_param(value) {
            seen_table = true;
            forwarded.push(format!("table={value}"));
        }
    }
    if forwarded.is_empty() {
        base.to_string()
    } else {
        format!("{base}?{}", forwarded.join("&amp;"))
    }
}

fn sanitize_asset_base(raw: &str) -> Option<String> {
    let trimmed = raw.trim().trim_end_matches('/');
    let rest = trimmed
        .strip_prefix("https://")
        .or_else(|| trimmed.strip_prefix("http://"))?;
    let host = rest.split('/').next()?;
    if host.is_empty()
        || !trimmed.bytes().all(|b| {
            b.is_ascii_graphic() && !matches!(b, b'\'' | b'"' | b';' | b'<' | b'>' | b'\\')
        })
    {
        return None;
    }
    Some(trimmed.to_string())
}

fn asset_base_url() -> Option<String> {
    std::env::var("COSYWORLD_ASSET_BASE_URL")
        .ok()
        .and_then(|value| sanitize_asset_base(&value))
}

fn csp_origin(base: &str) -> &str {
    let scheme_len = if base.starts_with("https://") { 8 } else { 7 };
    match base[scheme_len..].find('/') {
        Some(idx) => &base[..scheme_len + idx],
        None => base,
    }
}

fn csp_with_asset_base(policy: &str, asset_base: Option<&str>) -> String {
    let Some(base) = asset_base else {
        return policy.to_string();
    };
    let origin = csp_origin(base);
    policy
        .replace(
            "img-src 'self' data:",
            &format!("img-src 'self' data: {origin}"),
        )
        .replace(
            "connect-src 'self'",
            &format!("connect-src 'self' {origin}"),
        )
        .replace(
            "media-src 'self' blob:",
            &format!("media-src 'self' blob: {origin}"),
        )
}

pub(super) fn router<S: Clone + Send + Sync + 'static>() -> Router<S> {
    Router::new()
        .route("/", get(index))
        .route("/pip", get(index))
        .route("/pip/", get(index))
        .route("/embed", get(embed_index))
        .route("/embed/", get(embed_index))
        .route("/embed/pip", get(embed_index))
        .route("/embed/pip/", get(embed_index))
        .route("/make", get(authoring_index))
        .route("/make/", get(authoring_index))
        .route(
            "/card-game",
            get(|| async { Redirect::permanent("/card-game/") }),
        )
        .route("/card-game/", get(index))
        .route("/privacy", get(|| async { serve("privacy.html") }))
        .route("/download", get(download))
        .route("/card-game/radio", get(radio::now_playing))
        .route("/card-game/build/{build}/{*path}", get(build_asset))
        .route("/card-game/{*path}", get(asset))
}

// Players who keep their passkey data to themselves run the game from its
// source (#2052). The page names lonelyforest.com/download; a 302 keeps the
// target free to move to a release download later.
const DOWNLOAD_URL: &str = "https://github.com/cenetex/cosyworld";

async fn download() -> Response {
    (StatusCode::FOUND, [(header::LOCATION, DOWNLOAD_URL)]).into_response()
}

fn modules_from_build(page: &str, build: &str) -> String {
    page.split_inclusive('\n')
        .map(|line| {
            if line.contains(r#"="./bundle/"#) || line.contains(r#"<script type="module""#) {
                line.replacen(r#"="./"#, &format!(r#"="./build/{build}/"#), 1)
            } else {
                line.to_owned()
            }
        })
        .collect()
}

#[cfg(test)]
fn stamped_page() -> String {
    let (_, page) = cosyworld_orchestrator::card_assets::get("bundle/index.html").unwrap();
    modules_from_build(
        std::str::from_utf8(&page).unwrap(),
        cosyworld_orchestrator::card_assets::build_id(),
    )
}

async fn index(uri: Uri, headers: HeaderMap) -> Response {
    let budget = narrative::client_budget_ms();
    let Some((_, page)) = cosyworld_orchestrator::card_assets::get("bundle/index.html") else {
        return StatusCode::NOT_FOUND.into_response();
    };
    let mut page = modules_from_build(
        &String::from_utf8_lossy(&page),
        cosyworld_orchestrator::card_assets::build_id(),
    )
    .replacen(
        r#"name="cosy-story-budget-ms" content="30000""#,
        &format!(r#"name="cosy-story-budget-ms" content="{budget}""#),
        1,
    );
    let player_path = embed_player_path(uri.path(), uri.query());
    if player_path != "/embed" {
        page = page.replacen(
            r#"name="twitter:player" content="https://lonelyforest.com/embed""#,
            &format!(r#"name="twitter:player" content="https://lonelyforest.com{player_path}""#),
            1,
        );
    }
    if let Some(host) = headers
        .get(header::HOST)
        .and_then(|value| value.to_str().ok())
        .filter(|host| {
            !host.is_empty()
                && host
                    .bytes()
                    .all(|byte| byte.is_ascii_alphanumeric() || b".-:".contains(&byte))
        })
    {
        page = page.replace("https://lonelyforest.com/", &format!("https://{host}/"));
    }
    if std::env::var("COSYWORLD_LOCAL_APP").as_deref() == Ok("1") {
        page = page.replacen(
            "<head>",
            "<head><meta name=\"cosy-local-app\" content=\"1\">",
            1,
        );
    }
    let asset_base = asset_base_url();
    if let Some(base) = asset_base.as_deref() {
        page = page.replacen(
            "<head>",
            &format!("<head><meta name=\"cosy-asset-base\" content=\"{base}\">"),
            1,
        );
    }
    let mut response = serve("index.html");
    if asset_base.is_some() {
        let policy = csp_with_asset_base(CSP, asset_base.as_deref());
        response.headers_mut().insert(
            header::CONTENT_SECURITY_POLICY,
            policy
                .parse()
                .expect("asset base policy uses ASCII constants"),
        );
    }
    *response.body_mut() = page.into();
    response.headers_mut().remove(header::CONTENT_LENGTH);
    response
}

async fn embed_index(uri: Uri, headers: HeaderMap) -> Response {
    let mut response = index(uri, headers).await;
    let policy = csp_with_asset_base(CSP, asset_base_url().as_deref())
        .replace("frame-ancestors 'self'", EMBED_FRAME_ANCESTORS);
    response.headers_mut().insert(
        header::CONTENT_SECURITY_POLICY,
        policy.parse().expect("embed policy uses ASCII constants"),
    );
    response
}

async fn authoring_index(uri: Uri, headers: HeaderMap) -> Response {
    let mut response = index(uri, headers).await;
    let base = csp_with_asset_base(CSP, asset_base_url().as_deref());
    let policy = base
        .replace("img-src 'self' data:", "img-src 'self' data: blob:")
        .replace(
            "connect-src 'self'",
            "connect-src 'self' https://api.github.com https://raw.githubusercontent.com",
        );
    response.headers_mut().insert(
        header::CONTENT_SECURITY_POLICY,
        policy
            .parse()
            .expect("authoring policy uses ASCII constants"),
    );
    response
}

async fn asset(
    Path(path): Path<String>,
    RawQuery(query): RawQuery,
    method: Method,
    uri: Uri,
    headers: HeaderMap,
) -> Response {
    if path == "index.html" {
        return index(uri, headers).await;
    }
    let Some(etag) = cosyworld_orchestrator::card_assets::etag(&path) else {
        return StatusCode::NOT_FOUND.into_response();
    };
    let found =
        tokio::task::spawn_blocking(move || cosyworld_orchestrator::card_assets::get(&path));
    let Ok(Some((content_type, bytes))) = found.await else {
        return StatusCode::INTERNAL_SERVER_ERROR.into_response();
    };
    media_http::serve(
        content_type,
        bytes,
        etag,
        query.as_deref(),
        &method,
        &headers,
    )
}

async fn build_asset(
    Path((build, path)): Path<(String, String)>,
    RawQuery(query): RawQuery,
    method: Method,
    headers: HeaderMap,
) -> Response {
    use cosyworld_orchestrator::card_assets::{from_build, BuildFile};
    let plain = match query.as_deref() {
        Some(query) => format!("/card-game/{path}?{query}"),
        None => format!("/card-game/{path}"),
    };
    let brotli = headers
        .get(header::ACCEPT_ENCODING)
        .and_then(|value| value.to_str().ok())
        .is_some_and(|value| value.split(',').any(|name| name.trim() == "br"));
    let found = tokio::task::spawn_blocking(move || {
        brotli
            .then(|| from_build(&build, &format!("{path}.br")))
            .flatten()
            .map(|file| (file, true))
            .or_else(|| from_build(&build, &path).map(|file| (file, false)))
    })
    .await;
    let mut response = match found {
        Ok(Some((BuildFile::Text(content_type, bytes, etag), packed))) => {
            let mut response =
                media_http::serve(content_type, bytes, etag, None, &method, &headers);
            if packed {
                response.headers_mut().insert(
                    header::CONTENT_ENCODING,
                    header::HeaderValue::from_static("br"),
                );
            }
            response
        }
        Ok(Some((BuildFile::Media, _))) => return Redirect::temporary(&plain).into_response(),
        Ok(None) => {
            return (StatusCode::NOT_FOUND, [(header::CACHE_CONTROL, "no-store")]).into_response()
        }
        Err(_) => return StatusCode::INTERNAL_SERVER_ERROR.into_response(),
    };
    response.headers_mut().insert(
        header::CACHE_CONTROL,
        header::HeaderValue::from_static(media_http::IMMUTABLE),
    );
    response
}

fn serve(path: &str) -> Response {
    let Some((content_type, bytes)) = cosyworld_orchestrator::card_assets::get(path) else {
        return StatusCode::NOT_FOUND.into_response();
    };
    (
        [
            (header::CONTENT_TYPE, content_type),
            (header::CACHE_CONTROL, "no-store"),
            (header::X_CONTENT_TYPE_OPTIONS, "nosniff"),
            (header::CONTENT_SECURITY_POLICY, CSP),
            (header::REFERRER_POLICY, "no-referrer"),
            (
                header::HeaderName::from_static("x-cosyworld-card-version"),
                env!("CARGO_PKG_VERSION"),
            ),
        ],
        bytes,
    )
        .into_response()
}

#[cfg(test)]
mod tests {
    use super::*;
    use axum::{
        body::{to_bytes, Body},
        http::Request,
    };
    use tower::ServiceExt;

    async fn request(path: &str, method: &str) -> Response {
        router::<()>()
            .oneshot(
                Request::builder()
                    .uri(path)
                    .method(method)
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap()
    }

    #[tokio::test]
    async fn every_module_the_page_names_comes_from_one_build() {
        let build = cosyworld_orchestrator::card_assets::build_id();
        let base = format!("./build/{build}/");
        let page = to_bytes(request("/", "GET").await.into_body(), usize::MAX)
            .await
            .unwrap();
        let page = String::from_utf8(page.to_vec()).unwrap();
        let mut modules = 0;
        for line in page.lines().filter(|line| {
            [
                r#"rel="modulepreload""#,
                r#"rel="stylesheet""#,
                r#"<script type="module""#,
            ]
            .iter()
            .any(|tag| line.contains(tag))
        }) {
            assert!(line.contains(&base), "{line}");
            let (_, rest) = line.split_once(&base).unwrap();
            let name = rest.split('"').next().unwrap();
            let packed = router::<()>()
                .oneshot(
                    Request::builder()
                        .uri(format!("/card-game/build/{build}/{name}"))
                        .header(header::ACCEPT_ENCODING, "gzip, deflate, br, zstd")
                        .body(Body::empty())
                        .unwrap(),
                )
                .await
                .unwrap();
            assert_eq!(packed.status(), StatusCode::OK, "{name}");
            assert_eq!(packed.headers()[header::CONTENT_ENCODING], "br", "{name}");
            let plain = request(&format!("/card-game/build/{build}/{name}"), "GET").await;
            assert!(!plain.headers().contains_key(header::CONTENT_ENCODING));
            assert_eq!(
                plain.headers()[header::CONTENT_TYPE],
                packed.headers()[header::CONTENT_TYPE]
            );
            let size = |body| to_bytes(body, usize::MAX);
            assert!(
                size(packed.into_body()).await.unwrap().len()
                    < size(plain.into_body()).await.unwrap().len()
                    || name.contains("chunk"),
                "{name}"
            );
            modules += 1;
        }
        assert!(modules > 3);
        let (_, body) = include_str!("../../card-game/index.html")
            .split_once("<body")
            .unwrap();
        assert!(page.ends_with(body));

        for path in [
            "start.mjs",
            "entry.mjs",
            "media-manifest.json",
            "client-view-model.wasm",
        ] {
            let stamped = request(&format!("/card-game/build/{build}/{path}"), "GET").await;
            assert_eq!(stamped.status(), StatusCode::OK, "{path}");
            assert_eq!(
                stamped.headers()[header::CACHE_CONTROL],
                "public, max-age=31536000, immutable"
            );
            let plain = request(&format!("/card-game/{path}"), "GET").await;
            assert_eq!(plain.headers()[header::CACHE_CONTROL], "public, no-cache");
            assert_eq!(
                to_bytes(stamped.into_body(), usize::MAX).await.unwrap(),
                to_bytes(plain.into_body(), usize::MAX).await.unwrap()
            );
        }
        let art = request(
            &format!("/card-game/build/{build}/assets/pond.png?v=1"),
            "GET",
        )
        .await;
        assert_eq!(art.status(), StatusCode::TEMPORARY_REDIRECT);
        assert_eq!(
            art.headers()[header::LOCATION],
            "/card-game/assets/pond.png?v=1"
        );
        let gone = request("/card-game/build/0123456789abcdef/entry.mjs", "GET").await;
        assert_eq!(gone.status(), StatusCode::NOT_FOUND);
        assert_eq!(gone.headers()[header::CACHE_CONTROL], "no-store");
    }

    #[tokio::test]
    async fn the_root_page_is_the_card_table_and_classic_is_retired() {
        let root = request("/", "GET").await;
        assert_eq!(root.status(), StatusCode::OK);
        assert_eq!(
            root.headers()["x-cosyworld-card-version"],
            env!("CARGO_PKG_VERSION")
        );
        assert_eq!(root.headers()[header::CACHE_CONTROL], "no-store");
        let root_body = to_bytes(root.into_body(), usize::MAX).await.unwrap();
        assert_eq!(&root_body[..], stamped_page().as_bytes());
        let response = request("/?table=release-check", "GET").await;
        assert_eq!(response.status(), StatusCode::OK);
        let body = to_bytes(response.into_body(), usize::MAX).await.unwrap();
        assert!(std::str::from_utf8(&body).unwrap().contains(
            r#"name="twitter:player" content="https://lonelyforest.com/embed?table=release-check""#
        ));
        let response = request("/classic", "GET").await;
        assert_eq!(response.status(), StatusCode::NOT_FOUND);
    }

    #[tokio::test]
    async fn pip_card_aliases_serve_the_current_table() {
        let expected = stamped_page().replace(
            r#"name="twitter:player" content="https://lonelyforest.com/embed""#,
            r#"name="twitter:player" content="https://lonelyforest.com/embed/pip""#,
        );
        for path in ["/pip", "/pip/", "/pip?utm_source=card"] {
            for method in ["GET", "HEAD"] {
                let response = request(path, method).await;
                assert_eq!(response.status(), StatusCode::OK);
                assert_eq!(response.headers()[header::CACHE_CONTROL], "no-store");
                assert_eq!(response.headers()[header::CONTENT_SECURITY_POLICY], CSP);
                let body = to_bytes(response.into_body(), usize::MAX).await.unwrap();
                if method == "GET" {
                    assert_eq!(std::str::from_utf8(&body).unwrap(), expected);
                } else {
                    assert!(body.is_empty());
                }
            }
        }
    }

    #[tokio::test]
    async fn privacy_page_and_download_redirect_are_served() {
        let response = request("/privacy", "GET").await;
        assert_eq!(response.status(), StatusCode::OK);
        let body = to_bytes(response.into_body(), usize::MAX).await.unwrap();
        assert_eq!(&body[..], include_bytes!("../../card-game/privacy.html"));
        let response = request("/download", "GET").await;
        assert_eq!(response.status(), StatusCode::FOUND);
        assert_eq!(response.headers()[header::LOCATION], DOWNLOAD_URL);
    }

    #[tokio::test]
    async fn authoring_aliases_share_the_page_and_scope_import_permissions() {
        let root = request("/", "GET").await;
        assert_eq!(root.headers()[header::CONTENT_SECURITY_POLICY], CSP);
        let root_body = to_bytes(root.into_body(), usize::MAX).await.unwrap();
        for path in ["/make", "/make/", "/make?import=github"] {
            for method in ["GET", "HEAD"] {
                let response = request(path, method).await;
                assert_eq!(response.status(), StatusCode::OK);
                assert_eq!(response.headers()[header::CACHE_CONTROL], "no-store");
                assert_eq!(response.headers()[header::REFERRER_POLICY], "no-referrer");
                assert!(!response.headers().contains_key(header::ETAG));
                let policy = response.headers()[header::CONTENT_SECURITY_POLICY]
                    .to_str()
                    .unwrap();
                assert!(policy.contains("img-src 'self' data: blob:;"));
                assert!(policy.contains(
                    "connect-src 'self' https://api.github.com https://raw.githubusercontent.com;"
                ));
                assert_eq!(
                    policy.replace("data: blob:", "data:").replace(
                        " https://api.github.com https://raw.githubusercontent.com",
                        ""
                    ),
                    CSP
                );
                let body = to_bytes(response.into_body(), usize::MAX).await.unwrap();
                if method == "GET" {
                    assert_eq!(body, root_body);
                    assert!(std::str::from_utf8(&body)
                        .unwrap()
                        .contains("<base href=\"/card-game/\" />"));
                } else {
                    assert!(body.is_empty());
                }
            }
        }
        for path in [
            "/?make=1",
            "/card-game/",
            "/card-game/index.html",
            "/privacy",
        ] {
            assert_eq!(
                request(path, "GET").await.headers()[header::CONTENT_SECURITY_POLICY],
                CSP
            );
        }
        for path in ["/make/entry.mjs", "/card-game/make", "/make-other"] {
            assert_eq!(request(path, "GET").await.status(), StatusCode::NOT_FOUND);
        }
    }

    #[tokio::test]
    async fn deployed_table_serves_every_module_and_scene_image() {
        for path in [
            "index.html",
            "style.css",
            "entry.mjs",
            "assets/badger-forest/steam-clock-background.png",
            "assets/badger-forest/badger-sleeping.png",
            "assets/badger-forest/badger-grumpy.png",
            "app.mjs",
            "world.mjs",
            "scene.mjs",
            "cards.mjs",
            "want.mjs",
            "motives.mjs",
            "life.mjs",
            "memory.mjs",
            "narrative.mjs",
            "dialogue.mjs",
            "music.mjs",
            "pack-schema.mjs",
            "pack-registry.mjs",
            "pack-rules.mjs",
            "pack-transport.mjs",
            "legacy-saves.mjs",
            "packs.json",
            "assets/music/greek-harbor.mp3",
            "assets/music/greek-courtyard.mp3",
            "assets/music/greek-well.mp3",
            "assets/music/attic-1.mp3",
            "assets/music/attic-2.mp3",
            "assets/music/pond-1.mp3",
            "assets/music/pond-2.mp3",
            "assets/music/station-1.mp3",
            "assets/music/station-2.mp3",
            "assets/music/ship-1.mp3",
            "assets/music/ship-2.mp3",
            "assets/music/ship-3.mp3",
            "assets/music/ship-4.mp3",
            "assets/music/willows-keep-to-bank-1.m4a",
            "assets/music/willows-keep-to-bank-2.m4a",
            "assets/music/willows-dont-answer-trees.m4a",
            "assets/music/willows-keep-to-bank-3.m4a",
            "entity-profiles.json",
            "assets/lamp-card.png",
            "assets/oil-card.png",
            "assets/bell-card.png",
            "assets/cloth-card.png",
            "assets/lamp-card.jpg",
            "assets/oil-card.jpg",
            "assets/bell-card.jpg",
            "assets/cloth-card.jpg",
            "assets/station.png",
            "assets/attic.png",
            "assets/pond.png",
            "assets/vale.png",
            "assets/moth.png",
            "assets/keeper.png",
            "assets/keeper-right.png",
        ] {
            let url = format!("/card-game/{path}");
            let response = request(&url, "GET").await;
            assert_eq!(response.status(), StatusCode::OK, "{path}");
            let content_type = response.headers()[header::CONTENT_TYPE]
                .to_str()
                .unwrap()
                .to_owned();
            let body = to_bytes(response.into_body(), usize::MAX).await.unwrap();
            assert!(!body.is_empty());
            if path.ends_with(".svg") {
                assert_eq!(content_type, "image/svg+xml");
                assert!(std::str::from_utf8(&body).unwrap().starts_with("<svg"));
            } else if path.ends_with(".png") {
                assert_eq!(content_type, "image/png");
                assert_eq!(&body[..8], b"\x89PNG\r\n\x1a\n");
            } else if path.ends_with(".jpg") {
                assert_eq!(content_type, "image/jpeg");
                assert_eq!(&body[..3], b"\xff\xd8\xff");
            } else if path.ends_with(".mp3") {
                assert_eq!(content_type, "audio/mpeg");
                assert_eq!(&body[..3], b"ID3");
            } else if path.ends_with(".m4a") {
                assert_eq!(content_type, "audio/mp4");
                assert_eq!(&body[4..8], b"ftyp");
            } else if path.ends_with(".mjs") {
                assert_eq!(content_type, "text/javascript; charset=utf-8");
            }
            let head = request(&url, "HEAD").await;
            assert_eq!(head.status(), StatusCode::OK);
            assert!(to_bytes(head.into_body(), usize::MAX)
                .await
                .unwrap()
                .is_empty());
        }
        assert_eq!(
            request("/card-game/serve.mjs", "GET").await.status(),
            StatusCode::NOT_FOUND
        );
        assert_eq!(
            request("/card-game/../Cargo.toml", "GET").await.status(),
            StatusCode::NOT_FOUND
        );
        assert_eq!(
            request("/", "POST").await.status(),
            StatusCode::METHOD_NOT_ALLOWED
        );
    }

    #[tokio::test]
    async fn deployed_table_serves_every_mounted_pack_image() {
        // Pack art is named by the compiled pack data; each file must be embedded.
        let packs: serde_json::Value =
            serde_json::from_str(include_str!("../../card-game/packs.json")).unwrap();
        let mut media = Vec::new();
        for pack in packs["packs"].as_array().unwrap() {
            for place in pack["places"].as_object().unwrap().values() {
                media.push(place["backdrop"].as_str().unwrap().to_owned());
            }
            for avatar in pack["avatars"].as_object().unwrap().values() {
                let variants = avatar["variants"].as_object().into_iter().flatten();
                for path in std::iter::once(&avatar["portrait"])
                    .chain(variants.map(|(_, v)| &v["portrait"]))
                    .filter_map(|p| p.as_str())
                {
                    media.push(path.to_owned());
                }
            }
        }
        for pack in packs["packs"].as_array().unwrap() {
            if let Some(items) = pack["items"].as_object() {
                for item in items.values() {
                    if let Some(path) = item["art"].as_str() {
                        media.push(path.to_owned());
                    }
                }
            }
            for crossing in pack["crossings"].as_array().unwrap() {
                for key in ["overlay", "cardArt"] {
                    if let Some(path) = crossing["scenery"][key].as_str() {
                        media.push(path.to_owned());
                    }
                }
            }
        }
        assert!(!media.is_empty());
        for path in media {
            let response = request(&format!("/card-game/{path}"), "GET").await;
            assert_eq!(response.status(), StatusCode::OK, "{path}");
            let expected = if path.ends_with(".svg") {
                "image/svg+xml"
            } else if path.ends_with(".webp") {
                "image/webp"
            } else {
                "image/png"
            };
            assert_eq!(response.headers()[header::CONTENT_TYPE], expected, "{path}");
        }
    }

    #[tokio::test]
    async fn music_supports_browser_range_requests() {
        let song = include_bytes!("../../card-game/assets/music/attic-1.mp3");
        for (range, expected) in [
            ("bytes=0-2", Some((0, 2))),
            ("bytes=100-", Some((100, song.len() - 1))),
            ("bytes=-32", Some((song.len() - 32, song.len() - 1))),
            ("bytes=4-999999999", Some((4, song.len() - 1))),
            ("bytes=999999999-", None),
            ("bytes=9-2", None),
            ("bytes=-0", None),
        ] {
            let response = router::<()>()
                .oneshot(
                    Request::builder()
                        .uri("/card-game/assets/music/attic-1.mp3")
                        .header(header::RANGE, range)
                        .body(Body::empty())
                        .unwrap(),
                )
                .await
                .unwrap();
            assert_eq!(response.headers()[header::ACCEPT_RANGES], "bytes");
            if let Some((start, end)) = expected {
                assert_eq!(response.status(), StatusCode::PARTIAL_CONTENT, "{range}");
                assert_eq!(
                    response.headers()[header::CONTENT_RANGE],
                    format!("bytes {start}-{end}/{}", song.len())
                );
                let body = to_bytes(response.into_body(), usize::MAX).await.unwrap();
                assert_eq!(&body[..], &song[start..=end]);
            } else {
                assert_eq!(
                    response.status(),
                    StatusCode::RANGE_NOT_SATISFIABLE,
                    "{range}"
                );
            }
        }
    }

    #[tokio::test]
    async fn share_tags_point_at_the_host_that_served_the_page() {
        for (host, origin) in [
            (Some("cosyworld.fly.dev"), "https://cosyworld.fly.dev/"),
            (Some("bad host\""), "https://lonelyforest.com/"),
            (None, "https://lonelyforest.com/"),
        ] {
            let mut builder = Request::builder().uri("/");
            if let Some(host) = host {
                builder = builder.header(header::HOST, host);
            }
            let response = router::<()>()
                .oneshot(builder.body(Body::empty()).unwrap())
                .await
                .unwrap();
            let body = to_bytes(response.into_body(), usize::MAX).await.unwrap();
            let page = String::from_utf8(body.to_vec()).unwrap();
            assert!(page.contains(&format!(
                r#"property="og:image" content="{origin}card-game/assets/share/lonely-forest.jpg""#
            )));
            assert!(page.contains(&format!(
                r#"name="twitter:image" content="{origin}card-game/assets/share/lonely-forest-square.jpg""#
            )));
            assert!(page.contains(&format!(r#"name="twitter:player" content="{origin}embed""#)));
        }
    }

    #[tokio::test]
    async fn embed_routes_allow_x_framing_and_preserve_safe_link_targets() {
        let embed_csp = CSP.replace("frame-ancestors 'self'", EMBED_FRAME_ANCESTORS);
        for path in ["/embed", "/embed/", "/embed/pip", "/embed/pip/"] {
            for method in ["GET", "HEAD"] {
                let response = request(path, method).await;
                assert_eq!(response.status(), StatusCode::OK, "{method} {path}");
                assert_eq!(response.headers()[header::CACHE_CONTROL], "no-store");
                assert_eq!(
                    response.headers()[header::CONTENT_SECURITY_POLICY],
                    embed_csp.as_str()
                );
                let body = to_bytes(response.into_body(), usize::MAX).await.unwrap();
                if method == "HEAD" {
                    assert!(body.is_empty());
                } else {
                    let page = std::str::from_utf8(&body).unwrap();
                    let expected = if path.contains("pip") {
                        "https://lonelyforest.com/embed/pip"
                    } else {
                        "https://lonelyforest.com/embed"
                    };
                    assert!(
                        page.contains(&format!(r#"name="twitter:player" content="{expected}""#))
                    );
                }
            }
        }
        for path in ["/", "/pip", "/card-game/", "/privacy"] {
            assert_eq!(
                request(path, "GET").await.headers()[header::CONTENT_SECURITY_POLICY],
                CSP
            );
        }
        assert!(
            !request("/make", "GET").await.headers()[header::CONTENT_SECURITY_POLICY]
                .to_str()
                .unwrap()
                .contains("https://x.com")
        );
        for (path, expected) in [
            (
                "/?pack=greek-drama",
                "https://lonelyforest.com/embed?pack=greek-drama",
            ),
            (
                "/?table=night",
                "https://lonelyforest.com/embed?table=night",
            ),
            (
                "/pip?table=night",
                "https://lonelyforest.com/embed/pip?table=night",
            ),
            (
                "/?pack=greek-drama&table=night",
                "https://lonelyforest.com/embed?pack=greek-drama&amp;table=night",
            ),
            ("/?world=secret", "https://lonelyforest.com/embed"),
            ("/?utm_source=x", "https://lonelyforest.com/embed"),
            ("/?pack=bad%22quote", "https://lonelyforest.com/embed"),
        ] {
            let body = to_bytes(request(path, "GET").await.into_body(), usize::MAX)
                .await
                .unwrap();
            let page = std::str::from_utf8(&body).unwrap();
            assert!(
                page.contains(&format!(r#"name="twitter:player" content="{expected}""#)),
                "{path}"
            );
        }
    }

    #[tokio::test]
    async fn html_aliases_stay_fresh_while_static_assets_use_content_validators() {
        use sha2::{Digest, Sha256};
        for path in ["/", "/card-game/", "/card-game/index.html"] {
            let response = request(path, "HEAD").await;
            assert_eq!(response.status(), StatusCode::OK);
            assert_eq!(response.headers()[header::CACHE_CONTROL], "no-store");
            assert!(!response.headers().contains_key(header::ETAG));
            assert!(to_bytes(response.into_body(), usize::MAX)
                .await
                .unwrap()
                .is_empty());
        }
        let song = include_bytes!("../../card-game/assets/music/attic-1.mp3");
        let hash = format!("{:x}", Sha256::digest(song));
        let response = request(
            &format!("/card-game/assets/music/attic-1.mp3?v={hash}"),
            "HEAD",
        )
        .await;
        assert_eq!(response.headers()[header::ETAG], format!("\"{hash}\""));
        assert_eq!(
            response.headers()[header::CACHE_CONTROL],
            "public, max-age=31536000, immutable"
        );
        assert_eq!(
            response.headers()[header::CONTENT_LENGTH],
            song.len().to_string()
        );
        assert!(to_bytes(response.into_body(), usize::MAX)
            .await
            .unwrap()
            .is_empty());
    }

    #[tokio::test]
    async fn response_compression_keeps_music_bytes_and_text_cache_variants() {
        for range in [None, Some("bytes=0-31")] {
            let mut builder = Request::builder()
                .uri("/card-game/assets/music/attic-1.mp3")
                .header(header::ACCEPT_ENCODING, "gzip");
            if let Some(range) = range {
                builder = builder.header(header::RANGE, range);
            }
            let response = router::<()>()
                .layer(super::super::response_compression())
                .oneshot(builder.body(Body::empty()).unwrap())
                .await
                .unwrap();
            assert!(!response.headers().contains_key(header::CONTENT_ENCODING));
            assert!(response.headers()[header::ETAG]
                .to_str()
                .unwrap()
                .starts_with('"'));
            assert_eq!(
                response.status(),
                if range.is_some() {
                    StatusCode::PARTIAL_CONTENT
                } else {
                    StatusCode::OK
                }
            );
            let body = to_bytes(response.into_body(), usize::MAX).await.unwrap();
            assert_eq!(
                body.len(),
                if range.is_some() {
                    32
                } else {
                    include_bytes!("../../card-game/assets/music/attic-1.mp3").len()
                }
            );
        }
        for path in ["shared.mjs", "assets/greek-drama/antigone.svg"] {
            let response = router::<()>()
                .layer(super::super::response_compression())
                .oneshot(
                    Request::builder()
                        .uri(format!("/card-game/{path}"))
                        .header(header::ACCEPT_ENCODING, "gzip")
                        .body(Body::empty())
                        .unwrap(),
                )
                .await
                .unwrap();
            assert_eq!(response.headers()[header::CONTENT_ENCODING], "gzip");
            assert_eq!(response.headers()[header::VARY], "accept-encoding");
            let etag = response.headers()[header::ETAG].clone();
            assert!(etag.to_str().unwrap().starts_with("W/"));
            let revalidated = router::<()>()
                .layer(super::super::response_compression())
                .oneshot(
                    Request::builder()
                        .uri(format!("/card-game/{path}"))
                        .header(header::ACCEPT_ENCODING, "gzip")
                        .header(header::IF_NONE_MATCH, etag)
                        .body(Body::empty())
                        .unwrap(),
                )
                .await
                .unwrap();
            assert_eq!(revalidated.status(), StatusCode::NOT_MODIFIED);
            assert_eq!(revalidated.headers()[header::VARY], "accept-encoding");
        }
    }

    #[test]
    fn asset_base_urls_are_validated_and_reflected_in_csp() {
        assert_eq!(
            sanitize_asset_base(" https://assets.lonelyforest.com/ "),
            Some("https://assets.lonelyforest.com".to_string())
        );
        assert_eq!(
            sanitize_asset_base("https://assets.lonelyforest.com/v1/"),
            Some("https://assets.lonelyforest.com/v1".to_string())
        );
        for bad in [
            "",
            "javascript:alert(1)",
            "https://",
            "https://assets.lonelyforest.com; script-src *",
            "https://assets.lonelyforest.com 'unsafe-inline'",
        ] {
            assert_eq!(sanitize_asset_base(bad), None, "{bad}");
        }
        assert_eq!(csp_with_asset_base(CSP, None), CSP);
        let with_cdn = csp_with_asset_base(CSP, Some("https://assets.lonelyforest.com/prefix"));
        assert!(with_cdn.contains("img-src 'self' data: https://assets.lonelyforest.com;"));
        assert!(with_cdn.contains("connect-src 'self' https://assets.lonelyforest.com;"));
        assert!(with_cdn.contains("media-src 'self' blob: https://assets.lonelyforest.com;"));
    }
}
