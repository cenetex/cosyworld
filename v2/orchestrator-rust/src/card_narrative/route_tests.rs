use super::super::*;
use super::{
    bard_context, bell_context, context, dream_due, error_text, plain_provider, prompt_of, request,
    request_from, scene_and_growth, solo_departure, stem_of, stem_reply, test_config, turn_of,
    EARNED_VERSE, POEM_FACT,
};
use axum::body::{to_bytes, Body};
use tower::ServiceExt;

#[tokio::test]
async fn bard_comments_freely_on_the_full_poem_in_plain_and_shared_speech() {
    let seen = Arc::new(Mutex::new(Vec::<Value>::new()));
    let bard_stem = format!("{}:", name("greek-rhapsode"));
    let target = bard_stem.clone();
    let provider = plain_provider(seen.clone(), move |_, stem| {
        if stem == target {
            "I hear a hard choice in those lines.".into()
        } else {
            "I hear you.".into()
        }
    });
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let address = listener.local_addr().unwrap();
    let server = tokio::spawn(async move {
        axum::serve(listener, provider).await.unwrap();
    });
    let c = bard_context();
    let ids = vec!["vale".into(), "greek-rhapsode".into()];
    let published = Mutex::new(Vec::new());
    let emit = |text: &str| {
        published.lock().unwrap().push(text.to_string());
        true
    };
    let result = complete_selected(
        &test_config(address),
        &c,
        &BTreeMap::new(),
        &VoiceSettings::hosted(),
        &ids,
        false,
        Some(&emit),
    )
    .await
    .unwrap();
    assert_eq!(result["entries"].as_array().unwrap().len(), 2);
    assert_eq!(
        result["entries"][1]["text"],
        "I hear a hard choice in those lines."
    );
    let output = published.lock().unwrap().join(" ");
    assert!(output.contains("I hear a hard choice"));
    let shared = shared_lines(
        &test_config(address),
        &serde_json::to_value(&c).unwrap(),
        "vale",
        &ids,
        &BTreeMap::new(),
    )
    .await
    .unwrap();
    assert_eq!(shared["entries"].as_array().unwrap().len(), 2);
    assert_eq!(shared["entries"][0]["id"], "vale");
    assert_eq!(
        shared["entries"][1]["text"],
        "I hear a hard choice in those lines."
    );
    let requests = seen.lock().unwrap();
    let bard: Vec<_> = requests
        .iter()
        .filter(|r| stem_of(r) == bard_stem)
        .collect();
    assert_eq!(bard.len(), 2);
    assert!(bard
        .iter()
        .all(|r| r["temperature"].as_f64().unwrap() > 0.0 && r.get("response_format").is_none()));
    assert!(bard
        .iter()
        .all(|request| prompt_of(request).contains(POEM_FACT)));
    server.abort();
}

#[tokio::test]
async fn a_speaker_who_never_says_the_fact_still_speaks() {
    let seen = Arc::new(Mutex::new(Vec::<Value>::new()));
    let tries = Arc::new(std::sync::atomic::AtomicUsize::new(0));
    let count = tries.clone();
    let provider = plain_provider(seen.clone(), move |_, stem| {
        if stem == "Vale:" {
            count.fetch_add(1, std::sync::atomic::Ordering::SeqCst);
            "I want to sit by the pond.".into()
        } else {
            "I hear you.".into()
        }
    });
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let address = listener.local_addr().unwrap();
    let server = tokio::spawn(async move {
        axum::serve(listener, provider).await.unwrap();
    });
    let mut c = context();
    c.disclosures = serde_json::from_value(json!([{"factId":"event:3","speaker":"vale",
        "listener":"moth","text":"Vale takes the Lamp.","eventSeq":4}]))
    .unwrap();
    assert!(valid(&c));
    let ids = vec!["vale".to_string()];
    let result = complete_selected(
        &test_config(address),
        &c,
        &BTreeMap::new(),
        &VoiceSettings::hosted(),
        &ids,
        false,
        None,
    )
    .await
    .unwrap();
    assert_eq!(tries.load(std::sync::atomic::Ordering::SeqCst), 1);
    assert_eq!(result["entries"][0]["id"], "vale");
    assert_eq!(result["entries"][0]["text"], "I want to sit by the pond.");
    let system = turn_of(&seen.lock().unwrap()[0], "assistant");
    assert!(
        system.contains("if it fits the conversation: Vale takes the Lamp."),
        "{system}"
    );
    server.abort();
}

