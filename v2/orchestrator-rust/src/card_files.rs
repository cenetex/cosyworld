use axum::body::Bytes;
use serde::Deserialize;
use sha2::{Digest, Sha256};
use std::{
    collections::HashMap,
    fs,
    path::{Component, Path, PathBuf},
    process::Command,
    sync::{
        atomic::{AtomicBool, Ordering},
        Mutex, OnceLock,
    },
};

#[path = "card_builds.rs"]
mod builds;
pub use builds::{build_id, from_build, keep_build, BuildFile};

#[derive(Deserialize)]
struct Manifest {
    sha256: String,
    dirs: HashMap<String, PathBuf>,
    files: HashMap<String, Entry>,
}

#[derive(Deserialize)]
struct Entry {
    #[serde(rename = "type")]
    content_type: Option<String>,
    sha256: String,
    size: usize,
    source: Option<String>,
    #[serde(default)]
    offset: usize,
}

struct File {
    entry: Entry,
    etag: String,
    path: PathBuf,
    bytes: Option<Bytes>,
    broken: AtomicBool,
}

impl File {
    fn intact(&self, body: &[u8]) -> bool {
        format!("{:x}", Sha256::digest(body)) == self.entry.sha256
    }
}

pub struct Store {
    sha256: String,
    files: HashMap<String, File>,
}

pub fn is_media(content_type: &str) -> bool {
    !content_type.starts_with("image/svg+xml")
        && (["image/", "audio/", "video/"]
            .iter()
            .any(|prefix| content_type.starts_with(prefix))
            || matches!(
                content_type,
                "model/gltf-binary" | "application/octet-stream"
            ))
}

impl Store {
    pub fn open(root: &Path) -> Result<Self, String> {
        let path = root.join("manifest.json");
        let text = fs::read_to_string(&path).map_err(|e| format!("{}: {e}", path.display()))?;
        Self::parse(root, &text, true)
    }

    fn parse(root: &Path, text: &str, verify: bool) -> Result<Self, String> {
        let manifest: Manifest =
            serde_json::from_str(text).map_err(|e| format!("manifest.json: {e}"))?;
        let locate = |key: &str| {
            let (dir, rest) = key.split_once('/').unwrap_or_default();
            let dir = manifest
                .dirs
                .get(dir)
                .ok_or(format!("{key}: unknown directory"));
            Ok::<_, String>(root.join(dir?).join(rest))
        };
        let mut files = HashMap::new();
        for (key, entry) in manifest.files {
            let path = locate(inside(entry.source.as_deref().unwrap_or(&key))?)?;
            let memory = entry.content_type.as_deref().is_some_and(|t| !is_media(t));
            let mut bytes = None;
            if entry.source.is_none() && memory {
                let body = fs::read(&path).map_err(|e| format!("{key}: {e}"))?;
                bytes = Some(Bytes::from(body));
            }
            let size = match &bytes {
                Some(body) => body.len() as u64,
                None if verify && entry.source.is_none() => fs::metadata(&path)
                    .map_err(|e| format!("{key}: {e}"))?
                    .len(),
                None => entry.size as u64,
            };
            let file = File {
                etag: format!("\"{}\"", entry.sha256),
                entry,
                path,
                bytes,
                broken: AtomicBool::new(false),
            };
            let listed = size == file.entry.size as u64
                && file.bytes.as_ref().is_none_or(|body| file.intact(body));
            if verify && !listed {
                return Err(format!("{key} does not match manifest.json"));
            }
            files.insert(key, file);
        }
        Ok(Self {
            sha256: manifest.sha256,
            files,
        })
    }

    pub fn verify(&self) -> Result<(), String> {
        let mut wrong = Vec::new();
        for (key, file) in &self.files {
            if file.bytes.is_some() || file.entry.source.is_some() {
                continue;
            }
            if !fs::read(&file.path).is_ok_and(|body| file.intact(&body)) {
                file.broken.store(true, Ordering::Relaxed);
                wrong.push(key.as_str());
            }
        }
        if wrong.is_empty() {
            return Ok(());
        }
        wrong.sort_unstable();
        Err(format!("{} does not match manifest.json", wrong.join(", ")))
    }

    fn public(&self, path: &str) -> Option<&File> {
        let file = self.files.get(&format!("card-game/{path}"))?;
        (file.entry.content_type.is_some() && !file.broken.load(Ordering::Relaxed)).then_some(file)
    }

