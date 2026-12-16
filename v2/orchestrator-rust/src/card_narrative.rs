use crate::ai_gateway::ModelCapability;
use crate::ai_gateway::{request_voice_completion, AiConfig, ChatCompletionRequest};
use crate::rate_limit::{RateLimit, RateLimiter};
use crate::routes::signed_envelope::Envelope;
use axum::{
    extract::{rejection::JsonRejection, ConnectInfo, DefaultBodyLimit, State},
    http::{HeaderMap, StatusCode},
    response::{sse::Event, IntoResponse, Response, Sse},
    routing::post,
    Extension, Json, Router,
};
use cosyworld_orchestrator::card_assets;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::{
    collections::{BTreeMap, BTreeSet},
    net::{IpAddr, SocketAddr},
    sync::{
        atomic::{AtomicU8, Ordering},
        Arc, Mutex, OnceLock,
    },
    time::{Duration, Instant},
};
use tokio::sync::{mpsc, Semaphore};
use tokio_stream::{wrappers::UnboundedReceiverStream, StreamExt};

#[path = "card_narrative/atmosphere.rs"]
mod atmosphere;
#[path = "card_narrative/authored.rs"]
mod authored;
#[path = "card_narrative/between.rs"]
mod between;
#[path = "card_narrative/channel.rs"]
pub(crate) mod channel;
#[path = "card_narrative/check.rs"]
mod check;
use check::{mentions, named_spans, Check};
#[path = "card_narrative/conversation.rs"]
mod conversation;
use conversation::{listener, SpokenLine};
#[path = "card_narrative/custody.rs"]
mod custody;
#[path = "card_narrative/dialogue_memory.rs"]
mod dialogue_memory;
#[path = "card_narrative/dream.rs"]
mod dream;
#[path = "card_narrative/elysium.rs"]
mod elysium;
#[path = "card_narrative/entity_profiles.rs"]
mod entity_profiles;
#[cfg(test)]
use entity_profiles::i_am;
use entity_profiles::{base_profiles, kind, name, names, own_i_am, profiles, seed_sentence};
pub(crate) use entity_profiles::{check_profiles, known_card, profiles as shared_profiles};
#[path = "card_narrative/expression.rs"]
mod expression;
#[path = "card_narrative/fallback.rs"]
mod fallback;
#[path = "card_narrative/memory_summaries.rs"]
mod memory_summaries;
#[path = "card_narrative/model_tiers.rs"]
mod model_tiers;
use model_tiers::{tier_config, AION_MINI};
#[path = "card_narrative/framing.rs"]
mod framing;
#[path = "card_narrative/grounding.rs"]
mod grounding;
use grounding::{dialogue_tag, first_person, grounded, invents_item};
#[path = "card_narrative/imported.rs"]
#[cfg(test)]
pub(crate) mod imported;
#[path = "card_narrative/knowledge.rs"]
mod knowledge;
#[path = "card_narrative/observations.rs"]
mod observations;
#[path = "card_narrative/outcome.rs"]
mod outcome;
use outcome::{valid_outcome, TurnOutcome};
#[cfg(test)]
use outcome::{AvatarOutcome, CardOutcome, ItemOutcome, Travel};
#[path = "card_narrative/perception.rs"]
mod perception;
#[path = "card_narrative/person.rs"]
mod person;
#[path = "card_narrative/promise.rs"]
mod promise;
#[path = "card_narrative/prompt.rs"]
mod prompt;
use prompt::{
    cue, idiolect, messages, own_view, prose, sentence, system_voice, transcript, Prompt,
};
#[path = "card_narrative/recall.rs"]
mod recall;
#[path = "card_narrative/recital.rs"]
pub(crate) mod recital;
#[path = "card_narrative/reflection.rs"]
mod reflection;
#[path = "card_narrative/reflections.rs"]
mod reflections;
#[path = "card_narrative/route_policy.rs"]
mod route_policy;
#[path = "card_narrative/scene.rs"]
mod scene;
use scene::{
    answered, entity, known, leaving, recent_own_lines, reflection_due, transcript_sections,
    voiced, witnessed, DREAMS,
};
#[path = "card_narrative/senses.rs"]
mod senses;
pub(crate) use reflections::shared as shared_reflections;
#[path = "card_narrative/instruction.rs"]
mod instruction;
#[path = "card_narrative/speech.rs"]
mod speech;
#[path = "card_narrative/system_one.rs"]
mod system_one;
#[path = "card_narrative/untrusted.rs"]
mod untrusted;
use untrusted::screened;
#[cfg(test)]
#[path = "card_narrative/voice_eval.rs"]
mod voice_eval;
#[path = "card_narrative/voice_metrics.rs"]
pub(crate) mod voice_metrics;
#[path = "card_narrative/voice_scenes.rs"]
pub(crate) mod voice_scenes;
#[path = "card_narrative/voice_settings.rs"]
mod voice_settings;
pub(super) use voice_settings::client_budget_ms;
use voice_settings::{parse_character_models, voice_settings, Part, VoiceSettings};
#[path = "card_narrative/waking.rs"]
mod waking;
use voice_metrics::{tagged, Section};

