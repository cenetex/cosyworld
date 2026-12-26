use super::super::*;
use super::{
    bard_context, cast_models, context, dream_due, models_for, plain_provider, prompt_of, resting,
    scene, scene_and_growth, serve, stem_of, stem_reply, test_config, tiered_config, turn_of,
    POEM_FACT,
};

#[tokio::test]
async fn bard_escalation_keeps_poem_context_and_accepts_fresh_words() {
    let seen = Arc::new(Mutex::new(Vec::<Value>::new()));
    let bard_stem = format!("{}:", name("greek-rhapsode"));
    let target = bard_stem.clone();
    let provider = plain_provider(seen.clone(), move |body, stem| {
        if stem == target {
            if body["model"] == "escalation-model" {
                "I carry her choice beside the sea, and let the night remember.".into()
            } else {
                "As an AI, I can explain the poem.".into()
            }
        } else {
            "I hear you.".into()
        }
    });
    let (address, server) = serve(provider).await;
    let config = tiered_config(address, &[("escalation-model", false)]);
    let settings = VoiceSettings {
        escalation_model: Some("escalation-model".into()),
        ..VoiceSettings::hosted()
    };
    let c = bard_context();
    let published = Mutex::new(Vec::new());
    let emit = |text: &str| {
        published.lock().unwrap().push(text.to_string());
        true
    };
    let result = complete_selected(
        &config,
        &c,
        &BTreeMap::new(),
        &settings,
        &["vale".into(), "greek-rhapsode".into()],
        false,
        Some(&emit),
    )
    .await
    .unwrap();
    assert_eq!(
        result["entries"][1]["text"],
        "I carry her choice beside the sea, and let the night remember."
    );
    let output = published.lock().unwrap().join(" ");
    assert!(output.contains("I carry her choice beside the sea"));
    assert!(!output.contains("As an AI"));
    let requests = seen.lock().unwrap();
    assert_eq!(
        models_for(&requests, &bard_stem),
        ["test-entity-model", "escalation-model"]
    );
    let bard: Vec<_> = requests
        .iter()
        .filter(|request| stem_of(request) == bard_stem)
        .collect();
    assert!(bard
        .iter()
        .all(|request| request["temperature"].as_f64().unwrap() > 0.0));
    let prompts: Vec<_> = bard
        .iter()
        .map(|request| turn_of(request, "assistant"))
        .collect();
    assert!(prompts.iter().all(|prompt| prompt.contains(POEM_FACT)));
    // A retry resamples the same words.
    assert_eq!(prompts[0], prompts[1]);
    server.abort();
}

/// While a voice's own route is open, the configured escalation model is
/// its fallback: the scene still speaks, and the open route sees no call.
#[tokio::test]
async fn an_open_route_speaks_on_the_escalation_model() {
    let seen = Arc::new(Mutex::new(Vec::<Value>::new()));
    let provider = plain_provider(seen.clone(), |_, stem| {
        if stem.starts_with("Vale") {
            "The lamp is warm tonight.".into()
        } else {
            "Hold on, I hear something.".into()
        }
    });
    let (address, server) = serve(provider).await;
    let config = tiered_config(address, &[("escalation-model", false)]);
    for _ in 0..3 {
        config
            .readiness
            .record_transport_failure("chat/completions", "test-entity-model");
    }
    let settings = VoiceSettings {
        escalation_model: Some("escalation-model".into()),
        ..VoiceSettings::hosted()
    };
    let ids = ["vale".to_string(), "moth".to_string()];
    let result = complete_selected(
        &config,
        &context(),
        &BTreeMap::new(),
        &settings,
        &ids,
        false,
        None,
    )
    .await
    .unwrap();
    assert_eq!(result["entries"][0]["text"], "The lamp is warm tonight.");
    assert_eq!(result["entries"][1]["text"], "Hold on, I hear something.");
    let requests = seen.lock().unwrap();
    assert!(!requests.is_empty());
    assert!(requests
        .iter()
        .all(|body| body["model"] == "escalation-model"));
    server.abort();
}

