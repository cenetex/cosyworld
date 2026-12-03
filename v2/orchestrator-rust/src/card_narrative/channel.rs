use super::{
    bounded, complete_selected, error, kind, name, profiles, system_one, voice_scenes, Context,
    TextState, VoiceSettings,
};
use crate::ai_gateway::{
    request_chat_completion, AiConfig, ChatCompletionRequest, ModelCapability,
};
use crate::rate_limit::{RateLimit, RateLimiter};
use axum::{
    extract::{
        rejection::{JsonRejection, QueryRejection},
        Query, State,
    },
    http::{HeaderMap, StatusCode},
    response::{IntoResponse, Response},
    Extension, Json,
};
use cosyworld_orchestrator::card_assets;
use serde::{Deserialize, Serialize};
use serde_json::{json, Map, Value};
use std::{
    collections::BTreeMap,
    sync::{Arc, Mutex, OnceLock, PoisonError},
    time::{Duration, Instant},
};
use tokio::sync::{OwnedSemaphorePermit, Semaphore};
#[path = "channel_cast.rs"]
pub(crate) mod cast_scope;
#[path = "channel_ways.rs"]
mod ways;
use cast_scope::{
    cast, chosen_names, guild_talked, joined, knows_listener, room_cast, CORE, LISTENER,
};
#[cfg(test)]
use cast_scope::{face_avatar, recent, resident, TALKED};

const LIMIT: RateLimit = RateLimit {
    max_hits: 30,
    window: Duration::from_secs(60),
};
const PER_HOUR: RateLimit = RateLimit {
    max_hits: 300,
    window: Duration::from_secs(3600),
};
const PER_DAY: RateLimit = RateLimit {
    max_hits: 2400,
    window: Duration::from_secs(86_400),
};
pub(super) const CONCURRENCY: usize = 2;
const GUILDS_AT_ONCE: usize = 4;
const GUILD_SLOTS: usize = 64;
const NO_GUILD: &str = "none";
const DEFAULT_PACK: &str = "lonely-forest";
const LINE_LIMIT: usize = 240;
const SCENE_MESSAGES: usize = 12;
const ADDRESSED_WAIT: Duration = Duration::from_secs(10);
const ADDRESSED_CALL: Duration = Duration::from_secs(6);
const ADDRESSED_SCENE: Duration = Duration::from_secs(9);
const CANDIDATES: usize = 8;
const PEOPLE: usize = 12;
const HISTORY: usize = 200;
const SHARES: &str = "[shares an image]";
const IMAGE_HOSTS: [&str; 2] = ["cdn.discordapp.com", "media.discordapp.net"];
const IMAGES_PER_MESSAGE: usize = 2;
const IMAGES_PER_REQUEST: usize = 4;
const REPLIES_PER_MESSAGE: usize = 6;

#[derive(Clone, Debug, PartialEq, Serialize)]
struct Resident {
    id: String,
    name: String,
    #[serde(skip)]
    place: String,
    portrait: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    avatar: Option<String>,
    #[serde(skip)]
    look: Option<String>,
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub(super) struct CastQuery {
    #[serde(default)]
    pack: Option<String>,
    #[serde(default)]
    guild: Option<String>,
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
struct Message {
    #[serde(default)]
    author: Option<String>,
    #[serde(default)]
    resident: Option<String>,
    #[serde(default)]
    text: String,
    #[serde(default)]
    images: Vec<String>,
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub(super) struct LinesRequest {
    pack: String,
    #[serde(default)]
    addressed: Option<String>,
    #[serde(default)]
    continuing: Option<String>,
    messages: Vec<Message>,
    #[serde(default)]
    channel: Channel,
    #[serde(default)]
    notes: Option<Notes>,
    #[serde(default)]
    guild: Option<String>,
    #[serde(skip)]
    view: Option<Value>,
}

#[derive(Debug, Default, Deserialize)]
#[serde(deny_unknown_fields)]
struct Channel {
    #[serde(default)]
    quiet: Option<u64>,
    #[serde(default)]
    active: Vec<String>,
    #[serde(default)]
    residents: Vec<Recent>,
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
struct Recent {
    id: String,
    #[serde(default)]
    lines: Vec<String>,
    #[serde(default)]
    streak: u32,
    #[serde(default)]
    since: Option<u64>,
}

fn authorized(headers: &HeaderMap, expected: Option<&str>) -> bool {
    let expected = expected.filter(|token| token.len() >= 32);
    crate::moderation::moderation_authorized_token(expected, headers)
}

fn packs() -> &'static Value {
    static PACKS: OnceLock<Value> = OnceLock::new();
    PACKS.get_or_init(|| {
        serde_json::from_str(card_assets::text("card-game/packs.json"))
            .expect("embedded card world packs")
    })
}

fn pack(pack_id: &str) -> Option<&'static Value> {
    packs()["packs"]
        .as_array()?
        .iter()
        .find(|p| p["id"] == pack_id)
}

fn forest_data() -> &'static Value {
    static FOREST: OnceLock<Value> = OnceLock::new();
    FOREST.get_or_init(|| {
        serde_json::from_str(card_assets::text("card-game/forest.json")).expect("embedded forest")
    })
}

struct Atlas {
    places: Map<String, Value>,
    items: Vec<(String, String)>,
}

fn atlas(pack_id: &str) -> Atlas {
    let forest = forest_data();
    let world = pack(pack_id);
    let mut places = Map::new();
    for list in [Some(&forest["places"]), world.map(|p| &p["places"])]
        .into_iter()
        .flatten()
    {
        for (id, place) in list.as_object().into_iter().flatten() {
            let paths = place["exits"].as_array().cloned().unwrap_or_default();
            places.insert(
                id.clone(),
                json!({"name": place["name"],
                    "text": place.get("text").or_else(|| place.get("persona")).unwrap_or(&place["seed"]),
                    "paths": paths}),
            );
        }
    }
    let routes = ways::routes(world);
    for (from, to) in routes.filter_map(|r| Some((r["from"].as_str()?, r["to"].as_str()?))) {
        if let Some(paths) = places.get_mut(from).and_then(|p| p["paths"].as_array_mut()) {
            if !paths.contains(&json!(to)) {
                paths.push(json!(to));
            }
        }
    }
    let mut items: Vec<(String, String)> = world
        .and_then(|p| p["items"].as_object())
        .into_iter()
        .flatten()
        .filter_map(|(id, item)| Some((id.clone(), item["holder"].as_str()?.to_string())))
        .collect();
    for id in forest["things"]
        .as_object()
        .into_iter()
        .flatten()
        .map(|(id, _)| id)
    {
        if let Some(holder) = forest["initialState"]["items"][id]["holder"].as_str() {
            items.push((id.clone(), holder.to_string()));
        }
    }
    Atlas { places, items }
}

impl Atlas {
    fn name(&self, id: &str) -> String {
        let place = self.places.get(id).or_else(|| mounted(id));
        let place = place.and_then(|p| p["name"].as_str());
        place.unwrap_or(id).to_string()
    }