const PER_MINUTE: RateLimit = RateLimit {
    max_hits: 30,
    window: Duration::from_secs(60),
};
/// One client's share of the hour. Four requests a minute sustained for an
/// hour covers brisk play (one request per card), while at least five clients
/// are needed to drain the shared `PER_HOUR` budget. Without this cap a
/// single client at its `PER_MINUTE` maximum fills `PER_HOUR` in 40 minutes.
const PER_CLIENT_HOUR: RateLimit = RateLimit {
    max_hits: 240,
    window: Duration::from_secs(3600),
};
const PER_HOUR: RateLimit = RateLimit {
    max_hits: 1200,
    window: Duration::from_secs(3600),
};
/// Model requests in flight across all clients. Scenes wait on the provider,
/// not the CPU, and the hourly budgets above bound spend, so four slots on
/// the one Fly machine cost no more than two did while turning fewer
/// simultaneous players away (#2016).
const TOTAL_CONCURRENCY: usize = 4;
/// Reflections keep their own two slots: they never delay a line.
const REFLECTION_CONCURRENCY: usize = 2;
/// A full server or this client's own unfinished scene clears in seconds, so
/// the client may retry once its short Retry-After passes. The minute and
/// hour limits keep the long one.
const BUSY_RETRY_AFTER: &str = "1";
/// A client waits for its own story text. One active request per client
/// leaves the other slots available to other players.
const PER_CLIENT_CONCURRENCY: usize = 1;

/// Counts the requests each client currently has in flight.
#[derive(Debug, Default)]
struct InFlight {
    counts: Mutex<BTreeMap<IpAddr, usize>>,
}

/// Releases a client's in-flight slot when the request finishes or its
/// stream closes.
struct InFlightGuard {
    in_flight: Arc<InFlight>,
    client: IpAddr,
}

impl InFlight {
    fn try_enter(self: &Arc<Self>, client: IpAddr, max: usize) -> Option<InFlightGuard> {
        let mut counts = self.counts.lock().ok()?;
        let count = counts.entry(client).or_default();
        if *count >= max {
            return None;
        }
        *count += 1;
        Some(InFlightGuard {
            in_flight: self.clone(),
            client,
        })
    }

    #[cfg(test)]
    fn count(&self, client: IpAddr) -> usize {
        self.counts
            .lock()
            .unwrap()
            .get(&client)
            .copied()
            .unwrap_or(0)
    }
}

impl Drop for InFlightGuard {
    fn drop(&mut self) {
        let Ok(mut counts) = self.in_flight.counts.lock() else {
            return;
        };
        if let Some(count) = counts.get_mut(&self.client) {
            *count = count.saturating_sub(1);
            if *count == 0 {
                counts.remove(&self.client);
            }
        }
    }
}

/// Per-client minute and hour limits, then the shared hourly budget.
fn admit(limits: &mut RateLimiter, client: IpAddr, now: Instant) -> bool {
    limits.allow(format!("card-text:{client}"), PER_MINUTE, now)
        && limits.allow(
            format!("card-text-client-hour:{client}"),
            PER_CLIENT_HOUR,
            now,
        )
        && limits.allow("card-text-hour".into(), PER_HOUR, now)
}

fn bounded(text: &str, limit: usize) -> bool {
    !text.trim().is_empty() && text.chars().count() <= limit && !text.chars().any(char::is_control)
}

#[derive(Clone)]
struct TextState {
    background: Arc<reflections::Queue>,
    memory_summaries: Arc<memory_summaries::Queue>,
    ai: Arc<Option<AiConfig>>,
    character_models: Arc<Result<BTreeMap<String, String>, String>>,
    settings: Arc<Result<VoiceSettings, String>>,
    limits: Arc<Mutex<RateLimiter>>,
    in_flight: Arc<InFlight>,
    capacity: Arc<Semaphore>,
    discord_capacity: Arc<Semaphore>,
    discord_guilds: Arc<channel::GuildSlots>,
}

pub(super) fn router<S: Clone + Send + Sync + 'static>(ai: Arc<Option<AiConfig>>) -> Router<S> {
    let ai = Arc::new(ai.as_ref().clone().map(|mut config| {
        if let Ok(model) = std::env::var("COSYWORLD_CARD_TEXT_MODEL") {
            if !model.trim().is_empty() {
                config
                    .capability_models
                    .insert(ModelCapability::WorldContent, model);
            }
        }
        if let Ok(effort) = std::env::var("COSYWORLD_CARD_TEXT_REASONING_EFFORT") {
            if !effort.trim().is_empty() {
                config.reasoning_effort = Some(effort);
            }
        }
        config
    }));
    let models = std::env::var("COSYWORLD_CARD_CHARACTER_MODELS_JSON")
        .ok()
        .map(|text| parse_character_models(&text))
        .unwrap_or_else(|| Ok(BTreeMap::new()));
    router_with_models(ai, models, voice_settings().clone())
}

