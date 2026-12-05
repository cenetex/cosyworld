use super::*;

const DEPLOYMENTS: [&str; 2] = [
    include_str!("../../../../fly.toml"),
    include_str!("../../../../fly.lonelyforest.toml"),
];
const ACADEMY_CAST: [(&str, &str); 5] = [
    ("greek-academy-socrates", "thedrummer/cydonia-24b-v4.1"),
    ("greek-academy-plato", AION_MINI),
    ("greek-academy-aristotle", "sao10k/l3-lunaris-8b"),
    ("wittgenstein", "thedrummer/unslopnemo-12b"),
    ("baudrillard", "sao10k/l3.1-euryale-70b"),
];

fn deployment_field<'a>(file: &'a str, name: &str) -> &'a str {
    file.lines()
        .find_map(|line| {
            line.trim()
                .strip_prefix(&format!("{name} = '"))
                .and_then(|value| value.strip_suffix('\''))
        })
        .expect("deployment JSON field")
}

#[test]
fn both_deployments_pin_every_card_character_to_an_eligible_model() {
    let gemma = "google/gemma-4-26b-a4b-it";
    let cast: BTreeMap<_, _> = [
        ("vale", gemma),
        ("moth", gemma),
        ("keeper", "anthropic/claude-haiku-5.5"),
        ("badger", gemma),
        ("listener", gemma),
    ]
    .into_iter()
    .chain(ACADEMY_CAST)
    .map(|(id, model)| (id.into(), model.into()))
    .collect();
    for (index, file) in DEPLOYMENTS.into_iter().enumerate() {
        let (config, models) = deployment_config(file, "127.0.0.1:9".parse().unwrap());
        if index == 0 {
            assert!(models.values().all(|model| model == "openrouter/free"));
            assert_eq!(
                models.keys().collect::<Vec<_>>(),
                cast.keys().collect::<Vec<_>>()
            );
        } else {
            assert_eq!(models, cast);
        }
        for model in models.values() {
            let (tier, capability) = tier_config(&config, Some(model));
            let pinned = tier.pin_model(capability).unwrap();
            assert_eq!(pinned.requested_model_id(), model);
            if ["openai/gpt-6-luna", "anthropic/claude-haiku-5.5"].contains(&model.as_str()) {
                let parameters = pinned.candidate().supported_parameters();
                assert!(parameters.reasoning, "{model}");
                assert!(!parameters.accepts_temperature(), "{model}");
            }
        }
    }
}

fn deployment_config(file: &str, address: SocketAddr) -> (AiConfig, BTreeMap<String, String>) {
    let mut config = tests::tiered_config(address, &[]);
    config.data_policy_mode = crate::ai_gateway::DataPolicyMode::Production;
    let registry = deployment_field(file, "COSYWORLD_AI_REGISTRY_JSON");
    config.registry = Some(Arc::new(
        crate::ai_gateway::CapabilityRegistrySnapshot::from_json(registry).unwrap(),
    ));
    let cast = deployment_field(file, "COSYWORLD_CARD_CHARACTER_MODELS_JSON");
    (config, parse_character_models(cast).unwrap())
}

#[tokio::test]
async fn academy_dialogue_sends_each_philosopher_to_their_own_model() {
    let seen = Arc::new(Mutex::new(Vec::new()));
    let (address, server) = tests::serve(tests::plain_provider(seen.clone(), |_, _| {
        "What makes you so sure?".into()
    }))
    .await;
    let (config, cast) = deployment_config(DEPLOYMENTS[1], address);
    let settings = VoiceSettings::hosted();
    for (id, _) in ACADEMY_CAST {
        let mut context = tests::context();
        context.entities[0].id = id.into();
        let deadline = tokio::time::Instant::now() + settings.scene_timeout;
        let (line, _) = speak(
            &config,
            &context,
            &cast,
            &settings,
            deadline,
            id,
            Part::Line,
        )
        .await
        .expect(id);
        assert_eq!(line, "What makes you so sure?");
    }
    let requests = seen.lock().unwrap();
    assert_eq!(requests.len(), ACADEMY_CAST.len());
    for (request, (_, model)) in requests.iter().zip(ACADEMY_CAST) {
        assert_eq!(request["model"], model);
        assert!(request.get("response_format").is_none());
        if model == AION_MINI {
            assert_eq!(request["reasoning"]["effort"], "low");
            assert_eq!(request["max_tokens"], 768);
        } else {
            assert!(request.get("reasoning").is_none());
            assert_eq!(request["max_tokens"], 192);
        }
    }
    server.abort();
}

#[test]
fn character_model_config_covers_every_avatar_with_exact_ids() {
    assert!(parse_character_models(r#"{"vale":"one"}"#).is_err());
    let all = r#"{"vale":"one","moth":"two","keeper":"three","badger":"four","listener":"five","wittgenstein":"thinkingmachines/inkling-2-small","baudrillard":"qwen/qwen3.8-27b"}"#;
    assert!(parse_character_models(all).is_ok());
}
