use super::{
    chat_response::{readable_message_content, readable_reasoning_trace},
    spend::{next_utc_day_unix, server_daily_spend_exhausted, uses_server_paid_openrouter},
    *,
};

/// A character's view is its own assistant turn after silence; only a
/// route that continues a final assistant turn gets the opening quote.
#[test]
fn a_view_is_its_own_turn_and_a_quote_closes_the_speech() {
    let roles = |turns: Value| -> Vec<String> {
        let turns = turns.as_array().unwrap().iter();
        turns.map(|t| t["role"].as_str().unwrap().into()).collect()
    };
    assert_eq!(
        roles(chat_messages("Voice.", "", "Scene".into(), false)),
        ["system", "user"]
    );
    let view = chat_messages(
        "",
        "I am Pip.",
        "Vale says, \u{201c}Hi.\u{201d}".into(),
        false,
    );
    assert_eq!(view[0]["content"], SILENCE);
    let led = chat_messages("", &led("You are here.", "I am Pip."), "Now?".into(), false);
    assert_eq!(led[0], json!({"role": "user", "content": "You are here."}));
    assert_eq!(led[1], json!({"role": "assistant", "content": "I am Pip."}));
    let talk = chat_messages("You are Pip.", "I am Pip.", "Jun: Thanks.".into(), false);
    assert_eq!(roles(talk), ["system", "user", "assistant", "user"]);
    assert_eq!(roles(view), ["user", "assistant", "user"]);
    let quoted = chat_messages(
        "",
        "I am Pip.",
        "Vale says, \u{201c}Hi.\u{201d}".into(),
        true,
    );
    assert_eq!(
        quoted[3],
        json!({"role": "assistant", "content": "\u{201c}", "prefix": true})
    );
    assert_eq!(
        prefilled("Mind the oil,\u{201d} he says"),
        ("\u{201c}Mind the oil,\u{201d} he says".into(), true)
    );
    assert_eq!(
        prefilled("\u{201c}Mind the oil, and"),
        ("\u{201c}Mind the oil, and".into(), false)
    );
}

#[test]
fn provider_names_follow_the_configured_endpoint() {
    let config = |base_url: &str| AiConfig {
        api_key: "test".to_string(),
        base_url: base_url.to_string(),
        model: "test-model".to_string(),
        reasoning_effort: None,
        ..AiConfig::default()
    };
    assert_eq!(
        ai_provider_name(Some(&config("https://openrouter.ai/api/v1"))),
        "openrouter"
    );
    assert_eq!(
        ai_provider_name(Some(&config("https://api.openai.com/v1"))),
        "openai"
    );
    assert_eq!(
        ai_provider_name(Some(&config("http://127.0.0.1:8080/v1"))),
        "openai_compatible"
    );
    assert_eq!(ai_provider_name(None), "unconfigured");
}

#[test]
fn local_sidecars_are_keyless_but_remote_endpoints_are_not() {
    assert!(local_ai_base_url("http://127.0.0.1:8080/v1"));
    assert!(local_ai_base_url("http://localhost:8080/v1"));
    assert!(!local_ai_base_url("https://openrouter.ai/api/v1"));
    assert!(!local_ai_base_url("https://api.openai.com/v1"));
    assert_eq!(
        enabled_ai_api_key(None, "http://127.0.0.1:8080/v1").as_deref(),
        Some("local-ai")
    );
    assert_eq!(
        enabled_ai_api_key(None, "https://api.openai.com/v1"),
        None,
        "omitting credentials from a remote deployment keeps AI disabled"
    );
}