    fn paths(&self, id: &str) -> Vec<String> {
        let paths = self.places.get(id).and_then(|p| p["paths"].as_array());
        paths
            .into_iter()
            .flatten()
            .filter_map(Value::as_str)
            .map(|to| self.name(to))
            .collect()
    }

    fn held(&self, id: &str) -> Vec<String> {
        let held = self.items.iter().filter(|(_, holder)| holder == id);
        held.map(|(item, _)| item.clone()).collect()
    }
}

async fn live(guild: Option<String>, residents: Vec<String>) -> Option<Value> {
    let guild = guild?;
    let read = move || crate::card_shared::guild_view(&guild, &residents);
    match tokio::task::spawn_blocking(read).await {
        Ok(view) => view,
        Err(stopped) => {
            let panicked = stopped.is_panic();
            tracing::warn!(feature = "discord", panicked, "discord guild view stopped");
            None
        }
    }
}

fn standing<'a>(resident: &'a Resident, view: Option<&'a Value>) -> &'a str {
    view.and_then(|seen| seen["place"].as_str())
        .filter(|place| kind(place, "location"))
        .unwrap_or(&resident.place)
}

fn mounted(id: &str) -> Option<&'static Value> {
    let all = packs()["packs"].as_array()?;
    all.iter().find_map(|p| p["places"].get(id))
}

fn strings(ids: &Value) -> Vec<String> {
    let all = ids.as_array().into_iter().flatten();
    all.filter_map(Value::as_str).map(str::to_string).collect()
}

fn talk(resident: &Resident, pack_id: &str, view: Option<&Value>) -> (Vec<String>, Value) {
    let at = standing(resident, view).to_string();
    let start = atlas(pack_id);
    let (holds, here, ground) = match view {
        Some(seen) => (
            strings(&seen["holds"]),
            strings(&seen["here"]),
            strings(&seen["items"]),
        ),
        None => (start.held(&resident.id), Vec::new(), start.held(&at)),
    };
    let facts = view
        .into_iter()
        .flat_map(|seen| [&seen["own"], &seen["known"]]);
    let facts = facts
        .flat_map(strings)
        .filter(|f| bounded(f, 240))
        .collect();
    let avatar = |id: &str, holding: &[String]| json!({"id": id, "location": &at, "holding": holding, "travel": null});
    let mut avatars = vec![avatar(&resident.id, &holds)];
    avatars.extend(
        here.iter()
            .filter(|id| kind(id, "avatar"))
            .map(|id| avatar(id, &[])),
    );
    let item = |id: &String, holder: &str| json!({"id": id, "holder": holder, "location": &at});
    let held = holds.iter().map(|id| item(id, &resident.id));
    let items: Vec<Value> = held.chain(ground.iter().map(|id| item(id, &at))).collect();
    let card = json!({"kind": "talk", "target": &resident.id, "item": null,
        "receive": null, "destination": null, "accepted": null});
    (
        facts,
        json!({"card": card, "avatars": avatars, "items": items}),
    )
}

fn world(pack_id: &str, cast: &[Resident]) -> Value {
    let world = atlas(pack_id);
    let places: Vec<Value> = world
        .places
        .iter()
        .map(|(id, place)| {
            let items: Vec<String> = world.held(id).iter().map(|item| name(item)).collect();
            json!({"name": place["name"], "text": place["text"], "paths": world.paths(id), "items": items})
        })
        .collect();
    let homes: Map<String, Value> = cast
        .iter()
        .map(|r| (r.name.clone(), json!(world.name(&r.place))))
        .collect();
    json!({"places": places, "homes": homes})
}

fn discord_image(url: &str) -> bool {
    reqwest::Url::parse(url).is_ok_and(|parsed| {
        url.len() <= 2048
            && parsed.scheme() == "https"
            && parsed.username().is_empty()
            && parsed.password().is_none()
            && parsed.port().is_none()
            && parsed
                .host_str()
                .is_some_and(|host| IMAGE_HOSTS.contains(&host))
    })
}