#[tokio::test]
async fn repeated_talk_accepts_fresh_bard_words_locally_and_shared() {
    // Repeating an old verse is an ordinary repeat now; fresh words pass.
    const FRESH: &str = "I hear a hard choice in those lines.";
    let seen = Arc::new(Mutex::new(Vec::<Value>::new()));
    let provider = plain_provider(seen.clone(), |_, stem| {
        if stem == format!("{}:", name("greek-rhapsode")) {
            FRESH.into()
        } else {
            "I am listening again.".into()
        }
    });
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let address = listener.local_addr().unwrap();
    let server = tokio::spawn(async move {
        axum::serve(listener, provider).await.unwrap();
    });
    let mut value = serde_json::to_value(bard_context()).unwrap();
    value["entities"][3]["previous"] = json!(EARNED_VERSE);
    value["entities"][3]["memories"] =
        json!([{ "turn":1, "kind":"expression", "text":format!("The Bard: {EARNED_VERSE}") }]);
    value["conversation"] = json!([{"actorId":"greek-rhapsode","text":EARNED_VERSE}]);
    let c: Context = serde_json::from_value(value).unwrap();
    let ids = vec!["vale".into(), "greek-rhapsode".into()];
    let published = Mutex::new(Vec::new());
    let emit = |text: &str| {
        published.lock().unwrap().push(text.to_string());
        true
    };
    let local = complete_selected(
        &test_config(address),
        &c,
        &BTreeMap::new(),
        &VoiceSettings::hosted(),
        &ids,
        false,
        Some(&emit),
    )
    .await
    .unwrap();
    assert_eq!(local["entries"][1]["text"], FRESH);
    assert!(published.lock().unwrap().join(" ").contains(FRESH));
    let shared = shared_lines(
        &test_config(address),
        &serde_json::to_value(&c).unwrap(),
        "vale",
        &ids,
        &BTreeMap::new(),
    )
    .await
    .unwrap();
    assert_eq!(shared["entries"][1]["text"], FRESH);
    assert_eq!(seen.lock().unwrap().len(), 4);
    server.abort();
}

#[tokio::test]
async fn reversed_gift_perspective_is_corrected_before_local_and_shared_publication() {
    let seen = Arc::new(Mutex::new(Vec::<Value>::new()));
    let tries = Arc::new(std::sync::atomic::AtomicUsize::new(0));
    let count = tries.clone();
    let reversed = "The bell is yours to keep now, Vale.";
    let corrected = "I'll keep the bell safe, Vale.";
    let own_custody = "I'm carrying the Oil flask and the Bell.";
    let provider = plain_provider(seen.clone(), move |body, _| {
        let prompt = prompt_of(body);
        if !prompt.contains(own_custody) {
            return "I am glad you have it.".into();
        }
        count.fetch_add(1, std::sync::atomic::Ordering::SeqCst);
        if prompt.contains("Possession alone") {
            corrected.into()
        } else {
            reversed.into()
        }
    });
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let address = listener.local_addr().unwrap();
    let server = tokio::spawn(async move {
        axum::serve(listener, provider).await.unwrap();
    });
    let c = bell_context();
    let ids = vec!["vale".into(), "keeper".into()];
    let published = Mutex::new(Vec::new());
    let emit = |text: &str| {
        published.lock().unwrap().push(text.to_string());
        true
    };
    let local = complete_selected(
        &test_config(address),
        &c,
        &BTreeMap::new(),
        &VoiceSettings::hosted(),
        &ids,
        false,
        Some(&emit),
    )
    .await
    .unwrap();
    assert_eq!(local["entries"][1]["text"], corrected);
    let streamed = published.lock().unwrap().join(" ");
    assert!(!streamed.contains(reversed));
    assert!(streamed.contains(corrected));
    let shared = shared_lines(
        &test_config(address),
        &serde_json::to_value(&c).unwrap(),
        "vale",
        &ids,
        &BTreeMap::new(),
    )
    .await
    .unwrap();
    assert_eq!(shared["entries"][1]["text"], corrected);
    assert_eq!(tries.load(std::sync::atomic::Ordering::SeqCst), 4);
    let requests = seen.lock().unwrap();
    assert!(requests.iter().any(|r| prompt_of(r).contains(own_custody)));
    server.abort();
}

