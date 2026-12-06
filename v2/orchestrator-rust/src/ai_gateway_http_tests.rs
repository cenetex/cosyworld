use super::registry::DataPolicyEligibility;
use super::*;
use axum::{
    http::StatusCode,
    response::IntoResponse,
    routing::{get, post},
    Json, Router,
};
use std::sync::{
    atomic::{AtomicBool, AtomicUsize, Ordering},
    Arc,
};
use tokio::net::TcpListener;

#[tokio::test]
async fn gateway_retries_transient_provider_failures_once() {
    let attempts = Arc::new(AtomicUsize::new(0));
    let structured_format_seen = Arc::new(AtomicBool::new(false));
    let reasoning_none_seen = Arc::new(AtomicBool::new(false));
    let app = Router::new().route(
        "/chat/completions",
        post({
            let attempts = attempts.clone();
            let structured_format_seen = structured_format_seen.clone();
            let reasoning_none_seen = reasoning_none_seen.clone();
            move |Json(body): Json<Value>| {
                let attempts = attempts.clone();
                let structured_format_seen = structured_format_seen.clone();
                let reasoning_none_seen = reasoning_none_seen.clone();
                async move {
                    if body
                        .pointer("/response_format/json_schema/name")
                        .and_then(Value::as_str)
                        == Some("retry_test_schema")
                    {
                        structured_format_seen.store(true, Ordering::SeqCst);
                    }
                    if body.pointer("/reasoning/effort").and_then(Value::as_str) == Some("none") {
                        reasoning_none_seen.store(true, Ordering::SeqCst);
                    }
                    if attempts.fetch_add(1, Ordering::SeqCst) == 0 {
                        return (StatusCode::BAD_GATEWAY, "try again").into_response();
                    }
                    Json(json!({
                        "choices": [{ "message": { "content": "The kettle behaves." } }]
                    }))
                    .into_response()
                }
            }
        }),
    );
    let listener = TcpListener::bind("127.0.0.1:0")
        .await
        .expect("bind AI gateway retry test server");
    let addr = listener.local_addr().expect("AI gateway test address");
    let server = tokio::spawn(async move {
        let _ = axum::serve(listener, app).await;
    });
    let config = AiConfig {
        api_key: "test".to_string(),
        base_url: format!("http://{addr}"),
        model: "test-model".to_string(),
        reasoning_effort: Some("none".to_string()),
        ..AiConfig::default()
    };
    let response_format = json!({
        "type": "json_schema",
        "json_schema": {
            "name": "retry_test_schema",
            "strict": true,
            "schema": { "type": "object" }
        }
    });

    let completion = request_chat_completion(
        &config,
        ChatCompletionRequest {
            feature: "retry_test",
            prompt_version: "retry-test-v1",
            capability: ModelCapability::WorldContent,
            system: "system",
            user: "user",
            temperature: 0.0,
            max_tokens: 20,
            timeout: Duration::from_secs(2),
            max_attempts: 2,
            referer: "http://127.0.0.1",
            response_format: Some(&response_format),
            room_id: None,
        },
    )
    .await
    .expect("transient provider failure should retry");

    assert_eq!(completion.text, "The kettle behaves.");
    assert_eq!(completion.attempts, 2);
    assert_eq!(attempts.load(Ordering::SeqCst), 2);
    assert!(structured_format_seen.load(Ordering::SeqCst));
    assert!(reasoning_none_seen.load(Ordering::SeqCst));
    server.abort();
}