fn shown(text: &str, images: &[String]) -> Option<String> {
    if images.len() > IMAGES_PER_MESSAGE || !images.iter().all(|url| discord_image(url)) {
        return None;
    }
    match (images.is_empty(), text.is_empty()) {
        (true, _) => bounded(text, 400).then(|| text.to_string()),
        (false, true) => Some(SHARES.into()),
        (false, false) => bounded(text, 400).then(|| format!("{text} {SHARES}")),
    }
}

fn pictures(messages: &[Message]) -> usize {
    messages.iter().map(|m| m.images.len()).sum()
}

fn validate(request: &LinesRequest, cast: &[Resident]) -> Result<(), &'static str> {
    let member = |id: &str| cast.iter().any(|r| r.id == id);
    if !(1..=12).contains(&request.messages.len()) {
        return Err("send 1 to 12 messages");
    }
    for message in &request.messages {
        let speaker = match (&message.author, &message.resident) {
            (Some(author), None) => bounded(author, 32),
            (None, Some(resident)) => member(resident),
            _ => false,
        };
        if !speaker {
            return Err("each message needs one author or one resident of the cast");
        }
        if shown(&message.text, &message.images).is_none() {
            return Err("each text needs 1 to 400 characters or 1 to 2 Discord images");
        }
    }
    if pictures(&request.messages) > IMAGES_PER_REQUEST {
        return Err("send at most 4 images");
    }
    if request.notes.as_ref().is_some_and(|notes| !sound(notes)) {
        return Err("notes must be bounded");
    }
    let channel = &request.channel;
    let named = |name: &String| member(name) || bounded(name, 32);
    if channel.active.len() > 12 || !channel.active.iter().all(named) {
        return Err("active needs at most 12 residents of the cast or names of 1 to 32 characters");
    }
    if channel.residents.len() > cast.len()
        || !channel
            .residents
            .iter()
            .all(|r| member(&r.id) && r.lines.len() <= 3 && r.lines.iter().all(|l| bounded(l, 400)))
    {
        return Err("residents must be the cast, each with at most 3 lines");
    }
    let last = request.messages.last().and_then(|m| m.resident.as_deref());
    match (request.addressed.as_deref(), request.continuing.as_deref()) {
        (Some(id), None) if member(id) => Ok(()),
        (None, Some(id)) if last == Some(id) => Ok(()),
        (None, Some(_)) => Err("the last message must be the continuing resident's"),
        _ => Err("addressed or continuing must be one resident of the cast"),
    }
}

fn shared_cast() -> &'static Value {
    static SHARED: OnceLock<Value> = OnceLock::new();
    SHARED.get_or_init(|| {
        serde_json::from_str(card_assets::text("card-game/shared-cast.json")).expect("shared cast")
    })
}

fn travelers() -> &'static std::collections::BTreeSet<String> {
    static TRAVELERS: std::sync::OnceLock<std::collections::BTreeSet<String>> =
        std::sync::OnceLock::new();
    TRAVELERS.get_or_init(|| {
        shared_cast()["avatars"]
            .as_array()
            .expect("human avatars")
            .iter()
            .filter_map(|human| human["id"].as_str().map(str::to_string))
            .collect()
    })
}

fn label(author: &str) -> String {
    let spaced: String = author
        .chars()
        .map(|c| if c.is_control() { ' ' } else { c })
        .collect();
    let joined = spaced.split_whitespace().collect::<Vec<_>>().join(" ");
    let clean = joined
        .chars()
        .take(32)
        .collect::<String>()
        .trim()
        .to_string();
    let lower = clean.to_lowercase();
    let travelers = travelers();
    let taken = profiles()
        .as_object()
        .expect("profiles")
        .iter()
        .filter(|(id, _)| !travelers.contains(id.as_str()))
        .any(|(id, profile)| {
            id.to_lowercase() == lower
                || profile["name"]
                    .as_str()
                    .is_some_and(|name| name.to_lowercase() == lower)
        });
    let core = CORE
        .iter()
        .any(|(id, name)| *id == lower || name.to_lowercase() == lower);
    if clean.is_empty() || taken || core {
        "Someone".into()
    } else {
        clean
    }
}

fn speaker(message: &Message, cast: &[Resident]) -> String {
    match &message.resident {
        Some(id) => cast
            .iter()
            .find(|r| &r.id == id)
            .map_or_else(|| id.clone(), |r| r.name.clone()),
        None => label(message.author.as_deref().unwrap_or_default()),
    }
}

fn profile(resident: &Resident) -> Value {
    let card = &profiles()[&resident.id];
    let mut view = json!({"name": &resident.name, "place": &resident.place});
    for key in ["seed", "text", "expression", "tastes"] {
        if let Some(value) = card.get(key).filter(|v| !v.is_null()) {
            view[key] = value.clone();
        }
    }
    view
}

fn minutes(seconds: u64) -> String {
    match seconds / 60 {
        1 => "a minute".into(),
        n => format!("{n} minutes"),
    }
}

fn awareness(resident: &Resident, channel: &Channel) -> (Vec<String>, Vec<Value>) {
    let mut facts = Vec::new();
    let mut memories = Vec::new();
    if let Some(own) = channel.residents.iter().find(|r| r.id == resident.id) {
        if own.streak >= 2 {
            facts.push(format!("I have spoken {} times in a row here.", own.streak));
        }
        if let Some(since) = own.since.filter(|s| *s >= 60) {
            facts.push(format!("I last spoke here {} ago.", minutes(since)));
        }
        for line in &own.lines {
            let text = format!("{}: {line}", resident.name);
            memories.push(json!({"turn": 1, "kind": "expression", "text": text}));
        }
    }
    if let Some(quiet) = channel.quiet.filter(|q| *q >= 60) {
        facts.push(format!(
            "It was quiet here for {} before this.",
            minutes(quiet)
        ));
    }
    (facts, memories)
}

