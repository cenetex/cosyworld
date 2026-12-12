//! Multiplayer extends the existing authored card world and save format.
use super::bindings;
use super::full_floor as floor;
use super::unlocks;
use super::{
    admit, capacity, db, full_store as store,
    full_world::{actor_id, actor_index, World},
    gateway_user, now, reply,
    store::{sql_error, Result},
    user, valid_id,
};
use crate::routes::card_game::narrative::{imported, voice_scenes};
use crate::AppState;
use axum::{
    extract::{DefaultBodyLimit, Path, State},
    http::HeaderMap,
    response::Response,
    routing::{get, post},
    Json, Router,
};
use rusqlite::{params, OptionalExtension, TransactionBehavior};
use serde::Deserialize;
use serde_json::{json, Value};
use std::{
    collections::HashMap,
    sync::{Arc, Mutex, MutexGuard, OnceLock, PoisonError},
    time::{Duration, Instant},
};
#[path = "full_continue.rs"]
mod continuation;
#[path = "full_dedupe.rs"]
mod dedupe;
#[path = "full_elysium.rs"]
mod elysium;
#[path = "full_elysium_models.rs"]
pub(super) mod elysium_models;
#[path = "full_guild.rs"]
pub(super) mod guild;
#[path = "full_opening.rs"]
mod opening;
#[path = "full_reflect.rs"]
pub(super) mod reflect;
#[path = "full_retire.rs"]
pub(super) mod retire;
use retire::leave_elsewhere;
#[cfg(test)]
#[path = "revision_tests.rs"]
mod revision_tests;

pub(super) fn router() -> Router<AppState> {
    Router::new()
        .route(
            "/card-game/shared/worlds",
            get(list)
                .post(create)
                .layer(DefaultBodyLimit::max(2 * 1024 * 1024)),
        )
        .route("/card-game/shared/worlds/{id}", get(view))
        .route(elysium::ROUTE, get(elysium::portrait))
        .route(
            super::art::POINTS_ROUTE,
            get(super::art::account).post(super::art::account),
        )
        .route(
            super::art::INDEX_ROUTE,
            get(super::art::index)
                .post(super::art_draw::draw)
                .layer(DefaultBodyLimit::max(4096)),
        )
        .route(super::art::IMAGE_ROUTE, get(super::art::image))
        .route(elysium_models::NAME_ROUTE, get(elysium_models::identity))
        .route(elysium_models::FACE_ROUTE, get(elysium_models::face))
        .route(
            elysium_models::PORTRAIT_ROUTE,
            get(elysium_models::portrait),
        )
        .route(
            elysium_models::PERSONAL_PORTRAIT_ROUTE,
            post(elysium_models::personal_portrait).layer(DefaultBodyLimit::max(256)),
        )
        .route(
            "/card-game/shared/worlds/{id}/command",
            post(command).layer(DefaultBodyLimit::max(8192)),
        )
        .route(
            "/discord/world",
            post(guild::route).layer(DefaultBodyLimit::max(1024)),
        )
        .route("/discord/scenes", get(guild::scenes_route))
}
#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Create {
    #[serde(default)]
    save: Option<String>,
    // The envelopes of the save's server-written words (signed-words.mjs).
    #[serde(default)]
    signed: Vec<crate::routes::signed_envelope::Envelope>,
    // The avatar the host shares as. `move` is accepted from older clients;
    // every claim now leaves the avatar's other worlds (#1846).
    #[serde(default)]
    avatar: Option<String>,
    #[serde(default, rename = "move")]
    #[allow(dead_code)]
    moving: bool,
}
async fn blocking(f: impl FnOnce() -> Result<Value> + Send + 'static) -> Result<Value> {
    tokio::task::spawn_blocking(f)
        .await
        .map_err(|_| "The shared world is taking a moment.".to_string())?
}
// SQLite has one write lock per database file. Shared-world writes take
// turns here first, so they wait in line in this process instead of racing
// each other on the five-second busy timeout ("database is locked", #1364).
fn writer(state: &AppState) -> Arc<Mutex<()>> {
    let path = state
        .event_store_path
        .as_deref()
        .map(std::path::PathBuf::as_path);
    crate::canonical_journal::sqlite_write_gate(path.unwrap_or_else(|| std::path::Path::new("")))
}
pub(super) fn turn(gate: &Mutex<()>) -> MutexGuard<'_, ()> {
    gate.lock().unwrap_or_else(PoisonError::into_inner)
}
// Run one write in the world's turn. Tests that stand in for the clock or an
// operator write through this, like every shared-world writer.
#[cfg(test)]
pub(super) fn in_write_turn<T>(state: &AppState, f: impl FnOnce() -> T) -> T {
    let gate = writer(state);
    let _turn = turn(&gate);
    f()
}
async fn list(State(state): State<AppState>, h: HeaderMap) -> Response {
    reply(
        blocking(move || {
            let u = gateway_user(&state, &h, false)?;
            let mut c = db(&state)?;
            // Worlds on rules older than the floor retire first, keeping the
            // passkey's avatar levels (full_floor.rs).
            store::schema(&c)?;
            if floor::pending(&c, &u)? {
                if let Err(error) = tidy(&state, &mut c, |tx| floor::sweep(tx, &u, now())) {
                    tracing::warn!(%error, "old worlds kept for now");
                }
            }
            if dedupe::pending(&c, &u)? {
                if let Err(error) = tidy(&state, &mut c, |tx| dedupe::run(tx, &u, now())) {
                    tracing::warn!(%error, "duplicate avatar seats kept for now");
                }
            }
            if !retire::pending(&c, &u)?.is_empty() {
                if let Err(error) = tidy(&state, &mut c, |tx| retire::sweep(tx, &u, now())) {
                    tracing::warn!(%error, "empty worlds kept for now");
                }
            }
            let mut value = super::store::list(&c, &u)?;
            // The avatars this passkey has found (#1936).
            value["unlocked"] = unlocks::ids(&c, &u)?;
            value["earned"] = super::fates::earned(&c, &u)?;
            let time = now();
            for row in value["worlds"]
                .as_array_mut()
                .ok_or("The world list needs a moment.")?
            {
                let id = row["id"].as_str().unwrap_or_default().to_string();
                row["seed"] = json!(store::name_seed(&c, &id)?);
                super::world_list::decorate(&c, row, time)?;
                for key in ["actor", "bound"] {
                    if let Some(a) = row[key].as_u64().filter(|a| *a < 8) {
                        row[key] = json!(actor_id(a as usize));
                    }
                }
            }
            Ok(value)
        })
        .await,
    )
}
// The passkey's next list empties legacy duplicate seats (full_dedupe.rs)
// and retires its empty worlds (full_retire.rs), each in one transaction.
fn tidy(
    state: &AppState,
    c: &mut rusqlite::Connection,
    f: impl FnOnce(&rusqlite::Connection) -> Result<usize>,
) -> Result<()> {
    store::schema(c)?;
    let gate = writer(state);
    let _turn = turn(&gate);
    let tx = c
        .transaction_with_behavior(TransactionBehavior::Immediate)
        .map_err(sql_error)?;
    f(&tx)?;
    tx.commit().map_err(sql_error)
}
async fn create(State(state): State<AppState>, h: HeaderMap, Json(body): Json<Create>) -> Response {
    let result = blocking(move || {
        let revision = super::revision(&state, &h, true)?;
        let u = revision.user.clone();
        admit(&u)?;
        let mut c = db(&state)?;
        store::schema(&c)?;
        // An imported save keeps only text the server can vouch for (#2067),
        // checked before the world's writer is held.
        let save = body
            .save
            .as_deref()
            .map(|save| {
                imported::trusted_save(save, &body.signed, vocabulary(), |s| {
                    World::hiding(Some(s), None, &Value::Null)
                        .ok()
                        .map(|w| w.game)
                })
            })
            .transpose()?;
        let gate = writer(&state);
        let _turn = turn(&gate);
        let tx = c
            .transaction_with_behavior(TransactionBehavior::Immediate)
            .map_err(sql_error)?;
        revision.check(&tx).map_err(|error| error.to_string())?;
        let a = actor_index(body.avatar.as_deref().unwrap_or("vale"))?;
        let id = found(&tx, &u, a, save.as_deref(), now())?;
        tx.commit().map_err(sql_error)?;
        Ok(json!({"id":id}))
    })
    .await;
    reply(result)
}
/// The words the current rules and packs use, for imported saves.
pub(super) fn vocabulary() -> &'static imported::Vocabulary {
    static WORDS: OnceLock<imported::Vocabulary> = OnceLock::new();
    WORDS.get_or_init(|| {
        imported::Vocabulary::new(
            &[super::engine::current_source()],
            super::content::current_text(),
        )
    })
}
fn with_history(seed: u32, hide: &Value) -> Result<World> {
    let mut request = json!({"op":"create","save":null,"seed":seed,"history":true});
    for (key, value) in hide.as_object().into_iter().flatten() {
        if !value.is_null() {
            request[key] = value.clone();
        }
    }
    let result = super::engine::reduce(request)?;
    Ok(World {
        version: super::engine::version().into(),
        game: result["world"].clone(),
        claimed: [0; 8],
        present: [0; 8],
        pack: Some(super::content::current().into()),
    })
}
// A new world for one of the passkey's unlocked avatars. A fresh one hides
// one of its still-locked avatars (unlocks.rs).
pub(super) fn found(
    tx: &rusqlite::Connection,
    u: &str,
    a: usize,
    save: Option<&str>,
    time: i64,
) -> Result<String> {
    unlocks::require(tx, u, a)?;
    let id = crate::random_hex(24);
    let seed = super::full_world::run_seed(&id);
    leave_elsewhere(tx, &id, u, a, time)?;
    let mut hide = match save {
        None => unlocks::pick(tx, u, &id, a)?,
        Some(_) => Value::Null,
    };
    if save.is_none() && actor_id(a) != "vale" {
        hide["homecoming"] = json!(actor_id(a));
    }
    let mut w = match save {
        None => with_history(seed, &hide)?,
        Some(_) => World::hiding(save, Some(seed), &hide)?,
    };
    super::store::create(tx, &id, u, time)?;
    store::seed(tx, &id, &w, "share-existing-card-world", time)?;
    let claim = claim_command(tx, &w, u, a)?;
    store::commit(tx, &id, &mut w, claim, time)?;
    store::commit(
        tx,
        &id,
        &mut w,
        json!({"op":"enter","actor":actor_id(a)}),
        time,
    )?;
    tx.execute(
        "INSERT INTO card_members(world,actor,user,seen) VALUES(?,?,?,?)",
        params![id, a, u, time],
    )
    .map_err(sql_error)?;
    bindings::claim(tx, &id, u, a)?;
    opening::enqueue(tx, &id, u, &w, a, time)?;
    Ok(id)
}
async fn view(State(state): State<AppState>, Path(id): Path<String>, h: HeaderMap) -> Response {
    let worker = state.clone();
    let wid = id.clone();
    let result = blocking(move || {
        let state = worker;
        let id = wid;
        valid_id(&id)?;
        let u = user(&state, &h, false)?;
        admit(&u)?;
        logged(&id, || {
            view_as(
                &state,
                &id,
                &u,
                h.get(super::sync::HEADER).and_then(|v| v.to_str().ok()),
            )
        })
    })
    .await;
    if result.as_ref().is_ok_and(|v: &Value| {
        v["actor"].is_string() || v["state"]["actor"].is_string() || v["sync"]["kind"] == "events"
    }) {
        kick(state, id);
    }
    reply(result)
}
#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub(super) struct Command {
    pub op: String,
    #[serde(default)]
    pub avatar: Option<String>,
    #[serde(default)]
    pub action: Value,
    #[serde(default)]
    pub target: Option<String>,
    #[serde(default)]
    pub key: String,
    #[serde(default)]
    pub revealed: Option<Vec<String>>,
    // Accepted from older clients; a claim leaves other worlds (#1846).
    #[serde(default, rename = "move")]
    #[allow(dead_code)]
    pub moving: bool,
    #[serde(skip, default = "default_surface")]
    pub surface: String,
}