#[tokio::test]
async fn quiet_scene_api_retries_request_only_actor_lines() {
    let seen = Arc::new(Mutex::new(Vec::<Value>::new()));
    let provider = plain_provider(seen.clone(), |_, stem| stem_reply(stem));
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let address = listener.local_addr().unwrap();
    let server = tokio::spawn(async move {
        axum::serve(listener, provider).await.unwrap();
    });
    let app = router_with_models::<()>(
        Arc::new(Some(test_config(address))),
        Ok(BTreeMap::new()),
        Ok(VoiceSettings::hosted()),
    );
    let mut c = context();
    c.scenery = false;
    c.focus = None;
    for _ in 0..2 {
        let response = app.clone().oneshot(request(&c)).await.unwrap();
        assert_eq!(response.status(), StatusCode::OK);
        let bytes = to_bytes(response.into_body(), 64 * 1024).await.unwrap();
        let result: Value = serde_json::from_slice(&bytes).unwrap();
        assert_eq!(result["entries"].as_array().unwrap().len(), 2);
        assert_eq!(result["omitted"], json!(["station", "lamp"]));
    }
    let requests = seen.lock().unwrap().clone();
    assert_eq!(requests.len(), 4);
    assert!(requests
        .iter()
        .all(|body| ["Vale:", "Pip:"].contains(&stem_of(body).as_str())));
    server.abort();
}

#[tokio::test]
async fn character_models_keep_their_own_memories_and_return_private_growth() {
    let seen = Arc::new(Mutex::new(Vec::<Value>::new()));
    let provider = plain_provider(seen.clone(), |body, stem| {
        let user = body["messages"].as_array().unwrap().last().unwrap()["content"]
            .as_str()
            .unwrap();
        if user.contains("Fail this place") && stem == "Empty station:" {
            return String::new();
        }
        stem_reply(stem)
    });
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let address = listener.local_addr().unwrap();
    let server = tokio::spawn(async move {
        axum::serve(listener, provider).await.unwrap();
    });
    let mut config = test_config(address);
    let models: BTreeMap<String, String> = [
        ("vale", "vale-model"),
        ("moth", "moth-model"),
        ("keeper", "keeper-model"),
        ("badger", "badger-model"),
        ("listener", "listener-model"),
    ]
    .into_iter()
    .map(|(id, m)| (id.into(), m.into()))
    .collect();
    let declared: Vec<_> = models.values().map(String::as_str).chain(["test-entity-model"]).map(|id| json!({
        "requested_model_id":id,"provider":"openrouter","concrete_model":{"model_id":id},
        "input_modalities":["text"],"output_modalities":["text"],"supported_parameters":{"json_mode":true,"structured_output":true},
        "capabilities":["world_content"],"prompt_adapter":{"id":"openai-chat","version":"1"}
    })).collect();
    config.registry = Some(Arc::new(crate::ai_gateway::CapabilityRegistrySnapshot::from_json(
        &json!({"schema_version":1,"snapshot_version":"character-test","declared":declared,"discovered":[]}).to_string()).unwrap()));
    let app = router_with_models::<()>(
        Arc::new(Some(config)),
        Ok(models),
        Ok(VoiceSettings::hosted()),
    );
    let mut c = context();
    c.entities[0].memories.push(Memory {
        signed: None,
        seq: None,
        turn: 1,
        kind: "event".into(),
        text: "A private kindness memory of Vale.".into(),
    });
    dream_due(&mut c);
    c.entities[3].inner_life = Some(InnerLife {
        persona_signed: None,
        persona: Some("Moth private persona sentinel.".into()),
        thoughts: vec![],
        dreams: vec![],
    });
    for _ in 0..2 {
        let (status, result) = scene_and_growth(&app, &c).await;
        assert_eq!(status, StatusCode::OK);
        let entries = result["entries"].as_array().unwrap();
        assert_eq!(entries.len(), 4);
        assert_eq!(result["omitted"], json!([]));
        assert_eq!(entries[0]["id"], "vale");
        assert_eq!(entries[0]["model"], "vale-model");
        assert_eq!(entries[1]["id"], "moth");
        assert_eq!(entries[1]["model"], "moth-model");
        assert!(entries[2]["model"].is_string());
        assert_eq!(entries[0]["reflection"]["thought"], "I felt welcome.");
        assert_eq!(
            entries[0]["reflection"]["dream"],
            "A warm lamp floated through my sleep."
        );
        assert!(entries[1].get("reflection").is_none());
        assert!(entries
            .iter()
            .filter(|e| e["id"] == "lamp" || e["id"] == "station")
            .all(|e| e.get("reflection").is_none()));
    }
    // Each scene: four lines, then Vale's separate thought, persona and dream.
    let requests = seen.lock().unwrap().clone();
    assert_eq!(requests.len(), 14);
    for body in &requests {
        assert!(body.get("response_format").is_none());
        let text = body["messages"].to_string();
        let stem = stem_of(body);
        let stem = stem.as_str();
        if body["model"] == "vale-model" && stem == "Vale:" {
            // A line sees this beat, not past deeds (#1537).
            assert!(!text.contains("private kindness memory"));
            assert!(!text.contains("Moth private persona sentinel"));
        } else if body["model"] == "vale-model" {
            assert!(text.contains("private kindness memory"));
            assert!(!text.contains("Moth private persona sentinel"));
        } else if body["model"] == "moth-model" {
            assert!(text.contains("Moth private persona sentinel"));
            assert!(!text.contains("private kindness memory"));
        } else {
            assert!(!text.contains("Moth private persona sentinel"));
            assert!(!text.contains("private kindness memory"));
        }
    }
    // Vale's thought, persona and dream in both scenes read the memory.
    let remembering = requests
        .iter()
        .filter(|body| body["model"] == "vale-model")
        .filter(|body| {
            body["messages"]
                .to_string()
                .contains("private kindness memory")
        })
        .count();
    assert_eq!(remembering, 6);
    // A place that fails twice stays silent; the speakers are still published.
    c.entities[1].facts.push("Fail this place.".into());
    let partial = app.clone().oneshot(request(&c)).await.unwrap();
    assert_eq!(partial.status(), StatusCode::OK);
    let bytes = to_bytes(partial.into_body(), 64 * 1024).await.unwrap();
    let result: Value = serde_json::from_slice(&bytes).unwrap();
    assert_eq!(result["omitted"], json!(["station"]));
    assert_eq!(result["entries"].as_array().unwrap().len(), 3);
    server.abort();
}

