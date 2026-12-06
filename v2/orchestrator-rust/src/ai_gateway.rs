#[path = "ai_image_options.rs"]
pub(crate) mod image_options;

#[path = "ai_gateway_chat_response.rs"]
mod chat_response;

#[path = "ai_gateway_error.rs"]
mod error;

#[path = "ai_gateway_image.rs"]
mod image;

#[path = "ai_gateway_spend.rs"]
mod spend;

#[path = "ai_registry.rs"]
mod registry;

#[cfg(feature = "embedded-llama")]
#[path = "card_llama.rs"]
pub(crate) mod llama;

use crate::ai_readiness::{
    AiReadiness, AiReadinessGate, AiReadinessSnapshot, DEFAULT_LOW_CREDIT_THRESHOLD,
};
pub(crate) use error::{AiFailureKind, AiGatewayError};
#[cfg(test)]
use image::AiGeneratedImage;
pub(crate) use image::{
    request_image_generation_for_key, ImageGenerationReference, ImageGenerationRequest,
};
pub(crate) use registry::{
    CapabilityRegistrySnapshot, ConcreteModelIdentity, DataPolicyMode, ModelAttribution,
    ModelCapability, PinnedModelSelection, RegistryError, AI_CAPABILITY_MODELS_ENV,
    AI_REGISTRY_ENV,
};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
#[cfg(test)]
use spend::server_spend_ledger;
pub(crate) use spend::{
    enforce_server_paid_daily_limit, enforce_server_paid_daily_limit_estimating,
    SERVER_PAID_VOICE_ESTIMATE_USD,
};
use std::{collections::BTreeMap, sync::Arc, time::Duration};
use tokio::time::{sleep, Instant};

pub(crate) const DEFAULT_OPENROUTER_CHAT_MODEL: &str = "openai/gpt-5.4-nano";
pub(crate) const DEFAULT_OPENROUTER_METACOGNITIVE_MODEL: &str = "openai/gpt-5.6-sol";
pub(crate) const DEFAULT_OPENAI_CHAT_MODEL: &str = "openai/gpt-5.6-luna";
pub(crate) const OPENROUTER_METACOGNITIVE_MODEL_ENV: &str = "OPENROUTER_METACOGNITIVE_MODEL";
pub(crate) const OPENROUTER_FREE_MODEL: &str = "openrouter/free";
/// OpenRouter attributes usage to the app named by these headers on every request.
pub(crate) const OPENROUTER_APP_REFERER: &str = "https://lonelyforest.com";
pub(crate) const OPENROUTER_APP_TITLE: &str = "Lonely Forest";
pub(crate) const AI_LOW_CREDIT_THRESHOLD_ENV: &str = "COSYWORLD_AI_LOW_CREDIT_THRESHOLD";
const CHAT_COMPLETIONS_ENDPOINT: &str = "chat/completions";
const OPENROUTER_CURRENT_KEY_ENDPOINT: &str = "key";
const OPENROUTER_KEY_PROBE_TIMEOUT: Duration = Duration::from_secs(3);
const OPENROUTER_KEY_RESPONSE_MAX_BYTES: usize = 64 * 1024;
const OPENROUTER_ROOM_SESSION_PREFIX: &str = "cosyworld-room-";
pub(crate) use crate::ai_readiness::shared_http_client;
// Bound model residents are the models they represent, including when that
// model reasons before it speaks. Keep the published speech bounded in the
// deterministic voice gate, but let the provider manage the private reasoning
// budget instead of forcing thought and speech through one tiny token cap.
const RAW_DIALOGUE_REASONING_MODE: &str = "enabled";
const REASONING_MANDATORY_ERROR: &str =
    "reasoning is mandatory for this endpoint and cannot be disabled";

#[derive(Clone, Debug, Default)]
pub(crate) struct AiConfig {
    pub(crate) api_key: String,
    pub(crate) base_url: String,
    pub(crate) server_paid: bool,
    pub(crate) model: String,
    pub(crate) reasoning_effort: Option<String>,
    pub(crate) registry: Option<Arc<CapabilityRegistrySnapshot>>,
    pub(crate) capability_models: BTreeMap<ModelCapability, String>,
    pub(crate) data_policy_mode: DataPolicyMode,
    pub(crate) readiness: AiReadiness,
}

impl AiConfig {
    #[cfg(test)]
    pub(crate) fn for_transient_openrouter(&self, api_key: String) -> Self {
        let mut config = self.clone();
        config.api_key = api_key;
        config.base_url = "https://openrouter.ai/api/v1".to_string();
        config.server_paid = false;
        config.readiness =
            AiReadiness::ready_with_low_credit_threshold(DEFAULT_LOW_CREDIT_THRESHOLD);
        config
    }