fn default_surface() -> String {
    "browser".to_string()
}

async fn command(
    State(state): State<AppState>,
    Path(id): Path<String>,
    h: HeaderMap,
    Json(body): Json<Command>,
) -> Response {
    let worker = state.clone();
    let wid = id.clone();
    let result = blocking(move || {
        let state = worker;
        let id = wid;
        valid_id(&id)?;
        let revision = super::revision(&state, &h, true)?;
        let u = revision.user.clone();
        admit(&u)?;
        logged(&id, || {
            command_with_revision(
                &state,
                &id,
                &revision,
                &body,
                h.get(super::sync::HEADER).and_then(|v| v.to_str().ok()),
            )
        })
    })
    .await;
    if result.is_ok() {
        kick(state, id);
    }
    reply(result)
}
// A refused world names itself and the rules' reason, which says where a
// save failed validation, so a 409 is diagnosable from the host log. Only the
// world ID and rule text are logged.
fn logged(id: &str, f: impl FnOnce() -> Result<Value>) -> Result<Value> {
    let result = f();
    if let Err(error) = &result {
        tracing::warn!(world = %id, %error, "shared world request refused");
    }
    result
}
pub(super) fn view_as(state: &AppState, id: &str, u: &str, cursor: Option<&str>) -> Result<Value> {
    let mut c = db(state)?;
    store::schema(&c)?;
    view_prepared(state, &mut c, id, u, cursor)
}