#[tokio::test]
async fn local_profile_runs_one_call_at_a_time_and_leaves_failed_scenery_out() {
    let seen = Arc::new(Mutex::new(Vec::<Value>::new()));
    let in_flight = Arc::new(std::sync::atomic::AtomicUsize::new(0));
    let most = Arc::new(std::sync::atomic::AtomicUsize::new(0));
    let (now, peak) = (in_flight.clone(), most.clone());
    let captured = seen.clone();
    let provider = Router::new().route(
        "/chat/completions",
        post(move |Json(body): Json<Value>| {
            let (now, peak, captured) = (now.clone(), peak.clone(), captured.clone());
            async move {
                use std::sync::atomic::Ordering::SeqCst;
                let count = now.fetch_add(1, SeqCst) + 1;
                peak.fetch_max(count, SeqCst);
                tokio::time::sleep(Duration::from_millis(5)).await;
                captured.lock().unwrap().push(body.clone());
                now.fetch_sub(1, SeqCst);
                let user = &prompt_of(&body);
                let stem = &*stem_of(&body);
                let mute = (user.contains("Mute speaker")
                    && (stem == "Vale:" || stem == "Pip:"))
                    || (stem == "Empty station:" && user.contains("Paths visible"));
                let text = if mute {
                    String::new()
                } else {
                    stem_reply(stem)
                };
                Json(json!({"model":body["model"],"choices":[{"message":{"content":text},"finish_reason":"stop"}]}))
            }
        }),
    );
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let address = listener.local_addr().unwrap();
    let server = tokio::spawn(async move {
        axum::serve(listener, provider).await.unwrap();
    });
    let app = router_with_models::<()>(
        Arc::new(Some(test_config(address))),
        Ok(BTreeMap::new()),
        Ok(VoiceSettings::local()),
    );
    let mut c = context();
    c.entities[1]
        .facts
        .push("Paths visible now: Black pond.".into());
    let response = app.clone().oneshot(request(&c)).await.unwrap();
    assert_eq!(response.status(), StatusCode::OK);
    let bytes = to_bytes(response.into_body(), 64 * 1024).await.unwrap();
    let result: Value = serde_json::from_slice(&bytes).unwrap();
    let ids: Vec<_> = result["entries"]
        .as_array()
        .unwrap()
        .iter()
        .map(|e| e["id"].as_str().unwrap())
        .collect();
    assert_eq!(ids, ["vale", "moth", "lamp"]);
    assert_eq!(result["omitted"], json!(["station"]));
    assert_eq!(result["model"], "test-entity-model");
    assert_eq!(seen.lock().unwrap().len(), 4);
    assert_eq!(most.load(std::sync::atomic::Ordering::SeqCst), 1);
    // A speaker without valid words stays silent while the other speaks.
    c.entities[0].facts.push("Mute speaker.".into());
    let quiet = app.clone().oneshot(request(&c)).await.unwrap();
    assert_eq!(quiet.status(), StatusCode::OK);
    let bytes = to_bytes(quiet.into_body(), 64 * 1024).await.unwrap();
    let result: Value = serde_json::from_slice(&bytes).unwrap();
    assert_eq!(result["omitted"], json!(["vale", "station"]));
    // With no speaker's words at all the scene fails; nothing is invented.
    c.entities[3].facts.push("Mute speaker.".into());
    let failed = app.oneshot(request(&c)).await.unwrap();
    assert_eq!(failed.status(), StatusCode::BAD_GATEWAY);
    server.abort();
}

