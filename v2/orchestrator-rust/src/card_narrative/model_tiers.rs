use crate::ai_gateway::{AiConfig, ModelCapability};

pub(super) const AION_MINI: &str = "aion-labs/aion-3.5-mini";

/// Use world content, else the explicit or configured voice model when its
/// provider has no schema-constrained output.
pub(super) fn tier_config(config: &AiConfig, model: Option<&str>) -> (AiConfig, ModelCapability) {
    let mut tier = config.clone();
    let mut capability = ModelCapability::WorldContent;
    if let Some(model) = model {
        tier.capability_models.insert(capability, model.into());
    }
    let voice_model = model.or(config
        .capability_models
        .get(&ModelCapability::Voice)
        .map(String::as_str));
    let mut selection = tier.pin_model(capability);
    if let (Err(_), Some(model)) = (&selection, voice_model) {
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
        .map(|pinned| {
            if pinned.requested_model_id() == AION_MINI {
                "low"
            } else {
                "none"
            }
            .into()
        });
    (tier, capability)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::routes::card_game::narrative::tests::tiered_config;

    #[test]
    fn default_tier_suppresses_reasoning_when_default_model_reasons() {
        let mut reasoning = tiered_config(
            "127.0.0.1:9".parse().unwrap(),
            &[("openai/gpt-6-luna", true)],
        );
        reasoning
            .capability_models
            .insert(ModelCapability::WorldContent, "openai/gpt-6-luna".into());
        let (tier, capability) = tier_config(&reasoning, None);
        assert_eq!(capability, ModelCapability::WorldContent);
        assert_eq!(tier.reasoning_effort.as_deref(), Some("none"));

        let plain = tiered_config(
            "127.0.0.1:9".parse().unwrap(),
            &[("google/gemma-4-26b-a4b-it", false)],
        );
        let (tier, _) = tier_config(&plain, None);
        assert_eq!(tier.reasoning_effort, None);
    }
}