pub(super) fn view_prepared(
    state: &AppState,
    c: &mut rusqlite::Connection,
    id: &str,
    u: &str,
    cursor: Option<&str>,
) -> Result<Value> {
    if let Some(value) = store::view_readonly(c, id, u, cursor, now())? {
        return Ok(value);
    }
    let gate = writer(state);
    let _turn = turn(&gate);
    let tx = c
        .transaction_with_behavior(TransactionBehavior::Immediate)
        .map_err(sql_error)?;
    let time = now();
    retire::open(&tx, id)?;
    let mut w = store::world(&tx, id, time)?;
    store::expire(&tx, id, &mut w, time)?;
    guild::free_idle(&tx, id, &mut w, u, time)?;
    let value = store::snapshot_world(&tx, id, u, &w, time)?;
    let value = super::sync::response(&tx, id, u, value, cursor)?;
    tx.commit().map_err(sql_error)?;
    Ok(value)
}
#[cfg(test)]
pub(super) fn command_as(
    state: &AppState,
    id: &str,
    u: &str,
    body: &Command,
    cursor: Option<&str>,
) -> Result<Value> {
    let c = db(state)?;
    let revision = crate::account_revision::Revision {
        user: u.into(),
        epoch: crate::account_revision::current(&c, u).map_err(sql_error)?,
    };
    command_with_revision(state, id, &revision, body, cursor)
}
fn command_with_revision(
    state: &AppState,
    id: &str,
    revision: &crate::account_revision::Revision,
    body: &Command,
    cursor: Option<&str>,
) -> Result<Value> {
    let u = &revision.user;
    let mut c = db(state)?;
    store::schema(&c)?;
    let gate = writer(state);
    let _turn = turn(&gate);
    let tx = c
        .transaction_with_behavior(TransactionBehavior::Immediate)
        .map_err(sql_error)?;
    revision.check(&tx).map_err(|error| error.to_string())?;
    let value = run(&tx, id, u, body, now())?;
    let value = super::sync::response(&tx, id, u, value, cursor)?;
    tx.commit().map_err(sql_error)?;
    Ok(value)
}

