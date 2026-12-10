use super::art::{begin, begin_own, drawn, finish, seed, setting, Drawn, FOREST, OFF};
use super::store::{sql_error, Result};
use crate::{generated_asset_budget::GeneratedAssetWriteGuard, AppState};
use axum::{extract::State, http::HeaderMap, response::Response, Json};
use rusqlite::{params, OptionalExtension};
use serde::Deserialize;
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::{fs, sync::OnceLock, time::Duration};

const TIERS: [(i64, &str); 5] = [
    (21, "mythic"),
    (19, "legendary"),
    (15, "epic"),
    (11, "rare"),
    (6, "uncommon"),
];
const POSES: [(&str, &str, &str); 3] = [
    ("strike", "attack", "Striking forward in a fight."),
    ("brace", "guard", "Braced to block a blow."),
    ("hit", "hit", "Recoiling from a blow that landed."),
];

fn packs() -> &'static Value {
    static PACKS: OnceLock<Value> = OnceLock::new();
    PACKS.get_or_init(|| {
        let content: Value =
            serde_json::from_str(super::content::current_text()).unwrap_or(Value::Null);
        content["files"]["v2/card-game/packs.json"]["packs"].clone()
    })
}

const KINDS: [(&str, &str, &str); 3] = [
    ("avatar", "avatars", "portrait"),
    ("item", "items", "art"),
    ("location", "places", "backdrop"),
];

fn open(allowed: &str, pack: &Value) -> bool {
    allowed.is_empty()
        || allowed
            .split(',')
            .any(|p| Some(p.trim()) == pack["id"].as_str())
}

fn card<'a>(packs: &'a Value, allowed: &str, id: &str) -> Option<(&'static str, &'a Value, bool)> {
    packs.as_array()?.iter().find_map(|pack| {
        let (kind, found) = KINDS
            .iter()
            .find_map(|(kind, group, _)| Some((*kind, pack[*group].get(id)?)))?;
        open(allowed, pack).then_some((kind, found, pack["art"]["reference"] == true))
    })
}

fn revision(packs: &Value, id: &str) -> i64 {
    let owner = packs.as_array().into_iter().flatten().find(|pack| {
        ["avatars", "items", "places"]
            .iter()
            .any(|kind| pack[*kind].get(id).is_some())
    });
    owner.map_or(0, |pack| {
        pack["art"]["cards"][id]
            .as_i64()
            .or_else(|| pack["art"]["revision"].as_i64())
            .unwrap_or(0)
    })
}

pub(super) fn current_revision(id: &str) -> i64 {
    revision(packs(), id)
}

pub(super) fn enqueue_earned(c: &rusqlite::Connection, earned: &Value) -> Result<()> {
    let allowed = setting("COSYWORLD_ART_PACKS");
    for (id, tier) in earned.as_object().into_iter().flatten() {
        let Some(tier) = tier
            .as_str()
            .filter(|name| TIERS.iter().any(|(_, t)| t == name))
        else {
            continue;
        };
        if let Some(("avatar", data, _)) = card(packs(), &allowed, id) {
            super::art_dynamic::enqueue(
                c, id, &format!("form-{tier}"), current_revision(id), "avatar", data,
                &format!("The same person, grown into their {tier} form. Preserve their face and recognizable dress."),
            )?;
        }
    }
    Ok(())
}

fn held_state(item: &Value) -> Vec<String> {
    let mut state: Vec<String> = item
        .as_object()
        .into_iter()
        .flatten()
        .filter_map(|(field, value)| {
            value.as_bool().map(|on| {
                if on {
                    field.clone()
                } else {
                    format!("not-{field}")
                }
            })
        })
        .collect();
    state.sort();
    state
}