fn thread(notes: &Notes) -> Vec<String> {
    let cut = |text: String| text.chars().take(240).collect::<String>();
    vec![
        format!(
            "We have been talking about {}.",
            notes.topic.trim().trim_end_matches('.')
        ),
        cut(format!("So far here: {}", notes.summary.trim())),
    ]
}

fn present(resident: &Resident, cast: &[Resident], request: &LinesRequest) -> Vec<String> {
    let heard = |id: &str| cast_scope::heard_as(id, resident, cast);
    let spoken = request.messages.iter().rev().map(|m| match &m.resident {
        Some(id) => heard(id),
        None => label(m.author.as_deref().unwrap_or_default()),
    });
    let active = request.channel.active.iter().map(|name| heard(name));
    let mut here: Vec<String> = Vec::new();
    for id in spoken.chain(active) {
        if id != resident.id && id != "Someone" && !here.contains(&id) && here.len() < 8 {
            here.push(id);
        }
    }
    here
}

fn scene(resident: &Resident, cast: &[Resident], request: &LinesRequest) -> Option<Context> {
    let messages = &request.messages;
    let start = messages.len().saturating_sub(SCENE_MESSAGES);
    let (mut facts, mut memories) = awareness(resident, &request.channel);
    memories.retain(|memory| {
        !messages[start..].iter().any(|m| {
            m.resident.as_ref() == Some(&resident.id)
                && memory["text"].as_str() == Some(&format!("{}: {}", resident.name, m.text))
        })
    });
    if let Some(notes) = &request.notes {
        facts.extend(thread(notes));
    }
    let view = request.view.as_ref();
    let (own, outcome) = talk(resident, &request.pack, view);
    facts.extend(own.into_iter().chain(cast_scope::chosen_fact(resident)));
    let at = standing(resident, view);
    for line in view
        .and_then(|seen| seen["lines"].as_array())
        .into_iter()
        .flatten()
    {
        let speaker = cast_scope::called(line["speaker"].as_str().unwrap_or("Someone"), cast);
        let said = format!("{speaker}: {}", line["text"].as_str().unwrap_or("…"));
        let text: String = said.chars().take(400).collect();
        memories.push(json!({"turn": 1, "kind": "event", "text": text}));
    }
    let conversation: Vec<Value> = messages[start..]
        .iter()
        .map(|m| {
            let actor = m.resident.as_deref().map_or_else(
                || label(m.author.as_deref().unwrap_or_default()),
                |id| cast_scope::heard_as(id, resident, cast),
            );
            let text = shown(&m.text, &m.images).unwrap_or_default();
            json!({"witnesses": [&resident.id], "actorId": actor, "text": text})
        })
        .collect();
    let shaped = serde_json::from_value::<Context>(json!({
        "revision": 1,
        "turn": 1,
        "location": at,
        "scenery": false,
        "focus": null,
        "speakers": [&resident.id],
        "entities": [
            {"id": &resident.id, "facts": facts, "desire": null, "memories": memories, "previous": null},
            {"id": at, "facts": [], "desire": null, "memories": [], "previous": null}
        ],
        "conversation": conversation,
        "outcome": outcome
    }));
    let mut context = match shaped {
        Ok(context) => context,
        Err(unreadable) => {
            let fault = unreadable.classify();
            tracing::warn!(feature = "discord", resident = %resident.id, ?fault, "discord scene context unreadable");
            return None;
        }
    };
    let mut others = context.conversation.iter().rev().map(|line| &line.actor_id);
    let answered = others.find(|actor| **actor != resident.id).cloned();
    context.acting_avatar = Some(answered.unwrap_or_else(|| "Someone".into()));
    context.channel = true;
    context.present = present(resident, cast, request);
    context.images = messages[start..]
        .iter()
        .flat_map(|m| m.images.iter().cloned())
        .collect();
    Some(context)
}

async fn speak(
    state: &TextState,
    config: &AiConfig,
    resident: &Resident,
    cast: &[Resident],
    request: &LinesRequest,
) -> Result<String, &'static str> {
    let unset = |missing: &'static str| {
        tracing::warn!(feature = "discord", missing, "discord voice not set up");
        "no-line"
    };
    let models = state.character_models.as_ref().as_ref();
    let models = models.map_err(|_| unset("character-models"))?;
    let settings = state.settings.as_ref().as_ref();
    let mut settings = settings.map_err(|_| unset("voice-settings"))?.clone();
    settings.line_limit = LINE_LIMIT;
    settings = brisk(settings);
    let context = scene(resident, cast, request).ok_or("no-line")?;
    let voiced = vec![resident.id.clone()];
    let started = Instant::now();
    let result = voice_scenes::run(
        "discord",
        &context,
        &voiced,
        false,
        complete_selected(config, &context, models, &settings, &voiced, false, None),
    )
    .await;
    if let Err(refused) = &result {
        let status = refused.status().as_u16();
        tracing::warn!(feature = "discord", resident = %resident.id, status, "discord voice failed");
    }
    let result = result.ok();
    let text = result.as_ref().and_then(|result| {
        result["entries"]
            .as_array()?
            .iter()
            .find(|entry| entry["id"] == resident.id.as_str())?["text"]
            .as_str()
    });
    match text {
        Some(text) if bounded(text, LINE_LIMIT) => Ok(text.to_string()),
        _ if started.elapsed() >= settings.scene_timeout => Err("timeout"),
        _ => Err("no-line"),
    }
}

