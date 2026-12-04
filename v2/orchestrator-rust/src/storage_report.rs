//! Sizes of the event store and generated assets, reported in `/meta`.
use super::*;
use std::collections::HashMap;

const MAX_GENERATED_ASSET_SCAN: usize = 20_000;
const STORAGE_REPORT_CACHE_TTL: Duration = Duration::from_secs(30);
const STORAGE_REPORT_CACHE_MAX_ENTRIES: usize = 16;

type StorageCacheKey = (Option<PathBuf>, Option<PathBuf>);
static STORAGE_REPORT_CACHE: std::sync::OnceLock<
    std::sync::Mutex<HashMap<StorageCacheKey, (Instant, PersistenceStorageReport)>>,
> = std::sync::OnceLock::new();

/// SQLite reports auto_vacuum as 0/1/2, and the mode can only be chosen while
/// the database is empty. A store created before the runtime set INCREMENTAL
/// reports "none", and no amount of incremental vacuuming will ever return a
/// byte from it -- that needs one full VACUUM in a maintenance window. Naming
/// the mode in /meta is what makes that difference visible from outside.
pub(super) fn auto_vacuum_mode_label(mode: u64) -> &'static str {
    match mode {
        1 => "full",
        2 => "incremental",
        _ => "none",
    }
}

#[derive(Clone, Copy, Debug, Default)]
pub(super) struct PersistenceStorageReport {
    pub(super) event_store_bytes: Option<u64>,
    pub(super) event_store_live_bytes: Option<u64>,
    pub(super) event_store_reusable_bytes: Option<u64>,
    pub(super) event_store_auto_vacuum: Option<&'static str>,
    pub(super) generated_asset_bytes: Option<u64>,
    pub(super) generated_asset_count: Option<u64>,
}

/// Generated art is the one store on the volume with no retention at all, so
/// its size belongs in /meta beside the event store rather than behind an ssh
/// session. The walk is bounded because this runs on a request path.
fn generated_asset_usage(root: &Path) -> Option<(u64, u64)> {
    let mut pending = vec![root.to_path_buf()];
    let mut bytes = 0u64;
    let mut files = 0u64;
    let mut visited = 0usize;
    while let Some(dir) = pending.pop() {
        let Ok(entries) = fs::read_dir(&dir) else {
            continue;
        };
        for entry in entries.flatten() {
            visited += 1;
            if visited > MAX_GENERATED_ASSET_SCAN {
                return Some((bytes, files));
            }
            let Ok(kind) = entry.file_type() else {
                continue;
            };
            if kind.is_dir() {
                pending.push(entry.path());
            } else if let Ok(meta) = entry.metadata() {
                bytes = bytes.saturating_add(meta.len());
                files = files.saturating_add(1);
            }
        }
    }
    Some((bytes, files))
}

pub(super) fn persistence_storage_report(
    event_store_path: Option<&Path>,
    generated_asset_dir: Option<&Path>,
) -> PersistenceStorageReport {
    let generated = generated_asset_dir
        .filter(|dir| dir.is_dir())
        .and_then(generated_asset_usage);
    let Some(event_store_path) = event_store_path else {
        return PersistenceStorageReport {
            generated_asset_bytes: generated.map(|usage| usage.0),
            generated_asset_count: generated.map(|usage| usage.1),
            ..PersistenceStorageReport::default()
        };
    };
    let event_store_bytes = fs::metadata(event_store_path).ok().map(|meta| meta.len());
    let sqlite_stats = open_event_store(event_store_path).ok().and_then(|conn| {
        let page_count = conn
            .query_row("PRAGMA page_count", [], |row| row.get::<_, u64>(0))
            .ok()?;
        let free_pages = conn
            .query_row("PRAGMA freelist_count", [], |row| row.get::<_, u64>(0))
            .ok()?;
        let page_size = conn
            .query_row("PRAGMA page_size", [], |row| row.get::<_, u64>(0))
            .ok()?;
        let auto_vacuum = conn
            .query_row("PRAGMA auto_vacuum", [], |row| row.get::<_, u64>(0))
            .ok()?;
        Some((
            page_count
                .saturating_sub(free_pages)
                .saturating_mul(page_size),
            free_pages.saturating_mul(page_size),
            auto_vacuum_mode_label(auto_vacuum),
        ))
    });
    PersistenceStorageReport {
        event_store_bytes,
        event_store_live_bytes: sqlite_stats.map(|stats| stats.0),
        event_store_reusable_bytes: sqlite_stats.map(|stats| stats.1),
        event_store_auto_vacuum: sqlite_stats.map(|stats| stats.2),
        generated_asset_bytes: generated.map(|usage| usage.0),
        generated_asset_count: generated.map(|usage| usage.1),
    }
}

pub(super) async fn cached_persistence_storage_report(
    event_store_path: Option<PathBuf>,
    generated_asset_dir: Option<PathBuf>,
) -> PersistenceStorageReport {
    let key = (event_store_path.clone(), generated_asset_dir.clone());
    let cache = STORAGE_REPORT_CACHE.get_or_init(Default::default);
    if let Ok(guard) = cache.lock() {
        if let Some((fetched_at, report)) = guard.get(&key) {
            if fetched_at.elapsed() < STORAGE_REPORT_CACHE_TTL {
                return *report;
            }
        }
    }
    let report = tokio::task::spawn_blocking(move || {
        persistence_storage_report(event_store_path.as_deref(), generated_asset_dir.as_deref())
    })
    .await
    .unwrap_or_default();
    if let Ok(mut guard) = cache.lock() {
        if guard.len() >= STORAGE_REPORT_CACHE_MAX_ENTRIES && !guard.contains_key(&key) {
            guard.retain(|_, (at, _)| at.elapsed() < STORAGE_REPORT_CACHE_TTL);
            if guard.len() >= STORAGE_REPORT_CACHE_MAX_ENTRIES {
                guard.clear();
            }
        }
        guard.insert(key, (Instant::now(), report));
    }
    report
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn cached_storage_report_reuses_recent_scan_within_ttl() {
        let dir = std::env::temp_dir().join(format!("meta-cache-{}", crate::random_hex(12)));
        fs::create_dir_all(&dir).unwrap();
        fs::write(dir.join("a.bin"), b"hello").unwrap();
        let first = cached_persistence_storage_report(None, Some(dir.clone())).await;
        assert_eq!(first.generated_asset_count, Some(1));
        assert_eq!(first.generated_asset_bytes, Some(5));
        fs::write(dir.join("b.bin"), b"world!").unwrap();
        let second = cached_persistence_storage_report(None, Some(dir.clone())).await;
        assert_eq!(second.generated_asset_count, Some(1));
        let _ = fs::remove_dir_all(dir);
    }
}