    pub(crate) fn from_env() -> Result<Option<Self>, String> {
        let api_key = std::env::var("COSYWORLD_AI_API_KEY")
            .ok()
            .or_else(|| std::env::var("OPENROUTER_API_KEY").ok())
            .or_else(|| std::env::var("OPENAI_API_KEY").ok())
            .filter(|key| !key.trim().is_empty());

        let using_openrouter = std::env::var("OPENROUTER_API_KEY")
            .ok()
            .is_some_and(|key| !key.trim().is_empty())
            || std::env::var("COSYWORLD_AI_PROVIDER")
                .map(|provider| provider.eq_ignore_ascii_case("openrouter"))
                .unwrap_or(false);
        let base_url = std::env::var("COSYWORLD_AI_BASE_URL").unwrap_or_else(|_| {
            if using_openrouter {
                "https://openrouter.ai/api/v1".to_string()
            } else {
                "https://api.openai.com/v1".to_string()
            }
        });
        let base_url = base_url.trim_end_matches('/').to_string();
        let api_key = match enabled_ai_api_key(api_key, &base_url) {
            Some(key) => key,
            None => return Ok(None),
        };
        let low_credit_threshold =
            parse_low_credit_threshold(std::env::var(AI_LOW_CREDIT_THRESHOLD_ENV).ok().as_deref())?;
        let configured_model = std::env::var("COSYWORLD_AI_MODEL")
            .ok()
            .or_else(|| std::env::var("OPENROUTER_CHAT_MODEL").ok())
            .or_else(|| std::env::var("OPENAI_MODEL").ok());
        let data_policy_mode = if std::env::var("COSYWORLD_DEPLOY_PROFILE")
            .map(|profile| profile.eq_ignore_ascii_case("production"))
            .unwrap_or(false)
        {
            DataPolicyMode::Production
        } else {
            DataPolicyMode::Development
        };
        let registry = std::env::var(AI_REGISTRY_ENV)
            .ok()
            .map(|value| {
                CapabilityRegistrySnapshot::from_json(&value)
                    .map(Arc::new)
                    .map_err(|error| format!("{AI_REGISTRY_ENV}: {error}"))
            })
            .transpose()?;
        require_explicit_production_registry(registry.as_deref(), data_policy_mode)?;
        let model = configured_model.unwrap_or_else(|| {
            registry
                .as_deref()
                .and_then(|snapshot| snapshot.first_model_for(ModelCapability::Voice))
                .map(ToString::to_string)
                .unwrap_or_else(|| {
                    if using_openrouter {
                        DEFAULT_OPENROUTER_CHAT_MODEL.to_string()
                    } else {
                        DEFAULT_OPENAI_CHAT_MODEL.to_string()
                    }
                })
        });
        let reasoning_effort = using_openrouter
            .then(|| std::env::var("OPENROUTER_REASONING_EFFORT").ok())
            .flatten()
            .map(|effort| effort.trim().to_ascii_lowercase())
            .filter(|effort| !effort.is_empty());
        let capability_models =
            parse_capability_models(std::env::var(AI_CAPABILITY_MODELS_ENV).ok().as_deref())?;
        // Development does not require an operator registry, but it still
        // preserves the production capability boundary: cheap character voice
        // is not silently promoted into intent planning or world generation.
        let runtime_registry = if registry.is_some() {
            registry.clone()
        } else if using_openrouter {
            Some(Arc::new(
                CapabilityRegistrySnapshot::legacy_split(
                    "legacy-openrouter-split-v1",
                    ai_provider_name_for_base_url(&base_url),
                    &model,
                    &std::env::var(OPENROUTER_METACOGNITIVE_MODEL_ENV)
                        .ok()
                        .map(|value| value.trim().to_string())
                        .filter(|value| !value.is_empty())
                        .unwrap_or_else(|| DEFAULT_OPENROUTER_METACOGNITIVE_MODEL.to_string()),
                )
                .map_err(|error| format!("{AI_REGISTRY_ENV} legacy fallback: {error}"))?,
            ))
        } else {
            None
        };
        let fallback_registry;
        let effective_registry = if let Some(snapshot) = runtime_registry.as_deref() {
            snapshot
        } else {
            fallback_registry = CapabilityRegistrySnapshot::legacy(
                "legacy-config-v1",
                ai_provider_name_for_base_url(&base_url),
                &model,
            )
            .map_err(|error| format!("{AI_REGISTRY_ENV} legacy fallback: {error}"))?;
            &fallback_registry
        };
        validate_ai_routing_configuration(
            effective_registry,
            &capability_models,
            data_policy_mode,
        )?;
        let readiness = if ai_provider_name_for_base_url(&base_url) == "openrouter" {
            AiReadiness::probing_with_low_credit_threshold(low_credit_threshold)
        } else {
            AiReadiness::ready_with_low_credit_threshold(low_credit_threshold)
        };
        Ok(Some(Self {
            api_key,
            base_url,
            server_paid: true,
            model,
            reasoning_effort,
            registry: runtime_registry,
            capability_models,
            data_policy_mode,
            readiness,
        }))
    }

    pub(crate) fn pin_model(
        &self,
        capability: ModelCapability,
    ) -> Result<PinnedModelSelection, RegistryError> {
        let fallback_registry;
        let registry = if let Some(registry) = self.registry.as_deref() {
            registry
        } else {
            fallback_registry = CapabilityRegistrySnapshot::legacy(
                "legacy-config-v1",
                ai_provider_name(Some(self)),
                &self.model,
            )?;
            &fallback_registry
        };
        let configured = if let Some(model) = self.capability_models.get(&capability) {
            Some(model.as_str())
        } else if self.registry.is_none()
            || registry
                .pin(capability, Some(self.model.as_str()), self.data_policy_mode)
                .is_ok()
        {
            Some(self.model.as_str())
        } else {
            None
        };
        registry.pin(capability, configured, self.data_policy_mode)
    }

    fn pin_model_for_key(
        &self,
        capability: ModelCapability,
        routing_key: &str,
    ) -> Result<PinnedModelSelection, RegistryError> {
        // A capability-specific override is an operator pin and therefore
        // wins over exploration. The legacy global model is only a default;
        // when a reviewed registry exposes a pool, stable keyed sampling keeps
        // one avatar consistent while spreading different avatars across it.
        if self.capability_models.contains_key(&capability) {
            return self.pin_model(capability);
        }
        let candidates = self.pin_models(capability)?;
        let digest = Sha256::digest(format!("{capability:?}\0{routing_key}").as_bytes());
        let index = u64::from_be_bytes(digest[..8].try_into().expect("SHA-256 routing prefix"))
            as usize
            % candidates.len();
        Ok(candidates[index].clone())
    }

