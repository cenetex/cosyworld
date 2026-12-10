use super::store::{sql_error, Result};
use crate::AppState;
use axum::{
    extract::{Path as RoutePath, State},
    http::{header, HeaderMap, StatusCode},
    response::{IntoResponse, Response},
};
use rusqlite::{params, Connection, OptionalExtension, Transaction, TransactionBehavior};
use serde_json::{json, Value};
use std::fs;

pub(super) const POINTS_ROUTE: &str = "/card-game/art/points";
pub(super) const INDEX_ROUTE: &str = "/card-game/art";
pub(super) const IMAGE_ROUTE: &str = "/card-game/art/{sha}";
pub(super) const PRICE: i64 = 25;
const SHARE_CAP: i64 = 100;
const DAY_MS: i64 = 86_400_000;
const LEASE_MS: i64 = 300_000;
pub(super) const OFF: &str = "Drawing is not open on this server.";
pub(super) const FOREST: &str = "";

pub(super) fn schema(c: &Connection) -> rusqlite::Result<()> {
    c.execute_batch(
        "CREATE TABLE IF NOT EXISTS card_grave_rituals(grave TEXT PRIMARY KEY,offerings TEXT NOT NULL);
         CREATE TABLE IF NOT EXISTS card_dynamic_art(card TEXT NOT NULL,slot TEXT NOT NULL,revision INTEGER NOT NULL,kind TEXT NOT NULL,definition TEXT NOT NULL,instruction TEXT NOT NULL,tried INTEGER NOT NULL DEFAULT 0,PRIMARY KEY(card,slot,revision));
         CREATE TABLE IF NOT EXISTS card_dynamic_art_attempts(day INTEGER PRIMARY KEY,used INTEGER NOT NULL);
         CREATE TABLE IF NOT EXISTS card_art_pool(day INTEGER PRIMARY KEY, banked INTEGER NOT NULL, share INTEGER NOT NULL);
         CREATE TABLE IF NOT EXISTS card_art_claims(user TEXT NOT NULL, day INTEGER NOT NULL, claimed INTEGER NOT NULL, spent INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(user,day));
         CREATE TABLE IF NOT EXISTS card_art_drawings(card TEXT NOT NULL, slot TEXT NOT NULL, revision INTEGER NOT NULL DEFAULT 0, sha TEXT, user TEXT NOT NULL, day INTEGER NOT NULL, at INTEGER NOT NULL, PRIMARY KEY(card,slot,revision));",
    )?;
    let dated: i64 = c.query_row(
        "SELECT count(*) FROM pragma_table_info('card_art_drawings') WHERE name='revision'",
        [],
        |r| r.get(0),
    )?;
    if dated == 0 {
        c.execute_batch(
        "ALTER TABLE card_art_drawings RENAME TO card_art_drawings_old;
         CREATE TABLE card_art_drawings(card TEXT NOT NULL, slot TEXT NOT NULL, revision INTEGER NOT NULL DEFAULT 0, sha TEXT, user TEXT NOT NULL, day INTEGER NOT NULL, at INTEGER NOT NULL, PRIMARY KEY(card,slot,revision));
         INSERT INTO card_art_drawings(card,slot,sha,user,day,at) SELECT card,slot,sha,user,day,at FROM card_art_drawings_old;
         DROP TABLE card_art_drawings_old;",
        )?;
    }
    super::grave_ritual::migrate_store(c)
}

pub(super) fn setting(name: &str) -> String {
    std::env::var(name).unwrap_or_default().trim().to_string()
}

pub(super) fn seed() -> i64 {
    setting("COSYWORLD_ART_POOL_POINTS").parse().unwrap_or(0)
}

fn write(c: &Connection) -> Result<Transaction<'_>> {
    Transaction::new_unchecked(c, TransactionBehavior::Immediate).map_err(sql_error)
}

