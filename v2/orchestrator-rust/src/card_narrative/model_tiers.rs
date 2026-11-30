use crate::ai_gateway::{AiConfig, ModelCapability};

pub(super) const AION_MINI: &str = "aion-labs/aion-3.5-mini";

/// Use world content for the table default and accept explicit voice models
/// whose providers have no schema-constrained output.
pub(super) fn tier_config(config: &AiConfig, model: Option<&str>) -> (AiConfig, ModelCapability) {
    let mut tier = config.clone();
    let mut capability = ModelCapability::WorldContent;
    let Some(model) = model else {
        return (tier, capability);
    };
    tier.capability_models
        .insert(capability.clone(), model.into());
    let mut selection = tier.pin_model(capability.clone());
    if selection.is_err() {
        let mut voice = config.clone();
        voice
            .capability_models
            .insert(ModelCapability::Voice, model.into());
        if let Ok(pinned) = voice.pin_model(ModelCapability::Voice) {
            tier = voice;
            capability = ModelCapability::Voice;
            selection = Ok(pinned);
        }
    }
    tier.reasoning_effort = selection
        .ok()
        .filter(|pinned| pinned.candidate().supported_parameters().reasoning)
        .map(|_| if model == AION_MINI { "low" } else { "none" }.into());
    (tier, capability)
}
