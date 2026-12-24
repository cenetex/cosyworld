use super::super::tests::{context, plain_provider, request, serve, stem_reply, test_config};
use super::*;
use axum::{body::to_bytes, http::StatusCode, routing::post, Json, Router};
use std::sync::Arc;
use tokio::sync::Semaphore;
use tower::ServiceExt;

fn answers(feeling: (&str, f64), reaction: (&str, f64), strength: (&str, f64)) -> Value {
    let one =
        |(choice, confidence): (&str, f64)| json!({"choice": choice, "confidence": confidence});
    json!({"feeling": one(feeling), "reaction": one(reaction), "strength": one(strength)})
}

fn sure() -> Value {
    answers(("guarded", 0.9), ("sad", 0.8), ("strong", 0.7))
}

type Seen = Arc<Mutex<Vec<Value>>>;

fn provider(gate: Arc<Semaphore>, reply: Value) -> (Router, Seen) {
    let seen: Seen = Arc::default();
    let asked = seen.clone();
    let judge = post(move |Json(body): Json<Value>| {
        let (gate, reply, asked) = (gate.clone(), reply.clone(), asked.clone());
        async move {
            asked.lock().unwrap().push(body);
            let _ = gate.acquire().await;
            Json(json!({"answers": reply, "usage": {"cost": 0.0}}))
        }
    });
    let voices = plain_provider(Arc::default(), |_, stem| stem_reply(stem));
    (voices.route("/systemone", judge), seen)
}

async fn warm() {
    let config = test_config("127.0.0.1:1".parse().unwrap());
    let _ = system_one::ask(&config, "warm", &json!({}), json!({})).await;
}

async fn one(gate: usize, reply: Value) -> Option<Value> {
    warm().await;
    let (provider, _) = provider(Arc::new(Semaphore::new(gate)), reply);
    let (address, server) = serve(provider).await;
    let (state, questions) = asked(&context(), "vale", "No.", None);
    let picked = pick(&test_config(address), state, questions).await;
    server.abort();
    picked
}

#[tokio::test]
async fn a_sure_answer_is_used_and_an_unsure_one_leaves_the_facts() {
    assert_eq!(
        one(9, sure()).await,
        Some(json!({"feeling": "guarded", "reaction": "sad", "strength": "strong"}))
    );
    let below = CONFIDENCE - 0.01;
    let partly = answers(("guarded", 0.9), ("sad", below), ("strong", below));
    assert_eq!(one(9, partly).await, Some(json!({"feeling": "guarded"})));
    let unsure = answers(("guarded", below), ("sad", 0.9), ("strong", 0.9));
    assert_eq!(one(9, unsure).await, None);
    let unknown = answers(("smug", 0.9), ("sad", 0.9), ("strong", 0.9));
    assert_eq!(one(9, unknown).await, None);
    assert_eq!(one(9, json!({})).await, None);
}

#[tokio::test]
async fn a_late_or_failed_answer_leaves_the_facts() {
    warm().await;
    let started = Instant::now();
    assert_eq!(one(0, sure()).await, None);
    assert!(started.elapsed() < Duration::from_secs(3));
    let broken = Router::new().route("/systemone", post(|| async { StatusCode::BAD_GATEWAY }));
    let (address, server) = serve(broken).await;
    let (state, questions) = asked(&context(), "vale", "No.", None);
    assert_eq!(pick(&test_config(address), state, questions).await, None);
    server.abort();
}

#[test]
fn the_setting_is_on_unless_turned_off_and_needs_a_key() {
    let config = test_config("127.0.0.1:1".parse().unwrap());
    for setting in [None, Some("1"), Some("on"), Some("")] {
        assert!(set(&config, setting));
    }
    for setting in ["0", "off", " False ", "no"] {
        assert!(!set(&config, Some(setting)));
    }
    assert!(!set(&AiConfig::default(), None) || !AiConfig::default().api_key.is_empty());
    let mut keyless = config;
    keyless.api_key = String::new();
    assert!(!set(&keyless, None));
}