    pub(crate) fn pin_models(
        &self,
        capability: ModelCapability,
    ) -> Result<Vec<PinnedModelSelection>, RegistryError> {
        if let Some(registry) = self.registry.as_deref() {
            return registry.pin_all(capability, self.data_policy_mode);
        }
        CapabilityRegistrySnapshot::legacy(
            "legacy-config-v1",
            ai_provider_name(Some(self)),
            &self.model,
        )?
        .pin_all(capability, self.data_policy_mode)
    }

    pub(crate) fn readiness_snapshot(&self) -> AiReadinessSnapshot {
        self.readiness.snapshot()
    }

    pub(crate) fn recommended_readiness_probe_delay(&self) -> Duration {
        self.readiness.recommended_probe_delay()
    }

    pub(crate) fn exact_route_gate(
        &self,
        endpoint: &str,
        requested_model_id: &str,
    ) -> AiReadinessGate {
        self.readiness.gate(endpoint, requested_model_id)
    }

    #[cfg(test)]
    pub(crate) fn global_chat_route_is_ready(&self) -> bool {
        self.pin_models(ModelCapability::Voice)
            .is_ok_and(|selections| {
                !selections.is_empty()
                    && selections.iter().any(|selection| {
                        self.exact_route_gate(
                            CHAT_COMPLETIONS_ENDPOINT,
                            selection.requested_model_id(),
                        )
                        .is_ready()
                    })
            })
    }
}

fn enabled_ai_api_key(api_key: Option<String>, base_url: &str) -> Option<String> {
    api_key.or_else(|| local_ai_base_url(base_url).then(|| "local-ai".to_string()))
}

fn parse_low_credit_threshold(value: Option<&str>) -> Result<f64, String> {
    let Some(value) = value.map(str::trim).filter(|value| !value.is_empty()) else {
        return Ok(DEFAULT_LOW_CREDIT_THRESHOLD);
    };
    let threshold = value.parse::<f64>().map_err(|_| {
        format!("{AI_LOW_CREDIT_THRESHOLD_ENV} must be a finite number from 0 through 10000")
    })?;
    if !threshold.is_finite() || !(0.0..=10_000.0).contains(&threshold) {
        return Err(format!(
            "{AI_LOW_CREDIT_THRESHOLD_ENV} must be a finite number from 0 through 10000"
        ));
    }
    Ok(threshold)
}

fn require_explicit_production_registry(
    registry: Option<&CapabilityRegistrySnapshot>,
    data_policy_mode: DataPolicyMode,
) -> Result<(), String> {
    if data_policy_mode == DataPolicyMode::Production && registry.is_none() {
        return Err(format!(
            "{AI_REGISTRY_ENV} is required when AI is enabled and COSYWORLD_DEPLOY_PROFILE=production. Configure a reviewed capability registry (for Fly, set its [env] entry in fly.toml), or disable AI by unsetting COSYWORLD_AI_API_KEY, OPENROUTER_API_KEY, and OPENAI_API_KEY and not configuring a local AI base URL."
        ));
    }
    Ok(())
}

fn validate_ai_routing_configuration(
    registry: &CapabilityRegistrySnapshot,
    capability_models: &BTreeMap<ModelCapability, String>,
    data_policy_mode: DataPolicyMode,
) -> Result<(), String> {
    // An explicit override is the effective choice for a direct capability
    // request, so validate it before accepting the broader pool. Otherwise a
    // healthy pool can hide a configured model that fails every request.
    for (capability, model) in capability_models {
        registry
            .pin(*capability, Some(model), data_policy_mode)
            .map_err(|error| {
                format!(
                    "{AI_CAPABILITY_MODELS_ENV} configures {capability} as {model:?}, but {AI_REGISTRY_ENV} cannot pin that effective selection ({}): {error}",
                    error.code()
                )
            })?;
    }

    // Audit the same effective snapshot runtime pinning uses. Production still
    // refuses a registry that leaves a required capability entirely uncovered;
    // data-policy declarations remain attribution rather than pool coverage.
    let coverage = registry.audit_required_capabilities(data_policy_mode);
    if coverage.is_fatal() {
        return Err(coverage.to_string());
    }
    if !coverage.is_covered() {
        tracing::error!("{coverage}");
    }
    Ok(())
}

fn parse_capability_models(
    value: Option<&str>,
) -> Result<BTreeMap<ModelCapability, String>, String> {
    let raw = match value.map(str::trim) {
        None | Some("") => return Ok(BTreeMap::new()),
        Some(value) => serde_json::from_str::<BTreeMap<ModelCapability, String>>(value)
            .map_err(|error| {
                format!(
                    "{AI_CAPABILITY_MODELS_ENV} must map voice, intent_json, world_content, image_generation, speech_synthesis, transcription, embeddings, or rerank to model ids: {error}"
                )
            })?,
    };
    raw.into_iter()
        .map(|(capability, model)| {
            let model = model.trim().to_string();
            if model.is_empty() {
                Err(format!(
                    "{AI_CAPABILITY_MODELS_ENV} contains an empty {capability} model"
                ))
            } else {
                Ok((capability, model))
            }
        })
        .collect()
}

#[derive(Clone, Copy, Debug)]
pub(crate) struct ChatCompletionRequest<'a> {
    pub(crate) feature: &'static str,
    pub(crate) prompt_version: &'static str,
    pub(crate) capability: ModelCapability,
    pub(crate) system: &'a str,
    pub(crate) user: &'a str,
    pub(crate) temperature: f64,
    pub(crate) max_tokens: u32,
    pub(crate) timeout: Duration,
    pub(crate) max_attempts: u8,
    pub(crate) referer: &'a str,
    pub(crate) response_format: Option<&'a Value>,
    /// The canonical shared room associated with this inference. OpenRouter
    /// receives one stable session id per room; other providers receive no
    /// provider-specific session field.
    pub(crate) room_id: Option<u64>,
}