fn router_with_models<S: Clone + Send + Sync + 'static>(
    ai: Arc<Option<AiConfig>>,
    models: Result<BTreeMap<String, String>, String>,
    settings: Result<VoiceSettings, String>,
) -> Router<S> {
    Router::new()
        .route("/card-game/text", post(generate))
        .merge(reflections::router())
        .merge(memory_summaries::router())
        .route(
            "/.well-known/cosyworld-signing-keys.json",
            axum::routing::get(crate::routes::signed_envelope::well_known),
        )
        .route("/discord/cast", axum::routing::get(channel::cast_route))
        .route("/discord/lines", post(channel::lines))
        .route("/discord/coordinate", post(channel::coordinate))
        .route("/discord/notes", post(channel::notes))
        .layer(DefaultBodyLimit::max(64 * 1024))
        .with_state(TextState {
            ai,
            character_models: Arc::new(models),
            limits: Arc::new(Mutex::new(RateLimiter::default())),
            in_flight: Arc::new(InFlight::default()),
            capacity: Arc::new(Semaphore::new(TOTAL_CONCURRENCY)),
            discord_capacity: Arc::new(Semaphore::new(channel::CONCURRENCY)),
            discord_guilds: Arc::new(channel::GuildSlots::default()),
            memory_summaries: Arc::default(),
            background: Arc::new(reflections::Queue::new(
                settings
                    .as_ref()
                    .map_or(1, |s| s.parallel.clamp(1, REFLECTION_CONCURRENCY)),
            )),
            settings: Arc::new(settings),
        })
}

#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
struct Desire {
    items: Vec<String>,
    location: Option<String>,
    avatars: Vec<String>,
}
#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
struct Memory {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    seq: Option<u64>,
    turn: u64,
    kind: String,
    text: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    signed: Option<Envelope>,
}
#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
struct Entity {
    id: String,
    facts: Vec<String>,
    #[serde(default)]
    poem: Option<recital::Poem>,
    #[serde(default, rename = "lore", skip_serializing)]
    _lore: serde::de::IgnoredAny,
    desire: Option<Desire>,
    memories: Vec<Memory>,
    previous: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    previous_signed: Option<Envelope>,
    #[serde(default)]
    inner_life: Option<InnerLife>,
    #[serde(default, rename = "hope", skip_serializing)]
    _legacy_hope: (),
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    between: Vec<between::Between>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    perception: Option<perception::Perception>,
    #[serde(
        default,
        rename = "placeEvidence",
        skip_serializing_if = "Option::is_none"
    )]
    place_evidence: Option<Vec<String>>,
    #[serde(skip)]
    place_memory: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    recall: Option<recall::Recall>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    senses: Vec<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    seed: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    expression: Option<String>,
}

#[derive(Clone, Debug, Default, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
struct InnerLife {
    #[serde(default)]
    persona: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    persona_signed: Option<Envelope>,
    #[serde(default)]
    thoughts: Vec<InnerMoment>,
    #[serde(default)]
    dreams: Vec<InnerMoment>,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
struct InnerMoment {
    turn: u64,
    text: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    signed: Option<Envelope>,
}

#[derive(Debug, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
struct Reflection {
    thought: String,
    persona: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    dream: Option<String>,
    #[serde(default, skip_serializing_if = "BTreeMap::is_empty")]
    models: BTreeMap<String, String>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    evidence: Vec<u64>,
}
#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
struct Context {
    #[serde(skip)]
    acting_avatar: Option<String>,
    #[serde(skip)]
    shared_voice_delivery: bool,
    revision: u64,
    turn: u64,
    location: String,
    #[serde(default = "atmosphere::legacy_scenery")]
    scenery: bool,
    focus: Option<String>,
    speakers: Vec<String>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    residents: Vec<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    resting: Option<String>,
    /// "long" when the resting avatar wakes from a long rest at a sanctuary.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    rest: Option<String>,
    /// "glimpse" when a long rest produces a dream.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    dream: Option<String>,
    #[serde(default)]
    action: Option<String>,
    entities: Vec<Entity>,
    #[serde(default)]
    events: Vec<String>,
    #[serde(default)]
    conversation: Vec<SpokenLine>,
    #[serde(
        default,
        rename = "elysiumIntroduced",
        skip_serializing_if = "Option::is_none"
    )]
    elysium_introduced: Option<String>,
    #[serde(rename = "elysiumCoordinate", skip_serializing_if = "Option::is_none")]
    elysium_coordinate: Option<crate::card_shared::elysium_coordinate::Coordinate>,
    #[serde(
        default,
        rename = "elysiumTokenScattered",
        skip_serializing_if = "std::ops::Not::not"
    )]
    elysium_token_scattered: bool,
    #[serde(default)]
    outcome: Option<TurnOutcome>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    disclosures: Vec<knowledge::Disclosure>,
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    waking: bool,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    covered: Vec<String>,
    /// Cards the player has yet to reveal, including those outside the scene.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    concealed: Vec<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    occasion: Option<String>,
    #[serde(skip)]
    present: Vec<String>,
    #[serde(skip)]
    images: Vec<String>,
    #[serde(skip)]
    channel: bool,
    #[serde(skip)]
    no_fresh_opener: bool,
    #[serde(skip)]
    elysium_introducer: Option<String>,
}
fn valid(context: &Context) -> bool {
    valid_context(context, false)
}