#[tokio::test]
async fn gateway_sends_one_pinned_alias_and_attributes_the_concrete_model() {
    let request_seen = Arc::new(AtomicBool::new(false));
    let app = Router::new().route(
        "/chat/completions",
        post({
            let request_seen = request_seen.clone();
            move |Json(body): Json<Value>| {
                let request_seen = request_seen.clone();
                async move {
                    request_seen.store(
                        body.get("model").and_then(Value::as_str) == Some("provider/auto")
                            && body.get("max_tokens").and_then(Value::as_u64) == Some(33)
                            && body.pointer("/stop/0").and_then(Value::as_str) == Some("<END>"),
                        Ordering::SeqCst,
                    );
                    Json(json!({
                        "model": "provider/concrete-2026-07-26",
                        "choices": [{ "message": { "content": "A small hello." } }]
                    }))
                }
            }
        }),
    );
    let listener = TcpListener::bind("127.0.0.1:0")
        .await
        .expect("bind pinned alias gateway test server");
    let addr = listener.local_addr().expect("AI gateway test address");
    let server = tokio::spawn(async move {
        let _ = axum::serve(listener, app).await;
    });
    let registry = CapabilityRegistrySnapshot::from_json(
        r#"{
          "schema_version": 1,
          "snapshot_version": "gateway-alias-1",
          "declared": [{
            "requested_model_id": "provider/auto",
            "provider": "test-provider",
            "mutable_alias": true,
            "input_modalities": ["text"],
            "output_modalities": ["text"],
            "supported_parameters": {"stop": true},
            "data_policy": {"retention": "none", "training": "prohibited"},
            "prompt_adapter": {"id": "cosy-chat", "version": "3"},
            "sampling": {"stop": ["<END>"], "hard_output_cap": 33},
            "capabilities": ["voice"]
          }]
        }"#,
    )
    .expect("valid alias registry");
    let config = AiConfig {
        api_key: "test".to_string(),
        base_url: format!("http://{addr}"),
        model: "provider/auto".to_string(),
        registry: Some(Arc::new(registry)),
        capability_models: BTreeMap::from([(ModelCapability::Voice, "provider/auto".to_string())]),
        data_policy_mode: DataPolicyMode::Production,
        ..AiConfig::default()
    };

    let completion = request_chat_completion(
        &config,
        ChatCompletionRequest {
            feature: "alias_test",
            prompt_version: "alias-test-v1",
            capability: ModelCapability::Voice,
            system: "system",
            user: "user",
            temperature: 0.6,
            max_tokens: 200,
            timeout: Duration::from_secs(2),
            max_attempts: 1,
            referer: "http://127.0.0.1",
            response_format: None,
            room_id: None,
        },
    )
    .await
    .expect("alias request");
    let attribution = completion
        .model_attribution
        .expect("resolved model attribution");

    assert!(request_seen.load(Ordering::SeqCst));
    assert_eq!(attribution.requested_model_id, "provider/auto");
    assert_eq!(
        attribution.resolved_model_id,
        "provider/concrete-2026-07-26"
    );
    assert_eq!(attribution.catalog_snapshot_version, "gateway-alias-1");
    assert_eq!(attribution.prompt_adapter_version, "3");
    server.abort();
}