/// A character model whose voices keep ending with no usable line is
/// benched: its next scene speaks on the escalation model alone, inside
/// the scene deadline.
#[tokio::test]
async fn a_benched_character_model_speaks_on_the_escalation_model() {
    let seen = Arc::new(Mutex::new(Vec::<Value>::new()));
    let provider = plain_provider(seen.clone(), |body, _| match body["model"].as_str() {
        Some("escalation-model") => "The lamp is warm tonight.".into(),
        _ => "As an AI, I can explain the lamp.".into(),
    });
    let (address, server) = serve(provider).await;
    let config = tiered_config(address, &[("escalation-model", false)]);
    let settings = VoiceSettings {
        escalation_model: Some("escalation-model".into()),
        ..VoiceSettings::hosted()
    };
    let (c, characters, ids) = (context(), BTreeMap::new(), ["vale".to_string()]);
    let speak = || complete_selected(&config, &c, &characters, &settings, &ids, false, None);
    while config.readiness.benched().is_empty() {
        assert!(seen.lock().unwrap().len() < 40);
        speak().await.unwrap();
    }
    assert_eq!(config.readiness.benched()[0].model, "test-entity-model");
    seen.lock().unwrap().clear();
    let started = tokio::time::Instant::now();
    let result = speak().await.unwrap();
    assert!(started.elapsed() < settings.scene_timeout);
    assert_eq!(result["entries"][0]["text"], "The lamp is warm tonight.");
    let requests = seen.lock().unwrap();
    assert!(!requests.is_empty());
    assert!(requests
        .iter()
        .all(|body| body["model"] == "escalation-model"));
    server.abort();
}

#[tokio::test]
async fn personas_run_on_the_reflection_model_while_lines_keep_their_own() {
    let seen = Arc::new(Mutex::new(Vec::<Value>::new()));
    let provider = plain_provider(seen.clone(), |body, stem| {
        if stem.ends_with(", who I am now:")
            && prompt_of(body).contains("Mute persona")
            && body["model"] != "escalation-model"
        {
            return String::new();
        }
        stem_reply(stem)
    });
    let (address, server) = serve(provider).await;
    let config = Arc::new(Some(tiered_config(
        address,
        &[("reflection-model", true), ("escalation-model", false)],
    )));
    let reflective = VoiceSettings {
        reflection_model: Some("reflection-model".into()),
        ..VoiceSettings::hosted()
    };
    let mut c = context();
    c.entities[0].memories.push(Memory {
        signed: None,
        seq: None,
        turn: 1,
        kind: "event".into(),
        text: "Vale received a gift.".into(),
    });
    dream_due(&mut c);
    let persona = "I am still proud, but I am learning to accept help.";
    // With a character map and without one, only the persona moves.
    for (models, line_model) in [
        (cast_models(), "vale-model"),
        (BTreeMap::new(), "test-entity-model"),
    ] {
        seen.lock().unwrap().clear();
        let app = router_with_models::<()>(config.clone(), Ok(models), Ok(reflective.clone()));
        let (status, result) = scene_and_growth(&app, &c).await;
        assert_eq!(status, StatusCode::OK);
        assert_eq!(result["entries"][0]["id"], "vale");
        assert_eq!(result["entries"][0]["model"], line_model);
        assert_eq!(result["entries"][0]["reflection"]["persona"], persona);
        assert_eq!(
            result["entries"][0]["reflection"]["thought"],
            "I felt welcome."
        );
        let requests = seen.lock().unwrap().clone();
        assert_eq!(requests.len(), 7);
        assert_eq!(models_for(&requests, "Vale:"), [line_model]);
        assert_eq!(models_for(&requests, "Vale, to myself:"), [line_model]);
        assert_eq!(models_for(&requests, "Last night I dreamed:"), [line_model]);
        assert_eq!(
            models_for(&requests, "Vale, who I am now:"),
            ["reflection-model"]
        );
        for body in &requests {
            // The reflection model thinks by default; the route turns
            // that off there and leaves the other requests as they were.
            if body["model"] == "reflection-model" {
                assert_eq!(body["reasoning"]["effort"], "none");
            } else {
                assert!(body.get("reasoning").is_none(), "{}", stem_of(body));
            }
        }
    }
    // A persona that already ran on the escalation model is not sent
    // there again: the reflection alone stays silent.
    c.entities[0].facts.push("Mute persona.".into());
    let same = VoiceSettings {
        escalation_model: Some("reflection-model".into()),
        ..reflective.clone()
    };
    seen.lock().unwrap().clear();
    let app = router_with_models::<()>(config.clone(), Ok(cast_models()), Ok(same));
    let (status, result) = scene_and_growth(&app, &c).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(result["entries"][0]["model"], "vale-model");
    assert!(result["entries"][0].get("reflection").is_none());
    assert_eq!(result["omitted"], json!([]));
    // The dream runs beside the persona, so it is asked for either way.
    let requests = seen.lock().unwrap().clone();
    assert_eq!(requests.len(), 7);
    assert_eq!(
        models_for(&requests, "Vale, who I am now:"),
        ["reflection-model"]
    );
    // A different escalation model gets the persona's next attempt.
    let bigger = VoiceSettings {
        escalation_model: Some("escalation-model".into()),
        ..reflective
    };
    seen.lock().unwrap().clear();
    let app = router_with_models::<()>(config, Ok(cast_models()), Ok(bigger));
    let (status, result) = scene_and_growth(&app, &c).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(result["entries"][0]["model"], "vale-model");
    assert_eq!(result["entries"][0]["reflection"]["persona"], persona);
    let requests = seen.lock().unwrap().clone();
    assert_eq!(requests.len(), 8);
    assert_eq!(
        models_for(&requests, "Vale, who I am now:"),
        ["reflection-model", "escalation-model"]
    );
    server.abort();
}

