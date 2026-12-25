//! Rust passes JSON to QuickJS with no filesystem, network, clock or entropy access.
use super::{
    content,
    sandbox::{self, CallError},
    store::Result,
};
use cosyworld_orchestrator::card_assets;
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::{
    collections::VecDeque,
    sync::{Arc, Mutex, OnceLock},
    time::Duration,
};

/// The current rules' source, whose words an imported save may use.
#[cfg(test)]
pub(super) fn current_source() -> &'static str {
    source(version()).expect("the current rules bundle")
}
// A server that is no longer the newest pauses other worlds during a release swap.
pub(super) const UPDATING: &str = "This world is updating. Back in a moment.";
const PREFIX: &str = "full-card-world/";
const BUNDLE: &str = "card_shared/engine.js";
/// A numbered version, from before a version was named by its bundle's hash.
pub(super) fn number(version: &str) -> Option<u32> {
    let n = version.strip_prefix(PREFIX)?;
    (n.len() < 10).then(|| n.parse().ok())?
}
fn hashed(version: &str) -> bool {
    version.strip_prefix(PREFIX).is_some_and(|hash| {
        hash.len() == 16 && hash.bytes().all(|b| matches!(b, b'0'..=b'9' | b'a'..=b'f'))
    })
}
/// Whether these rules are numbered `n` or later. Every hashed version is later.
pub(super) fn since(version: &str, n: u32) -> bool {
    number(version).map_or(hashed(version), |v| v >= n)
}
const MAX_BYTES: usize = 4 * 1024 * 1024;
const CACHE_ENTRIES: usize = 32;
const CACHE_BYTES: usize = 4 * 1024 * 1024;

#[derive(Default)]
struct Views {
    entries: VecDeque<(String, String)>,
    bytes: usize,
}
impl Views {
    fn get(&mut self, input: &str) -> Option<String> {
        let index = self.entries.iter().position(|(key, _)| key == input)?;
        let entry = self.entries.remove(index)?;
        let output = entry.1.clone();
        self.entries.push_back(entry);
        Some(output)
    }
    fn take(&mut self, input: &str) -> Option<String> {
        let (k, v) = self
            .entries
            .remove(self.entries.iter().position(|(k, _)| k == input)?)?;
        self.bytes -= k.len() + v.len();
        Some(v)
    }
    fn put(&mut self, input: String, output: String) {
        let bytes = input.len() + output.len();
        if bytes > CACHE_BYTES || self.entries.iter().any(|(key, _)| *key == input) {
            return;
        }
        while self.entries.len() >= CACHE_ENTRIES || self.bytes + bytes > CACHE_BYTES {
            if let Some((key, value)) = self.entries.pop_front() {
                self.bytes -= key.len() + value.len();
            }
        }
        self.bytes += bytes;
        self.entries.push_back((input, output));
    }
}
fn views() -> &'static Mutex<Views> {
    static VIEWS: OnceLock<Mutex<Views>> = OnceLock::new();
    VIEWS.get_or_init(|| Mutex::new(Views::default()))
}

fn view_cache_key(version: &str, input: &str) -> String {
    let mut hash = Sha256::new();
    hash.update(version.as_bytes());
    hash.update([0]);
    hash.update(input.as_bytes());
    format!("{version}:{:x}", hash.finalize())
}

pub(super) fn reduce(request: Value) -> Result<Value> {
    reduce_pack(version(), Some(content::current()), request)
}
#[cfg(test)]
pub(super) fn reduce_version(version: &str, request: Value) -> Result<Value> {
    reduce_pack(version, Some(content::current()), request)
}
pub(super) fn reduce_pack(version: &str, pack: Option<&str>, request: Value) -> Result<Value> {
    let value = reduce_pack_envelope(version, pack, request)?;
    if let Some(message) = refusal(&value) {
        return Err(message.chars().take(240).collect());
    }
    Ok(value)
}

