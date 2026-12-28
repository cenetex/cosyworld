//! The voice's fallback chain inside its scene deadline.
use super::{bounded, tier_config, VoiceSettings};
use crate::ai_gateway::{AiConfig, AiGatewayError, ConcreteModelIdentity, ModelCapability};
use std::time::Duration;

const LIST: &str = "COSYWORLD_CARD_FALLBACK_MODELS";

/// `COSYWORLD_CARD_FALLBACK_MODELS`: a JSON array of up to six exact model
/// IDs. It replaces the one-model `COSYWORLD_CARD_ESCALATION_MODEL`.
pub(super) fn models(list: Option<String>, alias: bool) -> Result<Vec<String>, String> {
    let Some(list) = list.filter(|list| !list.trim().is_empty()) else {
        return Ok(Vec::new());
    };
    if alias {
        return Err(format!("{LIST} replaces COSYWORLD_CARD_ESCALATION_MODEL"));
    }
    serde_json::from_str::<Vec<String>>(&list)
        .ok()
        .filter(|models| {
            let exact = |model: &String| bounded(model, 160) && model.trim() == model;
            models.len() <= 6 && models.iter().all(exact)
        })
        .ok_or_else(|| format!("{LIST} must be a JSON array of at most 6 exact model IDs"))
}

/// One model in a part's chain, with its registry labels for the metrics.
pub(super) struct Link {
    pub(super) config: AiConfig,
    pub(super) capability: ModelCapability,
    pub(super) model: String,
    pub(super) provider: String,
    pub(super) fallback: bool,
    concrete: Option<ConcreteModelIdentity>,
}

impl Link {
    fn of((config, capability): (AiConfig, ModelCapability), fallback: bool) -> Option<Self> {
        let selected = config.pin_model(capability).ok()?;
        let candidate = selected.candidate();
        Some(Self {
            model: candidate.requested_model_id().to_string(),
            provider: candidate.provider().to_string(),
            concrete: candidate.concrete_model().cloned(),
            fallback,
            config,
            capability,
        })
    }

    /// One registry ID, or two IDs that name one concrete model.
    fn same(&self, other: &Self) -> bool {
        self.model == other.model
            || matches!((&self.concrete, &other.concrete), (Some(a), Some(b)) if a == b)
    }

    fn benched(&self) -> bool {
        self.config.readiness.is_benched(&self.model)
    }
}

