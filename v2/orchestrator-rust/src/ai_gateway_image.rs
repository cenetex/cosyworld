use super::{
    chat_response, enforce_server_paid_daily_limit_estimating, image_options,
    provider_error_detail, retry_after_from_headers, shared_http_client,
    spend::SERVER_PAID_IMAGE_ESTIMATE_USD, AiConfig, AiFailureKind, AiGatewayError, AiTokenUsage,
    ModelAttribution, ModelCapability, PinnedModelSelection, OPENROUTER_APP_TITLE,
};
use base64::{engine::general_purpose::STANDARD as BASE64_STANDARD, Engine as _};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::time::Duration;
use tokio::time::{sleep, Instant};

pub(super) const IMAGE_GENERATION_MAX_BYTES: usize = 8 * 1024 * 1024;
const IMAGE_GENERATION_MAX_RESPONSE_BYTES: u64 = 12 * 1024 * 1024;
const IMAGE_GENERATION_MAX_PROMPT_BYTES: usize = 16 * 1024;
const IMAGE_GENERATION_ENDPOINT: &str = "images";

#[derive(Clone, Copy, Debug)]
pub(crate) struct ImageGenerationRequest<'a> {
    pub(crate) feature: &'static str,
    pub(crate) prompt_version: &'static str,
    pub(crate) prompt: &'a str,
    pub(crate) reference: Option<ImageGenerationReference<'a>>,
    pub(crate) options: image_options::ImageGenerationOptions,
    pub(crate) timeout: Duration,
    pub(crate) max_attempts: u8,
    pub(crate) referer: &'a str,
}

#[derive(Clone, Copy, Debug)]
pub(crate) struct ImageGenerationReference<'a> {
    pub(crate) bytes: &'a [u8],
    pub(crate) content_type: &'a str,
}

// Retained as truthful gateway execution metadata for audit correlation.
#[allow(dead_code)]
#[derive(Clone, Debug)]
pub(crate) struct AiGeneratedImage {
    pub(crate) bytes: Vec<u8>,
    pub(crate) content_type: String,
    pub(crate) attempts: u8,
    pub(crate) latency: Duration,
    pub(crate) model_attribution: ModelAttribution,
    pub(crate) usage: AiTokenUsage,
    pub(crate) context_hash: String,
    pub(crate) prompt_version: String,
}

fn add_exact_binding_zdr_constraint(payload: &mut Value, selection: &PinnedModelSelection) {
    if selection.sends_openrouter_zdr_constraint() {
        payload["provider"] = json!({
            "data_collection": "deny",
            "zdr": true,
        });
    }
}

pub(crate) async fn request_image_generation_for_key(
    config: &AiConfig,
    request: ImageGenerationRequest<'_>,
    routing_key: &str,
) -> Result<AiGeneratedImage, AiGatewayError> {
    let selection = config
        .pin_model_for_key(ModelCapability::ImageGeneration, routing_key)
        .map_err(|error| AiGatewayError::registry(request.feature, error))?;
    let accepts_reference = selection.candidate().accepts_image_input();
    let result =
        request_image_generation_with_selection(config, &selection, request, accepts_reference)
            .await;
    if result.as_ref().is_err_and(|error| {
        matches!(
            error.kind,
            AiFailureKind::InvalidResponse | AiFailureKind::InvalidChatResponse(_)
        )
    }) {
        config
            .readiness
            .record_transport_failure(IMAGE_GENERATION_ENDPOINT, selection.requested_model_id());
    }
    result
}