fn open_day(c: &Connection, seed: i64, now: i64) -> Result<(i64, i64)> {
    if seed <= 0 {
        return Err(OFF.into());
    }
    let day = now / DAY_MS;
    let known = c
        .query_row("SELECT share FROM card_art_pool WHERE day=?", [day], |r| {
            r.get(0)
        })
        .optional()
        .map_err(sql_error)?;
    if let Some(share) = known {
        return Ok((day, share));
    }
    let banked: i64 = c
        .query_row(
            "SELECT p.banked + (SELECT coalesce(sum(claimed-spent),0) FROM card_art_claims WHERE day=p.day)
             FROM card_art_pool p ORDER BY p.day DESC LIMIT 1",
            [],
            |r| r.get(0),
        )
        .optional()
        .map_err(sql_error)?
        .unwrap_or(seed);
    let seen: i64 = c
        .query_row(
            "SELECT count(*) FROM (SELECT user FROM card_members WHERE seen>=?1 UNION SELECT user FROM card_art_claims WHERE day>=?2)",
            params![now - 7 * DAY_MS, day - 7],
            |r| r.get(0),
        )
        .map_err(sql_error)?;
    let share = (banked / seen.max(1)).min(SHARE_CAP);
    c.execute(
        "INSERT INTO card_art_pool(day,banked,share) VALUES(?,?,?)",
        params![day, banked, share],
    )
    .map_err(sql_error)?;
    Ok((day, share))
}

fn points(c: &Connection, user: &str, seed: i64, now: i64, claim: bool) -> Result<Value> {
    let tx = write(c)?;
    let (day, share) = open_day(&tx, seed, now)?;
    if claim {
        let given = tx
            .execute(
                "INSERT OR IGNORE INTO card_art_claims(user,day,claimed)
                 SELECT ?1,day,min(share,banked) FROM card_art_pool WHERE day=?2 AND min(share,banked)>0",
                params![user, day],
            )
            .map_err(sql_error)?;
        if given == 0 {
            return Err("There are no points to claim right now.".into());
        }
        tx.execute(
            "UPDATE card_art_pool SET banked=banked-(SELECT claimed FROM card_art_claims WHERE user=?1 AND day=?2) WHERE day=?2",
            params![user, day],
        )
        .map_err(sql_error)?;
    }
    let balance: Option<i64> = tx
        .query_row(
            "SELECT claimed-spent FROM card_art_claims WHERE user=? AND day=?",
            params![user, day],
            |r| r.get(0),
        )
        .optional()
        .map_err(sql_error)?;
    tx.commit().map_err(sql_error)?;
    Ok(
        json!({"day":day,"share":share,"claimed":balance.is_some(),"balance":balance.unwrap_or(0),"price":PRICE}),
    )
}

pub(super) fn begin(
    c: &Connection,
    user: &str,
    card: &str,
    slot: &str,
    revision: i64,
    seed: i64,
    now: i64,
) -> Result<i64> {
    lease(c, (user, None), (card, slot, revision), seed, now)
}

pub(super) fn begin_own(
    c: &Connection,
    limit: i64,
    card: (&str, &str, i64),
    seed: i64,
    now: i64,
) -> Result<i64> {
    lease(c, (FOREST, Some(limit)), card, seed, now)
}

fn lease(
    c: &Connection,
    (user, limit): (&str, Option<i64>),
    (card, slot, revision): (&str, &str, i64),
    seed: i64,
    now: i64,
) -> Result<i64> {
    let tx = write(c)?;
    let (day, _) = open_day(&tx, seed, now)?;
    let stale: Vec<(String, i64)> = tx
        .prepare("DELETE FROM card_art_drawings WHERE sha IS NULL AND at<? RETURNING user,day")
        .and_then(|mut q| {
            q.query_map([now - LEASE_MS], |r| Ok((r.get(0)?, r.get(1)?)))?
                .collect()
        })
        .map_err(sql_error)?;
    for (owner, spent_on) in stale {
        refund(&tx, &owner, spent_on)?;
    }
    let leased = tx
        .execute(
            "INSERT OR IGNORE INTO card_art_drawings(card,slot,revision,user,day,at) VALUES(?,?,?,?,?,?)",
            params![card, slot, revision, user, day, now],
        )
        .map_err(sql_error)?;
    if leased == 0 {
        return Err("That drawing is already made or being made.".into());
    }
    let paid = if let Some(limit) = limit {
        let made: i64 = tx
            .query_row(
                "SELECT count(*) FROM card_art_drawings WHERE user=? AND day=?",
                params![user, day],
                |r| r.get(0),
            )
            .map_err(sql_error)?;
        if made > limit {
            return Err("The forest has drawn enough today.".into());
        }
        tx.execute(
            "UPDATE card_art_pool SET banked=banked-?1 WHERE day=?2 AND banked>=?1",
            params![PRICE, day],
        )
    } else {
        tx.execute(
            "UPDATE card_art_claims SET spent=spent+?1 WHERE user=?2 AND day=?3 AND claimed-spent>=?1",
            params![PRICE, user, day],
        )
    }
    .map_err(sql_error)?;
    if paid == 0 {
        return Err(format!("A drawing costs {PRICE} points."));
    }
    tx.commit().map_err(sql_error)?;
    Ok(day)
}