// Retained as truthful gateway execution metadata for audit correlation.
#[allow(dead_code)]
#[derive(Clone, Debug)]
pub(crate) struct AiCompletion {
    pub(crate) text: String,
    /// Readable provider reasoning, kept separate from publishable speech.
    /// Encrypted reasoning blocks are deliberately never copied here.
    pub(crate) reasoning_trace: Option<String>,
    pub(crate) attempts: u8,
    pub(crate) latency: Duration,
    pub(crate) model_attribution: Option<ModelAttribution>,
    pub(crate) resolved_model_id: String,
    pub(crate) finish_reason: String,
    pub(crate) usage: AiTokenUsage,
    pub(crate) context_hash: String,
    pub(crate) prompt_version: String,
}

#[derive(Clone, Debug, Default, Deserialize, Eq, PartialEq, Serialize)]
pub(crate) struct AiTokenUsage {
    pub(crate) prompt_tokens: Option<u64>,
    pub(crate) completion_tokens: Option<u64>,
    pub(crate) total_tokens: Option<u64>,
}

#[cfg(feature = "embedded-llama")]
fn exact_endpoint_context_hash(
    feature: &str,
    prompt_version: &str,
    query: Option<&str>,
    values: &[String],
) -> String {
    let mut hasher = Sha256::new();
    for component in [feature, prompt_version].into_iter().chain(query) {
        hasher.update(component.len().to_be_bytes());
        hasher.update(component.as_bytes());
    }
    for value in values {
        hasher.update(value.len().to_be_bytes());
        hasher.update(value.as_bytes());
    }
    format!("{:x}", hasher.finalize())
}

#[cfg(test)]
pub(crate) async fn request_routed_chat_completion(
    config: &AiConfig,
    model: &str,
    request: ChatCompletionRequest<'_>,
) -> Result<AiCompletion, AiGatewayError> {
    let local_development_adapter = config.data_policy_mode == DataPolicyMode::Development
        && local_ai_base_url(&config.base_url);
    if (ai_provider_name(Some(config)) != "openrouter" && !local_development_adapter)
        || !model.starts_with("openrouter/")
    {
        return Err(AiGatewayError {
            kind: AiFailureKind::Client,
            message: format!("{} requires an OpenRouter router model", request.feature),
            attempts: 0,
            latency: Duration::ZERO,
        });
    }
    request_completion(
        config,
        request.feature,
        request.prompt_version,
        request.system,
        "",
        Value::String(request.user.to_string()),
        Some(request.temperature),
        request.max_tokens,
        request.timeout,
        request.max_attempts,
        request.referer,
        request.response_format,
        request.room_id,
        model,
        config.reasoning_effort.as_deref(),
        false,
        false,
        None,
    )
    .await
}

pub(crate) async fn request_chat_completion(
    config: &AiConfig,
    request: ChatCompletionRequest<'_>,
) -> Result<AiCompletion, AiGatewayError> {
    request_pinned_chat_completion(config, request, "", &[]).await
}

pub(crate) async fn request_voice_completion(
    config: &AiConfig,
    request: ChatCompletionRequest<'_>,
    assistant: &str,
    images: &[String],
) -> Result<AiCompletion, AiGatewayError> {
    request_pinned_chat_completion(config, request, assistant, images).await
}

async fn request_pinned_chat_completion(
    config: &AiConfig,
    request: ChatCompletionRequest<'_>,
    assistant: &str,
    images: &[String],
) -> Result<AiCompletion, AiGatewayError> {
    let selection = config
        .pin_model(request.capability)
        .map_err(|error| AiGatewayError::registry(request.feature, error))?;
    let raw_mode = selection.uses_raw_prompt_adapter();
    let user = if images.is_empty() || raw_mode || !selection.candidate().accepts_image_input() {
        Value::String(request.user.to_string())
    } else {
        let mut parts = vec![json!({"type": "text", "text": request.user})];
        parts.extend(
            images
                .iter()
                .map(|url| json!({"type": "image_url", "image_url": {"url": url}})),
        );
        Value::Array(parts)
    };
    #[cfg(feature = "embedded-llama")]
    if config.base_url == "embedded://llama" {
        return llama::complete(request, assistant, selection.requested_model_id()).await;
    }
    request_completion(
        config,
        request.feature,
        request.prompt_version,
        request.system,
        assistant,
        user,
        (!raw_mode).then_some(request.temperature),
        request.max_tokens,
        request.timeout,
        request.max_attempts,
        request.referer,
        request.response_format,
        request.room_id,
        selection.requested_model_id(),
        if raw_mode {
            selection
                .candidate()
                .supported_parameters()
                .reasoning
                .then_some(RAW_DIALOGUE_REASONING_MODE)
        } else {
            config.reasoning_effort.as_deref()
        },
        raw_mode,
        selection.sends_openrouter_zdr_constraint(),
        Some(&selection),
    )
    .await
}

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
enum ReasoningCompatibilityFallback {
    Enable,
    Omit,
}

impl ReasoningCompatibilityFallback {
    fn as_str(self) -> &'static str {
        match self {
            Self::Enable => "enable",
            Self::Omit => "omit",
        }
    }
}

