use super::{image::IMAGE_GENERATION_MAX_BYTES, image_options::*, *};
use axum::{routing::post, Json, Router};
use base64::{engine::general_purpose::STANDARD as BASE64_STANDARD, Engine as _};
use std::sync::Mutex;
use tokio::net::TcpListener;

const PNG: &str =
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";
const MODEL: &str = "openai/gpt-image-2.6-flare";

fn config(url: String, image_input: bool) -> AiConfig {
    let registry = json!({
        "schema_version": 1, "snapshot_version": "authoring-image-fixture-1",
        "declared": [{
            "requested_model_id": MODEL, "provider": "openrouter",
            "concrete_model": {"model_id": MODEL},
            "input_modalities": if image_input { vec!["text", "image"] } else { vec!["text"] },
            "output_modalities": ["image"], "capabilities": ["image_generation"],
            "data_policy": {"retention": "provider_default", "training": "prohibited"},
            "prompt_adapter": {"id": "openrouter-image", "version": "1"}
        }]
    });
    AiConfig {
        api_key: "fixture".into(),
        base_url: url,
        registry: Some(Arc::new(
            CapabilityRegistrySnapshot::from_json(&registry.to_string()).unwrap(),
        )),
        capability_models: BTreeMap::from([(ModelCapability::ImageGeneration, MODEL.into())]),
        data_policy_mode: DataPolicyMode::Production,
        ..AiConfig::default()
    }
}