#[test]
fn openrouter_room_sessions_are_stable_provider_scoped_and_room_specific() {
    let openrouter = AiConfig {
        base_url: "https://openrouter.ai/api/v1".to_string(),
        ..AiConfig::default()
    };
    let mut first = json!({});
    let mut repeated = json!({});
    let mut other_room = json!({});
    add_openrouter_room_session(&openrouter, &mut first, Some(71));
    add_openrouter_room_session(&openrouter, &mut repeated, Some(71));
    add_openrouter_room_session(&openrouter, &mut other_room, Some(72));

    assert_eq!(first["session_id"], "cosyworld-room-71");
    assert_eq!(repeated["session_id"], first["session_id"]);
    assert_eq!(other_room["session_id"], "cosyworld-room-72");

    let openai = AiConfig {
        base_url: "https://api.openai.com/v1".to_string(),
        ..AiConfig::default()
    };
    let mut non_openrouter = json!({});
    add_openrouter_room_session(&openai, &mut non_openrouter, Some(71));
    assert!(non_openrouter.get("session_id").is_none());

    let mut no_room = json!({});
    add_openrouter_room_session(&openrouter, &mut no_room, None);
    add_openrouter_room_session(&openrouter, &mut no_room, Some(0));
    assert!(no_room.get("session_id").is_none());
}

#[test]
fn enabled_production_ai_requires_an_explicit_registry() {
    let error = require_explicit_production_registry(None, DataPolicyMode::Production)
        .expect_err("production AI without a reviewed registry must not boot");

    assert!(error.contains(AI_REGISTRY_ENV), "{error}");
    assert!(
        error.contains("COSYWORLD_DEPLOY_PROFILE=production"),
        "{error}"
    );
    assert!(error.contains("disable AI by unsetting"), "{error}");
    assert!(error.contains("OPENROUTER_API_KEY"), "{error}");

    require_explicit_production_registry(None, DataPolicyMode::Development)
        .expect("development keeps the legacy fallback");
    let registry = startup_validation_registry();
    require_explicit_production_registry(Some(&registry), DataPolicyMode::Production)
        .expect("a configured production registry passes the presence guard");
}

fn startup_validation_registry() -> CapabilityRegistrySnapshot {
    CapabilityRegistrySnapshot::from_json(
        r#"{
          "schema_version": 1,
          "snapshot_version": "startup-validation-1",
          "declared": [
            {
              "requested_model_id": "provider/generalist",
              "provider": "test-provider",
              "concrete_model": {"model_id": "provider/generalist", "revision": "r1"},
              "input_modalities": ["text"],
              "output_modalities": ["text"],
              "supported_parameters": {"structured_output": true, "json_mode": true},
              "data_policy": {"retention": "none", "training": "prohibited"},
              "capabilities": ["voice", "intent_json", "world_content"]
            },
            {
              "requested_model_id": "provider/voice-only",
              "provider": "test-provider",
              "concrete_model": {"model_id": "provider/voice-only", "revision": "r1"},
              "input_modalities": ["text"],
              "output_modalities": ["text"],
              "data_policy": {"retention": "none", "training": "prohibited"},
              "capabilities": ["voice"]
            },
            {
              "requested_model_id": "provider/non-zdr-planner",
              "provider": "test-provider",
              "concrete_model": {"model_id": "provider/non-zdr-planner", "revision": "r1"},
              "input_modalities": ["text"],
              "output_modalities": ["text"],
              "supported_parameters": {"json_mode": true},
              "data_policy": {"retention": "provider_default", "training": "permitted"},
              "capabilities": ["intent_json"]
            }
          ]
        }"#,
    )
    .expect("startup validation registry")
}

#[test]
fn startup_rejects_unknown_capability_override_with_stable_context() {
    let error = validate_ai_routing_configuration(
        &startup_validation_registry(),
        &BTreeMap::from([(ModelCapability::IntentJson, "provider/missing".to_string())]),
        DataPolicyMode::Production,
    )
    .expect_err("an unknown effective model must stop startup");

    assert!(error.contains(AI_CAPABILITY_MODELS_ENV), "{error}");
    assert!(error.contains(AI_REGISTRY_ENV), "{error}");
    assert!(error.contains("intent_json"), "{error}");
    assert!(error.contains("\"provider/missing\""), "{error}");
    assert!(error.contains("inference_registry_error"), "{error}");
}