fn brisk(mut settings: VoiceSettings) -> VoiceSettings {
    if settings.call_timeout > VoiceSettings::hosted().call_timeout {
        return settings;
    }
    settings.call_timeout = settings.call_timeout.min(ADDRESSED_CALL);
    settings.scene_timeout = settings.scene_timeout.min(ADDRESSED_SCENE);
    settings
}

fn room(guild: Option<&str>) -> &str {
    let server =
        |id: &&str| (15..=20).contains(&id.len()) && id.bytes().all(|b| b.is_ascii_digit());
    guild.filter(server).unwrap_or(NO_GUILD)
}

fn budgets(kind: &str) -> &'static [(&'static str, RateLimit)] {
    match kind {
        "lines" => &[
            ("discord", LIMIT),
            ("discord-hour", PER_HOUR),
            ("discord-day", PER_DAY),
        ],
        "coordinate" => &[
            ("discord-coordinate", LIMIT),
            ("discord-coordinate-hour", PER_HOUR),
        ],
        _ => &[("discord-cast", LIMIT)],
    }
}

fn spend(limits: &mut RateLimiter, kind: &str, guild: Option<&str>, now: Instant) -> bool {
    budgets(kind).iter().all(|(key, limit)| match guild {
        Some(guild) => limits.allow(format!("{key}:{guild}"), *limit, now),
        None => {
            let ceiling = RateLimit {
                max_hits: limit.max_hits * GUILDS_AT_ONCE,
                window: limit.window,
            };
            limits.allow((*key).into(), ceiling, now)
        }
    })
}

fn spent(state: &TextState, kind: &'static str, guild: Option<&str>) -> Option<Response> {
    let now = Instant::now();
    let allowed = state
        .limits
        .lock()
        .is_ok_and(|mut limits| spend(&mut limits, kind, guild, now));
    if allowed {
        return None;
    }
    let scope = if guild.is_some() { "guild" } else { "all" };
    tracing::info!(feature = "discord", kind, scope, "discord budget spent");
    Some(error(StatusCode::TOO_MANY_REQUESTS, "busy"))
}

fn admission_error(state: &TextState, headers: &HeaderMap, kind: &'static str) -> Option<Response> {
    let token = std::env::var("COSYWORLD_BOT_TOKEN").ok();
    if !authorized(headers, token.as_deref()) {
        return Some(error(StatusCode::UNAUTHORIZED, "unauthorized"));
    }
    spent(state, kind, None)
}

fn guild_budget(state: &TextState, kind: &'static str, guild: Option<&str>) -> Option<Response> {
    spent(state, kind, Some(room(guild)))
}

#[derive(Default)]
pub(super) struct GuildSlots(Mutex<BTreeMap<String, Arc<Semaphore>>>);

impl GuildSlots {
    fn slot(&self, guild: &str) -> Arc<Semaphore> {
        let mut slots = self.0.lock().unwrap_or_else(PoisonError::into_inner);
        if slots.len() >= GUILD_SLOTS {
            slots.retain(|_, slot| Arc::strong_count(slot) > 1);
        }
        let slot = slots.entry(guild.to_string());
        slot.or_insert_with(|| Arc::new(Semaphore::new(1))).clone()
    }
}

type Permits = (
    OwnedSemaphorePermit,
    OwnedSemaphorePermit,
    OwnedSemaphorePermit,
);

async fn enter(state: &TextState, guild: Option<&str>, wait: Duration) -> Option<Permits> {
    let own = state.discord_guilds.slot(room(guild));
    let all = async {
        let own = own.acquire_owned().await.ok()?;
        let discord = state.discord_capacity.clone().acquire_owned().await.ok()?;
        let shared = state.capacity.clone().acquire_owned().await.ok()?;
        Some((own, discord, shared))
    };
    tokio::time::timeout(wait, all).await.ok()?
}

fn refused(kind: &'static str, reason: &'static str) -> Response {
    tracing::info!(feature = "discord", kind, reason, "discord request refused");
    error(StatusCode::BAD_REQUEST, reason)
}

fn spoken(lines: Vec<Value>) -> Response {
    (
        [("cache-control", "no-store")],
        Json(json!({"lines": lines})),
    )
        .into_response()
}

fn silent(reason: &'static str) -> Response {
    tracing::info!(feature = "discord", reason, "discord line silent");
    (
        [("cache-control", "no-store")],
        Json(json!({"lines": [], "reason": reason})),
    )
        .into_response()
}

pub(super) async fn cast_route(
    State(state): State<TextState>,
    app: Option<Extension<crate::AppState>>,
    headers: HeaderMap,
    query: Result<Query<CastQuery>, QueryRejection>,
) -> Response {
    if let Some(refused) = admission_error(&state, &headers, "cast") {
        return refused;
    }
    let Ok(Query(query)) = query else {
        return error(StatusCode::BAD_REQUEST, "unreadable query");
    };
    if let Some(refused) = guild_budget(&state, "cast", query.guild.as_deref()) {
        return refused;
    }
    let pack_id = query.pack.unwrap_or_else(|| DEFAULT_PACK.into());
    match room_cast(&pack_id, query.guild).await {
        Some((mut residents, _)) => {
            chosen_names(app.as_deref(), &mut residents).await;
            (
                [("cache-control", "no-store")],
                Json(json!({"pack": pack_id, "residents": residents})),
            )
                .into_response()
        }
        None => error(StatusCode::NOT_FOUND, "unknown pack"),
    }
}