fn request(reference: Option<ImageGenerationReference<'_>>) -> ImageGenerationRequest<'_> {
    ImageGenerationRequest {
        feature: "authoring_image_test",
        prompt_version: "portrait-v1",
        prompt: "Paint the same character holding a lantern",
        reference,
        options: Default::default(),
        timeout: Duration::from_secs(2),
        max_attempts: 1,
        referer: "http://127.0.0.1",
    }
}

#[tokio::test]
async fn keyed_image_options_preserve_defaults_and_accept_verified_references() {
    let captured = Arc::new(Mutex::new(Vec::<Value>::new()));
    let requests = Arc::clone(&captured);
    let app = Router::new().route(
        "/images",
        post(move |Json(body): Json<Value>| {
            requests.lock().unwrap().push(body);
            async {
                Json(
                    json!({"model": MODEL, "data": [{"b64_json": PNG, "media_type": "image/png"}]}),
                )
            }
        }),
    );
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let config = config(format!("http://{}", listener.local_addr().unwrap()), true);
    let server = tokio::spawn(async { axum::serve(listener, app).await.unwrap() });
    let baseline = request(None);
    let default = request_image_generation_for_key(&config, baseline, "authoring:1")
        .await
        .unwrap();
    let mut digest = Sha256::new();
    digest.update(b"authoring_image_test\0portrait-v1\0Paint the same character holding a lantern");
    assert_eq!(default.context_hash, format!("{:x}", digest.finalize()));
    let bytes = BASE64_STANDARD.decode(PNG).unwrap();
    let mut edited = request(Some(ImageGenerationReference {
        bytes: &bytes,
        content_type: "image/png",
    }));
    edited.options = ImageGenerationOptions {
        background: Some(ImageBackground::Transparent),
        output_format: Some(ImageFormat::Png),
        quality: Some(ImageQuality::Medium),
        aspect_ratio: Some(ImageAspectRatio::Portrait),
    };
    let first = request_image_generation_for_key(&config, edited, "authoring:1")
        .await
        .unwrap();
    edited.options.quality = Some(ImageQuality::High);
    let second = request_image_generation_for_key(&config, edited, "authoring:1")
        .await
        .unwrap();
    assert_ne!(first.context_hash, second.context_hash);
    assert_eq!(first.content_type, "image/png");
    assert_eq!(first.model_attribution.resolved_model_id, MODEL);
    edited.options.output_format = Some(ImageFormat::Webp);
    let error = request_image_generation_for_key(&config, edited, "authoring:1")
        .await
        .unwrap_err();
    assert_eq!(error.kind, AiFailureKind::InvalidResponse);
    let bodies = captured.lock().unwrap();
    assert_eq!(bodies.len(), 4);
    assert_eq!(
        bodies[0],
        json!({"model": MODEL, "prompt": baseline.prompt, "n": 1})
    );
    assert_eq!(bodies[1]["background"], "transparent");
    assert_eq!(bodies[1]["output_format"], "png");
    assert_eq!(bodies[1]["quality"], "medium");
    assert_eq!(bodies[1]["aspect_ratio"], "2:3");
    assert_eq!(
        bodies[1]["input_references"][0]["image_url"]["url"],
        format!("data:image/png;base64,{PNG}")
    );
    assert!(bodies[1].get("provider").is_none());
    server.abort();
}

#[tokio::test]
async fn invalid_image_options_and_references_fail_before_network() {
    let config = config("http://127.0.0.1:1".into(), true);
    let mut invalid = request(None);
    invalid.options.background = Some(ImageBackground::Transparent);
    for format in [None, Some(ImageFormat::Jpeg)] {
        invalid.options.output_format = format;
        let error = request_image_generation_for_key(&config, invalid, "authoring:1")
            .await
            .unwrap_err();
        assert_eq!(error.kind, AiFailureKind::Client);
        assert_eq!(error.attempts, 0);
    }
    let png = BASE64_STANDARD.decode(PNG).unwrap();
    let oversized = vec![0; IMAGE_GENERATION_MAX_BYTES + 1];
    for (bytes, content_type) in [
        (png.as_slice(), "image/jpeg"),
        (b"bad".as_slice(), "image/png"),
        (b"".as_slice(), "image/png"),
        (oversized.as_slice(), "image/png"),
        (png.as_slice(), "text/html"),
    ] {
        let error = request_image_generation_for_key(
            &config,
            request(Some(ImageGenerationReference {
                bytes,
                content_type,
            })),
            "authoring:1",
        )
        .await
        .unwrap_err();
        assert_eq!(error.kind, AiFailureKind::Client);
        assert_eq!(error.attempts, 0);
    }
    let text_only = self::config("http://127.0.0.1:1".into(), false);
    let error = request_image_generation_for_key(
        &text_only,
        request(Some(ImageGenerationReference {
            bytes: &png,
            content_type: "image/png",
        })),
        "authoring:1",
    )
    .await
    .unwrap_err();
    assert_eq!(error.kind, AiFailureKind::Client);
    assert_eq!(error.attempts, 0);
}

#[tokio::test]
async fn keyed_image_request_uses_the_registered_image_generation_capability() {
    const PNG_1X1: &str = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";
    let request_body = Arc::new(Mutex::new(None::<Value>));
    let captured = Arc::clone(&request_body);
    let app = Router::new().route(
        "/images",
        post(move |Json(body): Json<Value>| {
            let captured = Arc::clone(&captured);
            async move {
                *captured.lock().expect("capture keyed image request") = Some(body);
                Json(json!({
                    "model": "provider/journal-painter-v1",
                    "data": [{ "b64_json": PNG_1X1 }]
                }))
            }
        }),
    );
    let listener = TcpListener::bind("127.0.0.1:0")
        .await
        .expect("bind keyed image gateway test server");
    let address = listener.local_addr().expect("keyed image gateway address");
    let server = tokio::spawn(async move {
        let _ = axum::serve(listener, app).await;
    });
    let registry = CapabilityRegistrySnapshot::from_json(
        r#"{
          "schema_version": 1,
          "snapshot_version": "journal-image-1",
          "declared": [{
            "requested_model_id": "provider/journal-painter-v1",
            "provider": "test-provider",
            "mutable_alias": false,
            "input_modalities": ["text"],
            "output_modalities": ["image"],
            "supported_parameters": {"seed": true},
            "data_policy": {"retention": "none", "training": "prohibited"},
            "prompt_adapter": {"id": "image-generation", "version": "1"},
            "sampling": {},
            "capabilities": ["image_generation"]
          }]
        }"#,
    )
    .expect("valid Journal image registry");
    let config = AiConfig {
        api_key: "test".to_string(),
        base_url: format!("http://{address}"),
        registry: Some(Arc::new(registry)),
        capability_models: BTreeMap::from([(
            ModelCapability::ImageGeneration,
            "provider/journal-painter-v1".to_string(),
        )]),
        data_policy_mode: DataPolicyMode::Development,
        ..AiConfig::default()
    };

    let generated = request_image_generation_for_key(
        &config,
        ImageGenerationRequest {
            options: Default::default(),
            feature: "journal_image_test",
            prompt_version: "journal-image-test-v1",
            prompt: "one painted journal page",
            reference: None,
            timeout: Duration::from_secs(2),
            max_attempts: 1,
            referer: "http://127.0.0.1",
        },
        "avatar:5000:day:20600",
    )
    .await
    .expect("keyed image request");

    let body = request_body
        .lock()
        .expect("read keyed image request")
        .clone()
        .expect("keyed image request captured");
    assert_eq!(body["model"], "provider/journal-painter-v1");
    assert_eq!(body["prompt"], "one painted journal page");
    assert!(body.get("input_references").is_none());
    assert_eq!(generated.content_type, "image/png");
    server.abort();
}