fn leave(
    c: &rusqlite::Connection,
    id: &str,
    w: &mut World,
    a: usize,
    op: &str,
    time: i64,
) -> Result<()> {
    let busy: i32 = c
        .query_row(
            "SELECT count(*) FROM card_full_plays WHERE world=? AND actor=? AND status='working'",
            params![id, a],
            |r| r.get(0),
        )
        .map_err(sql_error)?;
    if busy > 0 {
        return Err("Your current play is finishing. Try again in a moment.".into());
    }
    c.execute("UPDATE card_full_plays SET status='cancelled',narrative=CASE WHEN json_extract(narrative,'$.opening')=1 THEN narrative ELSE '{}' END WHERE world=? AND actor=? AND status IN ('waiting','retry')",params![id,a]).map_err(sql_error)?;
    store::commit(c, id, w, json!({"op":op,"actor":actor_id(a)}), time)?;
    if op == "release" {
        c.execute(
            "DELETE FROM card_members WHERE world=? AND actor=?",
            params![id, a],
        )
        .map_err(sql_error)?;
    } else {
        let seen = if guild::owned(c, id)? {
            time - 60_001
        } else {
            0
        };
        c.execute(
            "UPDATE card_members SET seen=? WHERE world=? AND actor=?",
            params![seen, id, a],
        )
        .map_err(sql_error)?;
    }
    Ok(())
}
// The world's owner frees an avatar, or its holder releases it: it starts
// over as a fresh starter, what it held stays where it stood, and its place
// is free for anyone (#1825).
fn reset(
    c: &rusqlite::Connection,
    id: &str,
    u: &str,
    w: &mut World,
    b: &Command,
    time: i64,
) -> Result<Value> {
    let mine = bindings::mine(c, id, u)?;
    let a = match b.avatar.as_deref() {
        Some(avatar) => actor_index(avatar)?,
        None => mine.ok_or("Choose an avatar.")?,
    };
    if mine != Some(a) && !bindings::owner(c, id, u)? {
        return Err("Only this world's owner can free an avatar.".into());
    }
    vacate(c, id, w, a, time)?;
    if retire::if_empty(c, id, u, time)? {
        *w = store::world(c, id, time)?;
    }
    store::snapshot_world(c, id, u, w, time)
}
// A seat empties: it starts over for whoever takes that avatar here next,
// what the avatar held stays where it stood, and its level is recorded.
fn vacate(c: &rusqlite::Connection, id: &str, w: &mut World, a: usize, time: i64) -> Result<()> {
    let busy: i32 = c
        .query_row(
            "SELECT count(*) FROM card_full_plays WHERE world=? AND actor=? AND status IN ('working','playing')",
            params![id, a],
            |r| r.get(0),
        )
        .map_err(sql_error)?;
    if busy > 0 {
        return Err("That avatar's play is finishing. Try again in a moment.".into());
    }
    c.execute("UPDATE card_full_plays SET status='cancelled',narrative=CASE WHEN json_extract(narrative,'$.opening')=1 THEN narrative ELSE '{}' END WHERE world=? AND actor=? AND status IN ('waiting','retry')",params![id,a]).map_err(sql_error)?;
    let holder = bindings::holder(c, id, a)?;
    let progress = bindings::progress_of(&w.game, actor_id(a));
    store::commit(c, id, w, json!({"op":"reset","actor":actor_id(a)}), time)?;
    if let Some(holder) = holder {
        bindings::save_progress(c, &holder, a, &progress)?;
    }
    bindings::free(c, id, a)
}
// Any found avatar may come to a world this passkey has played (owner,
// 2026-11-03). The avatar it had there stays as a resident: a journaled
// release, no reset, so it keeps its state and level there, and its binding
// goes. Refused before anything is journaled.
fn hand_over(
    c: &rusqlite::Connection,
    id: &str,
    u: &str,
    w: &mut World,
    old: usize,
    a: usize,
    time: i64,
) -> Result<()> {
    if w.claimed[a] == 1 || bindings::holder(c, id, a)?.is_some() {
        return Err("That avatar belongs to someone else in this world.".into());
    }
    if w.claimed[old] == 1 {
        leave(c, id, w, old, "release", time)?;
    }
    let progress = bindings::progress_of(&w.game, actor_id(old));
    bindings::save_progress(c, u, old, &progress)?;
    bindings::free(c, id, old)
}
// The claim command, with the passkey's cosmetic upgrades (#2713).
pub(super) fn claim_command(
    c: &rusqlite::Connection,
    w: &World,
    u: &str,
    a: usize,
) -> Result<Value> {
    let mut command = json!({"op":"claim","actor":actor_id(a)});
    let mut upgrades: Vec<String> = bindings::upgrades(c, u, a)?
        .into_iter()
        .filter(|u| !u.starts_with("arcanum-"))
        .collect();
    upgrades.extend(bindings::deck(c, u)?);
    upgrades.sort();
    upgrades.dedup();
    if !upgrades.is_empty() {
        command["progress"] = json!({ "upgrades": upgrades });
    }
    if super::fates::carries_doom(&w.version) {
        if let Some(doom) = super::fates::doom(c, u, a)? {
            command["progress"]["doom"] = json!(doom);
        }
    }
    Ok(command)
}
pub(super) fn run(
    c: &rusqlite::Connection,
    id: &str,
    u: &str,
    b: &Command,
    time: i64,
) -> Result<Value> {
    retire::open(c, id)?;
    let mut w = store::world(c, id, time)?;
    store::expire(c, id, &mut w, time)?;
    guild::free_idle(c, id, &mut w, u, time)?;
    let member = super::store::member(c, id, u)?;
    if b.op == "reset" {
        return reset(c, id, u, &mut w, b, time);
    }
    if b.op == "claim" {
        let a = actor_index(b.avatar.as_deref().ok_or("Choose an avatar.")?)?;
        if unlocks::gift(c, id, &w, u)? == Some(a) {
            unlocks::grant(c, u, a, id)?;
        }
        unlocks::require(c, u, a)?;
        let seated = member.and_then(|m| usize::try_from(m).ok());
        match seated.or(bindings::mine(c, id, u)?) {
            Some(old) if old != a => hand_over(c, id, u, &mut w, old, a, time)?,
            Some(_) if seated.is_some() => {
                return Err("You already have an avatar in this world.".into())
            }
            _ => {}
        }
        bindings::claim(c, id, u, a)?;
        leave_elsewhere(c, id, u, a, time)?;
        let claim = claim_command(c, &w, u, a)?;
        store::commit(c, id, &mut w, claim, time)?;
        c.execute(
            "INSERT INTO card_members(world,actor,user,seen) VALUES(?,?,?,?)",
            params![id, a, u, time],
        )
        .map_err(sql_error)?;
        let enter = json!({"op":"enter","actor":actor_id(a)});
        if w.apply(&enter).is_ok() {
            store::record(c, id, &w, &enter, time)?;
        }
    } else {
        let a = member
            .and_then(|a| usize::try_from(a).ok())
            .filter(|a| *a < 8)
            .ok_or("Choose an avatar to enter this world.")?;
        match b.op.as_str() {
            "heartbeat" | "enter" => {
                c.execute(
                    "UPDATE card_members SET seen=? WHERE world=? AND actor=?",
                    params![time, id, a],
                )
                .map_err(sql_error)?;
                if w.present[a] == 0 {
                    let cmd = json!({"op":"enter","actor":actor_id(a)});
                    if w.apply(&cmd).is_ok() {
                        store::record(c, id, &w, &cmd, time)?;
                    }
                }
                if b.op == "enter" {
                    opening::resume(c, id, &w, a)?;
                }
            }
            "leave" => leave(c, id, &mut w, a, &b.op, time)?,
            "release" => {
                leave(c, id, &mut w, a, &b.op, time)?;
                if guild::owned(c, id)? {
                    guild::unbind(c, id, &w, a)?;
                }
                if retire::if_empty(c, id, u, time)? {
                    w = store::world(c, id, time)?;
                }
            }
            "hold" => {
                // A card choice is journaled immediately, without a speech
                // job or an NPC turn. The reducer checks its saved revision.
                store::commit(
                    c,
                    id,
                    &mut w,
                    json!({"op":"hold","actor":actor_id(a),"choice":b.action}),
                    time,
                )?;
            }
            "play" => {
                if b.key.len() < 16
                    || b.key.len() > 80
                    || b.key.starts_with("opening-")
                    || !b
                        .key
                        .bytes()
                        .all(|b| b.is_ascii_alphanumeric() || b == b'-')
                {
                    return Err("Use a fresh play request.".into());
                }
                if b.action
                    .get("actor")
                    .is_some_and(|v| v.as_str() != Some(actor_id(a)))
                    || b.action.get("actorId").is_some()
                    || b.action.get("world").is_some()
                    || b.action.get("outcome").is_some()
                {
                    return Err("Play a card for your claimed avatar.".into());
                }
                store::enqueue(
                    c,
                    id,
                    u,
                    &w,
                    a,
                    store::PlayRequest {
                        action: b.action.clone(),
                        key: &b.key,
                        revealed: b.revealed.as_deref(),
                        surface: &b.surface,
                    },
                    time,
                )?;
                c.execute(
                    "UPDATE card_members SET seen=? WHERE world=? AND actor=?",
                    params![time, id, a],
                )
                .map_err(sql_error)?;
            }
            "cancel" => {
                c.execute("UPDATE card_full_plays SET status='cancelled',narrative=CASE WHEN json_extract(narrative,'$.opening')=1 THEN narrative ELSE '{}' END WHERE world=? AND user=? AND id=? AND status IN ('waiting','retry')",params![id,u,b.key]).map_err(sql_error)?;
            }
            "nudge" => {
                let t = actor_index(b.target.as_deref().ok_or("Choose someone here.")?)?;
                if a == t || w.present[a] == 0 || w.present[t] == 0 || w.room(a)? != w.room(t)? {
                    return Err("Choose someone in this room.".into());
                }
                let last: Option<i64> = c
                    .query_row(
                        "SELECT at FROM card_nudges WHERE world=? AND target=?",
                        params![id, t],
                        |r| r.get(0),
                    )
                    .optional()
                    .map_err(sql_error)?;
                if last.is_some_and(|last| time - last < 30_000) {
                    return Err("Give them a moment to answer your nudge.".into());
                }
                c.execute("INSERT INTO card_nudges(world,target,sender,at) VALUES(?,?,?,?) ON CONFLICT(world,target) DO UPDATE SET sender=excluded.sender,at=excluded.at",params![id,t,a,time]).map_err(sql_error)?;
            }
            _ => return Err("Choose an available action.".into()),
        }
    }
    store::snapshot_world(c, id, u, &w, time)
}
#[derive(Clone)]
pub(super) struct Work {
    pub id: String,
    pub room: String,
    pub actor: usize,
    pub context: Value,
    portrait_eligible: bool,
    attempt: i32,
    revision: crate::account_revision::Revision,
}
pub(super) fn take_work(state: &AppState, id: &str) -> Result<Option<Work>> {
    let mut c = db(state)?;
    store::schema(&c)?;
    let gate = writer(state);
    let Some((mut work, retry, prior, scene_req)) = claim_work(state, &mut c, &gate, id)? else {
        return Ok(None);
    };
    if let Some(req) = scene_req {
        match super::narrator::context(&req) {
            Ok(narrated) if retry => work.context = continuation::merge(&prior, narrated),
            Ok(narrated) => work.context["context"] = narrated,
            Err(error) if retry => {
                let _turn = turn(&gate);
                let _ = c.execute("UPDATE card_full_plays SET status='retry',until_at=0 WHERE id=? AND status='working' AND retries=?", params![work.id, work.attempt]);
                return Err(error);
            }
            Err(error) => {
                tracing::error!(error = %error, "the narrator could not describe a committed play")
            }
        }
    }
    let _turn = turn(&gate);
    let tx = c
        .transaction_with_behavior(TransactionBehavior::Immediate)
        .map_err(sql_error)?;
    if !tx.query_row("SELECT EXISTS(SELECT 1 FROM card_full_plays WHERE id=? AND status='working' AND retries=?)", params![work.id, work.attempt], |r| r.get::<_, bool>(0)).map_err(sql_error)? {
        tx.commit().map_err(sql_error)?;
        return Ok(None);
    }
    // Restored scenes also use the reveal journal after their recent lines age out.
    elysium_models::mark_known_introduction(&tx, id, &mut work.context, actor_id(work.actor))?;
    let saved = work.context.to_string();
    tx.execute("UPDATE card_full_plays SET result=?,narrative=? WHERE id=? AND status='working' AND retries=?", params![saved, saved, work.id, work.attempt]).map_err(sql_error)?;
    tx.commit().map_err(sql_error)?;
    Ok(Some(work))
}
type Claimed = (Work, bool, Value, Option<Value>);
fn claim_work(
    state: &AppState,
    c: &mut rusqlite::Connection,
    gate: &Mutex<()>,
    id: &str,
) -> Result<Option<Claimed>> {
    let _turn = turn(gate);
    let tx = c
        .transaction_with_behavior(TransactionBehavior::Immediate)
        .map_err(sql_error)?;
    let time = now();
    let mut w = store::world(&tx, id, time)?;
    store::expire(&tx, id, &mut w, time)?;
    let opening: bool = tx.query_row("SELECT EXISTS(SELECT 1 FROM card_full_plays WHERE world=? AND status='working' AND json_extract(command,'$.op')='opening')",[id],|r|r.get(0)).map_err(sql_error)?;
    if opening {
        tx.commit().map_err(sql_error)?;
        return Ok(None);
    }
    let rows = {
        let mut q=tx.prepare("SELECT id,actor,room,command,user,status,narrative,retries FROM card_full_plays WHERE world=? AND status IN ('waiting','retry') ORDER BY created,CASE WHEN json_extract(narrative,'$.opening')=1 THEN 0 ELSE 1 END,id LIMIT 32").map_err(sql_error)?;
        let rows = q
            .query_map([id], |r| {
                Ok((
                    r.get::<_, String>(0)?,
                    r.get::<_, usize>(1)?,
                    r.get::<_, String>(2)?,
                    r.get::<_, String>(3)?,
                    r.get::<_, String>(4)?,
                    r.get::<_, String>(5)?,
                    r.get::<_, String>(6)?,
                    r.get::<_, i32>(7)?,
                ))
            })
            .map_err(sql_error)?
            .collect::<std::result::Result<Vec<_>, _>>()
            .map_err(sql_error)?;
        rows
    };
    for (key, a, room, text, u, status, narrative, attempt) in rows {
        let retry = status == "retry";
        let prior: Value = serde_json::from_str(&narrative).map_err(sql_error)?;
        let mut action: Value = serde_json::from_str(&text).map_err(sql_error)?;
        let revealed = store::take_revealed(&mut action);
        let valid = if a >= 8
            || super::store::member(&tx, id, &u)? != Some(a as i32)
            || w.room(a)? != room
        {
            Err("The scene changed before this play. Choose again.".into())
        } else if retry {
            if w.present[a] != 1 || prior["turn"] != w.game["turn"] || !prior["context"].is_object()
            {
                Err("The scene has moved on. Play a card for a fresh exchange.".into())
            } else {
                Ok((
                    prior.clone(),
                    Some(continuation::request(&tx, &w, &key, a)?),
                ))
            }
        } else {
            elysium_models::attach_ready_portraits(
                &tx,
                id,
                &w,
                &state.generated_asset_dir,
                &mut action,
            )
            .and_then(|()| store::commit_play(&tx, id, &mut w, action, revealed, time))
        };
        let (result, scene_req) = match valid {
            Ok(v) => v,
            Err(e) if is_infrastructure_error(&e) => return Err(e),
            Err(e) => {
                tx.execute(
                    "UPDATE card_full_plays SET status='failed',result=?,narrative='{}' WHERE id=?",
                    params![json!({"error":e}).to_string(), key],
                )
                .map_err(sql_error)?;
                continue;
            }
        };
        let destination = w.room(a)?.to_string();
        let mut context = if retry {
            prior.clone()
        } else {
            json!({"play":key,"actor":actor_id(a),"room":destination,"turn":w.game["turn"],"context":Value::Null,"profiles":result["profiles"],"events":result["events"],"lines":[],"starts_at":time,"until_at":time,"error":null})
        };
        if !retry {
            elysium_models::record(&tx, id, &mut context, actor_id(a), time)?;
        }
        let saved = context.to_string();
        tx.execute(
            "UPDATE card_full_plays SET status='working',room=?,until_at=?,result=?,narrative=? WHERE id=?",
            params![destination, time + 60_000, saved, saved, key],
        )
        .map_err(sql_error)?;
        let revision = crate::account_revision::Revision {
            user: u.clone(),
            epoch: crate::account_revision::current(&tx, &u).map_err(sql_error)?,
        };
        let portrait_eligible =
            elysium::eligible(&w.game) && elysium::returned(&tx, id).unwrap_or(false);
        tx.commit().map_err(sql_error)?;
        let work = Work {
            id: key,
            room: destination,
            actor: a,
            context,
            portrait_eligible,
            attempt,
            revision,
        };
        return Ok(Some((work, retry, prior, scene_req)));
    }
    tx.commit().map_err(sql_error)?;
    Ok(None)
}
type WorkerKey = (Option<Arc<std::path::PathBuf>>, String);
fn workers() -> &'static Mutex<HashMap<WorkerKey, bool>> {
    static WORKERS: OnceLock<Mutex<HashMap<WorkerKey, bool>>> = OnceLock::new();
    WORKERS.get_or_init(|| Mutex::new(HashMap::new()))
}
struct WorkerGuard {
    key: WorkerKey,
    active: bool,
}
impl Drop for WorkerGuard {
    fn drop(&mut self) {
        if self.active {
            if let Ok(mut map) = workers().lock() {
                map.remove(&self.key);
            }
        }
    }
}
enum TakeOutcome {
    Work(Work),
    Wait(Duration),
    Idle,
}
#[cfg_attr(test, derive(Debug, PartialEq))]
pub(super) enum VoiceStep {
    Done,
    Wait(Duration),
    Retry,
    Idle,
}
fn next_wakeup_delay(state: &AppState, id: &str) -> Result<Option<Duration>> {
    let c = db(state)?;
    store::schema(&c)?;
    let until: Option<i64> = c
        .query_row(
            "SELECT min(until_at) FROM card_full_plays WHERE world=? AND status IN ('working','playing') AND EXISTS (SELECT 1 FROM card_full_plays WHERE world=? AND status IN ('waiting','retry'))",
            params![id, id],
            |r| r.get(0),
        )
        .map_err(sql_error)?;
    Ok(until.map(|target| {
        let wait_ms = (target - now()).clamp(50, 15_000) as u64;
        Duration::from_millis(wait_ms)
    }))
}