pub(super) async fn lines(
    State(state): State<TextState>,
    app: Option<Extension<crate::AppState>>,
    headers: HeaderMap,
    request: Result<Json<LinesRequest>, JsonRejection>,
) -> Response {
    if let Some(refused) = admission_error(&state, &headers, "lines") {
        return refused;
    }
    let mut request = match request {
        Ok(Json(request)) => request,
        Err(rejection) if rejection.status() == StatusCode::PAYLOAD_TOO_LARGE => {
            return rejection.into_response()
        }
        Err(_) => return error(StatusCode::BAD_REQUEST, "unreadable request"),
    };
    if let Some(refused) = guild_budget(&state, "lines", request.guild.as_deref()) {
        return refused;
    }
    let Some(residents) = cast(&request.pack) else {
        return error(StatusCode::BAD_REQUEST, "unknown pack");
    };
    let named = [&request.addressed, &request.continuing]
        .into_iter()
        .flatten()
        .cloned();
    let spoke = request.messages.iter().filter_map(|m| m.resident.clone());
    let recalled = request.channel.residents.iter().map(|r| r.id.clone());
    let ids = named.chain(spoke).chain(recalled);
    let listener_known = ids.clone().any(|id| id == LISTENER)
        && guild_talked(request.guild.clone())
            .await
            .as_deref()
            .is_some_and(knows_listener);
    let mut residents = joined(residents, ids, listener_known);
    chosen_names(app.as_deref(), &mut residents).await;
    if let Err(message) = validate(&request, &residents) {
        return refused("lines", message);
    }
    let replies = request.messages.iter().rev();
    if replies.take_while(|m| m.resident.is_some()).count() >= REPLIES_PER_MESSAGE {
        return silent("enough");
    }
    let Some(config) = state.ai.as_ref().as_ref() else {
        return silent("not-configured");
    };
    let Some(_permits) = enter(&state, request.guild.as_deref(), ADDRESSED_WAIT).await else {
        return silent("busy");
    };
    let Some(resident) = residents
        .iter()
        .find(|r| request.addressed.as_ref().or(request.continuing.as_ref()) == Some(&r.id))
    else {
        return silent("no-speaker");
    };
    let seen = live(request.guild.clone(), vec![resident.id.clone()]).await;
    request.view = seen.and_then(|mut all| all.get_mut(&resident.id).map(Value::take));
    let text = match speak(&state, config, resident, &residents, &request).await {
        Ok(text) => text,
        Err(reason) => return silent(reason),
    };
    spoken(vec![
        json!({"id": &resident.id, "name": &resident.name, "text": text}),
    ])
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub(super) struct CoordinateRequest {
    pack: String,
    residents: Vec<String>,
    state: Map<String, Value>,
    #[serde(default)]
    guild: Option<String>,
    #[serde(skip)]
    live: Option<Value>,
}

fn arranged(request: &CoordinateRequest, cast: &[Resident]) -> Result<Value, &'static str> {
    let member = |id: &str| cast.iter().find(|r| r.id == id);
    if !(1..=CANDIDATES).contains(&request.residents.len()) {
        return Err("send 1 to 8 residents");
    }
    if !request.residents.iter().all(|id| member(id).is_some()) {
        return Err("each resident must be one of the cast");
    }
    let lines = request.state.get("history").and_then(Value::as_array);
    let lines = lines.ok_or("state needs a history list")?;
    if lines.is_empty() || lines.len() > HISTORY {
        return Err("send 1 to 200 history lines");
    }
    let mut history = Vec::with_capacity(lines.len());
    let mut images = 0;
    for line in lines {
        let line = line.as_object();
        let mut line = line.ok_or("each history line must be an object")?.clone();
        let seen: Vec<String> = match line.remove("images") {
            Some(value) => serde_json::from_value(value)
                .map_err(|_| "history images must be a list of links")?,
            None => Vec::new(),
        };
        images += seen.len();
        let text = line.get("text").and_then(Value::as_str);
        let text = shown(text.ok_or("each history line needs a text")?, &seen)
            .ok_or("each history text needs 1 to 400 characters or 1 to 2 Discord images")?;
        line.insert("text".into(), json!(text));
        let (speaker, role) = match (line.remove("resident"), line.remove("person")) {
            (Some(Value::String(id)), None) => {
                let known = member(&id).ok_or("each history resident must be one of the cast")?;
                (known.name.clone(), "resident")
            }
            (None, Some(Value::String(name))) if bounded(&name, 32) => (label(&name), "person"),
            _ => {
                return Err(
                    "each history line needs one resident or one person of 1 to 32 characters",
                )
            }
        };
        line.insert("speaker".into(), json!(speaker));
        line.insert("role".into(), json!(role));
        history.push(Value::Object(line));
    }
    if images > IMAGES_PER_REQUEST {
        return Err("send at most 4 images in the history");
    }
    let mut state = request.state.clone();
    state.remove("previous");
    if let Some(last) = history.last() {
        state.insert(
            "last".into(),
            json!({"speaker": last["speaker"], "role": last["role"], "text": last["text"]}),
        );
    }
    if let Some(at) = history.iter().rposition(|l| l["role"] == "person") {
        let replied = history[at + 1..].iter().any(|l| l["role"] == "resident");
        state.insert("answered".into(), json!(replied));
    }
    let mut residents = Map::new();
    for resident in cast {
        let mut seen = state
            .get("residents")
            .and_then(|r| r.get(&resident.id))
            .and_then(Value::as_object)
            .cloned()
            .unwrap_or_default();
        seen.insert("profile".into(), profile(resident));
        residents.insert(resident.id.clone(), Value::Object(seen));
    }
    state.insert("residents".into(), Value::Object(residents));
    state.insert("history".into(), Value::Array(history));
    let mut seen = world(&request.pack, cast);
    if let Some(live) = &request.live {
        let now = cast.iter().filter_map(|r| {
            let place = &profiles()[live[&r.id]["place"].as_str()?]["name"];
            Some((r.name.clone(), place.clone()))
        });
        seen["now"] = Value::Object(now.collect());
    }
    state.insert("world".into(), seen);
    Ok(Value::Object(state))
}

