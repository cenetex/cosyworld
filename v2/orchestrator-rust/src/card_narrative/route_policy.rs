use super::{elysium, fallback, tier_config, Context, Part, VoiceSettings, AION_MINI};
use crate::ai_gateway::AiConfig;
use crate::card_shared::{elysium_model_mismatch, tune_elysium_voice};
use std::collections::BTreeMap;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(super) enum Binding {
    Bound(&'static str),
    Reflection,
    Character,
    Default,
}

impl Binding {
    pub(super) fn label(self) -> &'static str {
        match self {
            Self::Bound(_) => "bound",
            Self::Reflection => "reflection",
            Self::Character => "character",
            Self::Default => "default",
        }
    }

    pub(super) fn bound_model(self) -> Option<&'static str> {
        match self {
            Self::Bound(model) => Some(model),
            _ => None,
        }
    }
}

pub(super) struct RoutePlan {
    pub(super) binding: Binding,
    pub(super) links: Vec<fallback::Link>,
}

impl RoutePlan {
    pub(super) fn resolve(
        config: &AiConfig,
        context: &Context,
        character_models: &BTreeMap<String, String>,
        settings: &VoiceSettings,
        id: &str,
        part: Part,
    ) -> Option<Self> {
        let (binding, own_model) = select_model(context, character_models, settings, id, part);
        let bound = binding.bound_model();
        let (mut own, capability) = tier_config(config, own_model);
        tune_elysium_voice(&mut own, bound);
        let fallbacks = if bound.is_some() {
            &[]
        } else {
            settings.fallbacks()
        };
        let links = fallback::chain(config, (own, capability), fallbacks);
        if links.is_none() {
            tracing::debug!(
                speaker = id,
                binding = binding.label(),
                fallbacks = fallbacks.len(),
                "voice route plan unroutable"
            );
        }
        links.map(|links| Self { binding, links })
    }

    pub(super) fn allows_bound_retry(&self, part: Part) -> bool {
        self.binding.bound_model().is_some() && part == Part::Line
    }

    pub(super) fn model_mismatch(&self, resolved: &str) -> bool {
        elysium_model_mismatch(self.binding.bound_model(), resolved)
    }

    pub(super) fn temperature(part: Part, attempt: u8) -> f64 {
        if part == Part::Dream {
            1.2
        } else {
            (1.0 - 0.1 * f64::from(attempt)).max(0.7)
        }
    }

    pub(super) fn max_tokens(&self, link: &fallback::Link, part: Part, attempt: u8) -> u32 {
        match part {
            _ if self.binding.bound_model().is_some() && attempt == 0 => 1024,
            _ if self.binding.bound_model().is_some() => 2048,
            _ if link.model == AION_MINI => 768,
            Part::Persona => 256,
            _ => 192,
        }
    }
}