#[tokio::test]
async fn gateway_omits_temperature_the_registry_marks_unsupported() {
    let seen = Arc::new(std::sync::Mutex::new(Vec::<Value>::new()));
    let app = Router::new().route(
        "/chat/completions",
        post({
            let seen = seen.clone();
            move |Json(body): Json<Value>| {
                let seen = seen.clone();
                async move {
                    seen.lock().unwrap().push(body);
                    Json(json!({ "choices": [{ "message": { "content": "Hello." } }] }))
                }
            }
        }),
    );
    let listener = TcpListener::bind("127.0.0.1:0").await.expect("bind");
    let addr = listener.local_addr().expect("address");
    let server = tokio::spawn(async move {
        let _ = axum::serve(listener, app).await;
    });
    let entry = |model: &str, temperature: &str| {
        format!(
            r#"{{"requested_model_id":"{model}","provider":"openrouter","input_modalities":["text"],"output_modalities":["text"],"supported_parameters":{{"structured_output":true,"json_mode":true,"reasoning":true{temperature}}},"data_policy":{{"retention":"none","training":"prohibited"}},"capabilities":["world_content"],"sampling":{{"temperature":0.4,"hard_output_cap":64}}}}"#
        )
    };
    let registry = CapabilityRegistrySnapshot::from_json(&format!(
        r#"{{"schema_version":1,"snapshot_version":"temperature-1","declared":[{},{}]}}"#,
        entry("test/no-temperature", r#","temperature":false"#),
        entry("test/legacy", ""),
    ))
    .expect("valid registry");
    for model in ["test/no-temperature", "test/legacy"] {
        let config = AiConfig {
            api_key: "test".to_string(),
            base_url: format!("http://{addr}"),
            model: model.to_string(),
            registry: Some(Arc::new(registry.clone())),
            capability_models: BTreeMap::from([(ModelCapability::WorldContent, model.to_string())]),
            reasoning_effort: Some("none".to_string()),
            data_policy_mode: DataPolicyMode::Production,
            ..AiConfig::default()
        };
        request_chat_completion(
            &config,
            ChatCompletionRequest {
                feature: "temperature_test",
                prompt_version: "temperature-test-v1",
                capability: ModelCapability::WorldContent,
                system: "system",
                user: "user",
                temperature: 0.9,
                max_tokens: 32,
                timeout: Duration::from_secs(2),
                max_attempts: 1,
                referer: "http://127.0.0.1",
                response_format: None,
                room_id: None,
            },
        )
        .await
        .expect("completion");
    }
    let seen = seen.lock().unwrap();
    assert!(seen[0].get("temperature").is_none());
    assert_eq!(seen[0].pointer("/reasoning/effort"), Some(&json!("none")));
    assert_eq!(seen[1]["temperature"], json!(0.4));
    server.abort();
}

#[tokio::test]
async fn production_non_zdr_global_request_reaches_provider_without_privacy_constraints() {
    let request_shape_seen = Arc::new(AtomicBool::new(false));
    let app = Router::new().route(
        "/chat/completions",
        post({
            let request_shape_seen = request_shape_seen.clone();
            move |Json(body): Json<Value>| {
                let request_shape_seen = request_shape_seen.clone();
                async move {
                    request_shape_seen.store(
                        body.get("provider").is_none()
                            && body.pointer("/messages/0/content").and_then(Value::as_str)
                                == Some("server-authored system")
                            && body.pointer("/messages/1/content").and_then(Value::as_str)
                                == Some("server-authored world event"),
                        Ordering::SeqCst,
                    );
                    Json(json!({
                        "choices": [{ "message": { "content": "The world answers." } }]
                    }))
                }
            }
        }),
    );
    let listener = TcpListener::bind("127.0.0.1:0")
        .await
        .expect("bind privacy gateway test server");
    let addr = listener.local_addr().expect("AI gateway test address");
    let server = tokio::spawn(async move {
        let _ = axum::serve(listener, app).await;
    });
    let registry = CapabilityRegistrySnapshot::from_json(
        r#"{
          "schema_version": 1,
          "snapshot_version": "privacy-unknown-1",
          "declared": [{
            "requested_model_id": "provider/unknown-policy",
            "provider": "test-provider",
            "concrete_model": {"model_id": "provider/unknown-policy"},
            "input_modalities": ["text"],
            "output_modalities": ["text"],
            "capabilities": ["voice"]
          }]
        }"#,
    )
    .expect("valid unknown-policy registry");
    let config = AiConfig {
        api_key: "test".to_string(),
        base_url: format!("http://{addr}"),
        model: "provider/unknown-policy".to_string(),
        registry: Some(Arc::new(registry)),
        data_policy_mode: DataPolicyMode::Production,
        ..AiConfig::default()
    };

    let completion = request_chat_completion(
        &config,
        ChatCompletionRequest {
            feature: "non_zdr_global_test",
            prompt_version: "non-zdr-global-test-v1",
            capability: ModelCapability::Voice,
            system: "server-authored system",
            user: "server-authored world event",
            temperature: 0.0,
            max_tokens: 20,
            timeout: Duration::from_secs(2),
            max_attempts: 1,
            referer: "http://127.0.0.1",
            response_format: None,
            room_id: None,
        },
    )
    .await
    .expect("unknown production policy does not block server-authored input");

    assert!(request_shape_seen.load(Ordering::SeqCst));
    assert_eq!(
        completion
            .model_attribution
            .expect("non-ZDR global attribution")
            .data_policy,
        DataPolicyEligibility::default()
    );
    server.abort();
}