    pub fn get(&self, path: &str) -> Option<(&str, Bytes)> {
        let file = self.public(path)?;
        let bytes = match &file.bytes {
            Some(bytes) => bytes.clone(),
            None => {
                let body = Bytes::from(fs::read(&file.path).ok()?);
                let Entry { offset, size, .. } = file.entry;
                (body.len().checked_sub(offset) == Some(size)).then(|| body.slice(offset..))?
            }
        };
        Some((file.entry.content_type.as_deref()?, bytes))
    }

    pub fn read(&self, key: &str) -> Option<Bytes> {
        let file = self.files.get(key)?;
        let body = fs::read(&file.path).ok()?;
        (format!("{:x}", Sha256::digest(&body)) == file.entry.sha256).then(|| Bytes::from(body))
    }

    pub fn sha256(&self, key: &str) -> Option<&str> {
        Some(&self.files.get(key)?.entry.sha256)
    }
}

fn inside(key: &str) -> Result<&str, String> {
    Path::new(key)
        .components()
        .all(|part| matches!(part, Component::Normal(_)))
        .then_some(key)
        .ok_or(format!("{key} is not a path inside the assets directory"))
}

fn source_tree() -> Result<Store, String> {
    let root = Path::new(env!("CARGO_MANIFEST_DIR")).join("..");
    let node = |script: &str, args: &[&str]| {
        let output = Command::new("node")
            .arg(root.join("scripts").join(script))
            .args(args)
            .output()
            .map_err(|e| format!("Reading card assets from the source tree needs Node.js: {e}"))?;
        match output.status.success() {
            true => Ok(output),
            false => Err(String::from_utf8_lossy(&output.stderr).into_owned()),
        }
    };
    node("build-card-shared-engine.mjs", &[])?;
    node("build-card-bundle.mjs", &[])?;
    let output = node("build-card-assets.mjs", &["--manifest", "-"])?;
    Store::parse(&root, &String::from_utf8_lossy(&output.stdout), false)
}

fn open() -> Result<Store, String> {
    if let Some(dir) = std::env::var_os("COSYWORLD_ASSETS_DIR") {
        return Store::open(Path::new(&dir));
    }
    let beside = std::env::current_exe()
        .ok()
        .and_then(|exe| Some(exe.parent()?.join("assets")))
        .filter(|dir| dir.join("manifest.json").is_file());
    match beside {
        Some(dir) => Store::open(&dir),
        None => source_tree(),
    }
}

fn store() -> &'static Store {
    load().unwrap_or_else(|error| panic!("Card assets: {error}"))
}

const SERVER: [&str; 11] = [
    "card-game/bundle/index.html",
    "card-game/senses.json",
    "card-game/generic-nouns.json",
    "card-game/unfound-blurs.json",
    "card-game/elysium-encounters.json",
    "card-game/assets/discord-faces.json",
    "card-game/assets/music/radio-catalog.json",
    "card_narrative/authored-text.json",
    "card_shared/content.json",
    "card_shared/narrator.js",
    "card_shared/engine.js",
];

fn checked(store: Store) -> Result<Store, String> {
    match SERVER.iter().find(|key| !store.files.contains_key(**key)) {
        Some(key) => Err(format!("manifest.json does not list {key}")),
        None => Ok(store),
    }
}

pub fn load() -> Result<&'static Store, String> {
    static STORE: OnceLock<Result<Store, String>> = OnceLock::new();
    STORE
        .get_or_init(|| open().and_then(checked))
        .as_ref()
        .map_err(Clone::clone)
}

pub fn verify() -> Result<(), String> {
    load()?.verify()
}

pub fn manifest_sha256() -> &'static str {
    &store().sha256
}

pub fn get(path: &str) -> Option<(&'static str, Bytes)> {
    store().get(path)
}

pub fn etag(path: &str) -> Option<&'static str> {
    Some(&store().public(path)?.etag)
}

pub fn read(key: &str) -> Option<Bytes> {
    store().read(key)
}

pub fn sha256(key: &str) -> Option<&'static str> {
    store().sha256(key)
}