/// OpenRouter's catalog tells us whether a model accepts the unified reasoning
/// object, but it does not say whether reasoning is mandatory. Some provider
/// endpoints also lag the catalog and reject that object. Retry exactly once
/// with the compatible shape; the normal provider retry loop must not multiply
/// a deterministic request-shape error across every voice candidate round.
fn reasoning_compatibility_fallback(
    status: reqwest::StatusCode,
    detail: Option<&str>,
    current_reasoning: Option<&Value>,
) -> Option<ReasoningCompatibilityFallback> {
    if status != reqwest::StatusCode::BAD_REQUEST {
        return None;
    }
    let detail = detail?
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
        .to_ascii_lowercase();
    let reasoning_is_disabled = current_reasoning.is_some_and(|reasoning| {
        reasoning.get("effort").and_then(Value::as_str) == Some("none")
            || reasoning.get("enabled").and_then(Value::as_bool) == Some(false)
    });
    let requested_effort = current_reasoning
        .and_then(|reasoning| reasoning.get("effort"))
        .and_then(Value::as_str);
    let requires_reasoning = detail.trim_end_matches(['.', ' ']) == REASONING_MANDATORY_ERROR
        || (detail.contains("reasoning")
            && (detail.contains("mandatory")
                || detail.contains("required")
                || detail.contains("must be enabled")
                || detail.contains("cannot be disabled")
                || detail.contains("can't be disabled")));
    if reasoning_is_disabled && requires_reasoning {
        return Some(ReasoningCompatibilityFallback::Enable);
    }
    let rejects_reasoning_control = detail.contains("reasoning")
        && (detail.contains("not supported")
            || detail.contains("unsupported")
            || detail.contains("unknown parameter")
            || detail.contains("unrecognized parameter")
            || (detail.contains("invalid")
                && requested_effort.is_some_and(|effort| detail.contains(effort))));
    (current_reasoning.is_some() && rejects_reasoning_control)
        .then_some(ReasoningCompatibilityFallback::Omit)
}

/// The user turn before a character's own view, and its words when it has
/// heard nothing. Claude and Gemma's template refuse a chat that opens on an
/// assistant turn; silence opens every call the same way. It is no
/// instruction.
pub(crate) const SILENCE: &str = "…";

const LEAD_END: char = '\u{0}';

pub(crate) fn led(lead: &str, view: &str) -> String {
    if lead.is_empty() || view.is_empty() {
        format!("{lead}{view}")
    } else {
        format!("{lead}{LEAD_END}{view}")
    }
}

/// Whether a user turn is a line someone said (`Pip says, “…”`), which a
/// prefilled reply answers; silence or a question ("You face Pip. …") is not.
pub(crate) fn heard_line(user: &str) -> bool {
    user.contains(" says, \u{201c}") && user.ends_with('\u{201d}')
}

/// How a gesture or emoji voice's system turn opens (`expression::direction`):
/// its check reads that shape, so its reply gets no opening quote.
pub(crate) const SHAPE: &str = "My next reply";

/// The opening quote a speaking voice's reply continues, where a provider
/// continues a final assistant turn: Mistral, and the desktop's embedded
/// llama.cpp (`card_llama`). Claude 4.6+ and Haiku 5.5 reject one (400) and
/// OpenAI starts a new turn instead.
const OPEN_QUOTE: &str = "\u{201c}";

/// The chat turns for a call. An empty system voice is left out. `assistant`
/// holds the earlier turns: one view after silence, or user and assistant
/// turns in order. The call ends on the user turn, or on an opening quote.
pub(crate) fn chat_messages(system: &str, assistant: &str, user: Value, quote: bool) -> Value {
    let mut turns = Vec::new();
    if !system.trim().is_empty() {
        turns.push(json!({ "role": "system", "content": system }));
    }
    if !assistant.is_empty() {
        let mut earlier: Vec<&str> = assistant.split(LEAD_END).collect();
        if earlier.len() % 2 == 1 {
            earlier.insert(0, SILENCE);
        }
        for (at, content) in earlier.into_iter().enumerate() {
            let role = if at % 2 == 0 { "user" } else { "assistant" };
            turns.push(json!({ "role": role, "content": content }));
        }
    }
    turns.push(json!({ "role": "user", "content": user }));
    if quote {
        // Mistral continues an assistant turn only when it is a prefix.
        turns.push(json!({ "role": "assistant", "content": OPEN_QUOTE, "prefix": true }));
    }
    Value::Array(turns)
}

/// A reply that continued its opening quote, as its speaker wrote it, and
/// whether a quote closed: the voice check keeps the speaker's own quoted
/// words (`card_narrative::speech`), so a tag naming someone else
/// (`Then stay,” Pip says`) still shows whose they were.
pub(crate) fn prefilled(text: &str) -> (String, bool) {
    let text = text.trim_start().trim_start_matches(['\u{201c}', '"']);
    let closed = text.contains(['\u{201d}', '"']);
    (format!("{OPEN_QUOTE}{text}"), closed)
}