pub(super) fn pending_worlds(state: &AppState) -> Result<Vec<String>> {
    let c = db(state)?;
    store::schema(&c)?;
    let mut q = c
        .prepare(
            "SELECT DISTINCT world FROM card_full_plays WHERE status IN ('waiting','retry','working')",
        )
        .map_err(sql_error)?;
    let worlds = q
        .query_map([], |r| r.get::<_, String>(0))
        .map_err(sql_error)?
        .collect::<std::result::Result<Vec<_>, _>>()
        .map_err(sql_error)?;
    Ok(worlds)
}

pub(super) fn resume_pending(state: AppState) {
    if state.event_store_path.is_none() {
        return;
    }
    tokio::spawn(async move {
        let probe = state.clone();
        let worlds = tokio::task::spawn_blocking(move || pending_worlds(&probe)).await;
        match worlds {
            Ok(Ok(worlds)) => {
                for id in worlds {
                    kick(state.clone(), id);
                }
            }
            Ok(Err(error)) => {
                tracing::warn!(%error, "could not scan pending shared worlds at startup");
            }
            Err(error) => {
                tracing::warn!(%error, "pending shared world startup scan failed");
            }
        }
    });
}

fn kick(state: AppState, id: String) {
    let key = (state.event_store_path.clone(), id.clone());
    {
        let Ok(mut map) = workers().lock() else {
            return;
        };
        if let Some(recheck) = map.get_mut(&key) {
            *recheck = true;
            return;
        }
        map.insert(key.clone(), false);
    }
    tokio::spawn(run_world(state, id, key));
}