fn slots(
    packs: &Value,
    id: &str,
    (kind, reference): (&str, bool),
    data: &Value,
    game: &Value,
    authored: &dyn Fn(&str) -> bool,
) -> Vec<(String, String)> {
    let mut out = vec![];
    let form = |level: i64, out: &mut Vec<(String, String)>| {
        if let Some((_, tier)) = TIERS.iter().find(|(floor, _)| level >= *floor) {
            out.push((
                format!("form-{tier}"),
                format!("The same subject, grown and changed by time into their {tier} form."),
            ));
        }
    };
    if kind != "avatar" {
        let painted = if kind == "item" { "art" } else { "backdrop" };
        if reference || data[painted].as_str().is_none_or(str::is_empty) {
            out.push(("art".to_string(), String::new()));
        }
        let raised = if kind == "item" {
            game["ecosystem"]["itemLevel"][id]
                .as_i64()
                .max(game["items"][id]["level"].as_i64())
        } else {
            let met = game["placeMet"][id]
                .as_array()
                .map(|met| 1 + met.len() as i64);
            game["ecosystem"]["placeLevel"][id].as_i64().max(met)
        };
        let start = data["startLevel"].as_i64().unwrap_or(1);
        form(start.max(raised.unwrap_or(0)), &mut out);
        return out;
    }
    if reference {
        out.push((
            "portrait".into(),
            "The same subject, standing at ease.".into(),
        ));
    }
    form(game["actors"][id]["level"].as_i64().unwrap_or(0), &mut out);
    out.push(("sleep".into(), "Asleep, lying down, eyes closed.".into()));
    let mut held: Vec<(&String, &Value)> = game["items"]
        .as_object()
        .into_iter()
        .flatten()
        .filter(|(_, item)| item["holder"] == id)
        .collect();
    held.sort_by_key(|(item, _)| *item);
    for (item, live) in held {
        let posed = data["poses"].as_array().into_iter().flatten().any(|pose| {
            pose["requires"]
                .as_array()
                .into_iter()
                .flatten()
                .any(|need| need["kind"] == "holding" && need["item"] == **item)
        });
        let Some(("item", known, _)) = card(packs, "", item).filter(|_| !posed) else {
            continue;
        };
        let state = held_state(live);
        let key = [vec![format!("hold-{item}")], state.clone()]
            .concat()
            .join("-");
        out.push((
            key,
            format!(
                "Holding this item in hand: {} ({}). {}",
                known["name"].as_str().unwrap_or(item),
                state.join(", ").replace('-', " "),
                known["text"].as_str().unwrap_or("")
            ),
        ));
    }
    for (slot, file, words) in POSES {
        if !authored(&format!("assets/combat/{id}-{file}.webp")) {
            out.push((slot.into(), words.into()));
        }
    }
    out
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub(super) struct Draw {
    world: String,
    card: String,
    #[serde(default)]
    skip: Vec<String>,
}

pub(super) type Job = (&'static str, Value, String, String, i64, i64);

fn prepare(state: &AppState, user: &str, input: &Draw, now: i64) -> Result<Job> {
    super::valid_id(&input.world)?;
    let (kind, data, reference) = card(packs(), &setting("COSYWORLD_ART_PACKS"), &input.card)
        .ok_or("That card cannot be drawn here.")?;
    let c = super::db(state)?;
    let game: Value = c
        .query_row(
            "SELECT json_object('actors',json_extract(c.state,'$.game.actors'),'items',json_extract(c.state,'$.game.items'),
                    'ecosystem',json_extract(c.state,'$.game.ecosystem'),'placeMet',json_extract(c.state,'$.game.placeMet'))
             FROM card_full_checkpoints c JOIN card_members m ON m.world=c.world WHERE c.world=? AND m.user=?",
            params![input.world, user],
            |r| r.get::<_, String>(0),
        )
        .optional()
        .map_err(sql_error)?
        .and_then(|text| serde_json::from_str(&text).ok())
        .ok_or("Open a world you are in first.")?;
    let made = drawn(&c)?;
    let current = revision(packs(), &input.card);
    let authored = |path: &str| cosyworld_orchestrator::card_assets::get(path).is_some();
    let (slot, words) = slots(
        packs(),
        &input.card,
        (kind, reference),
        data,
        &game,
        &authored,
    )
    .into_iter()
    .find(|(slot, _)| {
        !input.skip.contains(slot)
            && !made
                .iter()
                .any(|(card, done, _, at)| *card == input.card && done == slot && *at >= current)
    })
    .ok_or("Nothing is left to draw on this card.")?;
    let day = begin(&c, user, &input.card, &slot, current, seed(), now)?;
    Ok((kind, data.clone(), slot, words, day, current))
}

pub(super) async fn paint(
    state: &AppState,
    user: &str,
    card: &str,
    job: &Job,
    subject: crate::routes::SharedArtKind<'_>,
) -> std::result::Result<String, String> {
    let (kind, data, slot, words, ..) = job;
    let painted = KINDS.iter().find(|known| known.0 == *kind).map(|k| k.2);
    let path = data[painted.unwrap_or("art")].as_str().unwrap_or("");
    let reference = cosyworld_orchestrator::card_assets::get(path)
        .map(|(mime, bytes)| (bytes.to_vec(), mime.to_string()));
    let description = format!(
        "{}. {}",
        data["name"].as_str().unwrap_or(card),
        data["text"].as_str().unwrap_or("")
    );
    let basis = json!([
        format!("{card}_{slot}").replace(|c: char| !c.is_ascii_alphanumeric() && c != '-', "_"),
        0,
        Value::Null,
        0
    ])
    .to_string();
    let bytes = crate::routes::draw_card_art(
        state,
        user,
        subject,
        description,
        words.clone(),
        reference,
        basis,
    )
    .await?;
    let (root, sha) = (
        state.generated_asset_dir.clone(),
        format!("{:x}", Sha256::digest(&bytes)),
    );
    let (dir, name) = (root.join("card-art"), format!("{sha}.png"));
    let incoming = dir.join(format!(".{sha}.incoming"));
    tokio::task::spawn_blocking(move || {
        let _budget = GeneratedAssetWriteGuard::acquire(&root, bytes.len() as u64)?;
        fs::create_dir_all(&dir)
            .and_then(|()| fs::write(&incoming, &bytes))
            .and_then(|()| fs::rename(&incoming, dir.join(name)))
            .map_err(|e| e.to_string())
    })
    .await
    .map_err(|e| e.to_string())??;
    Ok(sha)
}

fn own_job(
    c: &rusqlite::Connection,
    packs: &Value,
    (allowed, skip): (&str, &[(String, String)]),
    (limit, seed, now): (i64, i64, i64),
    authored: &dyn Fn(&str) -> bool,
) -> Result<Option<(String, Job)>> {
    if allowed.trim().is_empty() {
        return Ok(None);
    }
    let made: Vec<Drawn> = drawn(c)?;
    let mut wanted = vec![];
    for pack in packs.as_array().into_iter().flatten() {
        let reference = pack["art"]["reference"] == true;
        for (kind, group, _) in KINDS.iter().filter(|_| open(allowed, pack)) {
            for (id, data) in pack[*group].as_object().into_iter().flatten() {
                let current = revision(packs, id);
                let missing = slots(packs, id, (kind, reference), data, &Value::Null, authored)
                    .into_iter()
                    .enumerate()
                    .find(|(_, (slot, _))| {
                        !skip.iter().any(|(card, tried)| card == id && tried == slot)
                            && !made.iter().any(|(card, done, _, at)| {
                                card == id && done == slot && *at >= current
                            })
                    });
                if let Some((order, (slot, words))) = missing {
                    wanted.push((order, id, *kind, data, slot, words, current));
                }
            }
        }
    }
    let Some((_, id, kind, data, slot, words, current)) = wanted.into_iter().min_by_key(|w| w.0)
    else {
        return Ok(None);
    };
    let day = begin_own(c, limit, (id, &slot, current), seed, now)?;
    Ok(Some((
        id.clone(),
        (kind, data.clone(), slot, words, day, current),
    )))
}

async fn draw_own(state: &AppState, limit: i64, skip: &mut Vec<(String, String)>) {
    let authored = |path: &str| cosyworld_orchestrator::card_assets::get(path).is_some();
    let job = super::db(state).and_then(|c| {
        let allowed = setting("COSYWORLD_ART_PACKS");
        let when = (limit, seed(), super::now());
        own_job(&c, packs(), (&allowed, skip), when, &authored)
    });
    let Ok(Some((card, job))) = job else {
        return;
    };
    let painted = paint(
        state,
        FOREST,
        &card,
        &job,
        crate::routes::SharedArtKind::Card(job.0),
    )
    .await;
    if let Err(code) = &painted {
        tracing::warn!(%code, %card, slot = %job.2, "the forest's drawing failed");
        if !code.starts_with("generation_") {
            skip.push((card.clone(), job.2.clone()));
        }
    }
    if let Ok(c) = super::db(state) {
        let sha = painted.as_deref().ok();
        finish(&c, FOREST, &card, &job.2, job.5, job.4, sha);
    }
}

pub(super) fn start_own(state: &AppState) {
    let state = state.clone();
    tokio::spawn(async move {
        let mut tick = tokio::time::interval(Duration::from_secs(600));
        let mut skip = vec![];
        loop {
            tick.tick().await;
            let limit = setting("COSYWORLD_ART_AUTO_PER_DAY").parse().unwrap_or(0);
            if limit > 0 && seed() > 0 {
                draw_own(&state, limit, &mut skip).await;
            }
        }
    });
}

pub(super) async fn draw(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(input): Json<Draw>,
) -> Response {
    let work = tokio::spawn(async move {
        let user = super::user(&state, &headers, true)?;
        super::admit(&user)?;
        let job = prepare(&state, &user, &input, super::now())?;
        let painted = paint(
            &state,
            &user,
            &input.card,
            &job,
            crate::routes::SharedArtKind::Card(job.0),
        )
        .await;
        let c = super::db(&state)?;
        finish(
            &c,
            &user,
            &input.card,
            &job.2,
            job.5,
            job.4,
            painted.as_deref().ok(),
        );
        painted
            .map(|sha| json!({"card":input.card,"slot":job.2,"sha":sha}))
            .map_err(|code| {
                tracing::warn!(%code, "card drawing failed");
                "The drawing did not arrive. Your points are back.".to_string()
            })
    });
    super::reply(work.await.unwrap_or_else(|_| Err(OFF.into())))
}

#[cfg(test)]
#[path = "art_draw_tests.rs"]
mod tests;
