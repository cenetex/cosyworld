use super::{DataPolicyEligibility, ModelCapability, ModelModality, SupportedParameters};
use serde::{Deserialize, Serialize};
use std::collections::{BTreeMap, BTreeSet};

#[derive(Clone, Debug, Deserialize, Eq, PartialEq, Serialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct PromptAdapterRef {
    pub(crate) id: String,
    pub(crate) version: String,
}

impl Default for PromptAdapterRef {
    fn default() -> Self {
        Self {
            id: "openai-chat".to_string(),
            version: "1".to_string(),
        }
    }
}

#[derive(Clone, Debug, Deserialize, PartialEq, Serialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct SamplingDefaults {
    #[serde(default)]
    pub(crate) temperature: Option<f64>,
    #[serde(default)]
    pub(crate) top_p: Option<f64>,
    #[serde(default)]
    pub(crate) seed: Option<u64>,
    #[serde(default)]
    pub(crate) stop: Vec<String>,
    #[serde(default = "default_hard_output_cap")]
    pub(crate) hard_output_cap: u32,
}

fn default_hard_output_cap() -> u32 {
    4_096
}

impl Default for SamplingDefaults {
    fn default() -> Self {
        Self {
            temperature: None,
            top_p: None,
            seed: None,
            stop: Vec::new(),
            hard_output_cap: default_hard_output_cap(),
        }
    }
}

#[derive(Clone, Debug, Default, Deserialize, PartialEq, Serialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct CapabilityGateHistory {
    #[serde(default)]
    pub(crate) passed: u64,
    #[serde(default)]
    pub(crate) failed: u64,
    #[serde(default)]
    pub(crate) last_gate_version: Option<String>,
}

#[derive(Clone, Debug, Default, Deserialize, PartialEq, Serialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct CandidateObservations {
    #[serde(default)]
    pub(crate) input_cost_per_million: Option<f64>,
    #[serde(default)]
    pub(crate) output_cost_per_million: Option<f64>,
    #[serde(default)]
    pub(crate) latency_p50_ms: Option<u64>,
    #[serde(default)]
    pub(crate) availability_ratio: Option<f64>,
    #[serde(default)]
    pub(crate) gate_history: BTreeMap<ModelCapability, CapabilityGateHistory>,
}

#[derive(Clone, Debug, Deserialize, Eq, PartialEq, Serialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct ConcreteModelIdentity {
    pub(crate) model_id: String,
    #[serde(default)]
    pub(crate) revision: Option<String>,
}

/// Operator-declared draw tier for keyed model pools. It only shapes how often
/// a pack that opts into a pool draws the model; it never widens eligibility.
#[derive(
    Clone, Copy, Debug, Default, Deserialize, Eq, Hash, Ord, PartialEq, PartialOrd, Serialize,
)]
#[serde(rename_all = "snake_case")]
pub(crate) enum ModelRarity {
    #[default]
    Common,
    Uncommon,
    Rare,
    Legendary,
}

impl ModelRarity {}

#[derive(Clone, Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct DeclaredModelCandidate {
    pub(crate) requested_model_id: String,
    pub(crate) provider: String,
    #[serde(default)]
    pub(crate) concrete_model: Option<ConcreteModelIdentity>,
    #[serde(default)]
    pub(crate) mutable_alias: bool,
    #[serde(default)]
    pub(crate) family: Option<String>,
    #[serde(default)]
    pub(crate) size_class: Option<String>,
    #[serde(default)]
    pub(crate) input_modalities: BTreeSet<ModelModality>,
    #[serde(default)]
    pub(crate) output_modalities: BTreeSet<ModelModality>,
    #[serde(default)]
    pub(crate) context_limit: Option<u32>,
    #[serde(default)]
    pub(crate) output_limit: Option<u32>,
    #[serde(default)]
    pub(crate) supported_parameters: SupportedParameters,
    #[serde(default)]
    pub(crate) data_policy: DataPolicyEligibility,
    #[serde(default)]
    pub(crate) prompt_adapter: PromptAdapterRef,
    #[serde(default)]
    pub(crate) sampling: SamplingDefaults,
    #[serde(default)]
    pub(crate) capabilities: BTreeSet<ModelCapability>,
    #[serde(default)]
    pub(crate) observations: CandidateObservations,
    /// Accepted so operator registries that still declare a draw tier load;
    /// nothing reads it since the keyed voice pools were removed.
    #[serde(default)]
    #[allow(dead_code)]
    pub(crate) rarity: ModelRarity,
}

#[derive(Clone, Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct DiscoveredModelCandidate {
    pub(crate) requested_model_id: String,
    pub(crate) provider: String,
    #[serde(default)]
    pub(crate) concrete_model: Option<ConcreteModelIdentity>,
    #[serde(default)]
    pub(crate) family: Option<String>,
    #[serde(default)]
    pub(crate) size_class: Option<String>,
    #[serde(default)]
    pub(crate) input_modalities: BTreeSet<ModelModality>,
    #[serde(default)]
    pub(crate) output_modalities: BTreeSet<ModelModality>,
    #[serde(default)]
    pub(crate) context_limit: Option<u32>,
    #[serde(default)]
    pub(crate) output_limit: Option<u32>,
    #[serde(default)]
    pub(crate) supported_parameters: SupportedParameters,
    #[serde(default)]
    pub(crate) reported_capabilities: BTreeSet<ModelCapability>,
    #[serde(default)]
    pub(crate) observations: CandidateObservations,
}

#[derive(Clone, Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct CapabilityRegistryDocument {
    pub(crate) schema_version: u32,
    pub(crate) snapshot_version: String,
    #[serde(default)]
    pub(crate) declared: Vec<DeclaredModelCandidate>,
    #[serde(default)]
    pub(crate) discovered: Vec<DiscoveredModelCandidate>,
}