#[tokio::test]
async fn escalation_gives_a_failed_line_one_cooler_attempt_on_the_bigger_model() {
    let seen = Arc::new(Mutex::new(Vec::<Value>::new()));
    let provider = plain_provider(seen.clone(), |body, stem| {
        if stem == "Pip:" && body["model"] != "escalation-model" {
            return String::new();
        }
        stem_reply(stem)
    });
    let (address, server) = serve(provider).await;
    let app = router_with_models::<()>(
        Arc::new(Some(tiered_config(address, &[("escalation-model", false)]))),
        Ok(cast_models()),
        Ok(VoiceSettings {
            escalation_model: Some("escalation-model".into()),
            ..VoiceSettings::hosted()
        }),
    );
    let (status, result) = scene(&app, &context()).await;
    assert_eq!(status, StatusCode::OK);
    let entries = result["entries"].as_array().unwrap();
    assert_eq!(entries.len(), 4);
    assert_eq!(result["omitted"], json!([]));
    assert_eq!(entries[0]["model"], "vale-model");
    assert_eq!(entries[1]["id"], "moth");
    assert_eq!(entries[1]["model"], "escalation-model");
    assert_eq!(
        entries[1]["text"],
        "I remember the kindness beside the lamp."
    );
    // Mixed models leave the scene under the shared label.
    assert_eq!(result["model"], "card-voices-v1");
    let requests = seen.lock().unwrap().clone();
    assert_eq!(requests.len(), 5);
    let prompts: Vec<_> = requests
        .iter()
        .filter(|body| stem_of(body) == "Pip:")
        .map(|body| {
            let messages = body["messages"].as_array().unwrap();
            (
                messages[0]["content"].as_str().unwrap(),
                messages[1]["content"].as_str().unwrap(),
            )
        })
        .collect();
    // A retry resamples the same frame and line.
    for retry in &prompts[1..] {
        assert_eq!(*retry, prompts[0]);
    }
    let pip: Vec<_> = requests
        .iter()
        .filter(|body| stem_of(body) == "Pip:")
        .map(|body| {
            (
                body["model"].as_str().unwrap().to_string(),
                body["temperature"].as_f64().unwrap(),
            )
        })
        .collect();
    // An empty reply moves straight on to the next model.
    assert_eq!(pip.len(), 2);
    for ((model, temperature), (expected, cooled)) in pip
        .iter()
        .zip([("moth-model", 1.0), ("escalation-model", 0.9)])
    {
        assert_eq!(model, expected);
        assert!(
            (temperature - cooled).abs() < 1e-9,
            "{model}: {temperature}"
        );
    }
    server.abort();
}