fn valid_context(context: &Context, private: bool) -> bool {
    let ids: BTreeSet<_> = context.entities.iter().map(|e| e.id.as_str()).collect();
    context.turn <= context.revision
        && context.revision <= 9_007_199_254_740_991
        && context
            .action
            .as_ref()
            .is_none_or(|text| bounded(text, 650))
        && kind(&context.location, "location")
        && ids.contains(context.location.as_str())
        && (1..=8).contains(&context.entities.len())
        && ids.len() == context.entities.len()
        && context.covered.iter().all(|id| ids.contains(id.as_str()))
        && knowledge::valid_concealed(&context.concealed)
        && context.outcome.as_ref().is_none_or(valid_outcome)
        && elysium::valid_coordinates(context)
        && observations::valid(context)
        && knowledge::valid(context)
        && context
            .occasion
            .as_deref()
            .is_none_or(|name| voice_metrics::occasion_label(name).is_some())
        && context.events.len() <= 8
        && context.events.iter().all(|text| bounded(text, 650))
        && context.conversation.len() <= conversation::CHAT_LINES
        && context.conversation.iter().all(|line| {
            kind(&line.actor_id, "avatar")
                && bounded(&line.text, 400)
                && line
                    .witnesses
                    .as_ref()
                    .is_none_or(|ids| ids.len() <= 64 && ids.iter().all(|id| kind(id, "avatar")))
        })
        && context.speakers.len() <= 3
        && (!context.speakers.is_empty()
            || context.scenery
            || context.focus.is_some()
            || (private && !context.residents.is_empty()))
        && context.residents.len() <= context.entities.len()
        && context.residents.iter().collect::<BTreeSet<_>>().len() == context.residents.len()
        && context.residents.iter().all(|id| {
            kind(id, "avatar")
                && ids.contains(id.as_str())
                && !context.speakers.contains(id)
                && !context.covered.contains(id)
        })
        && context.speakers.iter().collect::<BTreeSet<_>>().len() == context.speakers.len()
        && context
            .speakers
            .iter()
            .all(|id| kind(id, "avatar") && ids.contains(id.as_str()))
        && context
            .focus
            .as_ref()
            .is_none_or(|id| kind(id, "item") && ids.contains(id.as_str()))
        && context
            .resting
            .as_ref()
            .is_none_or(|id| context.speakers.first() == Some(id))
        && context
            .rest
            .as_deref()
            .is_none_or(|rest| rest == "long" && context.resting.is_some())
        && context
            .dream
            .as_deref()
            .is_none_or(|dream| DREAMS.contains(&dream) && context.rest.as_deref() == Some("long"))
        && context.entities.iter().all(|e| {
            profiles().get(&e.id).is_some()
                && recital::valid(&e.id, e.poem.as_ref(), context.turn)
                && e.facts.len() <= 16
                && e.facts.iter().all(|s| bounded(s, 240))
                && e.place_evidence.as_ref().is_none_or(|deeds| {
                    kind(&e.id, "avatar")
                        && deeds.len() <= 8
                        && deeds.iter().all(|d| bounded(d, 400))
                        && deeds.join("\n").chars().count() <= 1200
                })
                && between::valid(context, e)
                && senses::valid(e)
                && senses::seed_valid(e)
                && e.perception
                    .as_ref()
                    .is_none_or(|p| kind(&e.id, "avatar") && perception::valid(context, p))
                && e.recall
                    .as_ref()
                    .is_none_or(|r| kind(&e.id, "avatar") && recall::valid(context, &e.id, r))
                && e.previous.as_ref().is_none_or(|s| bounded(s, 400))
                && e.inner_life.as_ref().is_none_or(|life| {
                    kind(&e.id, "avatar")
                        && life.persona.as_ref().is_none_or(|text| bounded(text, 600))
                        && [&life.thoughts, &life.dreams].iter().all(|moments| {
                            moments.len() <= 4
                                && moments.iter().enumerate().all(|(index, m)| {
                                    m.turn <= context.turn
                                        && bounded(&m.text, 400)
                                        && (index == 0 || moments[index - 1].turn < m.turn)
                                })
                        })
                })
                && e.memories.len() <= 8
                && e.memories.iter().all(|m| {
                    m.turn <= context.turn
                        && m.seq
                            .is_none_or(|seq| seq > 0 && seq <= 9_007_199_254_740_991)
                        && ["event", "expression"].contains(&m.kind.as_str())
                        && bounded(&m.text, 650)
                })
                && if kind(&e.id, "avatar") {
                    e.desire.as_ref().is_some_and(|d| {
                        d.items.len() <= 3
                            && d.avatars.len() <= 2
                            && d.items.iter().all(|id| kind(id, "item"))
                            && d.avatars.iter().all(|id| kind(id, "avatar") && id != &e.id)
                            && d.location.as_ref().is_none_or(|id| kind(id, "location"))
                    })
                } else {
                    e.desire.is_none()
                }
        })
}