#[allow(clippy::too_many_arguments)]
async fn request_completion(
    config: &AiConfig,
    feature: &'static str,
    prompt_version: &'static str,
    system: &str,
    assistant: &str,
    user_content: Value,
    temperature: Option<f64>,
    max_tokens: u32,
    timeout: Duration,
    max_attempts: u8,
    referer: &str,
    response_format: Option<&Value>,
    room_id: Option<u64>,
    model: &str,
    reasoning_effort: Option<&str>,
    raw_mode: bool,
    enforce_zero_data_retention: bool,
    selection: Option<&PinnedModelSelection>,
) -> Result<AiCompletion, AiGatewayError> {
    let started_at = Instant::now();
    // A speaking voice (no system shape) that heard a line continues its
    // opening quote; speaking first, a prefill voiced the listener instead.
    let quote = !assistant.is_empty()
        && !system.starts_with(SHAPE)
        && user_content.as_str().is_some_and(heard_line)
        && model.starts_with("mistralai/");
    let context_hash = {
        let mut hasher = Sha256::new();
        hasher.update(feature.as_bytes());
        hasher.update([0]);
        hasher.update(prompt_version.as_bytes());
        hasher.update([0]);
        hasher.update(system.as_bytes());
        hasher.update([0]);
        if !assistant.is_empty() {
            hasher.update(assistant.as_bytes());
            hasher.update([0]);
        }
        hasher.update(user_content.to_string().as_bytes());
        format!("{:x}", hasher.finalize())
    };
    if let Some(selection) = selection {
        let parameters = selection.candidate().supported_parameters();
        let structured_type = response_format
            .and_then(|format| format.get("type"))
            .and_then(Value::as_str);
        if structured_type == Some("json_schema") && !parameters.structured_output {
            return Err(AiGatewayError::registry(
                feature,
                RegistryError::CapabilityMismatch {
                    model: model.to_string(),
                    capability: ModelCapability::WorldContent,
                },
            ));
        }
        if structured_type == Some("json_object")
            && !(parameters.json_mode || parameters.structured_output)
        {
            return Err(AiGatewayError::registry(
                feature,
                RegistryError::CapabilityMismatch {
                    model: model.to_string(),
                    capability: ModelCapability::IntentJson,
                },
            ));
        }
    }
    let gate = config.exact_route_gate(CHAT_COMPLETIONS_ENDPOINT, model);
    if !gate.is_ready() {
        return Err(AiGatewayError::readiness(feature, gate));
    }
    let _server_spend_guard = if model == OPENROUTER_FREE_MODEL {
        None
    } else {
        enforce_server_paid_daily_limit(config, feature).await?
    };
    let client = shared_http_client();
    let url = format!("{}/chat/completions", config.base_url);
    let max_attempts = max_attempts.max(1);

    let candidate_output_cap = selection
        .map(|selection| {
            let candidate = selection.candidate();
            candidate
                .output_limit()
                .unwrap_or(u32::MAX)
                .min(candidate.sampling().hard_output_cap)
        })
        .unwrap_or(u32::MAX);
    let max_tokens = max_tokens.min(candidate_output_cap);
    let mut provider_managed_reasoning =
        raw_mode && reasoning_effort == Some(RAW_DIALOGUE_REASONING_MODE);
    let mut payload = json!({
        "model": model,
        "messages": chat_messages(system, assistant, user_content, quote)
    });
    if !provider_managed_reasoning {
        payload["max_tokens"] = json!(max_tokens);
    }
    let temperature = selection
        .and_then(|selection| selection.candidate().sampling().temperature)
        .or(temperature)
        .filter(|_| {
            selection.is_none_or(|selection| {
                selection
                    .candidate()
                    .supported_parameters()
                    .accepts_temperature()
            })
        });
    if let Some(temperature) = temperature {
        payload["temperature"] = json!(temperature);
    }
    if let Some(response_format) = response_format {
        payload["response_format"] = response_format.clone();
        if (response_format.get("type").and_then(Value::as_str) == Some("json_schema")
            || model == OPENROUTER_FREE_MODEL)
            && config.base_url.contains("openrouter.ai")
        {
            payload["provider"] = json!({ "require_parameters": true });
        }
    }
    add_openrouter_room_session(config, &mut payload, room_id);
    if let Some(reasoning_effort) = reasoning_effort {
        payload["reasoning"] = if raw_mode && reasoning_effort == RAW_DIALOGUE_REASONING_MODE {
            json!({ "enabled": true })
        } else {
            json!({ "effort": reasoning_effort })
        };
    }
    if enforce_zero_data_retention {
        let mut provider = payload
            .get("provider")
            .and_then(Value::as_object)
            .cloned()
            .unwrap_or_default();
        provider.insert("data_collection".to_string(), json!("deny"));
        provider.insert("zdr".to_string(), json!(true));
        payload["provider"] = Value::Object(provider);
    }
    if let Some(selection) = selection {
        let candidate = selection.candidate();
        let defaults = candidate.sampling();
        if let Some(top_p) = defaults.top_p {
            payload["top_p"] = json!(top_p);
        }
        if candidate.supported_parameters().seed {
            if let Some(seed) = defaults.seed {
                payload["seed"] = json!(seed);
            }
        }
        if candidate.supported_parameters().stop && !defaults.stop.is_empty() {
            payload["stop"] = json!(defaults.stop);
        }
    }
    let mut reasoning_compatibility_retried = false;

    'attempts: for attempt in 1..=max_attempts {
        let response = loop {
            let response = client
                .post(&url)
                .timeout(timeout)
                .bearer_auth(&config.api_key)
                .header("HTTP-Referer", referer)
                .header("X-OpenRouter-Title", OPENROUTER_APP_TITLE)
                .header("X-Title", OPENROUTER_APP_TITLE)
                .json(&payload)
                .send()
                .await;

            let response = match response {
                Ok(response) => response,
                Err(error) => {
                    let kind = if error.is_timeout() {
                        AiFailureKind::Timeout
                    } else {
                        AiFailureKind::Transport
                    };
                    let retryable = error.is_timeout() || error.is_connect();
                    if retryable && attempt < max_attempts {
                        sleep(chat_response::retry_wait(attempt, None, timeout)).await;
                        continue 'attempts;
                    }
                    config
                        .readiness
                        .record_transport_failure(CHAT_COMPLETIONS_ENDPOINT, model);
                    return Err(AiGatewayError {
                        kind,
                        message: format!("{feature} request failed: {error}"),
                        attempts: attempt,
                        latency: started_at.elapsed(),
                    });
                }
            };

            let status = response.status();
            if status.is_success() {
                break response;
            }
            let retry_after = retry_after_from_headers(response.headers());
            let retryable = status.as_u16() == 429 || status.is_server_error();
            if retryable && attempt < max_attempts {
                sleep(chat_response::retry_wait(attempt, retry_after, timeout)).await;
                continue 'attempts;
            }
            let detail = provider_error_detail(response).await;
            if raw_mode && !reasoning_compatibility_retried {
                if let Some(fallback) = reasoning_compatibility_fallback(
                    status,
                    detail.as_deref(),
                    payload.get("reasoning"),
                ) {
                    match fallback {
                        ReasoningCompatibilityFallback::Enable => {
                            payload["reasoning"] = json!({ "enabled": true });
                        }
                        ReasoningCompatibilityFallback::Omit => {
                            if let Some(body) = payload.as_object_mut() {
                                body.remove("reasoning");
                            }
                            payload["max_tokens"] = json!(max_tokens);
                            provider_managed_reasoning = false;
                        }
                    }
                    reasoning_compatibility_retried = true;
                    tracing::info!(
                        feature,
                        requested_model = model,
                        fallback = fallback.as_str(),
                        "retrying one AI request with a compatible reasoning shape"
                    );
                    continue;
                }
            }
            config.readiness.record_http_failure(
                CHAT_COMPLETIONS_ENDPOINT,
                model,
                status.as_u16(),
                retry_after,
            );
            return Err(AiGatewayError::provider_http(
                feature,
                status,
                retry_after,
                detail.as_deref(),
                attempt,
                started_at.elapsed(),
            ));
        };

        let invalid_chat = |problem: chat_response::Problem| AiGatewayError {
            kind: AiFailureKind::InvalidChatResponse(problem),
            message: format!("{feature} response could not be used ({})", problem.label()),
            attempts: attempt,
            latency: started_at.elapsed(),
        };
        let body: serde_json::Value = chat_response::read_bounded_json(response)
            .await
            .map_err(invalid_chat)?;
        let chat_response::VisibleReply {
            text,
            reasoning_trace,
            finish_reason,
        } = chat_response::visible_reply(&body).map_err(invalid_chat)?;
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
        let model_attribution = selection
            .map(|selection| {
                let provider_model = body.get("model").and_then(Value::as_str);
                selection.attribute_response(provider_model)
            })
            .transpose()
            .map_err(|error| {
                let mut gateway_error = AiGatewayError::registry(feature, error);
                gateway_error.attempts = attempt;
                gateway_error.latency = started_at.elapsed();
                gateway_error
            })?;
        let resolved_model_id = model_attribution
            .as_ref()
            .map(|attribution| attribution.resolved_model_id.clone())
            .or_else(|| {
                body.get("model")
                    .and_then(Value::as_str)
                    .map(ToString::to_string)
            })
            .unwrap_or_else(|| model.to_string());

        tracing::info!(
            feature,
            provider = ai_provider_name(Some(config)),
            requested_model = model,
            resolved_model = model_attribution
                .as_ref()
                .map(|attribution| attribution.resolved_model_id.as_str())
                .unwrap_or(model),
            registry_snapshot = model_attribution
                .as_ref()
                .map(|attribution| attribution.catalog_snapshot_version.as_str())
                .unwrap_or("vision-config"),
            attempts = attempt,
            latency_ms = started_at.elapsed().as_millis() as u64,
            // A completion that reaches this line is not necessarily one the
            // publication gate accepts: finish_reason "length" is a truncated
            // completion, and voice_finish_incomplete rejects it downstream.
            // Without these, distinguishing a token budget that is really too
            // tight from a model that stops cleanly but fails the structural
            // check meant reproducing the failure locally.
            finish_reason = %finish_reason,
            requested_max_tokens = if provider_managed_reasoning { 0 } else { max_tokens },
            provider_managed_reasoning,
            completion_tokens = usage.completion_tokens.unwrap_or(0),
            "CosyWorld AI inference completed"
        );
        config
            .readiness
            .record_success(CHAT_COMPLETIONS_ENDPOINT, model);
        let (text, finish_reason) = match quote.then(|| prefilled(&text)) {
            Some((said, true)) => (said, "stop".to_string()),
            Some((said, false)) => (said, finish_reason),
            None => (text, finish_reason),
        };
        return Ok(AiCompletion {
            text,
            reasoning_trace,
            attempts: attempt,
            latency: started_at.elapsed(),
            model_attribution,
            resolved_model_id,
            finish_reason,
            usage,
            context_hash,
            prompt_version: prompt_version.to_string(),
        });
    }

    unreachable!("the bounded AI attempt loop always returns")
}

