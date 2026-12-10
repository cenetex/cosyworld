use serde_json::{json, Value};
use std::{collections::BTreeMap, sync::Mutex};

#[derive(Default)]
struct Occasion {
    clips: u64,
    text_bytes: u64,
    audio_bytes: u64,
    cache_hits: u64,
    failures: BTreeMap<&'static str, u64>,
}

static TOTALS: Mutex<BTreeMap<&'static str, Occasion>> = Mutex::new(BTreeMap::new());

pub(super) fn occasion(world: bool, occasion: Option<&str>) -> &'static str {
    match (world, occasion) {
        (true, _) => "shared",
        (false, Some("quest")) => "quest",
        (false, Some("chance")) => "chance",
        _ => "other",
    }
}

fn with(occasion: &'static str, change: impl FnOnce(&mut Occasion)) {
    if let Ok(mut totals) = TOTALS.lock() {
        change(totals.entry(occasion).or_default());
    }
}

pub(super) fn made(occasion: &'static str, text: &str, audio: usize) {
    with(occasion, |o| {
        o.clips += 1;
        o.text_bytes += text.len() as u64;
        o.audio_bytes += audio as u64;
    });
}

pub(super) fn cached(occasion: &'static str) {
    with(occasion, |o| o.cache_hits += 1);
}

pub(super) fn failed(occasion: &'static str, reason: &'static str) {
    with(occasion, |o| *o.failures.entry(reason).or_default() += 1);
}

pub(crate) fn snapshot() -> Value {
    let Ok(totals) = TOTALS.lock() else {
        return json!({});
    };
    let by_occasion: serde_json::Map<String, Value> = totals
        .iter()
        .map(|(name, o)| {
            (
                (*name).to_string(),
                json!({
                    "clips": o.clips,
                    "text_bytes": o.text_bytes,
                    "audio_bytes": o.audio_bytes,
                    "cache_hits": o.cache_hits,
                    "failures": o.failures,
                }),
            )
        })
        .collect();
    let sum = |field: fn(&Occasion) -> u64| totals.values().map(field).sum::<u64>();
    json!({
        "model": serde_json::from_str::<Value>(super::voices()).ok().map(|cast| cast["model"].clone()),
        "clips": sum(|o| o.clips),
        "text_bytes": sum(|o| o.text_bytes),
        "audio_bytes": sum(|o| o.audio_bytes),
        "cache_hits": sum(|o| o.cache_hits),
        "failures": sum(|o| o.failures.values().sum()),
        "by_occasion": by_occasion,
    })
}