#[tokio::test]
async fn escalation_that_also_fails_leaves_the_voice_silent_and_publishes_the_rest() {
    let seen = Arc::new(Mutex::new(Vec::<Value>::new()));
    let provider = plain_provider(seen.clone(), |_, stem| {
        if stem == "Empty station:" {
            String::new()
        } else {
            stem_reply(stem)
        }
    });
    let (address, server) = serve(provider).await;
    let config = tiered_config(address, &[("escalation-model", false)]);
    let settings = VoiceSettings {
        escalation_model: Some("escalation-model".into()),
        ..VoiceSettings::hosted()
    };
    let app = router_with_models::<()>(
        Arc::new(Some(config.clone())),
        Ok(cast_models()),
        Ok(settings.clone()),
    );
    let (status, result) = scene(&app, &context()).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(result["omitted"], json!(["station"]));
    let ids: Vec<_> = result["entries"]
        .as_array()
        .unwrap()
        .iter()
        .map(|e| e["id"].as_str().unwrap())
        .collect();
    assert_eq!(ids, ["vale", "moth", "lamp"]);
    let requests = seen.lock().unwrap().clone();
    assert_eq!(requests.len(), 5);
    assert_eq!(
        models_for(&requests, "Empty station:"),
        ["test-entity-model", "escalation-model"]
    );
    // When the table's own world-content model is the escalation model,
    // scenery that fails on it is not sent there again.
    let mut pinned = config;
    pinned
        .capability_models
        .insert(ModelCapability::WorldContent, "escalation-model".into());
    seen.lock().unwrap().clear();
    let app = router_with_models::<()>(Arc::new(Some(pinned)), Ok(cast_models()), Ok(settings));
    let (status, result) = scene(&app, &context()).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(result["omitted"], json!(["station"]));
    let requests = seen.lock().unwrap().clone();
    assert_eq!(requests.len(), 4);
    assert_eq!(
        models_for(&requests, "Empty station:"),
        ["escalation-model"]
    );
    server.abort();
}

#[test]
fn voice_tiers_take_exact_model_ids_or_stay_unset() {
    let lookup = |pairs: Vec<(&'static str, String)>| {
        move |name: &str| {
            pairs
                .iter()
                .find(|(key, _)| *key == name)
                .map(|(_, value)| value.clone())
        }
    };
    let blank = VoiceSettings::from_lookup(lookup(vec![
        ("COSYWORLD_CARD_REFLECTION_MODEL", "   ".into()),
        ("COSYWORLD_CARD_ESCALATION_MODEL", String::new()),
    ]))
    .unwrap();
    assert_eq!(blank, VoiceSettings::hosted());
    let tiered = VoiceSettings::from_lookup(lookup(vec![
        ("COSYWORLD_CARD_TEXT_PROFILE", "local".into()),
        (
            "COSYWORLD_CARD_REFLECTION_MODEL",
            "openai/gpt-6-luna".into(),
        ),
        (
            "COSYWORLD_CARD_ESCALATION_MODEL",
            "google/gemma-4-31b-it".into(),
        ),
    ]))
    .unwrap();
    assert_eq!(
        tiered.reflection_model.as_deref(),
        Some("openai/gpt-6-luna")
    );
    assert_eq!(
        tiered.escalation_model.as_deref(),
        Some("google/gemma-4-31b-it")
    );
    assert_eq!(
        VoiceSettings {
            reflection_model: None,
            escalation_model: None,
            ..tiered
        },
        VoiceSettings::local()
    );
    for name in [
        "COSYWORLD_CARD_REFLECTION_MODEL",
        "COSYWORLD_CARD_ESCALATION_MODEL",
    ] {
        for bad in [
            " openai/gpt-6-luna".to_string(),
            "openai/gpt-6-luna ".into(),
            "openai/gpt-6-luna\n".into(),
            "a".repeat(161),
            "openai/gpt\u{7}6-luna".into(),
        ] {
            let error = VoiceSettings::from_lookup(lookup(vec![(name, bad.clone())]))
                .expect_err(&format!("{name}={bad:?}"));
            assert!(error.starts_with(name), "{error}");
        }
    }
}

#[tokio::test(start_paused = true)]
async fn slow_attempts_leave_time_for_escalation_inside_the_scene() {
    let settings = VoiceSettings::hosted();
    let started = tokio::time::Instant::now();
    let deadline = started + settings.scene_timeout;
    let mut seen = Vec::new();
    let request = |link, attempt, budget, _| {
        seen.push((
            link == 1,
            attempt,
            tokio::time::Instant::now() - started,
            budget,
        ));
        async move {
            if link == 1 {
                tokio::time::sleep(Duration::from_secs(10)).await;
                Ok("recovered")
            } else {
                // Includes a gateway future waiting for readiness or a slot.
                std::future::pending::<Result<&str, fallback::Miss>>().await
            }
        }
    };
    let result = fallback::run(&settings, deadline, 2, request, |_, _| {}).await;
    assert_eq!(result, Ok("recovered"));
    assert_eq!(seen.len(), 2);
    // Each model's share is the remaining time over the models left.
    assert_eq!(seen[0], (false, 0, Duration::ZERO, Duration::from_secs(11)));
    assert!(seen[1].0);
    assert!(seen[1].3 >= Duration::from_secs(11));
    assert!(tokio::time::Instant::now() < deadline);
}