fn add_openrouter_room_session(config: &AiConfig, payload: &mut Value, room_id: Option<u64>) {
    if ai_provider_name(Some(config)) != "openrouter" {
        return;
    }
    let Some(room_id) = room_id.filter(|room_id| *room_id != 0) else {
        return;
    };
    payload["session_id"] = json!(format!("{OPENROUTER_ROOM_SESSION_PREFIX}{room_id}"));
}

async fn provider_error_detail(mut response: reqwest::Response) -> Option<String> {
    const LIMIT: usize = 64 * 1024;
    let oversized = || Some("provider error body exceeded the diagnostic limit".to_string());
    if response
        .content_length()
        .is_some_and(|length| length > LIMIT as u64)
    {
        return oversized();
    }
    let mut body = Vec::new();
    while let Some(chunk) = response.chunk().await.ok()? {
        if body.len().saturating_add(chunk.len()) > LIMIT {
            return oversized();
        }
        body.extend_from_slice(&chunk);
    }
    let value = serde_json::from_slice::<Value>(&body).ok()?;
    let message = value
        .pointer("/error/message")
        .and_then(Value::as_str)
        .or_else(|| value.pointer("/error/code").and_then(Value::as_str))
        .or_else(|| value.get("message").and_then(Value::as_str))?;
    let summary = message
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
        .chars()
        .filter(|character| !character.is_control())
        .take(320)
        .collect::<String>();
    if summary.is_empty() {
        None
    } else if summary.contains("data:image") || summary.contains("Bearer ") {
        Some("provider rejected the request; sensitive echoed input was redacted".to_string())
    } else {
        Some(summary)
    }
}

fn retry_after_from_headers(headers: &reqwest::header::HeaderMap) -> Option<Duration> {
    headers
        .get(reqwest::header::RETRY_AFTER)
        .and_then(|value| value.to_str().ok())
        .and_then(|value| value.trim().parse::<u64>().ok())
        .map(Duration::from_secs)
}