fn people(request: &CoordinateRequest) -> Vec<String> {
    let lines = request.state.get("history").and_then(Value::as_array);
    let mut seen: Vec<String> = Vec::new();
    for line in lines.into_iter().flatten().rev() {
        let Some(name) = line.get("person").and_then(Value::as_str) else {
            continue;
        };
        let name = label(name);
        if seen.len() < PEOPLE && !seen.contains(&name) {
            seen.push(name);
        }
    }
    seen
}

fn asked(request: &CoordinateRequest, cast: &[Resident]) -> Value {
    let mut criteria: Map<String, Value> = cast
        .iter()
        .filter(|r| request.residents.contains(&r.id))
        .map(|r| {
            (
                r.id.clone(),
                json!(format!(
                    "{} speaks next: addressed, asked, or has a natural reply",
                    r.name
                )),
            )
        })
        .collect();
    for name in people(request) {
        criteria.insert(
            format!("person:{name}"),
            json!(format!(
                "{name}, a person, speaks next: still mid-thought, or the people talk among themselves"
            )),
        );
    }
    criteria.insert(
        "person:other".into(),
        json!("Someone else, a person not listed, speaks next"),
    );
    criteria.insert(
        "none".into(),
        json!("Nobody speaks next: nothing waits for an answer"),
    );
    json!({"next": {"type": "choice", "instructions": "Who speaks next in this chat?", "criteria": criteria}})
}

fn answered(request: &CoordinateRequest, answers: &Map<String, Value>) -> Option<Value> {
    let rounded = |p: f64| (p * 100.0).round() / 100.0;
    let (choice, confidence) = system_one::choice(answers, "next")?;
    let resident = |id: &str| request.residents.iter().any(|r| r == id);
    let odds = answers["next"]["probabilities"].as_object()?;
    let kept = |id: &str| resident(id) || id == "none";
    let chance = |id: &str| odds.get(id).and_then(Value::as_f64);
    let probabilities: Map<String, Value> = odds
        .keys()
        .filter(|id| kept(id.as_str()))
        .filter_map(|id| Some((id.clone(), json!(rounded(chance(id.as_str())?)))))
        .collect();
    let people: f64 = odds
        .keys()
        .filter(|id| !kept(id.as_str()))
        .filter_map(|id| chance(id.as_str()))
        .sum::<f64>()
        .min(1.0);
    let nobody = chance("none").unwrap_or(0.0);
    let best = request
        .residents
        .iter()
        .filter_map(|id| Some((id.as_str(), chance(id.as_str())?)))
        .max_by(|a, b| a.1.total_cmp(&b.1));
    let (choice, confidence) = match best {
        _ if kept(choice) => (choice, confidence),
        Some((id, p)) if p >= nobody => (id, p),
        _ => ("none", nobody),
    };
    let next = json!({"choice": choice, "confidence": rounded(confidence),
        "probabilities": probabilities, "people": rounded(people)});
    Some(json!({"next": next}))
}

pub(super) async fn coordinate(
    State(state): State<TextState>,
    app: Option<Extension<crate::AppState>>,
    headers: HeaderMap,
    request: Result<Json<CoordinateRequest>, JsonRejection>,
) -> Response {
    if let Some(refused) = admission_error(&state, &headers, "coordinate") {
        return refused;
    }
    let Ok(Json(mut request)) = request else {
        return error(StatusCode::BAD_REQUEST, "unreadable request");
    };
    if let Some(refused) = guild_budget(&state, "coordinate", request.guild.as_deref()) {
        return refused;
    }
    let Some((residents, listener_known)) = room_cast(&request.pack, request.guild.clone()).await
    else {
        return error(StatusCode::BAD_REQUEST, "unknown pack");
    };
    let history = request.state.get("history").and_then(Value::as_array);
    let spoke = history
        .into_iter()
        .flatten()
        .filter_map(|l| l["resident"].as_str());
    let spoke: Vec<String> = spoke.map(str::to_string).collect();
    let residents = joined(
        residents,
        request.residents.iter().cloned().chain(spoke),
        listener_known,
    );
    let mut residents = residents;
    chosen_names(app.as_deref(), &mut residents).await;
    let ids = residents.iter().map(|r| r.id.clone()).collect();
    request.live = live(request.guild.clone(), ids).await;
    let mut view = match arranged(&request, &residents) {
        Ok(view) => view,
        Err(reason) => return refused("coordinate", reason),
    };
    let Some(config) = state.ai.as_ref().as_ref() else {
        return coordinated(None, "not-configured".into());
    };
    let questions = asked(&request, &residents);
    let tokens = system_one::fit(&mut view, &questions);
    tracing::info!(feature = "discord", tokens, "discord coordinate state");
    match system_one::ask(config, "discord_coordinate", &view, questions).await {
        Ok(answers) => match answered(&request, &answers) {
            Some(answers) => coordinated(Some(answers), "ok".into()),
            None => coordinated(None, "jev-shape".into()),
        },
        Err(reason) => coordinated(None, reason),
    }
}