pub(super) fn reduce_journal(
    version: &str,
    pack: Option<&str>,
    mut request: Value,
) -> Result<Value> {
    if request["op"] != "join_state" {
        return reduce_pack(version, pack, request);
    }
    request["op"] = json!("join");
    let mut response = reduce_pack(version, pack, request)?;
    let world = response
        .get_mut("world")
        .filter(|world| world.is_object())
        .ok_or("The shared-world rules did not return a world.")?;
    Ok(json!({"ok": true, "world": world.take()}))
}
pub(super) fn reduce_pack_envelope(
    version: &str,
    pack: Option<&str>,
    request: Value,
) -> Result<Value> {
    let source = source(version).ok_or("This world needs a supported rules version.")?;
    let pack = pack.ok_or("This world's pack content needs recovery.")?;
    let content = content::text(pack)?;
    reduce_source(version, source, (&*content, pack), request)
}
fn refusal(value: &Value) -> Option<&str> {
    value["error"]
        .as_str()
        .or_else(|| (value["ok"] == false).then_some("Choose from the current cards."))
}
fn name() -> Result<&'static str> {
    static NAME: OnceLock<Result<String>> = OnceLock::new();
    let name = NAME.get_or_init(|| {
        let sha256 = card_assets::load()?
            .sha256(BUNDLE)
            .and_then(|sha256| sha256.get(..16))
            .ok_or("manifest.json does not list card_shared/engine.js")?;
        Ok(format!("{PREFIX}{sha256}"))
    });
    name.as_deref().map_err(Clone::clone)
}
/// The one rules bundle this server runs, named by its hash.
pub(super) fn version() -> &'static str {
    name().unwrap_or_else(|error| panic!("Shared rules: {error}"))
}
pub(crate) fn check_rules() -> Result<()> {
    source(name()?)
        .map(|_| ())
        .ok_or("card_shared/engine.js is missing".into())
}
pub(super) fn source(version: &str) -> Option<&'static str> {
    static SOURCE: OnceLock<Option<&'static str>> = OnceLock::new();
    if version != name().ok()? {
        return None;
    }
    *SOURCE.get_or_init(|| {
        let bytes = card_assets::read(BUNDLE)?;
        Some(String::from_utf8(bytes.to_vec()).ok()?.leak())
    })
}
fn op_timeout(op: Option<&str>) -> Option<Duration> {
    match op {
        Some("upgrade" | "migrate") => Some(Duration::from_secs(10)),
        Some("play") => Some(Duration::from_secs(8)),
        _ => None,
    }
}
fn reduce_source(
    version: &str,
    source: &'static str,
    (content, pack): (&str, &str),
    request: Value,
) -> Result<Value> {
    static PLAYS: OnceLock<Mutex<Views>> = OnceLock::new();
    let (view, play) = (request["op"] == "view", request["op"] == "play");
    let input = serde_json::to_string(&request).map_err(|_| "Choose a saved world.".to_string())?;
    if input.len() > MAX_BYTES {
        return Err("This saved world is too large to share.".into());
    }
    let cache_key = (view || play).then(|| view_cache_key(&format!("{version}+{pack}"), &input));
    let store = if view {
        views()
    } else {
        PLAYS.get_or_init(Default::default)
    };
    if let Some(k) = cache_key.as_deref() {
        let hit = store
            .lock()
            .ok()
            .and_then(|mut c| if view { c.get(k) } else { c.take(k) });
        if let Some(output) = hit {
            return serde_json::from_str(&output)
                .map_err(|_| "The shared-world rules need attention.".to_string());
        }
    }
    let timeout = op_timeout(request["op"].as_str());
    let output = call_rules_timed(version, source, content, &input, timeout)?;
    if output.len() > MAX_BYTES {
        return Err("This saved world is too large to share.".into());
    }
    let mut value: Value = serde_json::from_str(&output)
        .map_err(|_| "The shared-world rules need attention.".to_string())?;
    if view {
        if let Some(map) = value.as_object_mut() {
            map.remove("profiles");
        }
    }
    if let Some(cache_key) = cache_key.filter(|_| refusal(&value).is_none()) {
        let cached = if view { value.to_string() } else { output };
        if let Ok(mut cache) = store.lock() {
            cache.put(cache_key, cached);
        }
    }
    Ok(value)
}
#[cfg(test)]
pub(super) fn call_rules(
    version: &str,
    source: &'static str,
    content: &str,
    input: &str,
) -> Result<String> {
    call_rules_timed(version, source, content, input, None)
}
fn call_rules_timed(
    version: &str,
    source: &'static str,
    content: &str,
    input: &str,
    timeout: Option<Duration>,
) -> Result<String> {
    let cur = content::current();
    let pack = if content == content::current_text() {
        (cur.into(), content::text(cur)?)
    } else {
        (content::hash(content), Arc::from(content))
    };
    sandbox::call(source, Some(pack), "cardShared", input.into(), timeout).map_err(|err| match err {
        CallError::Deadline => deadline_error(version),
        CallError::Js(load, d) => {
            tracing::error!(cause = if load { "quickjs_load" } else { "quickjs_fault" }, version, %d, "rules error");
            if load { "The shared-world rules need attention." } else { RULES_FAULT }.into()
        }
        CallError::Host(d) => engine_error(d),
    })
}
pub(super) const DEADLINE_ERROR: &str = "The shared world is taking a moment. Try again.";
const RULES_FAULT: &str = "The shared-world rules hit an error. Nothing changed.";
fn deadline_error(version: &str) -> String {
    super::metrics::record_deadline_error();
    tracing::warn!(cause = "quickjs_deadline", version, "rules hit deadline");
    DEADLINE_ERROR.into()
}
fn engine_error(error: impl std::fmt::Display) -> String {
    super::metrics::record_engine_host_error();
    tracing::warn!(cause = "quickjs_host", %error, "shared C interpreter error");
    "The shared world is taking a moment. Try again.".into()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn journal_join_preserves_refusals_and_the_world_from_a_direct_join() -> Result<()> {
        let world = reduce(json!({"op": "create", "seed": 7}))?["world"].clone();
        let mut request = json!({
            "op": "join", "world": world, "actor": "mara", "claimed": [], "present": [],
            "progress": {"xp": 7, "level": 3},
        });
        let direct = reduce(request.clone())?;
        assert_eq!(direct["actor"], "mara");
        assert!(direct["actions"].is_array());
        assert!(direct["profiles"].is_object());
        request["op"] = json!("join_state");
        let journal = |request| reduce_journal(version(), Some(content::current()), request);
        assert_eq!(
            journal(request.clone())?,
            json!({"ok": true, "world": direct["world"]})
        );
        request["progress"] = json!({"xp": -1});
        assert_eq!(journal(request).unwrap_err(), "Choose the avatar's level.");
        Ok(())
    }

    #[test]
    fn the_version_names_the_bytes_the_server_runs() {
        let source = source(version()).unwrap();
        let sha256 = format!("{:x}", Sha256::digest(source));
        assert_eq!(version(), format!("full-card-world/{}", &sha256[..16]));
        assert!(hashed(version()) && number(version()).is_none());
        assert!(self::source("full-card-world/415").is_none());
        assert_eq!(number("full-card-world/415"), Some(415));
        assert!(since("full-card-world/415", 276) && !since("full-card-world/275", 276));
        assert!(since(version(), 276) && !since("full-card-world/x", 276));
        assert_eq!(number("full-card-world/0000000000000415"), None);
    }
    #[test]
    fn view_cache_keys_cover_the_exact_world_and_viewer() {
        let input = serde_json::json!({
            "op":"view", "world":{"revision":4}, "actor":"vale",
            "claimed":["vale"], "present":["vale"]
        });
        let original = view_cache_key(version(), &input.to_string());
        assert_eq!(original, view_cache_key(version(), &input.to_string()));
        assert_ne!(
            original,
            view_cache_key("full-card-world/133", &input.to_string())
        );
        for (field, value) in [
            ("world", serde_json::json!({"revision":5})),
            ("actor", serde_json::json!("mara")),
            ("claimed", serde_json::json!(["vale", "mara"])),
            ("present", serde_json::json!([])),
        ] {
            let mut changed = input.clone();
            changed[field] = value;
            assert_ne!(
                original,
                view_cache_key(version(), &changed.to_string()),
                "{field}"
            );
        }
        assert_ne!(view_cache_key("a", "bc"), view_cache_key("ab", "c"));
    }

    #[test]
    fn compact_keys_keep_eight_large_views_within_the_existing_budget() {
        let mut cache = Views::default();
        let world = "saved world ".repeat(48 * 1024);
        let output = "view".repeat(96 * 1024);
        let mut keys = Vec::new();
        let mut original_bytes = 0;
        for actor in 0..8 {
            let input = serde_json::json!({"actor":actor,"world":world}).to_string();
            let key = view_cache_key(version(), &input);
            assert!(key.len() < 128);
            original_bytes += version().len() + 1 + input.len() + output.len();
            cache.put(key.clone(), output.clone());
            keys.push(key);
        }
        assert!(original_bytes > CACHE_BYTES);
        assert_eq!(cache.entries.len(), 8);
        assert!(cache.bytes <= CACHE_BYTES);
        for key in keys {
            assert_eq!(cache.get(&key).as_deref(), Some(output.as_str()));
        }
    }

    #[test]
    fn view_cache_bounds_entries_and_combined_payload() {
        let mut cache = Views::default();
        for n in 0..40 {
            cache.put(n.to_string(), "view".into());
        }
        assert_eq!(cache.entries.len(), CACHE_ENTRIES);
        assert!(cache.get("0").is_none());
        assert_eq!(cache.get("39").as_deref(), Some("view"));
        cache.put("oversize".into(), "x".repeat(CACHE_BYTES));
        assert!(cache.get("oversize").is_none());
        for n in 40..50 {
            cache.put(n.to_string(), "x".repeat(CACHE_BYTES / 3));
        }
        assert!(cache.entries.len() <= CACHE_ENTRIES);
        assert!(cache.bytes <= CACHE_BYTES);
        assert_eq!(
            cache.bytes,
            cache
                .entries
                .iter()
                .map(|(key, value)| key.len() + value.len())
                .sum::<usize>()
        );
    }

    #[test]
    fn view_omits_static_profiles_from_response_and_cache() -> Result<()> {
        let world = reduce(json!({"op": "create", "seed": 7}))?["world"].clone();
        let req = json!({
            "op": "view", "world": world, "actor": "vale",
            "claimed": ["vale"], "present": ["vale"],
        });
        let first = reduce(req.clone())?;
        assert!(first.get("profiles").is_none());
        assert!(first["world"].is_object());
        assert!(first["actions"].is_array());
        assert!(first["exits"].is_array());
        let key = view_cache_key(
            &format!("{}+{}", version(), content::current()),
            &req.to_string(),
        );
        let cached = views().lock().unwrap().get(&key).expect("cached view");
        assert!(!cached.contains("\"profiles\""));
        assert_eq!(reduce(req)?, first);
        Ok(())
    }

    #[test]
    fn play_can_finish_when_the_default_read_budget_is_exhausted() -> Result<()> {
        let start = reduce(json!({"op":"create", "seed":249003}))?;
        let wait = start["actions"]
            .as_array()
            .unwrap()
            .iter()
            .find(|action| action["kind"] == "wait")
            .unwrap();
        let request = json!({
            "op":"play", "actor":"vale", "claimed":["vale"], "present":["vale"],
            "world":start["world"], "action":wait, "trusted":true
        });
        sandbox::TEST_TIMEOUT.set(Some(Duration::from_nanos(1)));
        let result = reduce(request);
        sandbox::TEST_TIMEOUT.set(None);
        let next = result?;
        assert_eq!(
            next["world"]["turn"].as_u64(),
            Some(start["world"]["turn"].as_u64().unwrap() + 1)
        );
        Ok(())
    }

    #[test]
    fn interactive_plays_stay_below_the_migration_deadline() {
        assert_eq!(op_timeout(Some("upgrade")), Some(Duration::from_secs(10)));
        assert_eq!(op_timeout(Some("migrate")), Some(Duration::from_secs(10)));
        assert_eq!(op_timeout(Some("play")), Some(Duration::from_secs(8)));
        assert_eq!(op_timeout(Some("heartbeat")), None);
        assert_eq!(op_timeout(Some("view")), None);
        assert_eq!(op_timeout(None), None);
    }
}