#[tokio::test]
async fn production_zdr_global_request_sends_truthful_openrouter_constraints() {
    let request_shape_seen = Arc::new(AtomicBool::new(false));
    let app = Router::new().route(
        "/chat/completions",
        post({
            let request_shape_seen = request_shape_seen.clone();
            move |Json(body): Json<Value>| {
                let request_shape_seen = request_shape_seen.clone();
                async move {
                    request_shape_seen.store(
                        body.pointer("/provider/data_collection")
                            .and_then(Value::as_str)
                            == Some("deny")
                            && body.pointer("/provider/zdr").and_then(Value::as_bool) == Some(true)
                            && body["messages"].as_array().map(Vec::len) == Some(2),
                        Ordering::SeqCst,
                    );
                    Json(json!({
                        "model": "provider/zdr-global",
                        "choices": [{ "message": { "content": "The world answers." } }]
                    }))
                }
            }
        }),
    );
    let listener = TcpListener::bind("127.0.0.1:0")
        .await
        .expect("bind ZDR gateway test server");
    let addr = listener.local_addr().expect("AI gateway test address");
    let server = tokio::spawn(async move {
        let _ = axum::serve(listener, app).await;
    });
    let registry = CapabilityRegistrySnapshot::from_json(
        r#"{
          "schema_version": 1,
          "snapshot_version": "zdr-global-1",
          "declared": [{
            "requested_model_id": "provider/zdr-global",
            "provider": "openrouter",
            "concrete_model": {"model_id": "provider/zdr-global"},
            "input_modalities": ["text"],
            "output_modalities": ["text"],
            "data_policy": {"retention": "none", "training": "prohibited"},
            "capabilities": ["voice"]
          }]
        }"#,
    )
    .expect("valid ZDR registry");
    let config = AiConfig {
        api_key: "test".to_string(),
        base_url: format!("http://{addr}"),
        model: "provider/zdr-global".to_string(),
        registry: Some(Arc::new(registry)),
        data_policy_mode: DataPolicyMode::Production,
        ..AiConfig::default()
    };

    let completion = request_chat_completion(
        &config,
        ChatCompletionRequest {
            feature: "zdr_global_test",
            prompt_version: "zdr-global-test-v1",
            capability: ModelCapability::Voice,
            system: "server-authored system",
            user: "server-authored world event",
            temperature: 0.0,
            max_tokens: 20,
            timeout: Duration::from_secs(2),
            max_attempts: 1,
            referer: "http://127.0.0.1",
            response_format: None,
            room_id: None,
        },
    )
    .await
    .expect("ZDR global request succeeds");

    assert!(request_shape_seen.load(Ordering::SeqCst));
    assert_ne!(
        completion
            .model_attribution
            .expect("ZDR global attribution")
            .data_policy,
        DataPolicyEligibility::default()
    );
    server.abort();
}

#[tokio::test]
async fn provider_diagnostics_bound_chunked_bodies_before_the_stream_ends() {
    use futures_util::StreamExt;
    for size in [64 * 1024, 64 * 1024 + 1] {
        let overflow = size > 64 * 1024;
        let app = Router::new().route(
            "/error",
            get(move || async move {
                let mut bytes = br#"{"error":{"message":"Try again later"}}"#.to_vec();
                bytes.resize(size, b' ');
                let chunks = bytes
                    .chunks(4096)
                    .map(|chunk| Ok::<_, std::io::Error>(axum::body::Bytes::copy_from_slice(chunk)))
                    .collect::<Vec<_>>();
                // An oversized stream stays open: the reader must stop at its bound.
                let stream = futures_util::stream::iter(chunks)
                    .chain(futures_util::stream::pending().take(usize::from(overflow)));
                (
                    StatusCode::TOO_MANY_REQUESTS,
                    axum::body::Body::from_stream(stream),
                )
            }),
        );
        let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let address = listener.local_addr().unwrap();
        let server = tokio::spawn(async move { axum::serve(listener, app).await.unwrap() });
        let response = reqwest::Client::new()
            .get(format!("http://{address}/error"))
            .send()
            .await
            .unwrap();
        assert_eq!(response.content_length(), None);
        let detail = tokio::time::timeout(Duration::from_secs(2), provider_error_detail(response))
            .await
            .expect("read only the bounded diagnostic body");
        server.abort();
        assert_eq!(
            detail.as_deref(),
            Some(if overflow {
                "provider error body exceeded the diagnostic limit"
            } else {
                "Try again later"
            })
        );
    }
}