fn coordinated(answers: Option<Value>, reason: String) -> Response {
    tracing::info!(feature = "discord", reason = %reason, "discord coordinate");
    let body = json!({"answers": answers, "reason": reason});
    ([("cache-control", "no-store")], Json(body)).into_response()
}

#[derive(Debug, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
struct Notes {
    topic: String,
    goal: String,
    summary: String,
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub(super) struct NotesRequest {
    pack: String,
    messages: Vec<Message>,
    #[serde(default)]
    notes: Option<Notes>,
    #[serde(default)]
    guild: Option<String>,
}

fn sound(notes: &Notes) -> bool {
    bounded(&notes.topic, 40) && bounded(&notes.goal, 120) && bounded(&notes.summary, 300)
}

fn notes_model() -> String {
    std::env::var("COSYWORLD_DISCORD_NOTES_MODEL")
        .ok()
        .filter(|model| !model.trim().is_empty())
        .unwrap_or_else(|| "google/gemma-4-26b-a4b-it".into())
}

pub(super) async fn notes(
    State(state): State<TextState>,
    app: Option<Extension<crate::AppState>>,
    headers: HeaderMap,
    request: Result<Json<NotesRequest>, JsonRejection>,
) -> Response {
    if let Some(refused) = admission_error(&state, &headers, "coordinate") {
        return refused;
    }
    let Ok(Json(request)) = request else {
        return error(StatusCode::BAD_REQUEST, "unreadable request");
    };
    if let Some(refused) = guild_budget(&state, "coordinate", request.guild.as_deref()) {
        return refused;
    }
    let Some(residents) = cast(&request.pack) else {
        return error(StatusCode::BAD_REQUEST, "unknown pack");
    };
    let spoke = request.messages.iter().filter_map(|m| m.resident.clone());
    let history_only_so_listener_known = true;
    let mut residents = joined(residents, spoke, history_only_so_listener_known);
    chosen_names(app.as_deref(), &mut residents).await;
    let fits = (1..=12).contains(&request.messages.len())
        && request.notes.as_ref().is_none_or(sound)
        && pictures(&request.messages) <= IMAGES_PER_REQUEST
        && request.messages.iter().all(|m| {
            shown(&m.text, &m.images).is_some()
                && match (&m.author, &m.resident) {
                    (Some(author), None) => bounded(author, 32),
                    (None, Some(id)) => residents.iter().any(|r| &r.id == id),
                    _ => false,
                }
        });
    if !fits {
        return refused("notes", "send 1 to 12 messages and bounded notes");
    }
    let Some(config) = state.ai.as_ref().as_ref() else {
        return noted(None, "not-configured");
    };
    let mut cheap = config.clone();
    cheap
        .capability_models
        .insert(ModelCapability::WorldContent, notes_model());
    if cheap.pin_model(ModelCapability::WorldContent).is_err() {
        return noted(None, "no-model");
    }
    let before = request.notes.as_ref().map_or(String::new(), |n| {
        format!(
            "Earlier notes: {} / {} / {}\n\n",
            n.topic, n.goal, n.summary
        )
    });
    let lines = request
        .messages
        .iter()
        .map(|m| {
            let text = shown(&m.text, &m.images).unwrap_or_default();
            format!("{}: {text}", speaker(m, &residents))
        })
        .collect::<Vec<_>>()
        .join("\n");
    let text = json!({"type": "string"});
    let format = json!({
        "type": "json_schema",
        "json_schema": {
            "name": "discord_notes",
            "strict": true,
            "schema": {
                "type": "object",
                "properties": {"topic": text, "goal": text, "summary": text},
                "required": ["topic", "goal", "summary"],
                "additionalProperties": false
            }
        }
    });
    let completion = request_chat_completion(
        &cheap,
        ChatCompletionRequest {
            feature: "discord_notes",
            prompt_version: "discord-notes-v1",
            capability: ModelCapability::WorldContent,
            system: "Keep short notes on a chat: topic in a few words (at most 40 characters), what the people want (at most 120), and a summary (at most 300).",
            user: &format!("{before}{lines}"),
            temperature: 0.0,
            max_tokens: 200,
            timeout: Duration::from_secs(8),
            max_attempts: 1,
            referer: crate::ai_gateway::OPENROUTER_APP_REFERER,
            response_format: Some(&format),
            room_id: None,
        },
    )
    .await;
    match completion {
        Ok(done) => match serde_json::from_str::<Notes>(done.text.trim()) {
            Ok(notes) if sound(&notes) => noted(Some(notes), "ok"),
            _ => noted(None, "schema"),
        },
        Err(failed) => {
            let code = failed.code();
            tracing::warn!(feature = "discord", code, "discord notes model failed");
            noted(None, "model")
        }
    }
}

fn noted(notes: Option<Notes>, reason: &'static str) -> Response {
    tracing::info!(feature = "discord", reason, "discord notes");
    (
        [("cache-control", "no-store")],
        Json(json!({"notes": notes, "reason": reason})),
    )
        .into_response()
}

#[cfg(test)]
#[path = "channel_tests.rs"]
mod tests;
