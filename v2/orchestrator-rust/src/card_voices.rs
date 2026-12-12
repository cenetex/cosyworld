//! Spoken card lines on the server's OpenRouter key. A signed-in passkey
//! hears them free; the per-account rate limit and the server's daily voice
//! budget bound the provider calls. In a shared world only a committed scene
//! line is spoken, and the world keeps its clip (`clips`) so every player
//! hears the same audio.

use std::{
    path::Path,
    sync::{Mutex, OnceLock},
    time::{Duration, Instant},
};

use axum::{
    extract::State,
    http::{header, HeaderMap, StatusCode},
    response::{IntoResponse, Response},
    routing::post,
    Json, Router,
};
use base64::Engine;
use serde::Deserialize;
use serde_json::{json, Value};
use sha2::{Digest, Sha256};

use crate::{ai_gateway::AiConfig, AppState};

#[path = "card_voices/allowance.rs"]
mod allowance;
#[path = "card_voices/authority.rs"]
pub(super) mod authority;
#[path = "card_voices/clips.rs"]
mod clips;
#[path = "card_voices/flights.rs"]
mod flights;
#[path = "card_voices/metrics.rs"]
pub(crate) mod metrics;
#[path = "card_voices/nano.rs"]
pub(crate) mod nano;

#[derive(Clone, Copy)]
enum VoiceProvider<'a> {
    OpenRouter(&'a AiConfig),
    Nano(&'a nano::Config),
}

impl<'a> From<&'a AiConfig> for VoiceProvider<'a> {
    fn from(config: &'a AiConfig) -> Self {
        Self::OpenRouter(config)
    }
}

fn voices() -> &'static str {
    cosyworld_orchestrator::card_assets::text("card-game/voices.json")
}
const MAX_TEXT: usize = 400;
const MAX_AUDIO: usize = 2 * 1024 * 1024;

pub(crate) fn router() -> Router<AppState> {
    Router::new().route("/card-game/speech", post(speech))
}

#[derive(Default, Deserialize)]
#[serde(deny_unknown_fields)]
struct Line {
    #[serde(default)]
    speaker: String,
    #[serde(default)]
    text: String,
    /// The shared world the line was said in; absent for the player's own.
    #[serde(default)]
    world: Option<String>,
    /// A committed shared scene and its zero-based line position.
    play: Option<String>,
    line: Option<usize>,
    #[serde(default)]
    occasion: Option<String>,
    #[serde(default)]
    signed: Option<crate::routes::signed_envelope::Envelope>,
}

#[derive(Debug, PartialEq)]
enum Failure {
    Unknown,
    Outsider,
    Provider(String),
    Store(String),
    Spent(&'static str),
}

impl Failure {
    fn label(&self) -> &'static str {
        match self {
            Self::Unknown => "refused",
            Self::Outsider => "outsider",
            Self::Provider(_) => "provider",
            Self::Store(_) => "store",
            Self::Spent(reason) => reason,
        }
    }
}

fn reply(status: StatusCode, body: Value) -> Response {
    (status, [(header::CACHE_CONTROL, "no-store")], Json(body)).into_response()
}

/// A shared world's clip key: the cast revision, speaker and words.
fn clip_id(cast: &Value, speaker: &str, text: &str) -> String {
    let digest =
        Sha256::digest(json!([cast["revision"], cast["model"], speaker, text]).to_string());
    format!("tts:{}", hex(&digest))
}

fn nano_clip_id(
    cast: &Value,
    voice: &Value,
    revision: &str,
    speaker: &str,
    spoken: &str,
) -> String {
    let digest = Sha256::digest(
        json!([
            "chatterbox-nano",
            revision,
            cast["revision"],
            voice["reference_sha256"],
            speaker,
            spoken
        ])
        .to_string(),
    );
    format!("tts:{}", hex(&digest))
}

fn hex(bytes: &[u8]) -> String {
    bytes.iter().map(|b| format!("{b:02x}")).collect()
}

