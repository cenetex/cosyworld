use super::full_world::actor_id;
use super::store::{sql_error, Result};
use rusqlite::{params, Connection, OptionalExtension};
use serde_json::{json, Map, Value};

pub(super) fn schema(c: &Connection) -> rusqlite::Result<()> {
    c.execute_batch(
        "CREATE TABLE IF NOT EXISTS card_avatar_fates(user TEXT NOT NULL, actor INTEGER NOT NULL, doom INTEGER, best INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(user,actor));",
    )
}

#[cfg(test)]
thread_local! {
    pub(super) static OFFICIAL: std::cell::Cell<bool> = const { std::cell::Cell::new(false) };
}
fn official() -> bool {
    #[cfg(test)]
    return OFFICIAL.with(std::cell::Cell::get);
    #[cfg(not(test))]
    {
        static OFFICIAL: std::sync::OnceLock<bool> = std::sync::OnceLock::new();
        *OFFICIAL.get_or_init(|| {
            std::env::var("COSYWORLD_DEPLOY_PROFILE")
                .ok()
                .and_then(|v| crate::config::DeploymentProfile::parse(&v).ok())
                .is_some_and(|p| p.is_production())
        })
    }
}

const TIER_LEVELS: [u64; 6] = [0, 6, 11, 15, 19, 21];
pub(super) fn tier(level: u64) -> i64 {
    TIER_LEVELS.iter().rposition(|m| level >= *m).unwrap_or(0) as i64
}
fn level(actor: &Value) -> u64 {
    let record = &actor["arcana"];
    record["level"]
        .as_u64()
        .unwrap_or_else(|| record["proved"].as_array().map_or(0, |p| p.len() as u64))
        .min(21)
}

pub(super) fn record(c: &Connection, user: &str, a: usize, game: &Value) -> Result<()> {
    if !official() {
        return Ok(());
    }
    let actor = &game["actors"][actor_id(a)];
    if !actor.is_object() {
        return Ok(());
    }
    let doom = actor["doom"]["tier"]
        .as_i64()
        .filter(|t| (0..6).contains(t));
    c.execute(
        "INSERT INTO card_avatar_fates(user,actor,doom,best) VALUES(?1,?2,?3,?4)
         ON CONFLICT(user,actor) DO UPDATE SET
           doom = CASE WHEN excluded.doom IS NULL THEN doom WHEN doom IS NULL THEN excluded.doom ELSE MIN(doom, excluded.doom) END,
           best = MAX(best, excluded.best)",
        params![user, a, doom, tier(level(actor))],
    )
    .map_err(sql_error)?;
    Ok(())
}

pub(super) fn doom(c: &Connection, user: &str, a: usize) -> Result<Option<i64>> {
    if !official() {
        return Ok(None);
    }
    c.query_row(
        "SELECT doom FROM card_avatar_fates WHERE user=? AND actor=?",
        params![user, a],
        |r| r.get::<_, Option<i64>>(0),
    )
    .optional()
    .map(Option::flatten)
    .map_err(sql_error)
}

pub(super) fn earned(c: &Connection, user: &str) -> Result<Value> {
    let mut out = Map::new();
    if !official() {
        return Ok(Value::Object(out));
    }
    let mut q = c
        .prepare("SELECT actor,best FROM card_avatar_fates WHERE user=? AND best>0")
        .map_err(sql_error)?;
    for row in q
        .query_map([user], |r| Ok((r.get::<_, usize>(0)?, r.get::<_, i64>(1)?)))
        .map_err(sql_error)?
    {
        let (a, best) = row.map_err(sql_error)?;
        if a < 8 {
            out.insert(actor_id(a).to_string(), json!(best));
        }
    }
    Ok(Value::Object(out))
}

pub(super) fn carries_doom(version: &str) -> bool {
    version
        .rsplit('/')
        .next()
        .and_then(|n| n.parse::<u32>().ok())
        .is_some_and(|n| n >= DOOM_RULES)
}
pub(super) const DOOM_RULES: u32 = 276;
