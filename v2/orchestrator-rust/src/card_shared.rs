#[cfg(test)]
mod ajax_tests;
mod arcana;
pub(crate) use arcana::quest_level;
mod art;
mod art_draw;
mod art_dynamic;
mod bindings;
#[cfg(test)]
mod bindings_tests;
#[cfg(test)]
mod boardy_tests;
#[cfg(test)]
mod classic_drop_tests;
#[cfg(test)]
mod concurrency_tests;
mod content;
pub(crate) mod elysium_coordinate;
mod engine;
mod fates;
#[cfg(test)]
mod fates_tests;
mod grave_ritual;
#[cfg(test)]
mod js_bridge_tests;
#[cfg(test)]
mod live_rules_tests;
#[cfg(test)]
mod move_tests;
pub(crate) fn start_art(state: &AppState) {
    art_draw::start_own(state);
    art_dynamic::start(state);
}
pub(crate) fn rules_version() -> &'static str {
    engine::version()
}
pub(crate) use engine::check_rules;
/// Record this server's rules as the newest in the store, so a server it
/// replaces pauses worlds it can no longer read.
pub(crate) fn arrive(path: &std::path::Path) -> std::result::Result<(), String> {
    let c = store::open(path)?;
    full_store::schema(&c)?;
    full_store::arrive(&c)
}
pub(crate) fn log_rules_in_use(path: &std::path::Path) {
    let found = store::open(path).and_then(|c| {
        full_store::schema(&c)?;
        full_floor::in_use(&c)
    });
    match found {
        Ok(u) => tracing::info!(
            event = "rules_in_use",
            floor = full_floor::FLOOR,
            newest = engine::version(),
            worlds = u.worlds,
            below_floor = u.below_floor,
            lowest_opened = u.opens,
            lowest_seeded = u.began,
            "rules versions the stored shared worlds use"
        ),
        Err(error) => tracing::warn!(%error, "could not read the stored worlds' rules versions"),
    }
}
pub(crate) fn resume_pending_worlds(state: AppState) {
    full::resume_pending(state);
}
mod full;
pub(crate) use full::elysium_models::{
    coordinate_name, elysium_face_path, elysium_look, elysium_model, elysium_model_mismatch,
    elysium_name, elysium_resident_at, elysium_setting, is_legacy_elysium_introduction,
    portrait_activity, tune_elysium_voice, valid_elysium_name,
};
mod full_floor;
#[cfg(test)]
mod full_floor_tests;
#[cfg(test)]
mod full_move_first_tests;
mod full_speech;
mod full_store;
#[cfg(test)]
mod full_tests;
mod full_world;
mod guild_view;
pub(crate) use guild_view::{guild_talked, guild_view};
#[cfg(test)]
mod import_tests;
mod metrics;
pub(crate) use metrics::snapshot as shared_metrics;
#[cfg(test)]
mod meet_on_arrival_tests;
mod narrator;
#[cfg(test)]
pub(crate) fn narrator_context(request: &Value) -> Result<Value> {
    narrator::context(request)
}
#[cfg(test)]
mod opening_tests;
#[cfg(test)]
mod polynices_shared_tests;
#[cfg(test)]
mod polynices_tests;
#[cfg(test)]
mod quest_core_tests;
#[cfg(test)]
mod quest_loop_tests;
#[cfg(test)]
mod rules_agree_tests;
mod sandbox;
#[cfg(test)]
mod sandbox_tests;
mod scores;
#[cfg(test)]
mod sea_steps;
mod seat_guard;
mod store;
mod sync;
#[cfg(test)]
mod tests;
mod unlocks;
#[cfg(test)]
mod unlocks_tests;
#[cfg(test)]
mod world_life_tests;
mod world_list;

use crate::AppState;
use axum::{
    http::{HeaderMap, StatusCode},
    response::{IntoResponse, Response},
    Json, Router,
};
#[cfg(test)]
use rusqlite::{params, TransactionBehavior};
use serde_json::{json, Value};
use std::{
    sync::{Arc, OnceLock},
    time::{SystemTime, UNIX_EPOCH},
};
use store::{sql_error, Result};
fn now() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_millis() as i64
}
pub(super) fn cast() -> &'static Value {
    static CAST: OnceLock<Value> = OnceLock::new();
    CAST.get_or_init(|| {
        serde_json::from_str(cosyworld_orchestrator::card_assets::text(
            "card-game/shared-cast.json",
        ))
        .expect("shared cast")
    })
}
fn capacity() -> &'static Arc<tokio::sync::Semaphore> {
    static CAP: OnceLock<Arc<tokio::sync::Semaphore>> = OnceLock::new();
    CAP.get_or_init(|| Arc::new(tokio::sync::Semaphore::new(2)))
}
pub(super) fn router() -> Router<AppState> {
    full::router()
}