async fn run_world(state: AppState, id: String, key: WorkerKey) {
    let mut guard = WorkerGuard { key, active: true };
    let mut retries = 0u32;
    loop {
        match voice_once(&state, &id).await {
            Ok(VoiceStep::Done) => retries = 0,
            Ok(VoiceStep::Wait(delay)) => {
                retries = 0;
                tokio::time::sleep(delay).await;
            }
            Ok(VoiceStep::Retry) if retries < 5 => {
                let ms = if cfg!(test) { 5 } else { 100 << retries };
                retries += 1;
                tokio::time::sleep(Duration::from_millis(ms)).await;
            }
            Ok(VoiceStep::Retry | VoiceStep::Idle) => {
                let Ok(mut map) = workers().lock() else {
                    return;
                };
                if map
                    .get_mut(&guard.key)
                    .is_some_and(|r| std::mem::replace(r, false))
                {
                    retries = 0;
                    continue;
                }
                map.remove(&guard.key);
                guard.active = false;
                return;
            }
            Err(_) => return,
        }
    }
}
pub(super) fn classify_take_error(id: &str, error: &str) -> VoiceStep {
    if !is_transient_error(error) {
        return VoiceStep::Idle;
    }
    super::metrics::record_worker_retry();
    tracing::warn!(world = %id, %error, "shared world worker retrying");
    VoiceStep::Retry
}
async fn voice_once(state: &AppState, id: &str) -> Result<VoiceStep> {
    let s = state.clone();
    let wid = id.to_string();
    let outcome = tokio::task::spawn_blocking(move || -> Result<TakeOutcome> {
        match take_work(&s, &wid)? {
            Some(work) => Ok(TakeOutcome::Work(work)),
            None => Ok(match next_wakeup_delay(&s, &wid)? {
                Some(delay) => TakeOutcome::Wait(delay),
                None => TakeOutcome::Idle,
            }),
        }
    })
    .await;
    let work = match outcome {
        Ok(Ok(TakeOutcome::Work(work))) => work,
        Ok(Ok(TakeOutcome::Wait(delay))) => return Ok(VoiceStep::Wait(delay)),
        Ok(Ok(TakeOutcome::Idle)) => return Ok(VoiceStep::Idle),
        Ok(Err(error)) => return Ok(classify_take_error(id, &error)),
        Err(_) => return Ok(VoiceStep::Idle),
    };
    if work.context["opening"] == true {
        let Ok(_permit) = capacity().clone().acquire_owned().await else {
            return Ok(VoiceStep::Idle);
        };
        voice_work(state, id, work).await?;
        return Ok(VoiceStep::Done);
    }
    let state = state.clone();
    let id = id.to_string();
    tokio::spawn(async move {
        let Ok(_permit) = capacity().clone().acquire_owned().await else {
            return;
        };
        if let Err(error) = voice_work(&state, &id, work).await {
            tracing::warn!(%error, "shared card words were not published");
        }
    });
    Ok(VoiceStep::Done)
}
async fn voice_work(state: &AppState, id: &str, work: Work) -> Result<()> {
    if work.portrait_eligible {
        elysium::draw(state.clone());
    }
    let actor = actor_id(work.actor);
    if work.context["elysiumPortraitEarned"] == true {
        if let Some(resident) = elysium_models::returned_to(&work.context, actor) {
            elysium_models::draw(state.clone(), resident);
        }
    }
    reflect::replace(id, work.actor);
    let introduction = elysium_models::scene_talk_target(&work.context, actor)
        .map(|target| (state.clone(), target, Some(id.to_owned())));
    let lines =
        super::full_speech::generate(state, work.actor, &work.context, introduction.as_ref()).await;
    let s = state.clone();
    let wid = id.to_string();
    let after = lines
        .as_ref()
        .ok()
        .cloned()
        .map(|lines| (work.clone(), lines));
    match tokio::task::spawn_blocking(move || publish(&s, &wid, work, lines)).await {
        Ok(Ok(published)) => {
            if published {
                if let Some((work, lines)) = after {
                    reflect::spawn(state.clone(), id.to_string(), work, &lines);
                }
            }
            Ok(())
        }
        other => {
            tracing::warn!(result=?other, "shared card publication failed");
            Err("shared card publication failed".into())
        }
    }
}
fn is_transient_error(error: &str) -> bool {
    error == super::store::STORAGE_BUSY || error == super::engine::DEADLINE_ERROR
}
pub(super) fn is_infrastructure_error(error: &str) -> bool {
    is_transient_error(error)
        || error == super::store::STORAGE_FAULT
        || error == super::engine::UPDATING
        || error == "Shared worlds need the saved-world service."
}
fn cancel_fenced_work(state: &AppState, work: &Work) -> Result<()> {
    let c = db(state)?;
    store::schema(&c)?;
    let gate = writer(state);
    let _turn = turn(&gate);
    c.execute(
        "UPDATE card_full_plays SET status='cancelled',narrative=CASE WHEN json_extract(narrative,'$.opening')=1 THEN narrative ELSE '{}' END WHERE id=? AND status='working' AND retries=?",
        params![work.id, work.attempt],
    )
    .map_err(sql_error)?;
    Ok(())
}
/// Journals the words. Words the rules refuse end like words that never
/// came: the play's voices show "…" and its seat frees at once.
pub(super) fn publish(
    state: &AppState,
    id: &str,
    work: Work,
    lines: Result<Value>,
) -> Result<bool> {
    publish_with_lock_budget(state, id, work, lines, Duration::from_secs(8))
}
pub(super) fn publish_with_lock_budget(
    state: &AppState,
    id: &str,
    work: Work,
    lines: Result<Value>,
    budget: Duration,
) -> Result<bool> {
    let refused = lines.is_ok().then(|| work.clone());
    let fenced = work.clone();
    match (
        finish_work_with_lock_budget(state, id, work, lines, budget),
        refused,
    ) {
        (Err(error), _) if crate::account_revision::Error::from_message(&error).is_some() => {
            tracing::info!(play = %fenced.id, "shared card play cancelled after account reset");
            let _ = cancel_fenced_work(state, &fenced);
            Ok(false)
        }
        (Err(error), Some(work)) if is_transient_error(&error) => {
            tracing::warn!(%error, play = %work.id, "shared speech settling silent");
            let settle = budget.min(Duration::from_millis(500));
            finish_work_with_lock_budget(state, id, work, Err(error.clone()), settle)
                .inspect(|_| super::metrics::record_speech_settled_on_transient())
                .or(Err(error))
        }
        (Err(error), _) if is_infrastructure_error(&error) => Err(error),
        (Err(error), Some(work)) => {
            tracing::warn!(%error, "shared card words refused by the rules");
            voice_scenes::shared("refused", 0);
            finish_work_with_lock_budget(state, id, work, Err(error), budget)
        }
        (result, _) => result,
    }
}
#[cfg(test)]
pub(super) fn finish_work(
    state: &AppState,
    id: &str,
    work: Work,
    lines: Result<Value>,
) -> Result<bool> {
    finish_work_with_lock_budget(state, id, work, lines, Duration::from_secs(8))
}