#[test]
fn startup_rejects_capability_mismatch_but_accepts_non_zdr_override() {
    let registry = startup_validation_registry();
    let mismatch = validate_ai_routing_configuration(
        &registry,
        &BTreeMap::from([(
            ModelCapability::IntentJson,
            "provider/voice-only".to_string(),
        )]),
        DataPolicyMode::Production,
    )
    .expect_err("a voice-only model cannot be the planner");
    assert!(mismatch.contains("intent_json"), "{mismatch}");
    assert!(mismatch.contains("\"provider/voice-only\""), "{mismatch}");
    assert!(
        mismatch.contains("inference_capability_mismatch"),
        "{mismatch}"
    );

    validate_ai_routing_configuration(
        &registry,
        &BTreeMap::from([(
            ModelCapability::IntentJson,
            "provider/non-zdr-planner".to_string(),
        )]),
        DataPolicyMode::Production,
    )
    .expect("server-authored planner input may use a non-ZDR route");
}

#[test]
fn startup_accepts_valid_effective_capability_overrides() {
    validate_ai_routing_configuration(
        &startup_validation_registry(),
        &BTreeMap::from([
            (ModelCapability::Voice, "provider/voice-only".to_string()),
            (
                ModelCapability::IntentJson,
                "provider/generalist".to_string(),
            ),
            (
                ModelCapability::WorldContent,
                "provider/generalist".to_string(),
            ),
        ]),
        DataPolicyMode::Production,
    )
    .expect("every effective selection is eligible");
}

#[test]
fn production_capability_audit_does_not_treat_unknown_policy_as_a_gap() {
    let fallback =
        CapabilityRegistrySnapshot::legacy("legacy-config-v1", "openrouter", "provider/unreviewed")
            .expect("legacy registry");

    validate_ai_routing_configuration(&fallback, &BTreeMap::new(), DataPolicyMode::Production)
        .expect("unknown policy remains metadata for server-authored input");

    validate_ai_routing_configuration(&fallback, &BTreeMap::new(), DataPolicyMode::Development)
        .expect("legacy local development stays compatible");
}

#[test]
fn both_deployments_boot_with_their_registry_and_capability_models() {
    let field = |file: &'static str, name: &str| {
        file.lines()
            .find_map(|line| line.trim().strip_prefix(name)?.strip_prefix(" = '"))
            .and_then(|value| value.strip_suffix('\''))
            .unwrap()
    };
    for file in [
        include_str!("../../../fly.toml"),
        include_str!("../../../fly.lonelyforest.toml"),
    ] {
        let registry = CapabilityRegistrySnapshot::from_json(field(file, AI_REGISTRY_ENV)).unwrap();
        let models = parse_capability_models(Some(field(file, AI_CAPABILITY_MODELS_ENV))).unwrap();
        validate_ai_routing_configuration(&registry, &models, DataPolicyMode::Production).unwrap();
    }
    let dev = include_str!("../../../fly.toml");
    let models = parse_capability_models(Some(field(dev, AI_CAPABILITY_MODELS_ENV))).unwrap();
    for capability in [ModelCapability::Voice, ModelCapability::WorldContent] {
        assert_eq!(models[&capability], OPENROUTER_FREE_MODEL);
    }
    assert_eq!(models[&ModelCapability::IntentJson], "openai/gpt-6-luna");
}

#[test]
fn reasoning_shape_fallback_accepts_current_provider_wording() {
    let disabled = json!({ "effort": "none" });
    assert_eq!(
        reasoning_compatibility_fallback(
            reqwest::StatusCode::BAD_REQUEST,
            Some("Reasoning must be enabled for this model"),
            Some(&disabled),
        ),
        Some(ReasoningCompatibilityFallback::Enable),
    );
    assert_eq!(
        reasoning_compatibility_fallback(
            reqwest::StatusCode::BAD_REQUEST,
            Some("Invalid reasoning effort: none"),
            Some(&disabled),
        ),
        Some(ReasoningCompatibilityFallback::Omit),
    );
    let minimal = json!({ "effort": "minimal" });
    assert_eq!(
        reasoning_compatibility_fallback(
            reqwest::StatusCode::BAD_REQUEST,
            Some("Invalid reasoning effort: minimal"),
            Some(&minimal),
        ),
        Some(ReasoningCompatibilityFallback::Omit),
    );

    let enabled = json!({ "enabled": true, "exclude": true });
    assert_eq!(
        reasoning_compatibility_fallback(
            reqwest::StatusCode::BAD_REQUEST,
            Some("Reasoning is mandatory and cannot be disabled"),
            Some(&enabled),
        ),
        None,
    );
}