fn error(status: StatusCode, message: &str) -> Response {
    refusal(status, message, "10")
}
fn busy(message: &str) -> Response {
    refusal(StatusCode::TOO_MANY_REQUESTS, message, BUSY_RETRY_AFTER)
}
fn refusal(status: StatusCode, message: &str, retry_after: &str) -> Response {
    (
        status,
        [("cache-control", "no-store"), ("retry-after", retry_after)],
        Json(json!({"error": message})),
    )
        .into_response()
}
pub(crate) fn same_origin(headers: &HeaderMap) -> bool {
    if headers
        .get("sec-fetch-site")
        .is_some_and(|v| v == "cross-site")
    {
        return false;
    }
    headers.get("origin").is_none_or(|origin| {
        let origin = origin.to_str().unwrap_or("");
        let host = headers
            .get("host")
            .and_then(|h| h.to_str().ok())
            .unwrap_or("");
        !host.is_empty()
            && ["https://", "http://"]
                .iter()
                .any(|prefix| origin.strip_prefix(prefix) == Some(host))
    })
}
/// Whether the authored-text catalog lists a scene module or pack this build
/// does not serve (see `authored::catalog_current`). A stale catalog leaves new rules text out of
/// every prompt, so startup logs it loudly and /meta reports it
/// (`card_game.card_text.catalog_stale`).
pub(crate) fn catalog_stale() -> bool {
    static STALE: OnceLock<bool> = OnceLock::new();
    *STALE.get_or_init(|| {
        let stale = !authored::catalog_current(|path| {
            let file = path.strip_prefix("v2/card-game/")?;
            card_assets::get(file).map(|(_, bytes)| bytes.to_vec())
        });
        if stale {
            tracing::error!(
                feature = "card_text",
                "AUTHORED TEXT CATALOG IS STALE: rebuild it with node \
                 v2/scripts/build-card-authored-text.mjs; new rules sentences are left out \
                 of dialogue prompts until then"
            );
        }
        stale
    })
}

async fn generate(
    State(state): State<TextState>,
    ConnectInfo(peer): ConnectInfo<SocketAddr>,
    headers: HeaderMap,
    app: Option<Extension<crate::AppState>>,
    context: Result<Json<Context>, JsonRejection>,
) -> Response {
    // Every refusal is counted by cause (`voice_scenes::refused`): the
    // three 429s share a status, and none of them reaches a voice call.
    let refuse = |reason, status, message: &str| {
        voice_scenes::refused(reason);
        error(status, message)
    };
    let context = match context {
        Ok(Json(context)) => context,
        Err(rejection) => {
            voice_scenes::refused(if rejection.status() == StatusCode::PAYLOAD_TOO_LARGE {
                "too_large"
            } else {
                "unreadable"
            });
            return rejection.into_response();
        }
    };
    if !same_origin(&headers) {
        return refuse(
            "forbidden",
            StatusCode::FORBIDDEN,
            "Open the card game on this site.",
        );
    }
    if !valid(&context) {
        return refuse("invalid", StatusCode::BAD_REQUEST, untrusted::SCENE_ERROR);
    }
    // `peer` is already the derived client address (see
    // `rate_limit::client_addr`). Check this client's own limits before
    // checking its scene's text or touching shared capacity, so one client
    // can neither hold every permit nor spend the shared budget while
    // another client waits, nor spend the server's time on text matching.
    let client = peer.ip();
    let Some(_client_slot) = state.in_flight.try_enter(client, PER_CLIENT_CONCURRENCY) else {
        voice_scenes::refused("client_busy");
        return busy("Your last story is still being written.");
    };
    {
        let Ok(mut limits) = state.limits.lock() else {
            return refuse(
                "unavailable",
                StatusCode::SERVICE_UNAVAILABLE,
                "The story service is restarting.",
            );
        };
        if !admit(&mut limits, client, Instant::now()) {
            return refuse(
                "rate_limited",
                StatusCode::TOO_MANY_REQUESTS,
                "The story service is taking a short break.",
            );
        }
    }
    let mut context = match screened(context).await {
        Ok(context) => context,
        Err(reason) => return reason.response(),
    };
    let Some(config) = state.ai.as_ref().as_ref() else {
        return refuse(
            "unavailable",
            StatusCode::SERVICE_UNAVAILABLE,
            "Story generation is waiting for its model connection.",
        );
    };
    let Ok(character_models) = state.character_models.as_ref() else {
        return refuse(
            "unavailable",
            StatusCode::SERVICE_UNAVAILABLE,
            "Character voices are waiting for their model settings.",
        );
    };
    let Ok(settings) = state.settings.as_ref() else {
        return refuse(
            "unavailable",
            StatusCode::SERVICE_UNAVAILABLE,
            "Character voices are waiting for valid timing settings.",
        );
    };
    let Ok(_permit) = state.capacity.clone().try_acquire_owned() else {
        voice_scenes::refused("busy");
        return busy("The story service is busy.");
    };
    // Only an admitted scene replaces this client's queued reflections: a
    // refused request must not cancel work, and other clients keep theirs.
    state.background.cancel_client(client);
    let introduction = app.and_then(|Extension(state)| {
        let (actor, target) = elysium::personal_talk(&context, &voiced(&context))?;
        context.acting_avatar = Some(actor);
        Some((state, target, None))
    });
    if headers
        .get("accept")
        .is_some_and(|value| value == "text/event-stream")
    {
        let config = config.clone();
        let character_models = character_models.clone();
        let settings = settings.clone();
        let (sender, receiver) = mpsc::unbounded_channel::<Event>();
        tokio::spawn(async move {
            let _permit = _permit;
            let _client_slot = _client_slot;
            let deltas = sender.clone();
            let emit = |text: &str| untrusted::send_signed_delta(&deltas, &context, text);
            tokio::select! {
                _ = sender.closed() => {},
                result = table_lines(&config, &context, &character_models, &settings, Some(&emit), introduction.as_ref()) => {
                    let event = match result {
                        Ok(mut value) => {
                            untrusted::sign_lines(&mut value, &context);
                            value["type"] = json!("complete");
                            value
                        }
                        Err(_) => json!({"type":"error","message":"The story text did not come."}),
                    };
                    let _ = sender.send(Event::default().data(event.to_string()));
                }
            }
        });
        return (
            [
                ("cache-control", "no-store, no-transform"),
                ("x-accel-buffering", "no"),
            ],
            Sse::new(UnboundedReceiverStream::new(receiver).map(Ok::<_, std::convert::Infallible>)),
        )
            .into_response();
    }
    match table_lines(
        config,
        &context,
        character_models,
        settings,
        None,
        introduction.as_ref(),
    )
    .await
    {
        Ok(mut value) => {
            untrusted::sign_lines(&mut value, &context);
            ([("cache-control", "no-store")], Json(value)).into_response()
        }
        Err(response) => *response,
    }
}