pub(super) fn refund(c: &Connection, user: &str, day: i64) -> Result<()> {
    if user.starts_with("dynamic-art:") {
        return Ok(());
    }
    if user == FOREST {
        c.execute(
            "UPDATE card_art_pool SET banked=banked+? WHERE day=(SELECT max(day) FROM card_art_pool)",
            [PRICE],
        )
        .map_err(sql_error)?;
        return Ok(());
    }
    c.execute(
        "UPDATE card_art_claims SET spent=spent-?1 WHERE user=?2 AND day=?3 AND spent>=?1",
        params![PRICE, user, day],
    )
    .map_err(sql_error)?;
    c.execute(
        "UPDATE card_art_pool SET banked=banked+?1 WHERE day>?2 AND day=(SELECT max(day) FROM card_art_pool)",
        params![PRICE, day],
    )
    .map_err(sql_error)?;
    Ok(())
}

pub(super) fn finish(
    c: &Connection,
    user: &str,
    card: &str,
    slot: &str,
    revision: i64,
    day: i64,
    sha: Option<&str>,
) {
    let key = params![card, slot, revision];
    let Some(sha) = sha else {
        let gone = c.execute(
            "DELETE FROM card_art_drawings WHERE card=? AND slot=? AND revision=? AND sha IS NULL AND user=?",
            params![card, slot, revision, user],
        );
        if gone.is_ok_and(|rows| rows > 0) {
            let _ = refund(c, user, day);
        }
        return;
    };
    let kept = c.execute(
        "UPDATE card_art_drawings SET sha=?4 WHERE card=?1 AND slot=?2 AND revision=?3 AND sha IS NULL AND user=?5",
        params![card, slot, revision, sha, user],
    );
    if kept.is_ok_and(|rows| rows > 0) {
        let _ = c.execute(
            "DELETE FROM card_art_drawings WHERE card=? AND slot=? AND revision<?",
            key,
        );
    }
}

pub(super) type Drawn = (String, String, String, i64);

pub(super) fn drawn(c: &Connection) -> Result<Vec<Drawn>> {
    c.prepare(
        "SELECT card,slot,sha,max(revision) FROM card_art_drawings WHERE sha IS NOT NULL GROUP BY card,slot ORDER BY card,slot",
    )
    .and_then(|mut q| {
        q.query_map([], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?)))?
            .collect()
    })
    .map_err(sql_error)
}

pub(super) async fn index(State(state): State<AppState>) -> Response {
    super::reply((|| {
        let c = super::db(&state)?;
        let made = drawn(&c)?;
        let offerings = super::grave_ritual::canonical(&c)?;
        let list: Vec<Value> = made
            .iter()
            .map(|(card, slot, sha, revision)| {
                let stale = *revision < super::art_draw::current_revision(card);
                json!({"card":card,"slot":slot,"sha":sha,"revision":revision,"stale":stale})
            })
            .collect();
        Ok(
            json!({"on": seed() > 0, "price": PRICE, "drawings": list, "polynicesOfferings":offerings}),
        )
    })())
}

pub(super) async fn account(
    State(state): State<AppState>,
    headers: HeaderMap,
    method: axum::http::Method,
) -> Response {
    let claim = method == axum::http::Method::POST;
    super::reply((|| {
        let user = super::user(&state, &headers, claim)?;
        points(&super::db(&state)?, &user, seed(), super::now(), claim)
    })())
}

pub(super) async fn image(
    State(state): State<AppState>,
    RoutePath(sha): RoutePath<String>,
) -> Response {
    let hex = sha.len() == 64
        && sha
            .bytes()
            .all(|b| b.is_ascii_digit() || (b'a'..=b'f').contains(&b));
    match hex.then(|| {
        fs::read(
            state
                .generated_asset_dir
                .join("card-art")
                .join(format!("{sha}.png")),
        )
    }) {
        Some(Ok(bytes)) => (
            [
                (header::CONTENT_TYPE, "image/png"),
                (header::CACHE_CONTROL, "public, max-age=31536000, immutable"),
            ],
            bytes,
        )
            .into_response(),
        _ => StatusCode::NOT_FOUND.into_response(),
    }
}

#[cfg(test)]
#[path = "art_tests.rs"]
mod tests;