#[tokio::test]
async fn current_key_probe_blocks_exhausted_credit_and_recovers_without_leaking_balance() {
    let remaining_millis = Arc::new(AtomicUsize::new(0));
    let observed_remaining = Arc::clone(&remaining_millis);
    let app = Router::new().route(
        "/key",
        get(move || {
            let observed_remaining = Arc::clone(&observed_remaining);
            async move {
                Json(json!({
                    "data": {
                        "limit_remaining": observed_remaining.load(Ordering::SeqCst) as f64 / 1_000.0
                    }
                }))
            }
        }),
    );
    let listener = TcpListener::bind("127.0.0.1:0")
        .await
        .expect("bind current-key probe server");
    let address = listener.local_addr().expect("probe test address");
    let server = tokio::spawn(async move {
        let _ = axum::serve(listener, app).await;
    });
    let config = AiConfig {
        api_key: "test".to_string(),
        base_url: format!("http://{address}"),
        model: "provider/chat".to_string(),
        ..AiConfig::default()
    };

    let error = probe_openrouter_account(&config)
        .await
        .expect_err("zero remaining credit must fail readiness");
    assert_eq!(error.code(), crate::ai_readiness::AI_CREDITS_EXHAUSTED);
    assert_eq!(error.attempts, 1);
    assert_eq!(config.readiness_snapshot().status, "degraded");
    remaining_millis.store(2_500, Ordering::SeqCst);
    let warning = probe_openrouter_account(&config)
        .await
        .expect("low positive credit remains usable");
    assert_eq!(warning.status, "degraded");
    assert_eq!(
        warning.reason_code,
        Some(crate::ai_readiness::AI_CREDITS_LOW)
    );
    assert!(config.global_chat_route_is_ready());
    let public_warning = serde_json::to_string(&warning).expect("serialize safe readiness");
    assert!(!public_warning.contains("2.5"));
    assert!(!public_warning.contains("balance"));
    assert!(!public_warning.contains("remaining"));
    assert!(!public_warning.contains("threshold"));

    remaining_millis.store(12_500, Ordering::SeqCst);
    let recovered = probe_openrouter_account(&config)
        .await
        .expect("positive remaining credit recovers the account");
    assert_eq!(recovered.status, "ready");
    assert_eq!(recovered.reason_code, None);
    assert_eq!(recovered.next_probe_after_secs, 300);
    server.abort();
}

#[tokio::test]
async fn free_router_json_asks_only_providers_that_honour_the_format() {
    use std::sync::Mutex;

    let bodies = Arc::new(Mutex::new(Vec::<Value>::new()));
    let captured = Arc::clone(&bodies);
    let inner = Router::new().route(
        "/chat/completions",
        post(move |Json(body): Json<Value>| {
            let captured = Arc::clone(&captured);
            async move {
                captured.lock().unwrap().push(body);
                Json(json!({
                    "model": "example/resolved-free-model:free",
                    "choices": [{"message": {"content": "{}"}, "finish_reason": "stop"}],
                    "usage": {"total_tokens": 3}
                }))
            }
        }),
    );
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let address = listener.local_addr().unwrap();
    let app = Router::new().nest("/openrouter.ai", inner);
    let server = tokio::spawn(async move {
        let _ = axum::serve(listener, app).await;
    });
    let config = AiConfig {
        api_key: "test".to_string(),
        base_url: format!("http://{address}/openrouter.ai"),
        data_policy_mode: DataPolicyMode::Development,
        ..AiConfig::default()
    };
    let object = json!({"type": "json_object"});
    for (model, format) in [
        (OPENROUTER_FREE_MODEL, Some(&object)),
        ("openrouter/auto", Some(&object)),
        (OPENROUTER_FREE_MODEL, None),
    ] {
        request_routed_chat_completion(
            &config,
            model,
            ChatCompletionRequest {
                feature: "free_json_test",
                prompt_version: "free-json-test-v1",
                capability: ModelCapability::IntentJson,
                system: "Answer in JSON.",
                user: "{}",
                temperature: 0.0,
                max_tokens: 64,
                timeout: Duration::from_secs(2),
                max_attempts: 1,
                referer: "http://127.0.0.1",
                response_format: format,
                room_id: None,
            },
        )
        .await
        .unwrap();
    }
    let required: Vec<_> = bodies
        .lock()
        .unwrap()
        .iter()
        .map(|body| body["provider"]["require_parameters"].as_bool())
        .collect();
    assert_eq!(required, [Some(true), None, None]);
    server.abort();
}