/// One scene: a separate plain-text call for each voiced entity. Private
/// reflections (thought, persona, dream) come from `/card-game/reflections`
/// after the line is shown, so they never delay or fail it (#2016). Shared
/// scenes journal them in a later `reflect` op. The simulation chooses who
/// is voiced and what each one is aware of; this validator decides what is
/// published. Prompts carry only the entity's own words and awareness.
///
/// Every voice stands on its own. An entity whose words fail, or that is
/// still waiting when the scene deadline passes, stays silent and is listed
/// under `omitted`; the others are published. The scene fails only when none
/// of its speakers (or, with no speakers, none of its voices) has words.
async fn table_lines(
    config: &AiConfig,
    context: &Context,
    character_models: &BTreeMap<String, String>,
    settings: &VoiceSettings,
    on_delta: Option<&(dyn Fn(&str) -> bool + Send + Sync)>,
    introduction: Option<&Introduction>,
) -> Result<Value, Box<Response>> {
    let voiced = voiced(context);
    let scene = complete_with_introduction(
        config,
        context,
        character_models,
        settings,
        &voiced,
        false,
        on_delta,
        introduction,
    );
    voice_scenes::run("table", context, &voiced, on_delta.is_some(), scene).await
}

#[cfg(test)]
async fn complete(
    config: &AiConfig,
    context: &Context,
    models: &BTreeMap<String, String>,
    settings: &VoiceSettings,
    on_delta: Option<&(dyn Fn(&str) -> bool + Send + Sync)>,
) -> Result<Value, Box<Response>> {
    table_lines(config, context, models, settings, on_delta, None).await
}

pub(crate) type Introduction = (crate::AppState, String, Option<String>);

async fn complete_selected(
    config: &AiConfig,
    context: &Context,
    character_models: &BTreeMap<String, String>,
    settings: &VoiceSettings,
    voiced: &[String],
    reflections: bool,
    on_delta: Option<&(dyn Fn(&str) -> bool + Send + Sync)>,
) -> Result<Value, Box<Response>> {
    complete_with_introduction(
        config,
        context,
        character_models,
        settings,
        voiced,
        reflections,
        on_delta,
        None,
    )
    .await
}