#[tokio::test]
async fn route_accepts_a_met_want_and_checks_its_target() {
    let provider = plain_provider(Arc::new(Mutex::new(Vec::new())), |_, stem| stem_reply(stem));
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let address = listener.local_addr().unwrap();
    let server = tokio::spawn(async move {
        axum::serve(listener, provider).await.unwrap();
    });
    let app = router::<()>(Arc::new(Some(test_config(address))));
    let mut c = context();
    let mut outcome = serde_json::to_value(solo_departure()).unwrap();
    outcome["card"]["wantMet"] = json!({"kind":"place","target":"station"});
    c.outcome = Some(serde_json::from_value(outcome).unwrap());
    assert!(valid(&c));
    let response = app.clone().oneshot(request(&c)).await.unwrap();
    assert_eq!(response.status(), StatusCode::OK);
    c.outcome
        .as_mut()
        .unwrap()
        .card
        .want_met
        .as_mut()
        .unwrap()
        .kind = "item".into();
    assert_eq!(
        app.clone().oneshot(request(&c)).await.unwrap().status(),
        StatusCode::BAD_REQUEST
    );
    server.abort();
}

#[tokio::test]
async fn route_uses_personas_desires_and_memories_with_the_configured_model() {
    let seen = Arc::new(Mutex::new(Vec::<Value>::new()));
    let provider = plain_provider(seen.clone(), |body, stem| {
        assert_eq!(body["model"], "test-entity-model");
        assert!(body.get("response_format").is_none());
        let system = turn_of(body, "assistant") + &turn_of(body, "system");
        let user = turn_of(body, "user");
        if stem == "Empty station:" {
            assert!(system.contains("atmospheric caption"));
            assert!(!user.contains("Just now:"));
            assert!(!user.contains("I remember:"));
        } else if ["Vale:", "Pip:"].contains(&stem) {
            // A conversation moment: the view is the assistant turn and
            // the user turn is one line, never the scaffold.
            assert!(system.contains(" what they want. "));
            assert!(!user.contains("what they want") && !user.ends_with(':'));
        } else if stem.contains(", ") {
            // A thought or persona: the same view, my own first words
            // last, answered by silence.
            assert!(system.contains(" what they want. "));
            assert_eq!(user, crate::ai_gateway::SILENCE);
        }
        match stem {
            "Vale:" => {
                // An avatar's system voice is its seed sentence (#1673)
                // and the one command, and its view does not say it again.
                assert_eq!(
                    turn_of(body, "system"),
                    "You are Vale, the Lamplighter. Reply with only what you say aloud, in one or two sentences that ask, answer, offer or refuse something."
                );
                assert!(!system.contains("I am Vale"));
                assert!(system.contains("Holding the lamp."));
                "Vale: What would you trade for this lamp, Pip?".into()
            }
            "Pip:" => {
                assert_eq!(
                    turn_of(body, "system"),
                    "You are Pip, a moth. Reply with only what you say aloud, in one or two sentences that ask, answer, offer or refuse something."
                );
                "\"Bring that lamp to the pond, Vale. I will carry the cloth.\"".into()
            }
            _ => stem_reply(stem),
        }
    });
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let address = listener.local_addr().unwrap();
    let server = tokio::spawn(async move {
        axum::serve(listener, provider).await.unwrap();
    });
    let app = router::<()>(Arc::new(Some(test_config(address))));
    let response = app.clone().oneshot(request(&context())).await.unwrap();
    assert_eq!(response.status(), StatusCode::OK);
    let bytes = to_bytes(response.into_body(), 64 * 1024).await.unwrap();
    let body: Value = serde_json::from_slice(&bytes).unwrap();
    assert_eq!(body["entries"].as_array().unwrap().len(), 4);
    assert_eq!(
        body["entries"][0]["text"],
        "What would you trade for this lamp, Pip?"
    );
    assert_eq!(
        body["entries"][1]["text"],
        "Bring that lamp to the pond, Vale. I will carry the cloth."
    );
    assert_eq!(body["revision"], 4);
    assert_eq!(body["model"], "test-entity-model");
    assert!(!String::from_utf8_lossy(&bytes).contains("test-secret"));
    assert_eq!(seen.lock().unwrap().len(), 4);
    let mut streamed = request(&context());
    streamed
        .headers_mut()
        .insert("accept", "text/event-stream".parse().unwrap());
    let response = app.clone().oneshot(streamed).await.unwrap();
    assert_eq!(response.headers()["content-type"], "text/event-stream");
    let mut chunks = response.into_body().into_data_stream();
    let first = chunks.next().await.unwrap().unwrap();
    let first = std::str::from_utf8(&first).unwrap();
    assert!(first.contains("delta") && first.contains("What would you trade"));
    assert!(!first.contains("complete"));
    let frame: Value = serde_json::from_str(first.trim().strip_prefix("data: ").unwrap()).unwrap();
    let line: Value = serde_json::from_str(frame["text"].as_str().unwrap()).unwrap();
    assert!(line["signed"]["claims"].is_object());
    let mut rest = Vec::new();
    while let Some(chunk) = chunks.next().await {
        rest.extend_from_slice(&chunk.unwrap());
    }
    let text = String::from_utf8(rest).unwrap();
    assert!(text.contains("complete") && text.contains("I will carry the cloth"));
    assert!(!text.contains("test-secret"));
    for _ in 2..30 {
        assert_eq!(
            app.clone()
                .oneshot(request(&context()))
                .await
                .unwrap()
                .status(),
            StatusCode::OK
        );
    }
    assert_eq!(
        app.clone()
            .oneshot(request(&context()))
            .await
            .unwrap()
            .status(),
        StatusCode::TOO_MANY_REQUESTS
    );
    let mut oversized = request(&context());
    *oversized.body_mut() = Body::from("x".repeat(64 * 1024 + 1));
    assert_eq!(
        app.clone().oneshot(oversized).await.unwrap().status(),
        StatusCode::PAYLOAD_TOO_LARGE
    );
    let mut cross = request(&context());
    cross
        .headers_mut()
        .insert("origin", "https://elsewhere.example".parse().unwrap());
    assert_eq!(
        app.oneshot(cross).await.unwrap().status(),
        StatusCode::FORBIDDEN
    );
    // Each refusal is counted by its cause, each scene by its outcome.
    let scenes = &voice_metrics::snapshot()["scenes"];
    for reason in ["rate_limited", "too_large", "forbidden"] {
        assert!(scenes["refused"][reason].as_u64() >= Some(1), "{reason}");
    }
    assert!(scenes["by_path"]["table"]["spoken"].as_u64() >= Some(30));
    server.abort();
}