async fn request_image_generation_with_selection(
    config: &AiConfig,
    selection: &PinnedModelSelection,
    request: ImageGenerationRequest<'_>,
    accepts_image_reference: bool,
) -> Result<AiGeneratedImage, AiGatewayError> {
    let started_at = Instant::now();
    if request.prompt.trim().is_empty() || request.prompt.len() > IMAGE_GENERATION_MAX_PROMPT_BYTES
    {
        return Err(AiGatewayError {
            kind: AiFailureKind::Client,
            message: format!(
                "{} prompt was empty or exceeded its byte limit",
                request.feature
            ),
            attempts: 0,
            latency: started_at.elapsed(),
        });
    }
    let option_fields = request.options.fields().map_err(|message| AiGatewayError {
        kind: AiFailureKind::Client,
        message: format!("{} {message}", request.feature),
        attempts: 0,
        latency: started_at.elapsed(),
    })?;
    let reference_content_type = request
        .reference
        .map(|reference| normalize_generated_image_content_type(reference.content_type))
        .transpose()
        .map_err(|()| AiGatewayError {
            kind: AiFailureKind::Client,
            message: format!(
                "{} reference image MIME type was unsupported",
                request.feature
            ),
            attempts: 0,
            latency: started_at.elapsed(),
        })?;
    if request.reference.is_some_and(|reference| {
        reference.bytes.is_empty()
            || reference.bytes.len() > IMAGE_GENERATION_MAX_BYTES
            || !accepts_image_reference
            || infer_generated_image_content_type(reference.bytes).as_deref()
                != reference_content_type.as_deref()
    }) {
        return Err(AiGatewayError {
            kind: AiFailureKind::Client,
            message: format!(
                "{} reference image was invalid for its exact model",
                request.feature
            ),
            attempts: 0,
            latency: started_at.elapsed(),
        });
    }
    let gate = config.exact_route_gate(IMAGE_GENERATION_ENDPOINT, selection.requested_model_id());
    if !gate.is_ready() {
        return Err(AiGatewayError::readiness(request.feature, gate));
    }
    let _server_spend_guard = enforce_server_paid_daily_limit_estimating(
        config,
        request.feature,
        SERVER_PAID_IMAGE_ESTIMATE_USD,
    )
    .await?;
    let context_hash = {
        let mut hasher = Sha256::new();
        hasher.update(request.feature.as_bytes());
        hasher.update([0]);
        hasher.update(request.prompt_version.as_bytes());
        hasher.update([0]);
        hasher.update(request.prompt.as_bytes());
        if request.options != image_options::ImageGenerationOptions::default() {
            hasher.update([0]);
            hasher.update(option_fields.to_string().as_bytes());
        }
        if let Some(reference) = request.reference {
            hasher.update([0]);
            hasher.update(Sha256::digest(reference.bytes));
        }
        format!("{:x}", hasher.finalize())
    };
    let client = shared_http_client();
    let url = format!("{}/images", config.base_url);
    let max_attempts = request.max_attempts.max(1);
    for attempt in 1..=max_attempts {
        let mut payload = json!({
            "model": selection.requested_model_id(),
            "prompt": request.prompt,
            "n": 1,
        });
        payload
            .as_object_mut()
            .expect("image payload object")
            .extend(
                option_fields
                    .as_object()
                    .expect("image options object")
                    .clone(),
            );
        if let (Some(reference), Some(content_type)) =
            (request.reference, reference_content_type.as_deref())
        {
            payload["input_references"] = json!([{
                "type": "image_url",
                "image_url": {
                    "url": format!(
                        "data:{content_type};base64,{}",
                        BASE64_STANDARD.encode(reference.bytes)
                    )
                }
            }]);
        }
        add_exact_binding_zdr_constraint(&mut payload, selection);
        if selection.candidate().supported_parameters().seed {
            let digest = Sha256::digest(context_hash.as_bytes());
            payload["seed"] = json!(u32::from_be_bytes(
                digest[..4].try_into().expect("SHA-256 seed prefix")
            ));
        }
        let response = client
            .post(&url)
            .timeout(request.timeout)
            .bearer_auth(&config.api_key)
            .header("HTTP-Referer", request.referer)
            .header("X-OpenRouter-Title", OPENROUTER_APP_TITLE)
            .header("X-Title", OPENROUTER_APP_TITLE)
            .json(&payload)
            .send()
            .await;
        let mut response = match response {
            Ok(response) => response,
            Err(error) => {
                let kind = if error.is_timeout() {
                    AiFailureKind::Timeout
                } else {
                    AiFailureKind::Transport
                };
                let retryable = error.is_timeout() || error.is_connect();
                if retryable && attempt < max_attempts {
                    sleep(chat_response::retry_wait(attempt, None, request.timeout)).await;
                    continue;
                }
                config.readiness.record_transport_failure(
                    IMAGE_GENERATION_ENDPOINT,
                    selection.requested_model_id(),
                );
                return Err(AiGatewayError {
                    kind,
                    message: format!("{} request failed: {error}", request.feature),
                    attempts: attempt,
                    latency: started_at.elapsed(),
                });
            }
        };
        let status = response.status();
        if !status.is_success() {
            let retry_after = retry_after_from_headers(response.headers());
            let retryable = status.as_u16() == 429 || status.is_server_error();
            if retryable && attempt < max_attempts {
                sleep(chat_response::retry_wait(
                    attempt,
                    retry_after,
                    request.timeout,
                ))
                .await;
                continue;
            }
            let detail = provider_error_detail(response).await;
            config.readiness.record_http_failure(
                IMAGE_GENERATION_ENDPOINT,
                selection.requested_model_id(),
                status.as_u16(),
                retry_after,
            );
            return Err(AiGatewayError::provider_http(
                request.feature,
                status,
                retry_after,
                detail.as_deref(),
                attempt,
                started_at.elapsed(),
            ));
        }
        if response
            .content_length()
            .is_some_and(|length| length > IMAGE_GENERATION_MAX_RESPONSE_BYTES)
        {
            return Err(AiGatewayError {
                kind: AiFailureKind::InvalidResponse,
                message: format!("{} response exceeded the image size limit", request.feature),
                attempts: attempt,
                latency: started_at.elapsed(),
            });
        }
        let mut response_bytes = Vec::new();
        while let Some(chunk) = response.chunk().await.map_err(|error| AiGatewayError {
            kind: AiFailureKind::InvalidResponse,
            message: format!(
                "{} response body could not be read: {error}",
                request.feature
            ),
            attempts: attempt,
            latency: started_at.elapsed(),
        })? {
            if response_bytes.len().saturating_add(chunk.len())
                > IMAGE_GENERATION_MAX_RESPONSE_BYTES as usize
            {
                return Err(AiGatewayError {
                    kind: AiFailureKind::InvalidResponse,
                    message: format!("{} response exceeded the image size limit", request.feature),
                    attempts: attempt,
                    latency: started_at.elapsed(),
                });
            }
            response_bytes.extend_from_slice(&chunk);
        }
        let body: Value =
            serde_json::from_slice(&response_bytes).map_err(|error| AiGatewayError {
                kind: AiFailureKind::InvalidResponse,
                message: format!("{} response was not valid JSON: {error}", request.feature),
                attempts: attempt,
                latency: started_at.elapsed(),
            })?;
        let data = body
            .get("data")
            .and_then(Value::as_array)
            .filter(|data| data.len() == 1)
            .ok_or_else(|| AiGatewayError {
                kind: AiFailureKind::InvalidResponse,
                message: format!(
                    "{} response did not include exactly one image",
                    request.feature
                ),
                attempts: attempt,
                latency: started_at.elapsed(),
            })?;
        let image = &data[0];
        let encoded = image
            .get("b64_json")
            .and_then(Value::as_str)
            .filter(|value| value.len() <= IMAGE_GENERATION_MAX_BYTES.saturating_mul(4) / 3 + 8)
            .ok_or_else(|| AiGatewayError {
                kind: AiFailureKind::InvalidResponse,
                message: format!(
                    "{} response did not include one bounded base64 image",
                    request.feature
                ),
                attempts: attempt,
                latency: started_at.elapsed(),
            })?;
        let bytes = BASE64_STANDARD
            .decode(encoded)
            .map_err(|error| AiGatewayError {
                kind: AiFailureKind::InvalidResponse,
                message: format!("{} image was not valid base64: {error}", request.feature),
                attempts: attempt,
                latency: started_at.elapsed(),
            })?;
        if bytes.is_empty() || bytes.len() > IMAGE_GENERATION_MAX_BYTES {
            return Err(AiGatewayError {
                kind: AiFailureKind::InvalidResponse,
                message: format!("{} image exceeded the decoded size limit", request.feature),
                attempts: attempt,
                latency: started_at.elapsed(),
            });
        }
        let declared_content_type = image
            .get("media_type")
            .and_then(Value::as_str)
            .map(normalize_generated_image_content_type)
            .transpose()
            .map_err(|()| AiGatewayError {
                kind: AiFailureKind::InvalidResponse,
                message: format!(
                    "{} returned an unsupported image MIME type",
                    request.feature
                ),
                attempts: attempt,
                latency: started_at.elapsed(),
            })?;
        let inferred_content_type =
            infer_generated_image_content_type(&bytes).ok_or_else(|| AiGatewayError {
                kind: AiFailureKind::InvalidResponse,
                message: format!("{} returned an unsupported image format", request.feature),
                attempts: attempt,
                latency: started_at.elapsed(),
            })?;
        if declared_content_type
            .as_ref()
            .is_some_and(|declared| declared != &inferred_content_type)
        {
            return Err(AiGatewayError {
                kind: AiFailureKind::InvalidResponse,
                message: format!(
                    "{} image MIME type did not match its bytes",
                    request.feature
                ),
                attempts: attempt,
                latency: started_at.elapsed(),
            });
        }
        let content_type = declared_content_type.unwrap_or(inferred_content_type);
        if request
            .options
            .content_type()
            .is_some_and(|expected| expected != content_type)
        {
            return Err(AiGatewayError {
                kind: AiFailureKind::InvalidResponse,
                message: format!(
                    "{} image format differed from its requested format",
                    request.feature
                ),
                attempts: attempt,
                latency: started_at.elapsed(),
            });
        }
        let provider_model = body.get("model").and_then(Value::as_str);
        let model_attribution = selection
            .attribute_response(provider_model)
            .map_err(|error| {
                let mut error = AiGatewayError::registry(request.feature, error);
                error.attempts = attempt;
                error.latency = started_at.elapsed();
                error
            })?;
        let usage = body.get("usage");
        let usage = AiTokenUsage {
            prompt_tokens: usage
                .and_then(|usage| usage.get("prompt_tokens"))
                .and_then(Value::as_u64),
            completion_tokens: usage
                .and_then(|usage| usage.get("completion_tokens"))
                .and_then(Value::as_u64),
            total_tokens: usage
                .and_then(|usage| usage.get("total_tokens"))
                .and_then(Value::as_u64),
        };
        tracing::info!(
            feature = request.feature,
            provider = %model_attribution.provider,
            requested_model = %model_attribution.requested_model_id,
            resolved_model = %model_attribution.resolved_model_id,
            attempts = attempt,
            latency_ms = started_at.elapsed().as_millis() as u64,
            "CosyWorld AI image inference completed"
        );
        config
            .readiness
            .record_success(IMAGE_GENERATION_ENDPOINT, selection.requested_model_id());
        return Ok(AiGeneratedImage {
            bytes,
            content_type,
            attempts: attempt,
            latency: started_at.elapsed(),
            model_attribution,
            usage,
            context_hash,
            prompt_version: request.prompt_version.to_string(),
        });
    }
    unreachable!("the bounded AI image attempt loop always returns")
}

fn normalize_generated_image_content_type(value: &str) -> Result<String, ()> {
    match value.trim().to_ascii_lowercase().as_str() {
        "image/png" => Ok("image/png".to_string()),
        "image/jpeg" | "image/jpg" => Ok("image/jpeg".to_string()),
        "image/webp" => Ok("image/webp".to_string()),
        "image/gif" => Ok("image/gif".to_string()),
        _ => Err(()),
    }
}

fn infer_generated_image_content_type(bytes: &[u8]) -> Option<String> {
    match image::guess_format(bytes).ok()? {
        image::ImageFormat::Png => Some("image/png".to_string()),
        image::ImageFormat::Jpeg => Some("image/jpeg".to_string()),
        image::ImageFormat::WebP => Some("image/webp".to_string()),
        image::ImageFormat::Gif => Some("image/gif".to_string()),
        _ => None,
    }
}