#[allow(clippy::too_many_arguments)]
async fn complete_with_introduction(
    config: &AiConfig,
    context: &Context,
    character_models: &BTreeMap<String, String>,
    settings: &VoiceSettings,
    voiced: &[String],
    reflections: bool,
    on_delta: Option<&(dyn Fn(&str) -> bool + Send + Sync)>,
    introduction: Option<&Introduction>,
) -> Result<Value, Box<Response>> {
    for model in settings.reflection_model.iter().chain(settings.fallbacks()) {
        let mut tier = config.clone();
        tier.capability_models
            .insert(ModelCapability::WorldContent, model.clone());
        if let Err(failure) = tier.pin_model(ModelCapability::WorldContent) {
            tracing::warn!(feature = "card_voice", model, %failure, "card voice tier needs an eligible model");
            return Err(error(
                StatusCode::SERVICE_UNAVAILABLE,
                "Character voice tiers are waiting for eligible model settings.",
            )
            .into());
        }
    }
    let deadline = tokio::time::Instant::now() + settings.scene_timeout;
    let mut lines = BTreeMap::new();
    // A Talk gives the target the current opener while other voices run alongside.
    match conversation::reply_target(context, voiced) {
        None => {
            let resident = conversation::prepare_resident(
                context,
                introduction,
                deadline - conversation::reply_reserve(settings.scene_timeout),
            )
            .await;
            conversation::voice_lines(
                config,
                context,
                character_models,
                settings,
                deadline,
                voiced,
                on_delta,
                &mut lines,
                resident,
            )
            .await?
        }
        Some((actor, target)) => {
            let others: Vec<String> = voiced
                .iter()
                .filter(|id| **id != actor && **id != target)
                .cloned()
                .collect();
            let mut talk = BTreeMap::new();
            let (left, right) = tokio::join!(
                conversation::voice_lines(
                    config,
                    context,
                    character_models,
                    settings,
                    deadline,
                    &others,
                    on_delta,
                    &mut lines,
                    None,
                ),
                conversation::exchange(
                    config,
                    context,
                    character_models,
                    settings,
                    deadline,
                    (&actor, &target),
                    on_delta,
                    &mut talk,
                    introduction,
                ),
            );
            left?;
            right?;
            lines.extend(talk);
        }
    }
    let mut private = BTreeMap::new();
    if reflections {
        let reflection_ids: Vec<String> = voiced
            .iter()
            .filter(|id| lines.contains_key(*id))
            .cloned()
            .collect();
        let jobs = reflection_ids.into_iter().map(|id| async move {
            let value =
                reflection::generate(config, context, character_models, settings, deadline, &id)
                    .await;
            (id, value)
        });
        let mut results = futures_util::StreamExt::buffer_unordered(
            futures_util::stream::iter(jobs),
            settings.parallel.max(1),
        );
        let _ = tokio::time::timeout_at(deadline, async {
            while let Some((id, value)) = futures_util::StreamExt::next(&mut results).await {
                if let Some(value) = value {
                    private.insert(id, value);
                }
            }
        })
        .await;
    }
    let mut entries = Vec::new();
    for id in voiced {
        let Some(mut line) = lines.remove(id) else {
            continue;
        };
        line.reflection = private.remove(id);
        entries.push(line);
    }
    // Someone the scene needed has to have words, or nothing is published.
    let needed: &[String] = if context.speakers.is_empty() {
        voiced
    } else {
        &context.speakers
    };
    if !entries.iter().any(|entry| needed.contains(&entry.id)) {
        return Err(error(
            StatusCode::BAD_GATEWAY,
            "A character's words need another try.",
        )
        .into());
    }
    let omitted: Vec<_> = context
        .entities
        .iter()
        .filter(|e| !entries.iter().any(|entry| entry.id == e.id))
        .map(|e| e.id.clone())
        .collect();
    let models: BTreeSet<_> = entries.iter().map(|e| e.model.as_str()).collect();
    let model = if models.len() == 1 {
        models
            .into_iter()
            .next()
            .unwrap_or("card-voices-v1")
            .to_string()
    } else {
        "card-voices-v1".to_string()
    };
    Ok(json!({"revision":context.revision,"entries":entries,"omitted":omitted,"model":model}))
}

/// The viewer left mid-scene, so no further line can be streamed.
struct SceneClosed;

impl From<SceneClosed> for Box<Response> {
    fn from(_: SceneClosed) -> Self {
        Box::new(error(
            StatusCode::SERVICE_UNAVAILABLE,
            "The scene has closed.",
        ))
    }
}

/// The checked context and settings for a shared scene's chosen voices.
fn shared_scene(
    scene: &Value,
    actor: &str,
    ids: &[String],
) -> Result<(Context, VoiceSettings), String> {
    let mut context: Context = serde_json::from_value(scene.clone())
        .map_err(|_| "The saved scene needs another moment.")?;
    context.speakers = ids
        .iter()
        .filter(|id| kind(id, "avatar"))
        .cloned()
        .collect();
    if ids.is_empty()
        || !elysium::valid_coordinates(&context)
        || (!context.scenery && ids.contains(&context.location))
        || ids
            .iter()
            .any(|id| !context.entities.iter().any(|e| &e.id == id))
        || !observations::valid(&context)
        || context
            .entities
            .iter()
            .any(|entity| !recital::valid(&entity.id, entity.poem.as_ref(), context.turn))
    {
        return Err("The saved scene needs its requested voices.".into());
    }
    context.acting_avatar = Some(actor.to_string());
    let mut settings = voice_settings()
        .as_ref()
        .map_err(|_| "The story service needs its voice settings.")?
        .clone();
    settings.line_limit = 240;
    Ok((context, settings))
}

/// Generate only the voices chosen by the authenticated shared scene.
pub(crate) async fn shared_lines_with_introduction(
    config: &AiConfig,
    scene: &Value,
    actor: &str,
    ids: &[String],
    models: &BTreeMap<String, String>,
    introduction: Option<&Introduction>,
    voice_delivery: bool,
) -> Result<Value, String> {
    let (mut context, settings) = shared_scene(scene, actor, ids)?;
    context.shared_voice_delivery = voice_delivery;
    // Reflections follow in their own journal op (reflections::shared).
    let scene = complete_with_introduction(
        config,
        &context,
        models,
        &settings,
        ids,
        false,
        None,
        introduction,
    );
    voice_scenes::run("shared", &context, ids, false, scene)
        .await
        .map_err(|_| "The play is saved. Its words need another moment.".into())
}

#[cfg(test)]
async fn shared_lines(
    config: &AiConfig,
    scene: &Value,
    actor: &str,
    ids: &[String],
    models: &BTreeMap<String, String>,
) -> Result<Value, String> {
    shared_lines_with_introduction(config, scene, actor, ids, models, None, false).await
}

/// Generate a validated part with the speaker's configured model and fallback policy.
async fn speak(
    config: &AiConfig,
    context: &Context,
    character_models: &BTreeMap<String, String>,
    settings: &VoiceSettings,
    deadline: tokio::time::Instant,
    id: &str,
    part: Part,
) -> Result<(String, String), ()> {
    speak_with_delivery(
        config,
        context,
        character_models,
        settings,
        deadline,
        id,
        part,
    )
    .await
    .map(|(text, model, _)| (text, model))
}

