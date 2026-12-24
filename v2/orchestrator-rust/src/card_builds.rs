use super::{fs, is_media, store, Bytes, HashMap, Mutex, OnceLock, Path, PathBuf, Store};
use std::time::SystemTime;

const KEPT_BUILDS: usize = 4;
const ID_LENGTH: usize = 16;

pub enum BuildFile {
    Text(&'static str, Bytes, &'static str),
    Media,
}

fn short(sha256: &str) -> &str {
    sha256.get(..ID_LENGTH).unwrap_or(sha256)
}

pub fn build_id() -> &'static str {
    short(&store().sha256)
}

fn is_build_id(id: &str) -> bool {
    id.len() == ID_LENGTH
        && id
            .bytes()
            .all(|b| b.is_ascii_digit() || (b'a'..=b'f').contains(&b))
}

fn archive() -> Option<PathBuf> {
    std::env::var_os("COSYWORLD_BUILD_ARCHIVE")
        .filter(|dir| !dir.is_empty())
        .map(PathBuf::from)
}

fn lookup(store: &'static Store, path: &str) -> Option<BuildFile> {
    let file = store.public(path)?;
    let content_type = file.entry.content_type.as_deref()?;
    Some(match &file.bytes {
        Some(bytes) => BuildFile::Text(content_type, bytes.clone(), &file.etag),
        None => BuildFile::Media,
    })
}

fn archived(root: &Path, id: &str) -> Option<&'static Store> {
    static OPEN: OnceLock<Mutex<HashMap<PathBuf, &'static Store>>> = OnceLock::new();
    if !is_build_id(id) {
        return None;
    }
    let dir = root.join(id);
    let mut open = OPEN
        .get_or_init(Default::default)
        .lock()
        .unwrap_or_else(|e| e.into_inner());
    if let Some(store) = open.get(&dir) {
        return Some(store);
    }
    if !dir.join("manifest.json").is_file() {
        return None;
    }
    let store: &'static Store = Box::leak(Box::new(Store::open(&dir).ok()?));
    open.insert(dir, store);
    Some(store)
}

fn from_archive(root: &Path, id: &str, path: &str) -> Option<BuildFile> {
    lookup(archived(root, id)?, path)
}

pub fn from_build(id: &str, path: &str) -> Option<BuildFile> {
    if id == build_id() {
        return lookup(store(), path);
    }
    archive()
        .and_then(|root| from_archive(&root, id, path))
        .or_else(|| lookup(store(), path).filter(|file| matches!(file, BuildFile::Media)))
}

pub fn keep_build() -> std::io::Result<()> {
    match archive() {
        Some(root) => keep(store(), &root),
        None => Ok(()),
    }
}

fn keep(store: &Store, root: &Path) -> std::io::Result<()> {
    let id = short(&store.sha256);
    let dir = root.join(id);
    let mut files = serde_json::Map::new();
    for (key, file) in &store.files {
        let (Some(content_type), Some(bytes)) = (&file.entry.content_type, &file.bytes) else {
            continue;
        };
        if is_media(content_type) {
            continue;
        }
        let path = dir.join(key);
        if !fs::metadata(&path).is_ok_and(|found| found.len() == bytes.len() as u64) {
            fs::create_dir_all(path.parent().unwrap_or(&dir))?;
            fs::write(&path, bytes)?;
        }
        files.insert(
            key.clone(),
            serde_json::json!({
                "type": content_type, "sha256": file.entry.sha256, "size": bytes.len(),
            }),
        );
    }
    let manifest = serde_json::json!({
        "sha256": store.sha256, "dirs": {"card-game": "card-game"}, "files": files,
    });
    fs::write(dir.join("manifest.json"), manifest.to_string())?;
    prune(root, id)
}

fn prune(root: &Path, current: &str) -> std::io::Result<()> {
    let mut others = Vec::new();
    for entry in fs::read_dir(root)? {
        let entry = entry?;
        let name = entry.file_name();
        if !name
            .to_str()
            .is_some_and(|name| is_build_id(name) && name != current)
        {
            continue;
        }
        let served = fs::metadata(entry.path().join("manifest.json"))
            .and_then(|found| found.modified())
            .unwrap_or(SystemTime::UNIX_EPOCH);
        others.push((served, entry.path()));
    }
    others.sort();
    let extra = (others.len() + 1).saturating_sub(KEPT_BUILDS);
    for (_, path) in others.into_iter().take(extra) {
        fs::remove_dir_all(path)?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::super::tests::release;
    use super::*;

    const JS: &str = "text/javascript; charset=utf-8";

    fn build(n: u8) -> (Store, String) {
        let body = format!("export const build = {n};");
        let root = release(&[
            ("app.mjs", body.as_bytes(), JS),
            ("assets/song.mp3", b"song", "audio/mpeg"),
        ]);
        let mut store = Store::open(&root).unwrap();
        fs::remove_dir_all(root).unwrap();
        store.sha256 = format!("{n:064x}").chars().rev().collect();
        (store, body)
    }

    #[test]
    fn a_page_from_an_earlier_build_keeps_getting_that_builds_modules() {
        let root = std::env::temp_dir().join(format!("card-builds-{}", std::process::id()));
        let mut ids = Vec::new();
        for n in 1..=6 {
            let (store, body) = build(n);
            keep(&store, &root).unwrap();
            let id = short(&store.sha256).to_owned();
            let Some(BuildFile::Text(content_type, bytes, _)) = from_archive(&root, &id, "app.mjs")
            else {
                panic!("build {n} was not kept");
            };
            assert_eq!((content_type, &bytes[..]), (JS, body.as_bytes()));
            assert!(from_archive(&root, &id, "assets/song.mp3").is_none());
            assert!(from_archive(&root, &id, "gone.mjs").is_none());
            let time = SystemTime::UNIX_EPOCH + std::time::Duration::from_secs(n.into());
            let manifest = root.join(&id).join("manifest.json");
            let file = fs::File::options().write(true).open(manifest).unwrap();
            file.set_modified(time).unwrap();
            ids.push(id);
        }
        let kept: Vec<_> = ids.iter().map(|id| root.join(id).is_dir()).collect();
        assert_eq!(kept, [false, false, true, true, true, true]);
        keep(&build(3).0, &root).unwrap();
        keep(&build(7).0, &root).unwrap();
        assert!(root.join(&ids[2]).is_dir());
        assert!(!root.join(&ids[3]).is_dir());
        for id in ["", "..", "../../../../../..", "ABCDEF0123456789"] {
            assert!(from_archive(&root, id, "app.mjs").is_none(), "{id}");
        }
        fs::remove_dir_all(root).unwrap();
    }
}