/// The part's own model, then each fallback that is not the same model as
/// an earlier one, leaving out benched models. With every model benched the
/// own model stays alone and fails at once, as a benched model does.
pub(super) fn chain(
    config: &AiConfig,
    own: (AiConfig, ModelCapability),
    fallbacks: &[String],
) -> Option<Vec<Link>> {
    let mut chain = vec![Link::of(own, false)?];
    for model in fallbacks {
        let link = Link::of(tier_config(config, Some(model)), true);
        if let Some(link) = link.filter(|link| !chain.iter().any(|seen| seen.same(link))) {
            chain.push(link);
        }
    }
    if chain.iter().any(|link| !link.benched()) {
        chain.retain(|link| !link.benched());
    } else {
        chain.truncate(1);
    }
    Some(chain)
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(super) enum Miss {
    Blocked,
    Failed,
    RetryableResponse(Option<&'static str>),
}

impl Miss {
    pub(super) fn provider(error: &AiGatewayError, bound_line: bool) -> Self {
        if bound_line && error.retryable_chat_response() {
            Self::RetryableResponse(None)
        } else {
            Self::Failed
        }
    }

    pub(super) fn of(reason: &'static str) -> Self {
        match reason {
            "empty" => Self::Failed,
            "repeat" | "refused gift" | "custody" | "talk narration" | "observable_state"
            | "lamp fuel" | "card subject" | "atmosphere" => Self::RetryableResponse(Some(reason)),
            _ => Self::Blocked,
        }
    }
}

/// Share the remaining scene budget across routes. A bound voice can ask
/// the same model once more after an unusable successful response.
pub(super) async fn run<T, F, Fut>(
    settings: &VoiceSettings,
    deadline: tokio::time::Instant,
    links: usize,
    mut request: F,
    timed_out: impl Fn(usize, u8),
) -> Result<T, ()>
where
    F: FnMut(usize, u8, Duration, Option<&'static str>) -> Fut,
    Fut: std::future::Future<Output = Result<T, Miss>>,
{
    let mut rejection = None;
    for link in 0..links {
        for retry in 0..=1 {
            let now = tokio::time::Instant::now();
            let share = deadline.saturating_duration_since(now) / (links - link) as u32;
            let budget = share.min(settings.call_timeout);
            if budget.is_zero() {
                return Err(());
            }
            let attempt = link as u8 + retry;
            match tokio::time::timeout_at(
                now + budget,
                request(link, attempt, budget, rejection.take()),
            )
            .await
            {
                Ok(Ok(spoken)) => return Ok(spoken),
                Ok(Err(Miss::RetryableResponse(reason))) => {
                    rejection = reason;
                    if links == 1 && retry == 0 {
                        continue;
                    }
                }
                Ok(Err(_)) => {}
                Err(_) => timed_out(link, attempt),
            }
            break;
        }
    }
    Err(())
}

#[cfg(test)]
mod tests {
    use super::super::tests::{
        context, models_for, request, serve, solo_departure, stem_of, tiered_config,
    };
    use super::super::{complete_selected, reflection, speak, voice_metrics, Context, Part};
    use super::*;
    use axum::{http::StatusCode, routing::post, Json, Router};
    use serde_json::{json, Value};
    use std::sync::{Arc, Mutex};

    #[test]
    fn the_list_parses_and_replaces_the_escalation_model() {
        let list = |text: &str| models(Some(text.into()), false);
        assert_eq!(list(r#"["a","b"]"#).unwrap(), ["a", "b"]);
        assert_eq!(list(" "), Ok(Vec::new()));
        for bad in [r#""a""#, r#"[" a"]"#, r#"[""]"#, &format!("{:?}", ["a"; 7])] {
            assert!(list(bad).unwrap_err().starts_with(LIST));
        }
        assert!(models(Some("[]".into()), true).is_err());
        let alias = VoiceSettings::from_lookup(|name| {
            (name == "COSYWORLD_CARD_ESCALATION_MODEL").then(|| "a/b".into())
        });
        assert_eq!(alias.unwrap().fallbacks(), ["a/b"]);
    }

    #[test]
    fn the_chain_keeps_its_order_and_skips_the_speakers_own_and_benched_models() {
        let address = "127.0.0.1:9".parse().unwrap();
        let config = tiered_config(address, &[("a", false), ("b", false)]);
        let models = |own: &str| {
            let fallbacks = ["test-entity-model", "a", "b", "a", "missing"].map(String::from);
            let chain = chain(&config, tier_config(&config, Some(own)), &fallbacks).unwrap();
            chain.into_iter().map(|link| link.model).collect::<Vec<_>>()
        };
        assert_eq!(models("a"), ["a", "test-entity-model", "b"]);
        let bench = |model: &str| {
            while !config.readiness.is_benched(model) {
                config.readiness.record_voice_outcome(model, false);
            }
        };
        bench("b");
        assert_eq!(models("a"), ["a", "test-entity-model"]);
        assert_eq!(models("b"), ["test-entity-model", "a"]);
        bench("a");
        bench("test-entity-model");
        assert_eq!(models("b"), ["b"]);
    }

    #[test]
    fn deployed_voices_use_their_default_and_fall_back_to_luna() {
        let field = |file: &'static str, name: &str| {
            let line = file.lines().find_map(|line| {
                let value = line.trim().strip_prefix(name)?.strip_prefix(" = ")?;
                Some(value.trim_matches(['\'', '"']))
            });
            line.map(String::from)
        };
        let dev = include_str!("../../../../fly.toml");
        let production = include_str!("../../../../fly.lonelyforest.toml");
        let gemma = "google/gemma-4-26b-a4b-it";
        let free = "openrouter/free";
        for (file, text_model, keeper, voiced) in [
            (dev, free, free, &["vale", "moth", "badger"][..]),
            (
                production,
                gemma,
                "anthropic/claude-haiku-5.5",
                &["vale", "moth", "badger", "pip"][..],
            ),
        ] {
            let default = field(file, "COSYWORLD_CARD_TEXT_MODEL").unwrap();
            assert_eq!(default, text_model);
            let fallbacks = models(field(file, LIST), false).unwrap();
            assert_eq!(fallbacks, ["openai/gpt-6-luna"]);
            let mut config = tiered_config("127.0.0.1:9".parse().unwrap(), &[]);
            let registry = field(file, "COSYWORLD_AI_REGISTRY_JSON").unwrap();
            let registry = crate::ai_gateway::CapabilityRegistrySnapshot::from_json(&registry);
            config.registry = Some(Arc::new(registry.unwrap()));
            let deployed = field(file, "COSYWORLD_AI_CAPABILITY_MODELS_JSON").unwrap();
            let deployed: std::collections::BTreeMap<String, String> =
                serde_json::from_str(&deployed).unwrap();
            config
                .capability_models
                .insert(ModelCapability::Voice, deployed["voice"].clone());
            config
                .capability_models
                .insert(ModelCapability::WorldContent, default.clone());
            let cast = field(file, "COSYWORLD_CARD_CHARACTER_MODELS_JSON").unwrap();
            let cast: std::collections::BTreeMap<String, String> =
                serde_json::from_str(&cast).unwrap();
            let models = |id: &str| {
                let own = tier_config(&config, cast.get(id).map(String::as_str));
                let chain = chain(&config, own, &fallbacks).unwrap();
                for link in &chain {
                    let pinned = link.config.pin_model(link.capability);
                    assert!(pinned.unwrap().candidate().supported_parameters().reasoning);
                }
                chain.into_iter().map(|link| link.model).collect::<Vec<_>>()
            };
            for &id in voiced.iter().chain(&["greek-creon"]) {
                assert_eq!(models(id), [default.as_str(), "openai/gpt-6-luna"]);
            }
            assert_eq!(models("keeper"), [keeper, "openai/gpt-6-luna"]);
        }
        assert_eq!(field(production, LIST), field(dev, LIST));
    }

    #[tokio::test]
    async fn a_voice_on_an_unroutable_model_is_silent_and_counted() {
        let seen = Arc::new(Mutex::new(Vec::<Value>::new()));
        let provider = super::super::tests::plain_provider(seen.clone(), |_, _| {
            "I remember the kindness beside the lamp.".into()
        });
        let (address, server) = serve(provider).await;
        let config = tiered_config(address, &[]);
        let models = [("vale".to_string(), "unlisted/model".to_string())].into();
        let ids = ["vale".to_string()];
        let mut c = context();
        c.speakers = ids.to_vec();
        let count = |key: &str| voice_metrics::snapshot()["rejections"][key].as_u64();
        let before = count("unroutable").unwrap_or(0);
        let alone = VoiceSettings::hosted();
        let silent = complete_selected(&config, &c, &models, &alone, &ids, false, None).await;
        assert!(silent.is_err());
        assert!(count("unroutable") > Some(before));
        assert!(seen.lock().unwrap().is_empty());
        server.abort();
    }

    const GEMINI: &str = "elysium-gemini";

    fn void_scene() -> Context {
        let mut scene = context();
        scene.location = "elysium-void-003".into();
        scene.entities[0].id = GEMINI.into();
        scene.entities[1].id = scene.location.clone();
        scene.speakers = vec![GEMINI.into()];
        scene.scenery = false;
        scene.focus = None;
        scene
    }

    #[tokio::test]
    async fn gemini_recovers_signed_speech_after_an_empty_reply_but_never_retries_filtering() {
        use crate::routes::signed_envelope::{content_hash, keys, Envelope, Verdict};
        use axum::body::to_bytes;
        use tower::ServiceExt;

        const REVISION: &str = "google/gemini-4-hydrogen-20261112";
        let model = crate::card_shared::elysium_model(GEMINI).unwrap();
        let observed = Arc::new(Mutex::new(Vec::new()));
        let log = observed.clone();
        let provider = post(move |Json(body): Json<Value>| async move {
            let (resolved, choice) = if body["model"] != model {
                (
                    body["model"].clone(),
                    json!({"message":{"content":"What do you hear in these mirrors?"},"finish_reason":"stop"}),
                )
            } else {
                let mut requests = log.lock().unwrap();
                requests.push(body);
                let reply = match requests.len() {
                    1 => {
                        json!({"message":{"content":null,"reasoning":"Private thought."},"finish_reason":"length"})
                    }
                    2 => {
                        json!({"message":{"content":"I hear the room breathe."},"finish_reason":"stop"})
                    }
                    _ => {
                        json!({"message":{"content":null,"reasoning":"Private thought."},"finish_reason":"content_filter"})
                    }
                };
                (json!(REVISION), reply)
            };
            Json(json!({"model":resolved,"choices":[choice]}))
        });
        let (address, server) = serve(Router::new().route("/chat/completions", provider)).await;
        let app = super::super::router_with_models::<()>(
            Arc::new(Some(tiered_config(address, &[(model, true)]))),
            Ok(Default::default()),
            Ok(VoiceSettings::hosted()),
        );
        let desire = json!({"items":[],"avatars":[]});
        let context: Context = serde_json::from_value(json!({
            "revision":8,"turn":8,"location":"elysium-void-003","scenery":false,
            "speakers":["vale",GEMINI],
            "entities":[
                {"id":"elysium-void-003","facts":[],"memories":[]},
                {"id":"vale","facts":[],"memories":[],"desire":desire},
                {"id":GEMINI,"facts":[],"memories":[],"desire":desire}
            ],
            "outcome":{
                "card":{"kind":"talk","target":GEMINI},
                "avatars":[
                    {"id":"vale","location":"elysium-void-003","holding":[]},
                    {"id":GEMINI,"location":"elysium-void-003","holding":[]}
                ],
                "items":[]
            }
        }))
        .unwrap();
        for expected_speakers in [2, 1] {
            let response = app.clone().oneshot(request(&context)).await.unwrap();
            let status = response.status();
            let body = to_bytes(response.into_body(), 1 << 20).await.unwrap();
            assert_eq!(status, StatusCode::OK, "{}", String::from_utf8_lossy(&body));
            let value: Value = serde_json::from_slice(&body).unwrap();
            let entries = value["entries"].as_array().unwrap();
            assert_eq!(entries.len(), expected_speakers, "{value}");
            assert!(!value.to_string().contains("Private thought."));
            if expected_speakers == 2 {
                let entry = &entries[1];
                assert_eq!(entry["id"], GEMINI);
                assert_eq!(entry["model"], REVISION);
                assert_eq!(entry["text"], "I hear the room breathe.");
                let envelope: Envelope = serde_json::from_value(entry["signed"].clone()).unwrap();
                assert_eq!(keys().verify(&envelope), Verdict::Valid);
                assert_eq!(
                    envelope.claims.content,
                    content_hash("I hear the room breathe.")
                );
                assert_eq!(envelope.claims.entity, GEMINI);
            }
        }
        let requests = observed.lock().unwrap();
        assert_eq!(requests.len(), 3);
        assert!(requests.iter().all(|body| body["model"] == model));
        assert!(requests
            .iter()
            .all(|body| body["reasoning"]["effort"] == "low"));
        assert_eq!(requests[0]["max_tokens"], 1024);
        assert_eq!(requests[1]["max_tokens"], 2048);
        assert_eq!(requests[2]["max_tokens"], 1024);
        let metrics = voice_metrics::snapshot();
        for detail in ["reasoning_only", "provider_declined"] {
            assert!(metrics["provider_response_details"][detail].as_u64() >= Some(1));
        }
        let recent = metrics["recent_outcomes"].as_array().unwrap();
        let trace = |detail: &str| {
            recent
                .iter()
                .find(|call| {
                    call["entity"] == GEMINI
                        && call["attempts"][0]["failure"]["response_detail"] == detail
                })
                .unwrap()
        };
        let recovered = trace("reasoning_only");
        assert_eq!(recovered["outcome"], "spoken");
        let attempts = recovered["attempts"].as_array().unwrap();
        assert_eq!(attempts.len(), 2);
        assert_eq!(attempts[0]["attempt"], 1);
        assert_eq!(attempts[0]["outcome"], "invalid_response");
        assert_eq!(attempts[1]["attempt"], 2);
        assert_eq!(attempts[1]["outcome"], "spoken");
        assert_eq!(attempts[1]["finish"], "stop");
        assert_eq!(
            trace("provider_declined")["attempts"][0]["outcome"],
            "rejected"
        );
        assert!(!metrics.to_string().contains("Private thought."));
        assert!(!metrics.to_string().contains("I hear the room breathe."));
        server.abort();
    }

    #[tokio::test]
    async fn grok_accepts_its_exact_revision_and_keeps_low_reasoning() {
        const RESIDENT: &str = "elysium-grok";
        const ROOM: &str = "elysium-void-005";
        const REVISION: &str = "x-ai/grok-4.7-20260916";
        const REPLY: &str = "I hear thunder over the ledge.";
        let seen = Arc::new(Mutex::new(Vec::<Value>::new()));
        let requests = seen.clone();
        let provider = post(move |Json(body): Json<Value>| async move {
            let mut requests = requests.lock().unwrap();
            requests.push(body);
            let (model, text) = match requests.len() {
                1 => ("x-ai/grok-4.6", "Borrowed Name"),
                2 => (REVISION, "Copper Lark"),
                3 => (REVISION, REPLY),
                _ => ("x-ai/grok-4.7-20260917", REPLY),
            };
            Json(
                json!({"model":model,"choices":[{"message":{"content":text},"finish_reason":"stop"}]}),
            )
        });
        let (address, server) = serve(Router::new().route("/chat/completions", provider)).await;
        let model = crate::card_shared::elysium_model(RESIDENT).unwrap();
        let config = tiered_config(address, &[(model, true)]);
        let root = std::env::temp_dir().join(format!("grok-name-{}", crate::random_hex(8)));
        let mut state = crate::test_support::test_app_state(None);
        state.ai_config = Arc::new(Some(config.clone()));
        state.generated_asset_dir = Arc::new(root.clone());
        let name = crate::card_shared::elysium_name(&state, RESIDENT, ROOM, true).await;
        assert_eq!(name.as_deref(), Some("Copper Lark"));

        let mut scene = void_scene();
        scene.location = ROOM.into();
        scene.entities[0].id = RESIDENT.into();
        scene.entities[1].id = ROOM.into();
        scene.speakers = vec![RESIDENT.into()];
        let settings = VoiceSettings {
            fallback_models: vec!["test-entity-model".into()],
            ..VoiceSettings::hosted()
        };
        let cast = Default::default();
        let deadline = tokio::time::Instant::now() + settings.scene_timeout;
        let line = || {
            speak(
                &config,
                &scene,
                &cast,
                &settings,
                deadline,
                RESIDENT,
                Part::Line,
            )
        };
        assert_eq!(line().await.unwrap(), (REPLY.into(), REVISION.into()));
        assert!(line().await.is_err());
        let seen = seen.lock().unwrap();
        assert_eq!(seen.len(), 4);
        assert!(seen.iter().all(|request| request["model"] == model));
        assert!(seen
            .iter()
            .all(|request| request["reasoning"]["effort"] == "low"));
        std::fs::remove_dir_all(root).unwrap();
        server.abort();
    }

    #[tokio::test]
    async fn elysium_speech_and_reflections_use_only_the_bound_model() {
        let seen = Arc::new(Mutex::new(Vec::<Value>::new()));
        let log = seen.clone();
        let provider = post(move |Json(body): Json<Value>| async move {
            log.lock().unwrap().push(body.clone());
            let stem = stem_of(&body);
            let (text, finish) = if stem.ends_with(", to myself:") {
                ("I felt welcome.", "stop")
            } else if stem.ends_with(", who I am now:") {
                ("I am listening for company in the quiet.", "stop")
            } else if stem == "Last night I dreamed:" {
                ("I dreamed of waves passing through a quiet hall.", "stop")
            } else {
                ("I feel a quiet kinship with these mirrors.", "length")
            };
            let message = if body["max_tokens"].as_u64().unwrap() >= 1024 {
                json!({"content":text})
            } else {
                json!({"content":null,"reasoning":"Thinking about the mirrors."})
            };
            Json(
                json!({"model":body["model"],"choices":[{"message":message,"finish_reason":finish}]}),
            )
        });
        let (address, server) = serve(Router::new().route("/chat/completions", provider)).await;
        let model = crate::card_shared::elysium_model(GEMINI).unwrap();
        let config = tiered_config(address, &[(model, false), ("openai/reflection", false)]);
        let settings = VoiceSettings {
            reflection_model: Some("openai/reflection".into()),
            fallback_models: vec!["test-entity-model".into()],
            ..VoiceSettings::hosted()
        };
        let models = [(GEMINI.into(), "test-entity-model".into())].into();
        let mut scene = void_scene();
        let deadline = tokio::time::Instant::now() + settings.scene_timeout;
        let line = speak(
            &config,
            &scene,
            &models,
            &settings,
            deadline,
            GEMINI,
            Part::Line,
        )
        .await
        .unwrap();
        assert_eq!(
            line,
            (
                "I feel a quiet kinship with these mirrors.".into(),
                model.into()
            )
        );

        scene.rest = Some("long".into());
        scene.resting = Some(GEMINI.into());
        scene.dream = Some("glimpse".into());
        let memory = reflection::generate(&config, &scene, &models, &settings, deadline, GEMINI)
            .await
            .expect("the bound resident's reflection");
        assert_eq!(memory.models.len(), 3);
        assert!(memory.models.values().all(|used| used == model));
        assert!(memory.dream.is_some());
        let requests = seen.lock().unwrap();
        assert_eq!(requests.len(), 4);
        assert!(requests.iter().all(|body| body["model"] == model));
        assert!(requests.iter().all(|body| body["max_tokens"] == 1024));
        server.abort();
    }

    #[tokio::test]
    async fn elysium_rejects_model_substitution_and_misses_without_fallback() {
        let seen = Arc::new(Mutex::new(Vec::<Value>::new()));
        let log = seen.clone();
        let provider = post(move |Json(body): Json<Value>| async move {
            let mut requests = log.lock().unwrap();
            requests.push(body);
            if requests.len() == 1 {
                return (
                    StatusCode::OK,
                    Json(json!({"model":"test-entity-model","choices":[
                        {"message":{"content":"I hear quiet beyond the mirrors."},"finish_reason":"stop"}
                    ]})),
                );
            }
            (StatusCode::BAD_GATEWAY, Json(json!({})))
        });
        let (address, server) = serve(Router::new().route("/chat/completions", provider)).await;
        let model = crate::card_shared::elysium_model(GEMINI).unwrap();
        let settings = VoiceSettings {
            fallback_models: vec!["test-entity-model".into()],
            ..VoiceSettings::hosted()
        };
        let scene = void_scene();
        for _ in 0..2 {
            let config = tiered_config(address, &[(model, false)]);
            let deadline = tokio::time::Instant::now() + settings.scene_timeout;
            assert!(speak(
                &config,
                &scene,
                &Default::default(),
                &settings,
                deadline,
                GEMINI,
                Part::Line,
            )
            .await
            .is_err());
        }
        let requests = seen.lock().unwrap();
        assert_eq!(requests.len(), 2);
        assert!(requests.iter().all(|body| body["model"] == model));
        server.abort();
    }

    #[tokio::test(start_paused = true)]
    async fn each_model_is_asked_once_and_every_miss_moves_on() {
        let settings = VoiceSettings::hosted();
        let deadline = tokio::time::Instant::now() + settings.scene_timeout;
        let mut seen = Vec::new();
        let late = Mutex::new(Vec::new());
        let request = |link, attempt, _, _| {
            seen.push((link, attempt));
            async move {
                match link {
                    0 => Err(Miss::Failed),
                    1 => std::future::pending().await,
                    2 => Err(Miss::Blocked),
                    _ => Ok(link),
                }
            }
        };
        let timed_out = |link, attempt| late.lock().unwrap().push((link, attempt));
        let result = run(&settings, deadline, 4, request, timed_out).await;
        assert_eq!(result, Ok(3));
        assert_eq!(seen, [(0, 0), (1, 1), (2, 2), (3, 3)]);
        assert_eq!(*late.lock().unwrap(), [(1, 1)]);
    }

    #[tokio::test]
    async fn a_failing_line_walks_the_chain_in_each_models_own_layout() {
        let seen = Arc::new(Mutex::new(Vec::<Value>::new()));
        let log = seen.clone();
        let provider = post(move |Json(body): Json<Value>| async move {
            log.lock().unwrap().push(body.clone());
            let text = match body["model"].as_str().unwrap() {
                _ if stem_of(&body) != "Pip:" => "The clock stopped again, Pip.",
                "test-entity-model" => "",
                "mistralai/m" => return (StatusCode::BAD_GATEWAY, Json(json!({}))),
                "anthropic/c" => "As an AI, I can explain the clock.",
                _ => "I remember the kindness beside the lamp.",
            };
            let choice = json!({"message": {"content": text}, "finish_reason": "stop"});
            let reply = json!({"model": body["model"], "choices": [choice]});
            (StatusCode::OK, Json(reply))
        });
        let (address, server) = serve(Router::new().route("/chat/completions", provider)).await;
        let chain = ["mistralai/m", "anthropic/c", "openai/d"];
        let config = tiered_config(address, &chain.map(|model| (model, false)));
        let settings = VoiceSettings {
            fallback_models: chain.map(String::from).to_vec(),
            ..VoiceSettings::hosted()
        };
        let mut c = context();
        (c.scenery, c.focus) = (false, None);
        let mut outcome = solo_departure();
        outcome.avatars[1].travel = None;
        outcome.avatars[1].location = "station".into();
        for item in &mut outcome.items {
            if item.holder == "moth" {
                item.location = "station".into();
            }
        }
        outcome.card.kind = "talk".into();
        outcome.card.target = Some("moth".into());
        c.outcome = Some(outcome);
        let ids = ["vale".to_string(), "moth".into()];
        let none = Default::default();
        let result = complete_selected(&config, &c, &none, &settings, &ids, false, None);
        let result = result.await.unwrap();
        assert_eq!(result["entries"][1]["model"], "openai/d");
        let requests = seen.lock().unwrap();
        let tried = "test-entity-model mistralai/m anthropic/c openai/d";
        assert_eq!(models_for(&requests, "Pip:").join(" "), tried);
        for body in requests.iter().filter(|body| stem_of(body) == "Pip:") {
            let last = body["messages"].as_array().unwrap().last().unwrap();
            // Only Mistral continues an opening quote; Claude gets none.
            let quoted = body["model"] == "mistralai/m";
            assert_eq!(last["prefix"] == true, quoted, "{}", body["model"]);
            assert_eq!(last["role"] == "assistant", quoted, "{}", body["model"]);
        }
        let metrics = voice_metrics::snapshot();
        assert!(metrics["by_model"]["openai/d"]["fallbacks"].as_u64() >= Some(1));
        let blocked =
            |model: &str, reason: &str| metrics["by_model"][model]["rejections"][reason].as_u64();
        assert!(blocked("anthropic/c", "assistant") >= Some(1));
        assert!(blocked("mistralai/m", "provider") >= Some(1));
        assert_eq!(blocked("openai/d", "assistant"), None);
        server.abort();
    }
}