// The provider has already finished. Keep those exact words while short-lived
// poll transactions release the database, then fence this attempt again.
pub(super) fn finish_work_with_lock_budget(
    state: &AppState,
    id: &str,
    work: Work,
    lines: Result<Value>,
    budget: Duration,
) -> Result<bool> {
    let started = Instant::now();
    loop {
        let remaining = budget.saturating_sub(started.elapsed());
        let attempt = finish_work_attempt(
            state,
            id,
            &work,
            &lines,
            remaining.min(Duration::from_millis(100)),
        );
        match attempt {
            Ok(result) => return result,
            Err(error) => {
                let busy = matches!(&error, rusqlite::Error::SqliteFailure(failure, _)
                    if matches!(failure.code, rusqlite::ErrorCode::DatabaseBusy | rusqlite::ErrorCode::DatabaseLocked));
                let remaining = budget.saturating_sub(started.elapsed());
                if !busy || remaining.is_zero() {
                    return Err(sql_error(error));
                }
                std::thread::sleep(remaining.min(Duration::from_millis(25)));
            }
        }
    }
}

fn finish_work_attempt(
    state: &AppState,
    id: &str,
    work: &Work,
    lines: &Result<Value>,
    busy_timeout: Duration,
) -> rusqlite::Result<Result<bool>> {
    let Some(path) = state.event_store_path.as_deref() else {
        return Ok(Err("Shared worlds need the saved-world service.".into()));
    };
    let mut c = super::store::open_sqlite(path, busy_timeout)?;
    store::schema_sqlite(&c)?;
    let gate = writer(state);
    let _turn = turn(&gate);
    let tx = c.transaction_with_behavior(TransactionBehavior::Immediate)?;
    tx.busy_timeout(Duration::from_secs(5))?;
    Ok((|| -> Result<bool> {
        let (status, attempt): (String, i32) = tx
            .query_row(
                "SELECT status,retries FROM card_full_plays WHERE id=?",
                [&work.id],
                |r| Ok((r.get(0)?, r.get(1)?)),
            )
            .map_err(sql_error)?;
        if status != "working" || attempt != work.attempt {
            return Ok(false);
        }
        work.revision
            .check(&tx)
            .map_err(|error| error.to_string())?;
        let time = now();
        let mut scene = work.context.clone();
        // A scene without lines follows its play's last event, so its "…"
        // takes that place in the room's speech.
        if let Some(seq) = work.context["events"].as_array().and_then(|events| {
            events
                .iter()
                .filter_map(|e| e["seq"].as_f64())
                .reduce(f64::max)
        }) {
            scene["after"] = json!(seq);
        }
        let failed = lines.is_err();
        match lines {
            // A silent play, or one whose only voices stayed quiet, commits
            // no speech op: the journal matches a play whose words never came.
            Ok(lines) if lines.as_array().is_some_and(Vec::is_empty) => {
                scene["lines"] = json!([]);
                let silent = super::full_speech::silent(&work.context, work.actor, lines);
                if !silent.is_empty() {
                    scene["silent"] = json!(silent);
                }
            }
            Ok(lines) => {
                let mut w = store::world(&tx, id, time)?;
                let result = store::commit(
                    &tx,
                    id,
                    &mut w,
                    json!({"op":"speech","actor":actor_id(work.actor),"room":work.room,"play":work.id,"lines":lines,
                    "disclosures":scene["context"]["disclosures"],
                    "entries":lines.as_array().into_iter().flatten().filter(|line| line["reflection"].is_object()).map(|line| json!({"id":line["entityId"],"model":line["model"],"reflection":line["reflection"]})).collect::<Vec<_>>()}),
                    time,
                )?;
                scene["lines"] = result["lines"].clone();
                // Keep delivery with the committed scene clip, outside the game log.
                if let (Some(committed), Some(requested)) =
                    (scene["lines"].as_array_mut(), lines.as_array())
                {
                    for line in committed
                        .iter_mut()
                        .filter(|line| line["kind"] == "dialogue")
                    {
                        if let Some(tag) = requested
                            .iter()
                            .find(|entry| {
                                entry["actorId"] == line["actorId"] && entry["text"] == line["text"]
                            })
                            .and_then(|entry| entry["voiceDelivery"].as_str())
                            .filter(|tag| crate::routes::card_voices::nano::allowed_delivery(tag))
                        {
                            line["voiceDelivery"] = json!(tag);
                        }
                    }
                }
                let quest = crate::routes::shared_quest_residents(
                    &w.game,
                    actor_id(work.actor),
                    &work.context["turn"],
                    &scene["lines"],
                );
                if !quest.is_empty() {
                    scene["quest"] = json!(quest);
                }
                let silent = super::full_speech::silent(&work.context, work.actor, lines);
                if !silent.is_empty() {
                    scene["silent"] = json!(silent);
                }
            }
            // Words that failed are silence, not an error: every voice due
            // shows "…", nothing is journaled, and no retry is kept. The
            // journal matches a play whose words never came (rules unchanged).
            Err(error) => {
                tracing::warn!(%error, play = %work.id, "shared card words fell silent");
                scene["lines"] = json!([]);
                let voices = super::full_speech::voices(&work.context, work.actor);
                if !voices.is_empty() {
                    scene["silent"] = json!(voices);
                }
                scene["failed"] = json!(true);
            }
        }
        for key in ["context", "profiles", "events"] {
            scene
                .as_object_mut()
                .ok_or("The scene needs attention.")?
                .remove(key);
        }
        scene["starts_at"] = json!(time);
        // Failed words hold nothing: the seat and the world free at once.
        let duration = if !failed {
            scene["lines"]
                .as_array()
                .ok_or("The scene needs attention.")?
                .iter()
                .map(|l| {
                    ((l["text"].as_str().unwrap_or("").chars().count() as i64) * 45 + 1500)
                        .clamp(3500, 9000)
                })
                .sum::<i64>()
                + 3500 * scene["silent"].as_array().map_or(0, Vec::len) as i64
        } else {
            0
        };
        scene["until_at"] = json!(time + duration);
        tx.execute(
            "UPDATE card_full_plays SET status=?,until_at=?,result=?,narrative=? WHERE id=?",
            params![
                // Failed words free the seat now; a reading scene holds it.
                if failed { "done" } else { "playing" },
                time + duration,
                scene.to_string(),
                store::trim_narrative(&work.context, &work.room, failed),
                work.id
            ],
        )
        .map_err(sql_error)?;
        tx.execute(
        "INSERT INTO card_full_scenes(world,room,play,content) VALUES(?,?,?,?) ON CONFLICT(play) DO UPDATE SET content=excluded.content",
        params![id, work.room, work.id, scene.to_string()],
    )
    .map_err(sql_error)?;
        tx.commit().map_err(sql_error)?;
        // Counted once committed: a busy retry runs this again.
        let silent = scene["silent"].as_array().map_or(0, Vec::len);
        let spoke = scene["lines"].as_array().is_some_and(|l| !l.is_empty());
        match (failed, spoke, silent) {
            (true, ..) => voice_scenes::shared("failed", silent),
            (false, _, 1..) => voice_scenes::shared("partial", silent),
            (false, true, 0) => voice_scenes::shared("spoken", 0),
            // A play that voiced no one is not a scene of words.
            (false, false, 0) => {}
        }
        Ok(!failed)
    })())
}