async fn speak_with_delivery(
    config: &AiConfig,
    context: &Context,
    character_models: &BTreeMap<String, String>,
    settings: &VoiceSettings,
    deadline: tokio::time::Instant,
    id: &str,
    part: Part,
) -> Result<(String, String, Option<&'static str>), ()> {
    let prompt_context = elysium::prompt_context(context);
    let prompt_context = prompt_context.as_ref().unwrap_or(context);
    let prompt_entity = entity(prompt_context, id);
    let remembered = dialogue_memory::prepare(
        config,
        character_models,
        settings,
        deadline,
        prompt_context,
        prompt_entity,
        part,
    )
    .await;
    let prompt_entity = remembered.as_ref().unwrap_or(prompt_entity);
    let system = waking::system(prompt_context, prompt_entity, part);
    let mut check = Check::new(
        context,
        remembered.as_ref().unwrap_or_else(|| entity(context, id)),
        part,
    );
    if part == Part::Line {
        check.limit = settings.line_limit;
        if kind(id, "location") {
            check.limit = check.limit.min(180);
            check.sentences = if atmosphere::narrator(id) { 3 } else { 1 };
        }
    }
    let call = voice_metrics::Call::new(
        id,
        part,
        voice_metrics::Budget::measure(&system, prompt_context, prompt_entity, part),
    )
    .labelled(context);
    let Some(plan) =
        route_policy::RoutePlan::resolve(config, context, character_models, settings, id, part)
    else {
        call.reject("unroutable", None);
        call.silent();
        return Err(());
    };
    let tiers: Vec<_> = plan.links.iter().map(|_| AtomicU8::new(0)).collect();
    let prompt = messages(prompt_context, prompt_entity, part);
    let view = crate::ai_gateway::led(&prompt.lead, &prose(&prompt.assistant));
    let spoken = fallback::run(
        settings,
        deadline,
        plan.links.len(),
        |n: usize, attempt: u8, timeout: Duration| {
            let link = &plan.links[n];
            let (prompt, view) = (&prompt, view.as_str());
            let images = context.images.as_slice();
            let check = &check;
            let call = &call;
            let tier = &tiers[n];
            let plan = &plan;
            call.attempt(&link.model, &link.provider, link.fallback);
            async move {
                let request = ChatCompletionRequest {
                    feature: "card_voice",
                    prompt_version: "card-voice-v7",
                    capability: link.capability,
                    system: &prompt.system,
                    user: &prompt.user,
                    temperature: route_policy::RoutePlan::temperature(part, attempt),
                    max_tokens: plan.max_tokens(link, part, attempt),
                    timeout,
                    max_attempts: 1,
                    referer: crate::ai_gateway::OPENROUTER_APP_REFERER,
                    response_format: None,
                    room_id: None,
                };
                let completion = request_voice_completion(&link.config, request, view, images)
                    .await
                    .map_err(|error| {
                        if error.code() == "inference_invalid_response" {
                            tier.fetch_max(1, Ordering::Relaxed);
                        }
                        call.reject_provider(&error);
                        fallback::Miss::provider(&error, plan.allows_bound_retry(part))
                    })?;
                if plan.model_mismatch(&completion.resolved_model_id) {
                    tier.fetch_max(1, Ordering::Relaxed);
                    call.reject("model_mismatch", Some(&completion.finish_reason));
                    return Err(fallback::Miss::Failed);
                }
                let finished = matches!(completion.finish_reason.as_str(), "stop" | "end_turn");
                let said = check.verdict_with_delivery(&completion.text, finished);
                said.map(|(text, flags, delivery)| {
                    for &reason in &flags {
                        call.flag(reason);
                    }
                    call.spoken(&completion.finish_reason);
                    tier.store(2, Ordering::Relaxed);
                    (text, completion.resolved_model_id.clone(), delivery)
                })
                .map_err(|reason| {
                    tier.fetch_max(1, Ordering::Relaxed);
                    call.reject(reason, Some(&completion.finish_reason));
                    fallback::Miss::of(reason)
                })
            }
        },
        |_, _| call.reject("timeout", None),
    )
    .await;
    for (fallback::Link { model, .. }, tier) in plan.links.iter().zip(&tiers) {
        if let seen @ 1.. = tier.load(Ordering::Relaxed) {
            config.readiness.record_voice_outcome(model, seen == 2);
        }
    }
    if spoken.is_err() {
        call.silent();
    }
    spoken
}

#[cfg(test)]
#[path = "card_narrative/emoji_tests.rs"]
mod emoji_tests;

#[cfg(test)]
#[path = "card_narrative/character_models_tests.rs"]
mod character_models_tests;

#[cfg(test)]
#[path = "card_narrative/tests.rs"]
pub(crate) mod tests;

#[test]
fn legacy_null_hope_is_accepted_but_never_forwarded() {
    let mut value = serde_json::to_value(&tests::context().entities[0]).unwrap();
    value["hope"] = Value::Null;
    let entity: Entity = serde_json::from_value(value.clone()).unwrap();
    let output = serde_json::to_value(entity).unwrap();
    assert!(output.get("hope").is_none());
    value["hope"] = json!({"wish": "To rest.", "next": "Wait."});
    assert!(serde_json::from_value::<Entity>(value).is_err());
}