#[tokio::test]
async fn unavailable_model_returns_a_clear_retry_response() {
    let response = router::<()>(Arc::new(None))
        .oneshot(request(&context()))
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::SERVICE_UNAVAILABLE);
}

#[tokio::test]
async fn one_client_cannot_hold_every_story_slot() {
    // A model that never answers keeps each accepted stream in flight.
    let provider = Router::new().route(
        "/chat/completions",
        post(|| async {
            tokio::time::sleep(Duration::from_secs(60)).await;
            StatusCode::OK
        }),
    );
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let address = listener.local_addr().unwrap();
    let server = tokio::spawn(async move {
        axum::serve(listener, provider).await.unwrap();
    });
    let app = router::<()>(Arc::new(Some(test_config(address))));

    let held = app
        .clone()
        .oneshot(request_from(&context(), "203.0.113.1:5000"))
        .await
        .unwrap();
    assert_eq!(held.status(), StatusCode::OK);
    let second = app
        .clone()
        .oneshot(request_from(&context(), "203.0.113.1:5001"))
        .await
        .unwrap();
    assert_eq!(second.status(), StatusCode::TOO_MANY_REQUESTS);
    assert_eq!(second.headers()["retry-after"], BUSY_RETRY_AFTER);
    assert_eq!(
        error_text(second).await,
        "Your last story is still being written."
    );
    // The other shared slots are still open for different clients.
    let mut others = Vec::new();
    for client in [
        "198.51.100.7:5000",
        "198.51.100.8:5000",
        "198.51.100.9:5000",
    ] {
        let other = app
            .clone()
            .oneshot(request_from(&context(), client))
            .await
            .unwrap();
        assert_eq!(other.status(), StatusCode::OK);
        others.push(other);
    }
    assert_eq!(others.len() + 1, TOTAL_CONCURRENCY);
    let full = app
        .clone()
        .oneshot(request_from(&context(), "192.0.2.9:5000"))
        .await
        .unwrap();
    assert_eq!(full.status(), StatusCode::TOO_MANY_REQUESTS);
    assert_eq!(full.headers()["retry-after"], BUSY_RETRY_AFTER);
    assert_eq!(error_text(full).await, "The story service is busy.");

    // Closing the held stream releases that client's slot.
    drop(held);
    let mut released = false;
    for _ in 0..100 {
        let retry = app
            .clone()
            .oneshot(request_from(&context(), "203.0.113.1:5002"))
            .await
            .unwrap();
        if retry.status() == StatusCode::OK {
            released = true;
            break;
        }
        tokio::time::sleep(Duration::from_millis(20)).await;
    }
    assert!(released);
    drop(others);
    server.abort();
}