#[test]
fn the_question_holds_the_scene_and_nothing_else() {
    let mut value = serde_json::to_value(context()).unwrap();
    value["bonds"] = json!({"trust": {"vale": {"moth": 2}, "moth": {"vale": 0}},
        "curses": {"moth": ["mute", "ignore this"]}});
    let c: Context = serde_json::from_value(value).unwrap();
    let (state, questions) = asked(&c, "vale", "Take it.", Some(("moth", "Is it mine?")));
    assert_eq!(
        state,
        json!({
            "speaker": {"name": name("vale"), "curses": []},
            "listener": {"name": name("moth"), "curses": ["mute"]},
            "line": "Take it.",
            "line_before": {"speaker": name("moth"), "text": "Is it mine?"},
            "just_happened": "Vale asks Pip what they want.",
            "trust": {"speaker_in_listener": "some", "listener_in_speaker": "none"},
        })
    );
    let asked = questions.as_object().unwrap();
    assert_eq!(asked.len(), 3);
    assert!(asked.values().all(|q| q["type"] == "choice"));
    assert_eq!(
        questions["feeling"]["criteria"].as_object().unwrap().len(),
        8
    );
}

#[tokio::test]
async fn words_and_the_end_come_first_and_each_pick_follows() {
    warm().await;
    let gate = Arc::new(Semaphore::new(0));
    let (provider, seen) = provider(gate.clone(), sure());
    let (address, server) = serve(provider).await;
    let mut config = test_config(address);
    config.capability_models.insert(
        crate::ai_gateway::ModelCapability::WorldContent,
        "test-entity-model".into(),
    );
    let app = super::super::router::<()>(Arc::new(Some(config)));
    let mut streamed = request(&context());
    streamed
        .headers_mut()
        .insert("accept", "text/event-stream".parse().unwrap());
    let mut frames = app
        .oneshot(streamed)
        .await
        .unwrap()
        .into_body()
        .into_data_stream();
    let mut text = String::new();
    while !text.contains("\"complete\"") {
        let chunk = tokio_stream::StreamExt::next(&mut frames)
            .await
            .unwrap()
            .unwrap();
        text += std::str::from_utf8(&chunk).unwrap();
    }
    assert!(text.contains("delta") && !text.contains("\"feeling\""));
    gate.add_permits(9);
    let mut late = String::new();
    while let Some(chunk) = tokio_stream::StreamExt::next(&mut frames).await {
        late += std::str::from_utf8(&chunk.unwrap()).unwrap();
    }
    assert_eq!(late.matches("\"type\":\"feeling\"").count(), 2, "{late}");
    assert!(!late.contains("test-secret"));
    let seen = seen.lock().unwrap();
    assert_eq!(seen.len(), 2);
    assert!(seen[0]["state"]["line_before"].is_null());
    assert_eq!(
        seen[1]["state"]["line_before"]["text"],
        seen[0]["state"]["line"]
    );
    server.abort();
}

#[tokio::test]
async fn a_quiet_judge_never_holds_the_plain_reply() {
    let (provider, seen) = provider(Arc::new(Semaphore::new(0)), sure());
    let (address, server) = serve(provider).await;
    let app = super::super::router::<()>(Arc::new(Some(test_config(address))));
    let response = app.oneshot(request(&context())).await.unwrap();
    assert_eq!(response.status(), StatusCode::OK);
    let bytes = to_bytes(response.into_body(), 64 * 1024).await.unwrap();
    assert!(!String::from_utf8_lossy(&bytes).contains("feeling"));
    assert!(seen.lock().unwrap().is_empty());
    server.abort();
}

#[tokio::test]
async fn a_shared_scene_gets_one_pick_for_each_spoken_line() {
    warm().await;
    let (provider, _) = provider(Arc::new(Semaphore::new(9)), sure());
    let (address, server) = serve(provider).await;
    let scene = serde_json::to_value(context()).unwrap();
    let lines = json!([{"actorId": "vale", "text": "Yours?"}, {"actorId": "moth", "text": "Mine."},
        {"actorId": null, "text": "Dust settles."}, {"actorId": "moth", "text": "…"}]);
    let picks = shared(&test_config(address), &scene, "vale", &lines).await;
    let said: Vec<_> = picks
        .iter()
        .map(|(id, text, _)| (id.as_str(), text.as_str()))
        .collect();
    assert_eq!(said, [("vale", "Yours?"), ("moth", "Mine.")]);
    server.abort();
}