pub(crate) async fn probe_openrouter_account(
    config: &AiConfig,
) -> Result<AiReadinessSnapshot, AiGatewayError> {
    const FEATURE: &str = "ai_account_probe";

    let started_at = Instant::now();
    let client = shared_http_client();
    let url = format!("{}/{}", config.base_url, OPENROUTER_CURRENT_KEY_ENDPOINT);
    let response = client
        .get(url)
        .timeout(OPENROUTER_KEY_PROBE_TIMEOUT)
        .bearer_auth(&config.api_key)
        .header("HTTP-Referer", OPENROUTER_APP_REFERER)
        .header("X-OpenRouter-Title", OPENROUTER_APP_TITLE)
        .header("X-Title", OPENROUTER_APP_TITLE)
        .send()
        .await
        .map_err(|error| AiGatewayError {
            kind: if error.is_timeout() {
                AiFailureKind::Timeout
            } else {
                AiFailureKind::Transport
            },
            message: format!("OpenRouter account probe failed: {error}"),
            attempts: 1,
            latency: started_at.elapsed(),
        })?;
    let status = response.status();
    if !status.is_success() {
        let retry_after = retry_after_from_headers(response.headers());
        config.readiness.record_probe_http_failure(status.as_u16());
        return Err(AiGatewayError::provider_http(
            FEATURE,
            status,
            retry_after,
            None,
            1,
            started_at.elapsed(),
        ));
    }
    let body = crate::ai_readiness::read_bounded_json(
        response,
        OPENROUTER_KEY_RESPONSE_MAX_BYTES,
        "OpenRouter account probe response",
    )
    .await
    .map_err(|message| AiGatewayError {
        kind: AiFailureKind::InvalidResponse,
        message,
        attempts: 1,
        latency: started_at.elapsed(),
    })?;
    let key_remaining = body
        .pointer("/data/limit_remaining")
        .and_then(Value::as_f64);
    let account_remaining = crate::ai_readiness::probe_openrouter_credits_remaining(
        client,
        &config.base_url,
        &config.api_key,
        OPENROUTER_APP_REFERER,
        OPENROUTER_APP_TITLE,
        OPENROUTER_KEY_RESPONSE_MAX_BYTES,
    )
    .await;
    let limit_remaining =
        crate::ai_readiness::effective_credit_remaining(key_remaining, account_remaining);
    if limit_remaining.is_some_and(|remaining| remaining <= 0.0) {
        config.readiness.record_probe_credits_exhausted();
        let gate = config.exact_route_gate(CHAT_COMPLETIONS_ENDPOINT, &config.model);
        let mut error = AiGatewayError::readiness(FEATURE, gate);
        error.attempts = 1;
        error.latency = started_at.elapsed();
        return Err(error);
    }
    config.readiness.record_probe_result(limit_remaining);
    Ok(config.readiness_snapshot())
}

pub(crate) fn start_ai_readiness_scheduler(
    config: Option<AiConfig>,
) -> Option<tokio::task::JoinHandle<()>> {
    let config = config.filter(|config| ai_provider_name(Some(config)) == "openrouter")?;
    let process_id = std::env::var("COSYWORLD_PROCESS_ID")
        .ok()
        .map(|value| {
            value
                .trim()
                .chars()
                .filter(|character| {
                    character.is_ascii_alphanumeric() || matches!(character, '-' | '_' | '.')
                })
                .take(80)
                .collect::<String>()
        })
        .filter(|value| !value.is_empty())
        .unwrap_or_else(|| "unknown".to_string());
    Some(tokio::spawn(async move {
        loop {
            match probe_openrouter_account(&config).await {
                Ok(snapshot) => {
                    tracing::info!(
                        event = "ai_account_probe",
                        process_id = %process_id,
                        status = snapshot.status,
                        reason_code = snapshot.reason_code.unwrap_or("ready"),
                        blocked_route_count = snapshot.blocked_route_count,
                        next_probe_after_secs = snapshot.next_probe_after_secs,
                        "AI provider account probe completed"
                    );
                }
                Err(error) => {
                    tracing::warn!(
                        event = "ai_account_probe",
                        process_id = %process_id,
                        status = "failed",
                        reason_code = error.code(),
                        http_status = error.provider_http_status().unwrap_or(0),
                        attempts = error.attempts,
                        latency_ms = error.latency.as_millis() as u64,
                        "AI provider account probe failed"
                    );
                }
            }
            sleep(config.recommended_readiness_probe_delay()).await;
        }
    }))
}

pub(crate) fn local_ai_base_url(base_url: &str) -> bool {
    base_url == "embedded://llama"
        || base_url.starts_with("http://127.0.0.1:")
        || base_url.starts_with("http://localhost:")
        || base_url.starts_with("http://[::1]:")
}

pub(crate) fn ai_provider_name(config: Option<&AiConfig>) -> &'static str {
    let Some(config) = config else {
        return "unconfigured";
    };
    ai_provider_name_for_base_url(&config.base_url)
}

fn ai_provider_name_for_base_url(base_url: &str) -> &'static str {
    if base_url == "embedded://llama" {
        "embedded_llama"
    } else if base_url.contains("openrouter.ai") {
        "openrouter"
    } else if base_url.contains("api.openai.com") {
        "openai"
    } else {
        "openai_compatible"
    }
}

#[cfg(test)]
#[path = "ai_gateway_tests.rs"]
mod tests;

#[cfg(test)]
#[path = "ai_gateway_http_tests.rs"]
mod http_tests;

#[cfg(test)]
#[path = "ai_gateway_image_tests.rs"]
mod image_tests;

#[cfg(test)]
#[path = "ai_gateway_spend_tests.rs"]
mod spend_tests;
