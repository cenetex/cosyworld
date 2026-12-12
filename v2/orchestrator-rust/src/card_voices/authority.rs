//! Only completed shared scenes can be voiced in a shared world. Their
//! normalized lines and speech journal entry commit in one transaction.
use crate::routes::signed_envelope::{content_hash, keys, Envelope, Verdict};
use rusqlite::{params, Connection, OptionalExtension};
use serde_json::Value;

pub(crate) const VOICE_CHANCE: f64 = 0.05;

pub(crate) fn chance_line(speaker: &str, text: &str) -> bool {
    let mut hash: u32 = 0x811c_9dc5;
    for byte in speaker.bytes().chain(*b"\n").chain(text.bytes()) {
        hash = (hash ^ u32::from(byte)).wrapping_mul(0x0100_0193);
    }
    f64::from(hash) < VOICE_CHANCE * 4_294_967_296.0
}

pub(crate) fn produced(speaker: &str, text: &str, proof: Option<&Envelope>) -> bool {
    proof.is_some_and(|proof| {
        let claims = &proof.claims;
        claims.kind == "line"
            && claims.entity == speaker
            && claims.world == "local"
            && claims.content == content_hash(text)
            && keys().verify(proof) == Verdict::Valid
    })
}

fn track_level(rank: u64) -> u64 {
    const TIERS: [(u64, u64, f64, u64); 6] = [
        (0, 0, 1.0, 5),
        (6, 10, 2.0, 10),
        (11, 20, 2.5, 14),
        (15, 30, 5.0, 18),
        (19, 50, 25.0, 20),
        (21, 100, 1.0, 21),
    ];
    let (min_lv, min_rank, per, top) = TIERS
        .iter()
        .rev()
        .find(|(_, mr, _, _)| rank >= *mr)
        .copied()
        .unwrap_or(TIERS[0]);
    top.min(min_lv + ((rank.saturating_sub(min_rank)) as f64 / per).floor() as u64)
}

fn actor_level(game: &Value, id: &str) -> u64 {
    let Some(a) = game["actors"].get(id) else {
        return 0;
    };
    if let Some(level) = crate::card_shared::quest_level(&a["arcana"]) {
        return level;
    }
    if let Some(cards) = a["arcana"]["cards"].as_object() {
        let total: u64 = cards.values().filter_map(Value::as_u64).sum();
        return total.min(21);
    }
    if let Some(lv) = a["arcana"]["level"].as_u64() {
        return lv.min(21);
    }
    if let Some(proved) = a["arcana"]["proved"].as_array() {
        return (proved.len() as u64).min(21);
    }
    if let Some(upgrades) = a["upgrades"].as_array() {
        if a["arcana"].is_object() {
            return (upgrades.len() as u64).min(21);
        }
    }
    let xp = a["xp"].as_u64().unwrap_or(0);
    let capped = 100u64.min(((1.0 + (1.0 + 8.0 * xp as f64).sqrt()) / 2.0).floor() as u64);
    track_level(a["level"].as_u64().unwrap_or(capped))
}

fn revealed_voice_target<'a>(game: &'a Value, actor: &str, turn: &Value) -> Option<&'a str> {
    if !turn.is_number() {
        return None;
    }
    let target = game["log"]
        .as_array()?
        .iter()
        .rev()
        .find(|entry| {
            entry["verb"] == "talk"
                && entry["actorId"] == actor
                && entry["turn"] == *turn
                && entry["generated"] != true
        })
        .and_then(|entry| entry["targetId"].as_str())
        .filter(|target| *target != actor)?;
    let prefix = format!("quest:{target}:");
    let known = game["knowledge"]["known"].get(actor)?.as_object()?;
    let revealed_now = known.iter().any(|(id, mem)| {
        id.starts_with(&prefix) && mem["teller"] == target && mem["learnedTurn"] == *turn
    });
    (revealed_now && actor_level(game, target) >= actor_level(game, actor) + 2).then_some(target)
}

pub(crate) fn quest_residents(
    game: &Value,
    actor: &str,
    turn: &Value,
    lines: &Value,
) -> Vec<String> {
    let mut owners: Vec<&str> = game["log"]
        .as_array()
        .into_iter()
        .flatten()
        .filter(|entry| {
            entry["verb"] == "want_met"
                && entry["actorId"] == actor
                && turn.is_number()
                && entry["turn"] == *turn
                && entry["generated"] != true
        })
        .filter_map(|entry| entry["ownerId"].as_str())
        .filter(|owner| *owner != actor)
        .collect();
    if let Some(target) = revealed_voice_target(game, actor, turn) {
        if !owners.contains(&target) {
            owners.push(target);
        }
    }
    lines
        .as_array()
        .into_iter()
        .flatten()
        .filter_map(|line| line["actorId"].as_str())
        .filter(|id| owners.contains(id))
        .map(String::from)
        .collect()
}

#[cfg(test)]
pub(crate) fn line(
    c: &Connection,
    world: &str,
    play: &str,
    index: usize,
) -> rusqlite::Result<Option<(String, String)>> {
    Ok(line_with_delivery(c, world, play, index)?.map(|(actor, words, _)| (actor, words)))
}

pub(crate) type CommittedLine = (String, String, Option<String>);

pub(crate) fn line_with_delivery(
    c: &Connection,
    world: &str,
    play: &str,
    index: usize,
) -> rusqlite::Result<Option<CommittedLine>> {
    let scene: Option<String> = c
        .query_row(
            "SELECT s.content FROM card_full_scenes s JOIN card_full_plays p
         ON p.id=s.play AND p.world=s.world
         WHERE s.world=?1 AND s.play=?2 AND p.status IN ('playing','done')",
            params![world, play],
            |r| r.get(0),
        )
        .optional()?;
    Ok(scene.and_then(|text| {
        let scene: Value = serde_json::from_str(&text).ok()?;
        let line = scene["lines"].as_array()?.get(index)?;
        let actor = line["actorId"].as_str()?;
        let words = line["text"].as_str()?;
        let quest = scene["quest"]
            .as_array()
            .is_some_and(|quest| quest.iter().any(|id| id == actor));
        if line["kind"] != "dialogue" || !(quest || chance_line(actor, words)) {
            return None;
        }
        let delivery = line["voiceDelivery"].as_str().map(str::to_owned);
        Some((actor.into(), words.into(), delivery))
    }))
}

#[cfg(test)]
pub(super) fn seed(c: &Connection, second: &str) {
    c.execute_batch(
        "CREATE TABLE card_full_plays(id TEXT PRIMARY KEY,world TEXT,status TEXT);
         CREATE TABLE card_full_scenes(world TEXT,play TEXT,content TEXT);
         INSERT INTO card_full_plays VALUES('play-1','w1','playing');",
    )
    .unwrap();
    let lines = ["Hello.", second]
        .map(|text| serde_json::json!({"kind":"dialogue","actorId":"vale","text":text}));
    c.execute(
        "INSERT INTO card_full_scenes VALUES('w1','play-1',?)",
        [serde_json::json!({"lines":lines,"quest":["vale"]}).to_string()],
    )
    .unwrap();
}
