use super::{atomic_write, directory, hash, read_portrait, resident};
use crate::{
    rate_limit::{client_ip_key, RateLimit, RateLimiter},
    AppState,
};
use axum::{
    extract::{ConnectInfo, Extension, Path as RoutePath, State},
    http::{header, StatusCode},
    response::{IntoResponse, Response},
};
use image::{imageops, DynamicImage, ImageFormat, RgbaImage};
use std::{
    fs::File,
    io::Read,
    net::SocketAddr,
    path::Path,
    sync::{Mutex, OnceLock},
    time::{Duration, Instant},
};

pub(in super::super) const FACE_ROUTE: &str = "/card-game/elysium-face/{resident}/{file}";
const SIDE: u32 = 256;
const MAX_FACE_BYTES: u64 = 1024 * 1024;
const FACE_PER_MIN: RateLimit = RateLimit {
    max_hits: 120,
    window: Duration::from_secs(60),
};
const PERSONAL_PORTRAIT_PER_MIN: RateLimit = RateLimit {
    max_hits: 30,
    window: Duration::from_secs(60),
};
const PERSONAL_PORTRAIT_PER_HOUR: RateLimit = RateLimit {
    max_hits: 120,
    window: Duration::from_secs(3600),
};

pub(super) fn admit_personal_portrait(peer: Option<SocketAddr>) -> bool {
    let Some(addr) = peer else {
        return true;
    };
    static LIMITS: OnceLock<Mutex<RateLimiter>> = OnceLock::new();
    let ip = client_ip_key(addr);
    let now = Instant::now();
    let mut limits = LIMITS
        .get_or_init(|| Mutex::new(RateLimiter::default()))
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner());
    let min_key = format!("elysium-personal:min:{ip}");
    let hour_key = format!("elysium-personal:hour:{ip}");
    if limits.spent(&min_key, PERSONAL_PORTRAIT_PER_MIN, now)
        || limits.spent(&hour_key, PERSONAL_PORTRAIT_PER_HOUR, now)
    {
        return false;
    }
    limits.allow(min_key, PERSONAL_PORTRAIT_PER_MIN, now)
        && limits.allow(hour_key, PERSONAL_PORTRAIT_PER_HOUR, now)
}

fn valid_face_stem(file: &str) -> Option<&str> {
    let stem = file.strip_suffix(".png")?;
    (stem.len() == 64 && stem.bytes().all(|b| matches!(b, b'0'..=b'9' | b'a'..=b'f')))
        .then_some(stem)
}

fn read_cached_face(dir: &Path, stem: &str) -> Option<Vec<u8>> {
    if !dir.join(format!("{stem}.png")).is_file() {
        return None;
    }
    let mut bytes = Vec::new();
    let file = File::open(dir.join(format!("face-{stem}.png"))).ok()?;
    file.take(MAX_FACE_BYTES + 1).read_to_end(&mut bytes).ok()?;
    (bytes.starts_with(b"\x89PNG\r\n\x1a\n") && bytes.len() as u64 <= MAX_FACE_BYTES)
        .then_some(bytes)
}

fn admit_face(peer: Option<SocketAddr>) -> bool {
    static LIMITS: OnceLock<Mutex<RateLimiter>> = OnceLock::new();
    let key = peer
        .map(|addr| format!("elysium-face:{}", client_ip_key(addr)))
        .unwrap_or_else(|| "elysium-face:local".to_string());
    let mut limits = LIMITS
        .get_or_init(|| Mutex::new(RateLimiter::default()))
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner());
    limits.allow(key, FACE_PER_MIN, Instant::now())
}

pub(crate) async fn elysium_face_path(state: &AppState, id: &str) -> Option<String> {
    let dir = directory(&state.generated_asset_dir, resident(id)?);
    let bytes = tokio::task::spawn_blocking(move || read_portrait(&dir))
        .await
        .ok()??;
    Some(format!("/card-game/elysium-face/{id}/{}.png", hash(&bytes)))
}

pub(in super::super) async fn face(
    State(state): State<AppState>,
    peer: Option<Extension<ConnectInfo<SocketAddr>>>,
    RoutePath((id, file)): RoutePath<(String, String)>,
) -> Response {
    if !admit_face(peer.map(|Extension(ConnectInfo(addr))| addr)) {
        return (StatusCode::TOO_MANY_REQUESTS, [(header::RETRY_AFTER, "60")]).into_response();
    }
    let Some(resident) = resident(&id) else {
        return StatusCode::NOT_FOUND.into_response();
    };
    let Some(stem) = valid_face_stem(&file).map(str::to_owned) else {
        return StatusCode::NOT_FOUND.into_response();
    };
    let dir = directory(&state.generated_asset_dir, resident);
    let made = tokio::task::spawn_blocking(move || {
        if let Some(cached) = read_cached_face(&dir, &stem) {
            return Some(cached);
        }
        let bytes = read_portrait(&dir)?;
        if hash(&bytes) != stem {
            return None;
        }
        let png = crop(&bytes)?;
        let _ = atomic_write(&dir, &dir.join(format!("face-{stem}.png")), &png);
        Some(png)
    })
    .await
    .ok()
    .flatten();
    match made {
        Some(png) => (
            [
                (header::CONTENT_TYPE, "image/png"),
                (header::CACHE_CONTROL, "public, max-age=31536000, immutable"),
            ],
            png,
        )
            .into_response(),
        None => StatusCode::NOT_FOUND.into_response(),
    }
}