#[test]
fn readable_reasoning_prefers_summaries_and_ignores_encrypted_blocks() {
    let message = json!({
        "reasoning": "raw fallback",
        "reasoning_details": [
            { "type": "reasoning.text", "text": "longer raw reasoning" },
            { "type": "reasoning.encrypted", "data": "opaque-secret" },
            { "type": "reasoning.summary", "summary": "A brief useful thought." }
        ]
    });
    assert_eq!(
        readable_reasoning_trace(&message).as_deref(),
        Some("A brief useful thought.")
    );
    assert!(readable_reasoning_trace(&json!({
        "reasoning_details": [{ "type": "reasoning.encrypted", "data": "opaque-secret" }]
    }))
    .is_none());
    assert_eq!(
        readable_reasoning_trace(&json!({ "reasoning_content": "  one\nthought  " })).as_deref(),
        Some("one thought")
    );
}

#[test]
fn readable_message_content_accepts_string_and_text_part_shapes() {
    assert_eq!(
        readable_message_content(&json!({ "content": "  hello there  " })).as_deref(),
        Some("hello there")
    );
    assert_eq!(
        readable_message_content(&json!({
            "content": [
                { "type": "output_text", "text": "first line" },
                { "type": "image", "image_url": "ignored" },
                { "type": "tool_call", "text": "also ignored" },
                { "type": "text", "content": "second line" }
            ]
        }))
        .as_deref(),
        Some("first line\nsecond line")
    );
    assert!(readable_message_content(&json!({
        "content": null,
        "reasoning": "thinking only"
    }))
    .is_none());
}

#[test]
fn low_credit_threshold_is_bounded_and_invalid_values_fail_closed() {
    assert_eq!(
        parse_low_credit_threshold(None).expect("documented default"),
        DEFAULT_LOW_CREDIT_THRESHOLD
    );
    assert_eq!(
        parse_low_credit_threshold(Some("0")).expect("zero disables the warning"),
        0.0
    );
    assert_eq!(
        parse_low_credit_threshold(Some("12.5")).expect("bounded threshold"),
        12.5
    );
    for invalid in ["-1", "10001", "NaN", "infinite", "credits"] {
        assert!(
            parse_low_credit_threshold(Some(invalid)).is_err(),
            "{invalid}"
        );
    }
}

#[test]
fn server_budget_closes_at_twenty_dollars_and_resets_on_utc_boundary() {
    assert!(!server_daily_spend_exhausted(19.999_999));
    assert!(server_daily_spend_exhausted(20.0));
    assert!(server_daily_spend_exhausted(20.01));
    assert_eq!(next_utc_day_unix(0), 86_400);
    assert_eq!(next_utc_day_unix(86_399), 86_400);
    assert_eq!(next_utc_day_unix(86_400), 172_800);

    let server = AiConfig {
        api_key: "sk-or-server".to_string(),
        base_url: "https://openrouter.ai/api/v1".to_string(),
        server_paid: true,
        ..AiConfig::default()
    };
    assert!(uses_server_paid_openrouter(&server));
    assert!(!uses_server_paid_openrouter(
        &server.for_transient_openrouter("sk-or-player".to_string())
    ));
}

#[test]
fn gateway_errors_have_stable_telemetry_codes() {
    assert_eq!(
        AiGatewayError {
            kind: AiFailureKind::InvalidResponse,
            message: "bad response".to_string(),
            attempts: 1,
            latency: Duration::ZERO,
        }
        .code(),
        "inference_invalid_response"
    );
}
