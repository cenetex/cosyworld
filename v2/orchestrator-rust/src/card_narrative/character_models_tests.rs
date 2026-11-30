use super::*;

#[test]
fn both_deployments_pin_every_card_character_to_an_eligible_model() {
    let mut maps = Vec::new();
    for file in [
        include_str!("../../../../fly.toml"),
        include_str!("../../../../fly.lonelyforest.toml"),
    ] {
        let field = |name: &str| {
            file.lines()
                .find_map(|line| {
                    line.trim()
                        .strip_prefix(&format!("{name} = '"))
                        .and_then(|value| value.strip_suffix('\''))
                })
                .expect("deployment JSON field")
        };
        let models = parse_character_models(field("COSYWORLD_CARD_CHARACTER_MODELS_JSON")).unwrap();
        let registry = crate::ai_gateway::CapabilityRegistrySnapshot::from_json(field(
            "COSYWORLD_AI_REGISTRY_JSON",
        ))
        .unwrap();
        for model in models.values() {
            let pinned = registry
                .pin(
                    ModelCapability::WorldContent,
                    Some(model),
                    crate::ai_gateway::DataPolicyMode::Production,
                )
                .unwrap();
            assert_eq!(pinned.requested_model_id(), model);
            if ["openai/gpt-6-luna", "anthropic/claude-haiku-5.5"].contains(&model.as_str()) {
                let parameters = pinned.candidate().supported_parameters();
                assert!(parameters.reasoning, "{model}");
                assert!(!parameters.accepts_temperature(), "{model}");
            }
        }
        maps.push(models);
    }
    let cast = |models: [&str; 7]| {
        let ids = [
            "vale",
            "moth",
            "keeper",
            "badger",
            "listener",
            "wittgenstein",
            "baudrillard",
        ];
        let models = models.map(String::from);
        ids.map(String::from)
            .into_iter()
            .zip(models)
            .collect::<BTreeMap<_, _>>()
    };
    let gemma = "google/gemma-4-26b-a4b-it";
    let haiku = "anthropic/claude-haiku-5.5";
    let inkling = "thinkingmachines/inkling-2-small";
    let qwen = "qwen/qwen3.8-27b";
    assert_eq!(
        maps[0],
        cast([gemma, gemma, haiku, gemma, gemma, inkling, qwen])
    );
    assert_eq!(
        maps[1],
        cast([gemma, gemma, haiku, gemma, gemma, inkling, qwen])
    );
}

#[test]
fn character_model_config_covers_every_avatar_with_exact_ids() {
    assert!(parse_character_models(r#"{"vale":"one"}"#).is_err());
    let all = r#"{"vale":"one","moth":"two","keeper":"three","badger":"four","listener":"five","wittgenstein":"thinkingmachines/inkling-2-small","baudrillard":"qwen/qwen3.8-27b"}"#;
    assert!(parse_character_models(all).is_ok());
}