/// The OpenRouter speech body for one character line, with its reference.
fn payload(cast: &Value, speaker: &str, text: &str) -> Option<Value> {
    let voice = cast["voices"].get(speaker)?;
    let (_, reference) = cosyworld_orchestrator::card_assets::get(voice["file"].as_str()?)?;
    let reference = base64::engine::general_purpose::STANDARD.encode(reference);
    Some(json!({
        "model": cast["model"],
        "input": text,
        "instructions": voice["direction"],
        "speed": voice.get("speed").cloned().unwrap_or(json!(1)),
        "response_format": "mp3",
        "input_references": [
            {"type": "input_audio", "input_audio": {"data": format!("data:audio/mpeg;base64,{reference}")}},
            {"type": "text", "text": voice["transcript"]},
        ],
    }))
}

pub(crate) async fn synthesize(config: &AiConfig, body: &Value) -> Result<Vec<u8>, String> {
    let _budget = crate::ai_gateway::enforce_server_paid_daily_limit_estimating(
        config,
        "card_voice",
        crate::ai_gateway::SERVER_PAID_VOICE_ESTIMATE_USD,
    )
    .await
    .map_err(|_| "The server voice budget is spent for today.".to_string())?;
    let response = crate::ai_gateway::shared_http_client()
        .post(format!("{}/audio/speech", config.base_url))
        .timeout(Duration::from_secs(25))
        .bearer_auth(&config.api_key)
        .header("HTTP-Referer", crate::ai_gateway::OPENROUTER_APP_REFERER)
        .header(
            "X-OpenRouter-Title",
            crate::ai_gateway::OPENROUTER_APP_TITLE,
        )
        .json(body)
        .send()
        .await
        .map_err(|_| "The voice provider could not be reached.".to_string())?;
    if !response.status().is_success() {
        return Err(format!(
            "The voice provider answered {}.",
            response.status().as_u16()
        ));
    }
    bounded_audio(response).await
}

async fn bounded_audio(mut response: reqwest::Response) -> Result<Vec<u8>, String> {
    let invalid = || "The voice provider sent no usable audio.".to_string();
    if response
        .content_length()
        .is_some_and(|length| length > MAX_AUDIO as u64)
    {
        return Err(invalid());
    }
    let mut bytes = Vec::new();
    while let Some(chunk) = response.chunk().await.map_err(|_| invalid())? {
        if chunk.len() > MAX_AUDIO - bytes.len() {
            return Err(invalid());
        }
        bytes.extend_from_slice(&chunk);
    }
    if bytes.is_empty() {
        return Err("The voice provider sent no usable audio.".into());
    }
    Ok(bytes)
}

/// Run one store step off the async workers.
async fn store<T: Send + 'static>(
    path: &Path,
    step: impl FnOnce(&mut rusqlite::Connection) -> rusqlite::Result<T> + Send + 'static,
) -> Result<T, Failure> {
    let path = path.to_owned();
    tokio::task::spawn_blocking(move || {
        let mut c = crate::canonical_journal::open_event_store(&path).map_err(|e| e.to_string())?;
        step(&mut c).map_err(|e| e.to_string())
    })
    .await
    .map_err(|e| Failure::Store(e.to_string()))?
    .map_err(Failure::Store)
}

/// Speak one line. A shared world's line must be a committed scene line of
/// a world the account plays in; its clip is kept for the other players.
async fn speak<'a>(
    path: &Path,
    config: impl Into<VoiceProvider<'a>>,
    user: &str,
    line: &Line,
) -> Result<Vec<u8>, Failure> {
    static FLIGHTS: OnceLock<flights::Flights> = OnceLock::new();
    speak_with_flights(
        path,
        config,
        user,
        line,
        FLIGHTS.get_or_init(Default::default),
    )
    .await
}