#[tokio::test(start_paused = true)]
async fn queued_voice_shares_the_original_scene_deadline() {
    let settings = VoiceSettings::hosted();
    let started = tokio::time::Instant::now();
    let deadline = started + settings.scene_timeout;
    tokio::time::sleep(Duration::from_secs(14)).await;
    let mut seen = Vec::new();
    let request = |link, _, budget, _| {
        seen.push((link == 1, tokio::time::Instant::now() - started, budget));
        async move {
            if link == 1 {
                tokio::time::sleep(Duration::from_secs(3)).await;
                Ok(())
            } else {
                std::future::pending::<Result<(), fallback::Miss>>().await
            }
        }
    };
    let result = fallback::run(&settings, deadline, 2, request, |_, _| {}).await;
    assert_eq!(result, Ok(()));
    assert_eq!(seen.len(), 2);
    assert!(seen[0].2 <= Duration::from_secs(4));
    assert!(seen[1].0);
    assert!(seen[1].1 >= Duration::from_secs(18));
    assert!(tokio::time::Instant::now() < deadline);
}

#[tokio::test(start_paused = true)]
async fn exhausted_scene_cancels_escalation_and_starts_no_later_calls() {
    let settings = VoiceSettings::hosted();
    let deadline = tokio::time::Instant::now() + settings.scene_timeout;
    let mut seen = 0;
    let request = |_, _, _, _| {
        seen += 1;
        std::future::pending::<Result<(), fallback::Miss>>()
    };
    let result = fallback::run(&settings, deadline, 2, request, |_, _| {}).await;
    assert_eq!(result, Err(()));
    assert_eq!(seen, 2);
    assert!(tokio::time::Instant::now() >= deadline);
    let request = |_, _, _, _| {
        panic!("expired scenes have no request budget");
        #[allow(unreachable_code)]
        std::future::ready(Ok::<(), fallback::Miss>(()))
    };
    let result = fallback::run(&settings, deadline, 2, request, |_, _| {}).await;
    assert_eq!(result, Err(()));
}

#[tokio::test]
async fn default_model_and_equal_concrete_models_skip_escalation() {
    let seen = Arc::new(Mutex::new(Vec::<Value>::new()));
    let (address, server) = serve(plain_provider(seen.clone(), |_, _| String::new())).await;
    for explicit in [false, true] {
        let mut config = tiered_config(address, &[]);
        config.model = "test-entity-model".into();
        if !explicit {
            config.capability_models.clear();
        }
        let settings = VoiceSettings {
            escalation_model: Some("test-entity-model".into()),
            ..VoiceSettings::hosted()
        };
        seen.lock().unwrap().clear();
        let app =
            router_with_models::<()>(Arc::new(Some(config)), Ok(BTreeMap::new()), Ok(settings));
        let (status, _) = scene(&app, &context()).await;
        assert_eq!(status, StatusCode::BAD_GATEWAY);
        assert_eq!(models_for(&seen.lock().unwrap(), "Vale:").len(), 1);
    }
    // Two exact registry IDs can refer to one concrete model.
    let mut config = tiered_config(address, &[]);
    config.registry = Some(Arc::new(
        crate::ai_gateway::CapabilityRegistrySnapshot::from_json(
            &json!({"schema_version":1,"snapshot_version":"same-concrete-test","declared":
            (["test-entity-model", "alternate-name"].map(|id| json!({
                "requested_model_id":id,"provider":"openrouter",
                "concrete_model":{"model_id":"test-entity-model"},
                "supported_parameters":{"json_mode":true,"structured_output":true},
                "input_modalities":["text"],"output_modalities":["text"],
                "capabilities":["world_content"],"prompt_adapter":{"id":"openai-chat","version":"1"}
            }))), "discovered":[]})
            .to_string(),
        )
        .unwrap(),
    ));
    seen.lock().unwrap().clear();
    let app = router_with_models::<()>(
        Arc::new(Some(config)),
        Ok(BTreeMap::new()),
        Ok(VoiceSettings {
            escalation_model: Some("alternate-name".into()),
            ..VoiceSettings::hosted()
        }),
    );
    let (status, _) = scene(&app, &context()).await;
    assert_eq!(status, StatusCode::BAD_GATEWAY);
    assert_eq!(
        models_for(&seen.lock().unwrap(), "Vale:"),
        ["test-entity-model"]
    );
    server.abort();
}