fn crop(png: &[u8]) -> Option<Vec<u8>> {
    let image: RgbaImage = image::load_from_memory_with_format(png, ImageFormat::Png)
        .ok()?
        .into_rgba8();
    let (width, height) = image.dimensions();
    let solid = |x: u32, y: u32| image.get_pixel(x, y)[3] >= 128;
    let row = |y: u32| (0..width).any(|x| solid(x, y));
    let top = (0..height).find(|&y| row(y))?;
    let bottom = (top..height).rev().find(|&y| row(y))?;
    let side = ((bottom - top) / 4).clamp(16, width.min(height));
    let head: Vec<u32> = (top..(top + side / 2).min(height))
        .flat_map(|y| (0..width).filter(move |&x| solid(x, y)))
        .collect();
    let centre = head.iter().map(|&x| u64::from(x)).sum::<u64>() / head.len().max(1) as u64;
    let left = u32::try_from(centre)
        .ok()?
        .saturating_sub(side / 2)
        .min(width - side);
    let start = top.saturating_sub(side / 12).min(height - side);
    let face = imageops::crop_imm(&image, left, start, side, side).to_image();
    let face = imageops::resize(&face, SIDE, SIDE, imageops::FilterType::Lanczos3);
    let mut out = Vec::new();
    DynamicImage::ImageRgba8(face)
        .write_to(&mut std::io::Cursor::new(&mut out), ImageFormat::Png)
        .ok()?;
    Some(out)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn figure() -> Vec<u8> {
        let mut image = RgbaImage::new(400, 600);
        for y in 100..580 {
            for x in 150..250 {
                image.put_pixel(x, y, image::Rgba([200, 200, 200, 255]));
            }
        }
        for y in 100..160 {
            for x in 180..220 {
                image.put_pixel(x, y, image::Rgba([255, 0, 0, 255]));
            }
        }
        let mut png = Vec::new();
        DynamicImage::ImageRgba8(image)
            .write_to(&mut std::io::Cursor::new(&mut png), ImageFormat::Png)
            .unwrap();
        png
    }

    #[test]
    fn the_face_is_a_square_around_the_figure_head() {
        let png = figure();
        let face = image::load_from_memory(&crop(&png).unwrap())
            .unwrap()
            .into_rgba8();
        assert_eq!(face.dimensions(), (SIDE, SIDE));
        assert!(face.get_pixel(SIDE / 2, SIDE / 6)[3] > 0);
        assert!(crop(&[0; 8]).is_none());
    }

    #[tokio::test]
    async fn a_drawn_portrait_gets_a_public_face_named_by_its_hash() {
        let mut state = crate::test_support::test_app_state(None);
        let root = std::env::temp_dir().join(format!("void-face-{}", crate::random_hex(8)));
        state.generated_asset_dir = std::sync::Arc::new(root.clone());
        assert_eq!(elysium_face_path(&state, "elysium-claude").await, None);
        let png = figure();
        let dir = root.join("elysium-models/elysium-claude");
        std::fs::create_dir_all(&dir).unwrap();
        std::fs::write(dir.join(format!("{}.png", hash(&png))), &png).unwrap();
        let path = elysium_face_path(&state, "elysium-claude").await.unwrap();
        assert_eq!(
            path,
            format!("/card-game/elysium-face/elysium-claude/{}.png", hash(&png))
        );
        let file = path.rsplit('/').next().unwrap().to_string();
        let ask = |file: String| {
            face(
                State(state.clone()),
                None,
                RoutePath(("elysium-claude".into(), file)),
            )
        };
        assert_eq!(ask(file.clone()).await.status(), StatusCode::OK);
        let cache = dir.join(format!("face-{file}"));
        assert!(cache.is_file());
        assert_eq!(read_portrait(&dir).as_deref(), Some(png.as_slice()));
        assert_eq!(ask(file).await.status(), StatusCode::OK);
        assert_eq!(
            ask("stale.png".into()).await.status(),
            StatusCode::NOT_FOUND
        );
        let _ = std::fs::remove_dir_all(root);
    }

    #[test]
    fn personal_portrait_rate_limit_caps_per_ip_bursts() {
        let addr: SocketAddr = "198.51.100.77:5555".parse().unwrap();
        for _ in 0..PERSONAL_PORTRAIT_PER_MIN.max_hits {
            assert!(admit_personal_portrait(Some(addr)));
        }
        assert!(!admit_personal_portrait(Some(addr)));
    }
}