async fn speak_with_flights<'a>(
    path: &Path,
    config: impl Into<VoiceProvider<'a>>,
    user: &str,
    line: &Line,
    flights: &flights::Flights,
) -> Result<Vec<u8>, Failure> {
    let cast: Value = serde_json::from_str(voices()).map_err(|e| Failure::Store(e.to_string()))?;
    let world = line.world.clone().unwrap_or_default();
    let label = metrics::occasion(!world.is_empty(), line.occasion.as_deref());
    let (speaker, words, delivery) = if world.is_empty() {
        match line.occasion.as_deref() {
            Some("quest") => {}
            Some("chance") if authority::chance_line(&line.speaker, &line.text) => {}
            _ => return Err(Failure::Unknown),
        }
        if !authority::produced(&line.speaker, &line.text, line.signed.as_ref()) {
            return Err(Failure::Unknown);
        }
        (line.speaker.clone(), line.text.clone(), None)
    } else {
        let (w, u) = (world.clone(), user.to_owned());
        let play = line.play.clone().ok_or(Failure::Unknown)?;
        let index = line.line.ok_or(Failure::Unknown)?;
        store(path, move |c| {
            if !clips::plays_in(c, &w, &u)? {
                return Ok(Err(Failure::Outsider));
            }
            Ok(authority::line_with_delivery(c, &w, &play, index)?.ok_or(Failure::Unknown))
        })
        .await??
    };
    let text = words.trim();
    if text.is_empty() || text.chars().count() > MAX_TEXT {
        return Err(Failure::Unknown);
    }
    let config = config.into();
    let (body, id) = match config {
        VoiceProvider::OpenRouter(_) => (
            payload(&cast, &speaker, text).ok_or(Failure::Unknown)?,
            clip_id(&cast, &speaker, text),
        ),
        VoiceProvider::Nano(config) => {
            let voice = cast["voices"].get(&speaker).ok_or(Failure::Unknown)?;
            let spoken = nano::speech_text(&cast, voice, text, delivery.as_deref());
            let id = nano_clip_id(&cast, voice, &config.revision, &speaker, &spoken);
            (nano::payload(voice, &spoken).ok_or(Failure::Unknown)?, id)
        }
    };
    if world.is_empty() {
        return paid(path, config, user, label, &body, text).await;
    }
    let (w, i) = (world.clone(), id.clone());
    if let Some(audio) = store(path, move |c| clips::clip(c, &w, &i)).await? {
        metrics::cached(label);
        return Ok(audio);
    }
    let flight = flights.gate(path, &world, &id)?.lock_owned().await;
    let (w, i) = (world.clone(), id.clone());
    if let Some(audio) = store(path, move |c| clips::clip(c, &w, &i)).await? {
        metrics::cached(label);
        return Ok(audio);
    }
    let audio = paid(path, config, user, label, &body, text).await?;
    store(path, move |c| {
        // A cancelled HTTP request must not release ownership mid-commit.
        let _flight = flight;
        clips::keep(c, &world, &id, &audio)
    })
    .await
}

async fn paid(
    path: &Path,
    config: VoiceProvider<'_>,
    user: &str,
    label: &'static str,
    body: &Value,
    text: &str,
) -> Result<Vec<u8>, Failure> {
    let (u, bytes) = (user.to_owned(), text.len() as u64);
    if let Some(reason) = store(path, move |c| allowance::refused(c, &u, bytes)).await? {
        return Err(Failure::Spent(reason));
    }
    let audio = match config {
        VoiceProvider::OpenRouter(config) => synthesize(config, body).await,
        VoiceProvider::Nano(config) => config.synthesize(body).await,
    }
    .map_err(Failure::Provider)?;
    metrics::made(label, text, audio.len());
    let u = user.to_owned();
    if let Err(failure) = store(path, move |c| allowance::record(c, &u, bytes)).await {
        tracing::warn!(?failure, "card voice allowance not recorded");
    }
    Ok(audio)
}

fn admit(user: &str) -> bool {
    use crate::rate_limit::{RateLimit, RateLimiter};
    static LIMITS: OnceLock<Mutex<RateLimiter>> = OnceLock::new();
    LIMITS
        .get_or_init(|| Mutex::new(RateLimiter::default()))
        .lock()
        .is_ok_and(|mut limits| {
            limits.allow(
                format!("voice:{user}"),
                RateLimit {
                    max_hits: 30,
                    window: Duration::from_secs(60),
                },
                Instant::now(),
            )
        })
}

