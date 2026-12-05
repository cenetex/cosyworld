use super::{base_profiles, bounded, fallback, kind};
use std::{
    collections::{BTreeMap, BTreeSet},
    sync::OnceLock,
    time::Duration,
};

pub(super) fn parse_character_models(text: &str) -> Result<BTreeMap<String, String>, String> {
    let models: BTreeMap<String, String> = serde_json::from_str(text).map_err(|e| e.to_string())?;
    let avatars: BTreeSet<_> = base_profiles()
        .as_object()
        .expect("profiles")
        .iter()
        .filter(|(_, p)| p["kind"] == "avatar" && p.get("pack").is_none())
        .map(|(id, _)| id.clone())
        .collect();
    if !avatars.is_subset(&models.keys().cloned().collect::<BTreeSet<_>>())
        || models.keys().any(|id| !kind(id, "avatar"))
        || models
            .values()
            .any(|id| !bounded(id, 160) || id.trim() != id)
    {
        return Err("character models must cover hub avatars; optional mounted avatars need exact model IDs".into());
    }
    Ok(models)
}

/// What one call asks an entity to say or keep privately.
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord)]
pub(super) enum Part {
    Line,
    Thought,
    Persona,
    Dream,
}

impl Part {
    /// Character and sentence limits applied after the model answers.
    pub(super) fn limits(self) -> (usize, usize) {
        match self {
            Part::Line => (400, 3),
            Part::Thought => (400, 2),
            Part::Dream => (400, 3),
            Part::Persona => (600, 4),
        }
    }
}

/// How the card voices reach their models. `hosted` keeps the deployed
/// deadlines and runs calls side by side; `local` gives on-device models room
/// and runs one call at a time. Both leave a failed voice silent.
#[derive(Clone, Debug, PartialEq)]
pub(super) struct VoiceSettings {
    pub(super) call_timeout: Duration,
    pub(super) scene_timeout: Duration,
    pub(super) parallel: usize,
    pub(super) line_limit: usize,
    pub(super) reflection_model: Option<String>,
    pub(super) escalation_model: Option<String>,
    pub(super) fallback_models: Vec<String>,
}

impl VoiceSettings {
    pub(super) fn hosted() -> Self {
        Self {
            call_timeout: Duration::from_secs(12),
            scene_timeout: Duration::from_secs(22),
            parallel: 8,
            line_limit: 400,
            reflection_model: None,
            escalation_model: None,
            fallback_models: Vec::new(),
        }
    }

    pub(super) fn local() -> Self {
        Self {
            call_timeout: Duration::from_secs(90),
            scene_timeout: Duration::from_secs(240),
            parallel: 1,
            line_limit: 400,
            reflection_model: None,
            escalation_model: None,
            fallback_models: Vec::new(),
        }
    }

    pub(super) fn from_lookup(get: impl Fn(&str) -> Option<String>) -> Result<Self, String> {
        let mut settings = match get("COSYWORLD_CARD_TEXT_PROFILE").as_deref().map(str::trim) {
            None | Some("") | Some("hosted") => Self::hosted(),
            Some("local") => Self::local(),
            Some(other) => {
                return Err(format!(
                    "COSYWORLD_CARD_TEXT_PROFILE must be hosted or local, not {other}"
                ))
            }
        };
        let number = |name: &str, max: u64| -> Result<Option<u64>, String> {
            get(name)
                .filter(|value| !value.trim().is_empty())
                .map(|value| {
                    value
                        .trim()
                        .parse::<u64>()
                        .ok()
                        .filter(|n| (1..=max).contains(n))
                        .ok_or_else(|| format!("{name} must be a whole number from 1 to {max}"))
                })
                .transpose()
        };
        if let Some(secs) = number("COSYWORLD_CARD_TEXT_CALL_TIMEOUT_SECS", 600)? {
            settings.call_timeout = Duration::from_secs(secs);
        }
        if let Some(secs) = number("COSYWORLD_CARD_TEXT_SCENE_TIMEOUT_SECS", 1800)? {
            settings.scene_timeout = Duration::from_secs(secs);
        }
        if let Some(parallel) = number("COSYWORLD_CARD_TEXT_PARALLEL", 16)? {
            settings.parallel = parallel as usize;
        }
        // A tier is an exact model ID, bounded like the character map's.
        let model = |name: &str| -> Result<Option<String>, String> {
            get(name)
                .filter(|value| !value.trim().is_empty())
                .map(|value| {
                    (bounded(&value, 160) && value.trim() == value)
                        .then_some(value)
                        .ok_or_else(|| {
                            format!("{name} must be an exact model ID of at most 160 characters")
                        })
                })
                .transpose()
        };
        settings.reflection_model = model("COSYWORLD_CARD_REFLECTION_MODEL")?;
        settings.escalation_model = model("COSYWORLD_CARD_ESCALATION_MODEL")?;
        let list = get("COSYWORLD_CARD_FALLBACK_MODELS");
        settings.fallback_models = fallback::models(list, settings.escalation_model.is_some())?;
        if settings.call_timeout > settings.scene_timeout {
            return Err(
                "COSYWORLD_CARD_TEXT_CALL_TIMEOUT_SECS must not exceed the scene timeout".into(),
            );
        }
        Ok(settings)
    }

    /// The fallback chain; the escalation model is a one-model chain.
    pub(super) fn fallbacks(&self) -> &[String] {
        match &self.escalation_model {
            Some(model) if self.fallback_models.is_empty() => std::slice::from_ref(model),
            _ => &self.fallback_models,
        }
    }

    /// The browser's budget for one scene.
    pub(super) fn client_budget(&self) -> Duration {
        (self.scene_timeout + Duration::from_secs(8)).max(Duration::from_secs(30))
    }
}

pub(super) fn voice_settings() -> &'static Result<VoiceSettings, String> {
    static SETTINGS: OnceLock<Result<VoiceSettings, String>> = OnceLock::new();
    SETTINGS.get_or_init(|| VoiceSettings::from_lookup(|name| std::env::var(name).ok()))
}

/// The browser's scene budget in milliseconds, served in the card table page.
pub(crate) fn client_budget_ms() -> u128 {
    voice_settings()
        .as_ref()
        .unwrap_or(&VoiceSettings::hosted())
        .client_budget()
        .as_millis()
}