#[cfg(test)]
mod worker_tests {
    use super::*;

    fn test_db() -> (std::path::PathBuf, rusqlite::Connection, AppState) {
        let path = std::env::temp_dir().join(format!(
            "shared-worker-tests-{}.sqlite",
            crate::random_hex(12)
        ));
        let state = crate::test_app_state(Some(path.clone()));
        let c = db(&state).unwrap();
        c.pragma_update(None, "journal_mode", "WAL").unwrap();
        store::schema(&c).unwrap();
        (path, c, state)
    }

    fn work_item(id: &str, revision: crate::account_revision::Revision) -> Work {
        Work {
            id: id.into(),
            room: "room".into(),
            actor: 0,
            context: json!({}),
            portrait_eligible: false,
            attempt: 0,
            revision,
        }
    }

    #[test]
    fn publish_handles_storage_busy_and_account_reset_without_rules_refusal() {
        let (path, c, state) = test_db();
        let rev = crate::account_revision::Revision::capture(&c, "ann", &HeaderMap::new()).unwrap();
        let line = json!([{"speaker":"Vale","actorId":"vale","entityId":"vale","text":"Here."}]);
        c.execute("INSERT INTO card_full_plays(id,world,actor,user,room,command,status,created) VALUES('busy','w1',0,'ann','room','{}','working',0)", []).unwrap();
        let mut locker = super::super::store::open(&path).unwrap();
        let held = locker
            .transaction_with_behavior(TransactionBehavior::Immediate)
            .unwrap();
        let err = publish_with_lock_budget(
            &state,
            "w1",
            work_item("busy", rev.clone()),
            Ok(line.clone()),
            Duration::from_millis(120),
        )
        .unwrap_err();
        held.commit().unwrap();
        assert_eq!(err, super::super::store::STORAGE_BUSY);
        let busy_status: String = c
            .query_row(
                "SELECT status FROM card_full_plays WHERE id='busy'",
                [],
                |r| r.get(0),
            )
            .unwrap();
        assert_eq!(busy_status, "working");

        c.execute("INSERT INTO card_full_plays(id,world,actor,user,room,command,status,created) VALUES('reset','w1',0,'ann','room','{}','working',0)", []).unwrap();
        c.execute("INSERT INTO account_revisions VALUES('ann',1)", [])
            .unwrap();
        assert!(!publish(&state, "w1", work_item("reset", rev), Ok(line)).unwrap());
        let reset_status: String = c
            .query_row(
                "SELECT status FROM card_full_plays WHERE id='reset'",
                [],
                |r| r.get(0),
            )
            .unwrap();
        assert_eq!(reset_status, "cancelled");
        let scenes: i64 = c
            .query_row("SELECT count(*) FROM card_full_scenes", [], |r| r.get(0))
            .unwrap();
        let logs: i64 = c
            .query_row("SELECT count(*) FROM card_full_log", [], |r| r.get(0))
            .unwrap();
        assert_eq!((scenes, logs), (0, 0));
        drop((locker, c, state));
        let _ = std::fs::remove_file(path);
    }

    #[tokio::test]
    async fn kick_recovers_pending_worlds_and_wakes_queued_plays_under_saturation() {
        let (path, c, state) = test_db();
        let world_id = found(&c, "u0", 0, None, now()).unwrap();
        let soon = now() + 120;
        c.execute("INSERT INTO card_full_plays(id,world,actor,user,room,command,status,created,until_at) VALUES('p1',?,0,'u0','r','{}','playing',0,?)", params![world_id, soon]).unwrap();
        c.execute("INSERT INTO card_full_plays(id,world,actor,user,room,command,status,created) VALUES('p2',?,1,'u1','r','{}','waiting',1)", [&world_id]).unwrap();
        c.execute("INSERT INTO card_full_plays(id,world,actor,user,room,command,status,created) VALUES('p3','w-done',0,'u0','r','{}','done',0)", []).unwrap();
        assert_eq!(pending_worlds(&state).unwrap(), vec![world_id.clone()]);
        assert!(next_wakeup_delay(&state, &world_id).unwrap().is_some());
        assert_eq!(next_wakeup_delay(&state, "w-done").unwrap(), None);

        let held = (
            capacity().clone().acquire_owned().await.unwrap(),
            capacity().clone().acquire_owned().await.unwrap(),
        );
        kick(state.clone(), world_id.clone());
        let deadline = Instant::now() + Duration::from_secs(3);
        loop {
            let status: String = c
                .query_row(
                    "SELECT status FROM card_full_plays WHERE id='p2'",
                    [],
                    |r| r.get(0),
                )
                .unwrap();
            if status != "waiting" {
                assert_eq!(status, "failed");
                break;
            }
            assert!(Instant::now() < deadline, "queued play never woke up");
            tokio::time::sleep(Duration::from_millis(30)).await;
        }
        drop(held);
        drop((c, state));
        let _ = std::fs::remove_file(path);
    }
}