#[tokio::test]
async fn ready_public_lines_survive_a_slow_first_voice() {
    let seen = Arc::new(Mutex::new(Vec::<String>::new()));
    let capture = seen.clone();
    let provider = Router::new().route("/chat/completions", post(move |Json(body): Json<Value>| {
        let seen = capture.clone();
        async move {
            let stem = stem_of(&body);
            seen.lock().unwrap().push(stem.clone());
            if stem == "Vale:" || stem.contains("to myself") { tokio::time::sleep(Duration::from_millis(500)).await; }
            Json(json!({"model":body["model"],"choices":[{"message":{"content":stem_reply(&stem)},"finish_reason":"stop"}]}))
        }
    }));
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let address = listener.local_addr().unwrap();
    let server = tokio::spawn(async move {
        axum::serve(listener, provider).await.unwrap();
    });
    let mut c = context();
    c.entities[0].memories.push(Memory {
        signed: None,
        seq: None,
        turn: 1,
        kind: "event".into(),
        text: "A friend visited.".into(),
    });
    let settings = VoiceSettings {
        call_timeout: Duration::from_millis(700),
        scene_timeout: Duration::from_millis(150),
        parallel: 4,
        ..VoiceSettings::hosted()
    };
    let result = complete(&test_config(address), &c, &BTreeMap::new(), &settings, None)
        .await
        .unwrap();
    assert_eq!(result["omitted"], json!(["vale"]));
    assert_eq!(result["entries"][0]["id"], "moth");
    let requested = seen.lock().unwrap();
    let mut first_public = requested[..4].to_vec();
    first_public.sort();
    assert_eq!(first_public, ["Empty station:", "Lamp:", "Pip:", "Vale:"]);
    server.abort();
}