#[tokio::test]
async fn free_router_authors_text_and_reports_the_resolved_model() {
    use std::sync::Mutex;

    let request_body = Arc::new(Mutex::new(None::<Value>));
    let captured = Arc::clone(&request_body);
    let app = Router::new().route(
        "/chat/completions",
        post(move |Json(body): Json<Value>| {
            let captured = Arc::clone(&captured);
            async move {
                *captured.lock().expect("capture free router request") = Some(body);
                Json(json!({
                    "model": "example/resolved-free-model:free",
                    "choices": [{
                        "message": { "content": "The kettle remembers you." },
                        "finish_reason": "stop"
                    }],
                    "usage": { "total_tokens": 9 }
                }))
            }
        }),
    );
    let listener = TcpListener::bind("127.0.0.1:0")
        .await
        .expect("bind free router gateway test server");
    let address = listener.local_addr().expect("free router gateway address");
    let server = tokio::spawn(async move {
        let _ = axum::serve(listener, app).await;
    });
    let config = AiConfig {
        api_key: "test".to_string(),
        base_url: format!("http://{address}"),
        data_policy_mode: DataPolicyMode::Development,
        ..AiConfig::default()
    };
    let completion = request_routed_chat_completion(
        &config,
        OPENROUTER_FREE_MODEL,
        ChatCompletionRequest {
            feature: "speech_text_test",
            prompt_version: "speech-text-test-v1",
            capability: ModelCapability::Voice,
            system: "Write one line.",
            user: "Welcome the traveler.",
            temperature: 0.7,
            max_tokens: 64,
            timeout: Duration::from_secs(2),
            max_attempts: 1,
            referer: "http://127.0.0.1",
            response_format: None,
            room_id: None,
        },
    )
    .await
    .expect("free router text completion");

    let body = request_body
        .lock()
        .expect("read free router request")
        .clone()
        .expect("free router request captured");
    assert_eq!(body["model"], OPENROUTER_FREE_MODEL);
    assert_eq!(completion.text, "The kettle remembers you.");
    assert_eq!(
        completion.resolved_model_id,
        "example/resolved-free-model:free"
    );
    server.abort();
}

#[tokio::test]
async fn exact_endpoint_request_shape_4xx_is_terminal_without_retry_amplification() {
    let requests = Arc::new(AtomicUsize::new(0));
    let observed = Arc::clone(&requests);
    let app = Router::new().route(
        "/chat/completions",
        post(move || {
            let observed = Arc::clone(&observed);
            async move {
                observed.fetch_add(1, Ordering::SeqCst);
                (
                    StatusCode::BAD_REQUEST,
                    Json(json!({ "error": { "message": "invalid request shape" } })),
                )
            }
        }),
    );
    let listener = TcpListener::bind("127.0.0.1:0")
        .await
        .expect("bind terminal 4xx gateway test server");
    let address = listener
        .local_addr()
        .expect("terminal 4xx gateway test address");
    let server = tokio::spawn(async move {
        let _ = axum::serve(listener, app).await;
    });
    let config = AiConfig {
        api_key: "test".to_string(),
        base_url: format!("http://{address}"),
        model: "test-model".to_string(),
        data_policy_mode: DataPolicyMode::Development,
        ..AiConfig::default()
    };
    let error = request_chat_completion(
        &config,
        ChatCompletionRequest {
            feature: "chat_route_test",
            prompt_version: "chat-route-test-v1",
            capability: ModelCapability::Voice,
            system: "Write one line.",
            user: "Hello.",
            temperature: 0.7,
            max_tokens: 64,
            timeout: Duration::from_secs(2),
            max_attempts: 4,
            referer: "http://127.0.0.1",
            response_format: None,
            room_id: None,
        },
    )
    .await
    .expect_err("deterministic 400 must be terminal");

    assert_eq!(error.code(), "inference_provider_error");
    assert_eq!(error.attempts, 1);
    assert_eq!(requests.load(Ordering::SeqCst), 1);
    server.abort();
}

#[tokio::test]
async fn unauthorized_exact_request_is_single_call_and_blocks_only_that_route() {
    let requests = Arc::new(AtomicUsize::new(0));
    let observed_requests = Arc::clone(&requests);
    let app = Router::new().route(
        "/chat/completions",
        post(move || {
            let observed_requests = Arc::clone(&observed_requests);
            async move {
                observed_requests.fetch_add(1, Ordering::SeqCst);
                (
                    StatusCode::UNAUTHORIZED,
                    Json(json!({ "error": { "message": "invalid credential" } })),
                )
            }
        }),
    );
    let listener = TcpListener::bind("127.0.0.1:0")
        .await
        .expect("bind readiness authorization server");
    let address = listener.local_addr().expect("readiness test address");
    let server = tokio::spawn(async move {
        let _ = axum::serve(listener, app).await;
    });
    let config = AiConfig {
        api_key: "test".to_string(),
        base_url: format!("http://{address}"),
        model: "test-model".to_string(),
        data_policy_mode: DataPolicyMode::Development,
        ..AiConfig::default()
    };
    let request = || {
        request_chat_completion(
            &config,
            ChatCompletionRequest {
                feature: "chat_route_test",
                prompt_version: "chat-route-test-v1",
                capability: ModelCapability::Voice,
                system: "Write one line.",
                user: "Hello.",
                temperature: 0.7,
                max_tokens: 64,
                timeout: Duration::from_secs(2),
                max_attempts: 4,
                referer: "http://127.0.0.1",
                response_format: None,
                room_id: None,
            },
        )
    };

    let first = request().await.expect_err("401 must fail closed");
    assert_eq!(first.provider_http_status(), Some(401));
    assert_eq!(first.attempts, 1);
    let second = request()
        .await
        .expect_err("open exact-route circuit must reject before I/O");
    assert_eq!(second.code(), crate::ai_readiness::AI_ROUTE_INCOMPATIBLE);
    assert_eq!(second.attempts, 0);
    assert_eq!(requests.load(Ordering::SeqCst), 1);
    assert!(config
        .exact_route_gate(CHAT_COMPLETIONS_ENDPOINT, "provider/other-model")
        .is_ready());
    server.abort();
}