fn select_model<'a>(
    context: &Context,
    character_models: &'a BTreeMap<String, String>,
    settings: &'a VoiceSettings,
    id: &str,
    part: Part,
) -> (Binding, Option<&'a str>) {
    if let Some(model) = elysium::bound_model(context, id) {
        return (Binding::Bound(model), Some(model));
    }
    if part == Part::Persona {
        if let Some(model) = settings.reflection_model.as_deref() {
            return (Binding::Reflection, Some(model));
        }
    }
    if let Some(model) = character_models.get(id).map(String::as_str) {
        return (Binding::Character, Some(model));
    }
    (Binding::Default, None)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::routes::card_game::narrative::tests::{context, tiered_config};

    #[test]
    fn route_plan_classifies_default_character_and_reflection_bindings() {
        let config = tiered_config(
            "127.0.0.1:9".parse().unwrap(),
            &[
                ("openai/gpt-6-luna", false),
                ("anthropic/claude-haiku-5.5", false),
                ("google/gemma-4-26b-a4b-it", false),
            ],
        );
        let c = context();
        let mut settings = VoiceSettings::hosted();
        settings.reflection_model = Some("anthropic/claude-haiku-5.5".into());
        settings.fallback_models = vec!["google/gemma-4-26b-a4b-it".into()];
        let mut cast = BTreeMap::new();
        cast.insert("vale".into(), "google/gemma-4-26b-a4b-it".into());

        let default_plan =
            RoutePlan::resolve(&config, &c, &BTreeMap::new(), &settings, "vale", Part::Line)
                .unwrap();
        assert_eq!(default_plan.binding, Binding::Default);
        assert_eq!(default_plan.links.len(), 2);
        assert_eq!(
            default_plan.max_tokens(&default_plan.links[0], Part::Line, 0),
            192
        );

        let char_plan =
            RoutePlan::resolve(&config, &c, &cast, &settings, "vale", Part::Line).unwrap();
        assert_eq!(char_plan.binding, Binding::Character);
        assert_eq!(char_plan.links[0].model, "google/gemma-4-26b-a4b-it");

        let persona_plan =
            RoutePlan::resolve(&config, &c, &cast, &settings, "vale", Part::Persona).unwrap();
        assert_eq!(persona_plan.binding, Binding::Reflection);
        assert_eq!(persona_plan.links[0].model, "anthropic/claude-haiku-5.5");
        assert_eq!(
            persona_plan.max_tokens(&persona_plan.links[0], Part::Persona, 0),
            256
        );
    }

    #[test]
    fn a_default_speaker_on_a_voice_only_table_model_speaks_through_the_voice_model() {
        use crate::ai_gateway::{CapabilityRegistrySnapshot, ModelCapability};
        use serde_json::json;
        use std::sync::Arc;
        let free = "openrouter/free";
        let mut config = tiered_config("127.0.0.1:9".parse().unwrap(), &[]);
        let declared = |id: &str, capability: &str, structured: bool| {
            json!({
                "requested_model_id":id,"provider":"openrouter","concrete_model":{"model_id":id},
                "input_modalities":["text"],"output_modalities":["text"],
                "supported_parameters":{"structured_output":structured,"json_mode":structured},
                "capabilities":[capability],"prompt_adapter":{"id":"openai-chat","version":"1"}
            })
        };
        let registry = json!({"schema_version":1,"snapshot_version":"voice-only-table",
            "declared":[declared("test-entity-model","world_content",true),declared(free,"voice",false)],
            "discovered":[]});
        config.registry = Some(Arc::new(
            CapabilityRegistrySnapshot::from_json(&registry.to_string()).unwrap(),
        ));
        config
            .capability_models
            .insert(ModelCapability::WorldContent, free.into());
        config
            .capability_models
            .insert(ModelCapability::Voice, free.into());
        let c = context();
        let settings = VoiceSettings::hosted();
        let none = BTreeMap::new();
        let resolve = |config: &AiConfig| {
            RoutePlan::resolve(config, &c, &none, &settings, "greek-creon", Part::Line)
        };
        let plan = resolve(&config).unwrap();
        assert_eq!(plan.binding, Binding::Default);
        assert_eq!(plan.links.len(), 1);
        assert_eq!(plan.links[0].model, free);
        assert_eq!(plan.links[0].capability, ModelCapability::Voice);

        config.capability_models.remove(&ModelCapability::Voice);
        assert!(resolve(&config).is_none());
    }

    #[test]
    fn bound_void_routes_disable_fallbacks_and_raise_token_budgets() {
        let config = tiered_config(
            "127.0.0.1:9".parse().unwrap(),
            &[
                ("openai/gpt-6-luna", false),
                ("anthropic/claude-haiku-5.5", false),
                ("google/gemma-4-26b-a4b-it", false),
            ],
        );
        let mut c = context();
        c.location = "elysium-void-002".into();
        let mut settings = VoiceSettings::hosted();
        settings.fallback_models = vec!["google/gemma-4-26b-a4b-it".into()];
        let plan = RoutePlan::resolve(
            &config,
            &c,
            &BTreeMap::new(),
            &settings,
            "elysium-claude",
            Part::Line,
        )
        .unwrap();
        assert_eq!(plan.binding.label(), "bound");
        assert_eq!(plan.links.len(), 1);
        assert!(plan.allows_bound_retry(Part::Line));
        assert!(!plan.allows_bound_retry(Part::Thought));
        assert_eq!(plan.max_tokens(&plan.links[0], Part::Line, 0), 1024);
        assert_eq!(plan.max_tokens(&plan.links[0], Part::Line, 1), 2048);
        assert!(plan.model_mismatch("openai/gpt-6-luna"));
        assert!(!plan.model_mismatch("anthropic/claude-haiku-5.5"));
    }
}