pub fn text(key: &str) -> &'static str {
    static TEXTS: OnceLock<Mutex<HashMap<String, &'static str>>> = OnceLock::new();
    let mut texts = TEXTS
        .get_or_init(Default::default)
        .lock()
        .unwrap_or_else(|e| e.into_inner());
    texts.entry(key.to_string()).or_insert_with(|| {
        let bytes = read(key).unwrap_or_else(|| panic!("Card assets: {key} is missing or changed"));
        String::from_utf8(bytes.to_vec())
            .expect("UTF-8 card asset")
            .leak()
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    pub(super) fn release(files: &[(&str, &[u8], &str)]) -> PathBuf {
        static NEXT: std::sync::atomic::AtomicUsize = std::sync::atomic::AtomicUsize::new(0);
        let n = NEXT.fetch_add(1, std::sync::atomic::Ordering::Relaxed);
        let root = std::env::temp_dir().join(format!("card-files-{}-{n}", std::process::id()));
        let mut listed = serde_json::Map::new();
        for (name, bytes, content_type) in files {
            let path = root.join("card-game").join(name);
            fs::create_dir_all(path.parent().unwrap()).unwrap();
            fs::write(&path, bytes).unwrap();
            let sha256 = format!("{:x}", Sha256::digest(bytes));
            let entry =
                serde_json::json!({"type": content_type, "sha256": sha256, "size": bytes.len()});
            listed.insert(format!("card-game/{name}"), entry);
        }
        let dirs = serde_json::json!({"card-game": "card-game"});
        let manifest = serde_json::json!({"sha256": "set", "dirs": dirs, "files": listed});
        fs::write(root.join("manifest.json"), manifest.to_string()).unwrap();
        root
    }

    #[test]
    fn a_release_directory_serves_its_files_with_their_hashes() {
        let root = release(&[
            ("app.mjs", b"export {};", "text/javascript; charset=utf-8"),
            ("assets/song.mp3", b"song", "audio/mpeg"),
        ]);
        let store = Store::open(&root).unwrap();
        let (content_type, bytes) = store.get("app.mjs").unwrap();
        assert_eq!(
            (content_type, &bytes[..]),
            ("text/javascript; charset=utf-8", &b"export {};"[..])
        );
        assert_eq!(&store.get("assets/song.mp3").unwrap().1[..], b"song");
        assert_eq!(
            store.public("assets/song.mp3").unwrap().etag,
            format!("\"{:x}\"", Sha256::digest(b"song"))
        );
        assert!(store.get("missing.mjs").is_none());
        fs::write(root.join("card-game/assets/song.mp3"), b"longer song").unwrap();
        assert!(store.get("assets/song.mp3").is_none());
        fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn a_file_that_differs_from_the_manifest_stops_startup() {
        let root = release(&[("assets/song.mp3", b"song", "audio/mpeg")]);
        let wrong = "card-game/assets/song.mp3 does not match manifest.json";
        fs::write(root.join("card-game/assets/song.mp3"), b"longer song").unwrap();
        assert_eq!(Store::open(&root).err().unwrap(), wrong);
        fs::remove_dir_all(&root).unwrap();
        assert!(Store::open(&root).is_err());
    }

    #[test]
    fn a_code_file_with_other_bytes_of_the_same_size_stops_startup() {
        let root = release(&[("app.mjs", b"export {};", "text/javascript; charset=utf-8")]);
        fs::write(root.join("card-game/app.mjs"), b"import {};").unwrap();
        assert_eq!(
            Store::open(&root).err().unwrap(),
            "card-game/app.mjs does not match manifest.json"
        );
        fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn the_full_check_names_a_changed_media_file_and_stops_serving_it() {
        let root = release(&[
            ("assets/song.mp3", b"song", "audio/mpeg"),
            ("assets/tune.mp3", b"tune", "audio/mpeg"),
        ]);
        let store = Store::open(&root).unwrap();
        assert_eq!(store.verify(), Ok(()));
        fs::write(root.join("card-game/assets/song.mp3"), b"sung").unwrap();
        assert_eq!(
            store.verify().unwrap_err(),
            "card-game/assets/song.mp3 does not match manifest.json"
        );
        assert!(store.get("assets/song.mp3").is_none());
        assert_eq!(&store.get("assets/tune.mp3").unwrap().1[..], b"tune");
        fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn a_manifest_without_a_file_the_server_reads_stops_startup() {
        let root = release(&[("app.mjs", b"export {};", "text/javascript; charset=utf-8")]);
        let error = checked(Store::open(&root).unwrap()).err();
        assert_eq!(
            error.as_deref(),
            Some("manifest.json does not list card-game/bundle/index.html")
        );
        fs::remove_dir_all(&root).unwrap();
    }

    #[test]
    fn a_manifest_path_outside_the_assets_directory_stops_startup() {
        let root = release(&[("../outside.txt", b"outside", "text/plain")]);
        assert_eq!(
            Store::open(&root).err().unwrap(),
            "card-game/../outside.txt is not a path inside the assets directory"
        );
        fs::remove_dir_all(&root).unwrap();
    }
}