#[tokio::test]
async fn unsupported_flame_is_retried_before_publication() {
    let seen = Arc::new(Mutex::new(Vec::<Value>::new()));
    let tries = Arc::new(std::sync::atomic::AtomicUsize::new(0));
    let count = tries.clone();
    let provider = plain_provider(seen.clone(), move |_, stem| {
        if stem == "Vale:" {
            if count.fetch_add(1, std::sync::atomic::Ordering::SeqCst) == 0 {
                "The lamp burns now.".into()
            } else {
                "The lamp is unlit.".into()
            }
        } else {
            stem_reply(stem)
        }
    });
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let address = listener.local_addr().unwrap();
    let server = tokio::spawn(async move {
        axum::serve(listener, provider).await.unwrap();
    });
    let mut c = context();
    c.entities[2].facts = vec!["Has oil; unlit.".into()];
    let check = Check::new(&c, &c.entities[0], Part::Line);
    assert!(check
        .flags("The lamp burns now.")
        .contains(&"observable_state"));
    let result = complete(
        &test_config(address),
        &c,
        &BTreeMap::new(),
        &VoiceSettings::hosted(),
        None,
    )
    .await
    .unwrap();
    assert_eq!(tries.load(std::sync::atomic::Ordering::SeqCst), 2);
    assert_eq!(result["entries"][0]["text"], "The lamp is unlit.");
    assert!(transcript(&c, &c.entities[0], Part::Line).contains("unlit"));
    let requests = seen.lock().unwrap();
    let vale: Vec<_> = requests
        .iter()
        .filter(|request| stem_of(request) == "Vale:")
        .map(|request| turn_of(request, "assistant"))
        .collect();
    assert_eq!(vale.len(), 2);
    assert!(vale.iter().all(|v| v.contains("unlit")));
    server.abort();
}

#[tokio::test]
async fn current_pack_and_shared_human_voices_use_the_same_route() {
    let seen = Arc::new(Mutex::new(Vec::<Value>::new()));
    let provider = plain_provider(seen.clone(), |_, stem| stem_reply(stem));
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let address = listener.local_addr().unwrap();
    let server = tokio::spawn(async move {
        axum::serve(listener, provider).await.unwrap();
    });
    let mut models = parse_character_models(r#"{"vale":"vale-model","moth":"moth-model","keeper":"keeper-model","badger":"badger-model","listener":"listener-model","wittgenstein":"wittgenstein-model","baudrillard":"baudrillard-model"}"#).unwrap();
    for model in models.values_mut() {
        *model = "test-entity-model".into();
    }
    let mut c = context();
    c.location = "greek-courtyard".into();
    c.entities[1].id = c.location.clone();
    c.entities[3].id = "greek-baker".into();
    c.speakers[1] = "greek-baker".into();
    assert!(idiolect(&c.entities[3], Part::Line).starts_with("I am Dione the Baker."));
    assert!(valid(&c));
    let result = complete(
        &test_config(address),
        &c,
        &models,
        &VoiceSettings::hosted(),
        None,
    )
    .await
    .unwrap();
    let baker = result["entries"]
        .as_array()
        .unwrap()
        .iter()
        .find(|e| e["id"] == "greek-baker")
        .unwrap();
    assert_eq!(baker["model"], "test-entity-model");
    c = context();
    c.entities[0].id = "mara".into();
    assert!(idiolect(&c.entities[0], Part::Line).starts_with("I am Mara, the Understudy."));
    c.speakers[0] = "mara".into();
    seen.lock().unwrap().clear();
    let result = shared_lines(
        &test_config(address),
        &serde_json::to_value(&c).unwrap(),
        "vale",
        &["mara".into(), "moth".into()],
        &models,
    )
    .await
    .unwrap();
    assert_eq!(result["entries"].as_array().unwrap().len(), 2);
    assert_eq!(result["entries"][0]["id"], "mara");
    assert_eq!(result["entries"][1]["id"], "moth");
    assert_eq!(seen.lock().unwrap().len(), 2);
    for request in seen.lock().unwrap().iter() {
        assert!(["Mara:", "Pip:"].contains(&stem_of(request).as_str()));
    }
    server.abort();
}