#[tokio::test]
async fn retry_after_opens_only_the_failed_exact_route() {
    let app = Router::new().route(
        "/chat/completions",
        post(|| async {
            (
                StatusCode::TOO_MANY_REQUESTS,
                [("retry-after", "7")],
                Json(json!({ "error": { "message": "slow down" } })),
            )
        }),
    );
    let listener = TcpListener::bind("127.0.0.1:0")
        .await
        .expect("bind readiness rate-limit server");
    let address = listener.local_addr().expect("readiness test address");
    let server = tokio::spawn(async move {
        let _ = axum::serve(listener, app).await;
    });
    let config = AiConfig {
        api_key: "test".to_string(),
        base_url: format!("http://{address}"),
        model: "test-model".to_string(),
        data_policy_mode: DataPolicyMode::Development,
        ..AiConfig::default()
    };
    let error = request_chat_completion(
        &config,
        ChatCompletionRequest {
            feature: "chat_route_test",
            prompt_version: "chat-route-test-v1",
            capability: ModelCapability::Voice,
            system: "Write one line.",
            user: "Hello.",
            temperature: 0.7,
            max_tokens: 64,
            timeout: Duration::from_secs(2),
            max_attempts: 1,
            referer: "http://127.0.0.1",
            response_format: None,
            room_id: None,
        },
    )
    .await
    .expect_err("429 must open a route cooldown");

    assert_eq!(error.provider_http_status(), Some(429));
    assert_eq!(error.retry_after(), Some(Duration::from_secs(7)));
    assert!(!config
        .exact_route_gate(CHAT_COMPLETIONS_ENDPOINT, "test-model")
        .is_ready());
    assert!(config
        .exact_route_gate(CHAT_COMPLETIONS_ENDPOINT, "provider/other-model")
        .is_ready());
    server.abort();
}

#[tokio::test]
async fn provider_4xx_includes_safe_capability_diagnostics() {
    let app = Router::new().route(
        "/chat/completions",
        post(|| async {
            (
                StatusCode::BAD_REQUEST,
                Json(json!({
                    "error": {
                        "code": "unsupported_capability",
                        "message": "test-model does not support image_url with json_schema"
                    }
                })),
            )
        }),
    );
    let listener = TcpListener::bind("127.0.0.1:0")
        .await
        .expect("bind image policy diagnostic server");
    let addr = listener.local_addr().expect("AI gateway test address");
    let server = tokio::spawn(async move {
        let _ = axum::serve(listener, app).await;
    });
    let config = AiConfig {
        api_key: "test".to_string(),
        base_url: format!("http://{addr}"),
        model: "test-model".to_string(),
        reasoning_effort: None,
        ..AiConfig::default()
    };

    let error = request_chat_completion(
        &config,
        ChatCompletionRequest {
            feature: "chat_route_test",
            prompt_version: "chat-route-test-v1",
            capability: ModelCapability::Voice,
            system: "Write one line.",
            user: "Hello.",
            temperature: 0.7,
            max_tokens: 64,
            timeout: Duration::from_secs(2),
            max_attempts: 1,
            referer: "http://127.0.0.1",
            response_format: None,
            room_id: None,
        },
    )
    .await
    .expect_err("provider capability mismatch must fail closed");
    let message = error.to_string();

    assert!(message.contains("HTTP 400 Bad Request"));
    assert!(message.contains("does not support image_url with json_schema"));
    server.abort();
}