async fn speech(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(line): Json<Line>,
) -> Response {
    if headers
        .get("sec-fetch-site")
        .is_some_and(|v| v == "cross-site")
    {
        return reply(
            StatusCode::FORBIDDEN,
            json!({"error": "Open the card game on this site."}),
        );
    }
    let Some(user) =
        crate::passkey_access::authenticated_user_id_async(&state.account_auth, &headers)
            .await
            .ok()
            .flatten()
    else {
        return reply(
            StatusCode::UNAUTHORIZED,
            json!({"error": "Sign in with your passkey to hear voices.", "reason": "signed_out"}),
        );
    };
    let provider = state
        .nano_voice
        .as_deref()
        .map(VoiceProvider::Nano)
        .or_else(|| {
            state
                .ai_config
                .as_ref()
                .as_ref()
                .map(VoiceProvider::OpenRouter)
        });
    let (Some(path), Some(config)) = (state.event_store_path.as_deref(), provider) else {
        return reply(
            StatusCode::SERVICE_UNAVAILABLE,
            json!({"error": "Voices are not available on this server."}),
        );
    };
    let label = metrics::occasion(
        line.world.as_deref().is_some_and(|w| !w.is_empty()),
        line.occasion.as_deref(),
    );
    if !admit(&user) {
        metrics::failed(label, "rate_limited");
        return reply(
            StatusCode::TOO_MANY_REQUESTS,
            json!({"error": "Give the voices a moment."}),
        );
    }
    let spoken = speak(path, config, &user, &line).await;
    if let Err(failure) = &spoken {
        metrics::failed(label, failure.label());
    }
    match spoken {
        Ok(audio) => (
            [
                (header::CONTENT_TYPE, "audio/mpeg"),
                (header::CACHE_CONTROL, "no-store"),
            ],
            audio,
        )
            .into_response(),
        Err(Failure::Unknown) => reply(
            StatusCode::BAD_REQUEST,
            json!({"error": "Choose a current character line."}),
        ),
        Err(Failure::Outsider) => reply(
            StatusCode::FORBIDDEN,
            json!({"error": "Join this world to hear its voices."}),
        ),
        Err(Failure::Provider(reason)) => reply(
            StatusCode::BAD_GATEWAY,
            json!({"error": "This voice needs another try.", "detail": reason}),
        ),
        Err(Failure::Spent(reason)) => reply(
            StatusCode::TOO_MANY_REQUESTS,
            json!({"error": "The voices rest until tomorrow.", "reason": reason}),
        ),
        Err(Failure::Store(reason)) => {
            tracing::warn!(%reason, "card voice store unavailable");
            reply(
                StatusCode::SERVICE_UNAVAILABLE,
                json!({"error": "Voices need another moment."}),
            )
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::{
        atomic::{AtomicBool, Ordering},
        Arc,
    };

    async fn provider(fail: Arc<AtomicBool>, seen: Arc<Mutex<Vec<Value>>>) -> AiConfig {
        let app = Router::new().route(
            "/audio/speech",
            post(move |Json(body): Json<Value>| {
                let (fail, seen) = (fail.clone(), seen.clone());
                async move {
                    seen.lock().unwrap().push(body);
                    if fail.load(Ordering::SeqCst) {
                        StatusCode::SERVICE_UNAVAILABLE.into_response()
                    } else {
                        (
                            [(header::CONTENT_TYPE, "audio/mpeg")],
                            vec![255u8, 251, 144],
                        )
                            .into_response()
                    }
                }
            }),
        );
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let address = listener.local_addr().unwrap();
        tokio::spawn(async move { axum::serve(listener, app).await.unwrap() });
        AiConfig {
            api_key: "test-secret".into(),
            base_url: format!("http://{address}"),
            ..AiConfig::default()
        }
    }

    fn open(path: &Path) -> rusqlite::Connection {
        crate::canonical_journal::open_event_store(path).unwrap()
    }

    #[test]
    fn only_the_resident_whose_quest_was_met_on_this_play_is_voiced() {
        let met = json!({"verb":"want_met","actorId":"vale","ownerId":"mara","turn":7});
        let echo = json!({"verb":"want_met","actorId":"vale","ownerId":"echo","turn":6});
        let own = json!({"verb":"want_met","actorId":"vale","ownerId":"vale","turn":7});
        let game = |log: Value| json!({ "log": log });
        let lines =
            json!([{"actorId":"vale"},{"actorId":"mara"},{"actorId":"echo"},{"actorId":null}]);
        let voiced = |game: &Value, actor: &str, turn: Value| {
            authority::quest_residents(game, actor, &turn, &lines)
        };
        assert_eq!(
            voiced(&game(json!([met, echo, own])), "vale", json!(7)),
            vec!["mara".to_string()]
        );
        assert!(voiced(&game(json!([echo, own])), "vale", json!(7)).is_empty());
        assert!(voiced(&game(json!([met])), "vale", Value::Null).is_empty());
        assert!(voiced(&game(json!([met])), "mara", json!(7)).is_empty());
    }

    #[test]
    fn high_level_want_reveal_is_voiced_once_on_talk() {
        let lines = json!([{"actorId":"vale"},{"actorId":"mara"}]);
        let world = |mara_level: u64, learned_turn: u64| {
            json!({
                "actors": {
                    "vale": { "arcana": { "level": 1, "cards": { "arcanum-0": 1 } } },
                    "mara": { "xp": 0, "level": mara_level }
                },
                "log": [{"verb":"talk","actorId":"vale","targetId":"mara","turn":7}],
                "knowledge": {
                    "known": {
                        "vale": {
                            "quest:mara:item:lamp": { "teller": "mara", "learnedTurn": learned_turn }
                        }
                    }
                }
            })
        };
        assert_eq!(
            authority::quest_residents(&world(3, 7), "vale", &json!(7), &lines),
            vec!["mara".to_string()]
        );
        assert!(authority::quest_residents(&world(2, 7), "vale", &json!(7), &lines).is_empty());
        assert!(authority::quest_residents(&world(3, 6), "vale", &json!(7), &lines).is_empty());

        let mut progressed = world(3, 7);
        progressed["actors"]["vale"]["arcana"]["questCount"] = json!(3);
        assert!(authority::quest_residents(&progressed, "vale", &json!(7), &lines).is_empty());
        progressed["actors"]["mara"]["level"] = json!(4);
        assert_eq!(
            authority::quest_residents(&progressed, "vale", &json!(7), &lines),
            vec!["mara".to_string()]
        );
    }

    #[test]
    fn a_line_is_voiced_by_chance_the_same_way_the_client_decides() {
        let fixture: Value =
            serde_json::from_str(include_str!("../../../test/fixtures/voice-chance.json")).unwrap();
        for case in fixture.as_array().unwrap() {
            let (speaker, text) = (
                case["speaker"].as_str().unwrap(),
                case["text"].as_str().unwrap(),
            );
            assert_eq!(
                json!(authority::chance_line(speaker, text)),
                case["voiced"],
                "{text}"
            );
        }
        let c = rusqlite::Connection::open_in_memory().unwrap();
        authority::seed(&c, "Line 51.");
        c.execute(
            "UPDATE card_full_scenes SET content=json_remove(content,'$.quest')",
            [],
        )
        .unwrap();
        c.execute(
            "UPDATE card_full_scenes SET content=json_set(content,'$.lines[1].actorId','moth')",
            [],
        )
        .unwrap();
        assert_eq!(authority::line(&c, "w1", "play-1", 0).unwrap(), None);
        assert_eq!(
            authority::line(&c, "w1", "play-1", 1).unwrap(),
            Some(("moth".into(), "Line 51.".into()))
        );
    }

    fn proof(speaker: &str, text: &str, world: &str) -> crate::routes::signed_envelope::Envelope {
        crate::routes::signed_envelope::keys().sign(crate::routes::signed_envelope::Claims {
            content: crate::routes::signed_envelope::content_hash(text),
            entity: speaker.into(),
            iat: 1,
            kind: "line".into(),
            kid: String::new(),
            rules: "test".into(),
            seq: 1,
            turn: 1,
            world: world.into(),
        })
    }

    #[test]
    fn a_private_line_is_voiced_only_with_the_servers_signature_for_its_speaker() {
        let good = proof("vale", "A fair trade.", "local");
        assert!(authority::produced("vale", "A fair trade.", Some(&good)));
        assert!(!authority::produced("vale", "A fair trade.", None));
        assert!(!authority::produced("mara", "A fair trade.", Some(&good)));
        assert!(!authority::produced("vale", "Say anything.", Some(&good)));
        let shared = proof("vale", "A fair trade.", "w1");
        assert!(!authority::produced("vale", "A fair trade.", Some(&shared)));
        let mut forged = good.clone();
        forged.claims.content = crate::routes::signed_envelope::content_hash("Say anything.");
        assert!(!authority::produced("vale", "Say anything.", Some(&forged)));
        let long = "a".repeat(MAX_TEXT + 1);
        assert!(authority::produced(
            "vale",
            &long,
            Some(&proof("vale", &long, "local"))
        ));
    }

    #[tokio::test]
    async fn a_signed_in_line_is_spoken_free_and_a_failed_voice_is_reported() {
        let path =
            std::env::temp_dir().join(format!("cosyworld-voices-{}.sqlite", crate::random_hex(8)));
        let (fail, seen) = (
            Arc::new(AtomicBool::new(false)),
            Arc::new(Mutex::new(Vec::new())),
        );
        let config = provider(fail.clone(), seen.clone()).await;
        let line = |speaker: &str, text: &str| Line {
            speaker: speaker.into(),
            text: text.into(),
            world: None,
            occasion: Some("quest".into()),
            signed: Some(proof(speaker, text, "local")),
            ..Default::default()
        };
        for occasion in [
            None,
            Some("talk".into()),
            Some("want_met".into()),
            Some("chance".into()),
        ] {
            let other = Line {
                occasion,
                ..line("vale", "A fair trade.")
            };
            assert_eq!(
                speak(&path, &config, "u1", &other).await,
                Err(Failure::Unknown)
            );
        }
        let unsigned = Line {
            signed: None,
            ..line("vale", "A fair trade.")
        };
        let long = "a".repeat(MAX_TEXT + 1);
        for refused in [unsigned, line("vale", &long)] {
            assert_eq!(
                speak(&path, &config, "u1", &refused).await,
                Err(Failure::Unknown)
            );
        }
        assert!(seen.lock().unwrap().is_empty());
        assert!(speak(&path, &config, "u1", &line("vale", "A fair trade."))
            .await
            .is_ok());
        let chance = Line {
            occasion: Some("chance".into()),
            ..line("vale", "A fair trade, 60.")
        };
        assert!(speak(&path, &config, "u1", &chance).await.is_ok());
        let body = seen.lock().unwrap()[0].clone();
        assert_eq!(
            (body["model"].as_str(), body["input"].as_str()),
            (Some("fish-audio/s2.1-pro"), Some("A fair trade."))
        );
        assert!(body["input_references"][0]["input_audio"]["data"]
            .as_str()
            .unwrap()
            .starts_with("data:audio/mpeg;base64,"));
        fail.store(true, Ordering::SeqCst);
        assert!(matches!(
            speak(&path, &config, "u1", &line("mara", "Hello.")).await,
            Err(Failure::Provider(_))
        ));
        assert_eq!(
            speak(&path, &config, "u1", &line("echo", "bong")).await,
            Err(Failure::Unknown)
        );
        open(&path)
            .execute(
                "UPDATE card_voice_days SET clips = ?1 WHERE user = 'u1'",
                [crate::ai_gateway::spend::SERVER_PAID_VOICE_CLIPS_PER_PASSKEY_DAY],
            )
            .unwrap();
        let calls = seen.lock().unwrap().len();
        assert_eq!(
            speak(&path, &config, "u1", &line("vale", "A fair trade.")).await,
            Err(Failure::Spent("passkey_daily"))
        );
        assert_eq!(seen.lock().unwrap().len(), calls);
        let _ = std::fs::remove_file(&path);
    }

    #[tokio::test]
    async fn a_world_voices_only_its_committed_lines_and_every_player_hears_one_clip() {
        let path =
            std::env::temp_dir().join(format!("cosyworld-clips-{}.sqlite", crate::random_hex(8)));
        let c = open(&path);
        c.execute_batch(
            "CREATE TABLE card_members(world TEXT, actor INTEGER, user TEXT, seen INTEGER);
             CREATE TABLE card_bindings(world TEXT, actor INTEGER, user TEXT);
             INSERT INTO card_members VALUES ('w1', 0, 'u1', 0);
             INSERT INTO card_members VALUES ('w2', 0, 'u1', 0);
             INSERT INTO card_bindings VALUES ('w1', 1, 'u2');",
        )
        .unwrap();
        authority::seed(&c, "Again?");
        let (fail, seen) = (
            Arc::new(AtomicBool::new(false)),
            Arc::new(Mutex::new(Vec::new())),
        );
        let config = provider(fail.clone(), seen.clone()).await;
        let line = |text: &str| Line {
            speaker: "vale".into(),
            text: text.into(),
            world: Some("w1".into()),
            play: Some("play-1".into()),
            line: Some(usize::from(text == "Again?")),
            occasion: None,
            signed: None,
        };
        // Missing references, another world's play, and indices outside the
        // recorded exchange never reach the cache or provider.
        for body in [
            json!({"world":"w1","speaker":"vale","text":"Uncommitted words."}),
            json!({"world":"w1","play":"missing","line":0}),
            json!({"world":"w2","play":"play-1","line":0}),
            json!({"world":"w1","play":"play-1"}),
            json!({"world":"w1","play":"play-1","line":2}),
        ] {
            assert_eq!(
                speak(&path, &config, "u1", &serde_json::from_value(body).unwrap()).await,
                Err(Failure::Unknown)
            );
        }
        assert!(
            serde_json::from_value::<Line>(json!({"world":"w1","play":"play-1","line":-1}))
                .is_err()
        );
        let quest = |value: &str| {
            c.execute(
                "UPDATE card_full_scenes SET content=json_set(content,'$.quest',json(?))",
                [value],
            )
            .unwrap()
        };
        for value in ["null", "[]", r#"["mara"]"#] {
            quest(value);
            assert_eq!(
                speak(&path, &config, "u1", &line("Hello.")).await,
                Err(Failure::Unknown)
            );
        }
        quest(r#"["vale"]"#);
        assert!(seen.lock().unwrap().is_empty());
        assert_eq!(
            speak(&path, &config, "u3", &line("Hello.")).await,
            Err(Failure::Outsider),
            "only a world's players hear its voices"
        );
        let mut forged = line("Hello.");
        forged.speaker = "mara".into();
        forged.text = "Words the world never said.".into();
        let first = speak(&path, &config, "u1", &forged).await.unwrap();
        assert_eq!(
            seen.lock().unwrap()[0],
            payload(&serde_json::from_str(voices()).unwrap(), "vale", "Hello.").unwrap()
        );
        let second = speak(&path, &config, "u2", &line("Hello.")).await.unwrap();
        assert_eq!(first, second);
        assert_eq!(seen.lock().unwrap().len(), 1, "the clip is made once");
        let shared = &metrics::snapshot()["by_occasion"]["shared"];
        assert!(shared["clips"].as_u64() >= Some(1) && shared["cache_hits"].as_u64() >= Some(1));
        assert!(shared["text_bytes"].as_u64() >= Some(6));
        // A kept clip still needs a current member and a completed scene.
        c.execute("DELETE FROM card_bindings", []).unwrap();
        assert_eq!(
            speak(&path, &config, "u2", &line("Hello.")).await,
            Err(Failure::Outsider)
        );
        for status in ["waiting", "working", "failed", "cancelled"] {
            c.execute("UPDATE card_full_plays SET status=?", [status])
                .unwrap();
            assert_eq!(
                speak(&path, &config, "u1", &line("Hello.")).await,
                Err(Failure::Unknown)
            );
        }
        c.execute("UPDATE card_full_plays SET status='done'", [])
            .unwrap();
        assert!(speak(&path, &config, "u1", &line("Hello.")).await.is_ok());
        assert_eq!(seen.lock().unwrap().len(), 1);
        fail.store(true, Ordering::SeqCst);
        assert!(matches!(
            speak(&path, &config, "u1", &line("Again?")).await,
            Err(Failure::Provider(_))
        ));
        c.execute("DELETE FROM card_full_scenes", []).unwrap();
        assert_eq!(
            speak(&path, &config, "u1", &line("Hello.")).await,
            Err(Failure::Unknown),
            "deleted lines cannot return kept clips"
        );
        let _ = std::fs::remove_file(&path);
    }
}

#[cfg(test)]
#[path = "card_voices/concurrency_tests.rs"]
mod concurrency_tests;