#[tokio::test]
async fn unqualified_tiers_and_selected_models_fail_before_provider_calls() {
    let seen = Arc::new(Mutex::new(Vec::<Value>::new()));
    let (address, server) = serve(plain_provider(seen.clone(), |_, stem| stem_reply(stem))).await;
    for reflection in [false, true] {
        let settings = VoiceSettings {
            reflection_model: reflection.then(|| "missing-model".into()),
            fallback_models: vec!["test-entity-model".into(), "missing-model".into()],
            ..VoiceSettings::hosted()
        };
        let app = router_with_models::<()>(
            Arc::new(Some(tiered_config(address, &[]))),
            Ok(cast_models()),
            Ok(settings),
        );
        assert_eq!(
            scene(&app, &context()).await.0,
            StatusCode::SERVICE_UNAVAILABLE
        );
    }
    let mut voice_only = test_config(address);
    voice_only.registry = Some(Arc::new(
        crate::ai_gateway::CapabilityRegistrySnapshot::from_json(
            &json!({"schema_version":1,"snapshot_version":"voice-only-test","declared":[{
            "requested_model_id":"voice-only","provider":"openrouter",
            "concrete_model":{"model_id":"voice-only"},
            "input_modalities":["text"],"output_modalities":["text"],
            "capabilities":["voice"],"prompt_adapter":{"id":"openai-chat","version":"1"}
        }],"discovered":[]})
            .to_string(),
        )
        .unwrap(),
    ));
    let app = router_with_models::<()>(
        Arc::new(Some(voice_only)),
        Ok(cast_models()),
        Ok(VoiceSettings {
            escalation_model: Some("voice-only".into()),
            ..VoiceSettings::hosted()
        }),
    );
    assert_eq!(
        scene(&app, &context()).await.0,
        StatusCode::SERVICE_UNAVAILABLE
    );
    let mut config = tiered_config(address, &[("escalation-model", false)]);
    config
        .capability_models
        .insert(ModelCapability::WorldContent, "missing-model".into());
    let app = router_with_models::<()>(
        Arc::new(Some(config)),
        Ok(BTreeMap::new()),
        Ok(VoiceSettings {
            escalation_model: Some("escalation-model".into()),
            ..VoiceSettings::hosted()
        }),
    );
    assert_eq!(scene(&app, &context()).await.0, StatusCode::BAD_GATEWAY);
    assert!(seen.lock().unwrap().is_empty());
    server.abort();
}

#[tokio::test]
async fn shared_reflections_use_the_new_thought_and_keep_evidence_and_models() {
    let seen = Arc::new(Mutex::new(Vec::<Value>::new()));
    let provider = plain_provider(seen.clone(), |_, stem| stem_reply(stem));
    let (address, server) = serve(provider).await;
    let mut c = context();
    c.entities[0].memories.push(Memory {
        signed: None,
        seq: Some(4),
        turn: 1,
        kind: "event".into(),
        text: "The keeper declined my request.".into(),
    });
    resting(&mut c);
    let settings = VoiceSettings {
        reflection_model: Some("reflection-model".into()),
        ..VoiceSettings::hosted()
    };
    let config = tiered_config(address, &[("reflection-model", false)]);
    let result = complete_selected(
        &config,
        &c,
        &cast_models(),
        &settings,
        &["vale".into()],
        true,
        None,
    )
    .await
    .unwrap();
    let growth = &result["entries"][0]["reflection"];
    assert_eq!(growth["evidence"], json!([4]));
    assert_eq!(growth["models"]["thought"], "vale-model");
    assert_eq!(growth["models"]["persona"], "reflection-model");
    let requests = seen.lock().unwrap();
    let revision = requests
        .iter()
        .find(|r| stem_of(r) == "Vale, who I am now:")
        .unwrap();
    let view = turn_of(revision, "assistant");
    assert!(view.contains(" On my mind: I felt welcome."), "{view}");
    server.abort();
}