fn reply(r: Result<Value>) -> Response {
    if let Err(message) = &r {
        if let Some(error) = crate::account_revision::Error::from_message(message) {
            return error.response();
        }
    }
    let (status, body) = match r {
        Ok(v) => (StatusCode::OK, v),
        Err(e) if e == engine::UPDATING => (
            StatusCode::SERVICE_UNAVAILABLE,
            json!({"error":e, "code":"updating"}),
        ),
        Err(e) => {
            let status = if e == "Sign in with your passkey." {
                StatusCode::UNAUTHORIZED
            } else {
                StatusCode::CONFLICT
            };
            let body = match refusal_code(&e) {
                Some(code) => json!({"error": e, "code": code}),
                None => json!({"error": e}),
            };
            (status, body)
        }
    };
    (
        status,
        [(axum::http::header::CACHE_CONTROL, "no-store")],
        Json(body),
    )
        .into_response()
}
pub(super) fn user(state: &AppState, h: &HeaderMap, mutation: bool) -> Result<String> {
    if mutation {
        // JSON and same-origin requests keep the account cookie out of cross-site commands.
        if h.get("sec-fetch-site")
            .and_then(|v| v.to_str().ok())
            .is_some_and(|v| v != "same-origin" && v != "none")
        {
            return Err("Open this world on its own site.".into());
        }
        if let Some(origin) = h.get("origin").and_then(|v| v.to_str().ok()) {
            let url = webauthn_rs::prelude::Url::parse(origin).map_err(sql_error)?;
            let host = h.get("host").and_then(|v| v.to_str().ok()).unwrap_or("");
            let authority = match url.port() {
                Some(p) => format!("{}:{p}", url.host_str().unwrap_or("")),
                None => url.host_str().unwrap_or("").to_string(),
            };
            if authority != host {
                return Err("Open this world on its own site.".into());
            }
        }
    }
    state
        .account_auth
        .authenticated_user_id(h)
        .map_err(sql_error)?
        .ok_or_else(|| "Sign in with your passkey.".into())
}
pub(crate) fn revision(
    state: &AppState,
    h: &HeaderMap,
    mutation: bool,
) -> Result<crate::account_revision::Revision> {
    let user = user(state, h, mutation)?;
    let c = db(state)?;
    if !mutation {
        let epoch = crate::account_revision::current(&c, &user).map_err(sql_error)?;
        return Ok(crate::account_revision::Revision { user, epoch });
    }
    crate::account_revision::Revision::capture(&c, &user, h).map_err(|error| error.to_string())
}

pub(super) fn gateway_user(state: &AppState, h: &HeaderMap, mutation: bool) -> Result<String> {
    if let Some(account) = state.account_auth.account_for_bot_request(h) {
        return Ok(account);
    }
    user(state, h, mutation)
}
fn admit(user: &str) -> Result<()> {
    admit_request(user, "shared")
}
fn admit_request(user: &str, bucket: &str) -> Result<()> {
    use crate::rate_limit::{RateLimit, RateLimiter};
    use std::{
        sync::Mutex,
        time::{Duration, Instant},
    };
    static LIMITS: OnceLock<Mutex<RateLimiter>> = OnceLock::new();
    let mut limits = LIMITS
        .get_or_init(|| Mutex::new(RateLimiter::default()))
        .lock()
        .map_err(sql_error)?;
    if limits.allow(
        format!("{bucket}:{user}"),
        RateLimit {
            max_hits: 120,
            window: Duration::from_secs(60),
        },
        Instant::now(),
    ) {
        Ok(())
    } else {
        Err("Give the table a moment, then try again.".into())
    }
}
fn db(state: &AppState) -> Result<rusqlite::Connection> {
    store::open(
        state
            .event_store_path
            .as_deref()
            .ok_or("Shared worlds need the saved-world service.")?,
    )
}
/// Read the held avatar's checkpoint in the same query as its membership.
pub(crate) fn memory_evidence(
    state: &AppState,
    headers: &HeaderMap,
    world: &str,
    actor: &str,
) -> Result<Value> {
    valid_id(world)?;
    let user = user(state, headers, false)?;
    let seat = full_world::actor_index(actor)?;
    let c = db(state)?;
    let (legacy, records): (bool, String) = c
        .query_row(
            "SELECT json_type(c.state, '$.game.placeDialogue') IS NULL,
                    CASE WHEN json_type(c.state, '$.game.placeDialogue') IS NULL THEN c.state
                         ELSE json_object('placeDialogue', json_extract(c.state, '$.game.placeDialogue'),
                                          'placeMemory', json_extract(c.state, '$.game.placeMemory')) END
             FROM card_full_checkpoints c JOIN card_members m ON m.world=c.world
             WHERE c.world=?1 AND m.user=?2 AND m.actor=?3",
            rusqlite::params![world, user, seat],
            |row| Ok((row.get(0)?, row.get(1)?)),
        )
        .map_err(sql_error)?;
    if legacy {
        // Run the current reader on a copy. The pinned journal keeps its original rules.
        let checkpoint: full_world::World = serde_json::from_str(&records).map_err(sql_error)?;
        let mut view = engine::reduce(checkpoint.request("view", seat))?;
        return Ok(
            json!({"placeDialogue": view["world"]["placeDialogue"].take(),
                         "placeMemory": view["world"]["placeMemory"].take()}),
        );
    }
    serde_json::from_str(&records).map_err(sql_error)
}

fn valid_id(id: &str) -> Result<()> {
    if id.len() == 48 && id.bytes().all(|c| c.is_ascii_hexdigit()) {
        Ok(())
    } else {
        Err("Open the complete world invitation.".into())
    }
}
pub(super) fn refusal_code(error: &str) -> Option<&'static str> {
    match error {
        "Your play is already at the table." => Some("duplicate"),
        "The world changed. Choose a current play."
        | "That play has changed. Check the cards and choose again." => Some("stale"),
        _ => None,
    }
}
#[cfg(test)]
mod refusal_tests {
    use super::*;

    #[test]
    fn maps_duplicate_and_stale_refusals_to_structured_codes() {
        assert_eq!(
            refusal_code("Your play is already at the table."),
            Some("duplicate")
        );
        assert_eq!(
            refusal_code("The world changed. Choose a current play."),
            Some("stale")
        );
        assert_eq!(
            refusal_code("That play has changed. Check the cards and choose again."),
            Some("stale")
        );
        assert_eq!(refusal_code("Sign in with your passkey."), None);
    }
}
