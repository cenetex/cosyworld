use super::{
    atomic_write, directory, elysium_model_mismatch, read_portrait, resident, tune_elysium_voice,
    Resident,
};
use crate::{
    ai_gateway::{request_voice_completion, ChatCompletionRequest, ModelCapability},
    content_policy::human_message_is_cozy_safe,
    AppState,
};
use base64::Engine;
use image::{imageops::FilterType, ImageFormat};
use std::{
    collections::HashMap,
    path::Path,
    sync::Mutex,
    time::{Duration, Instant},
};

const FILE: &str = "appearance.txt";
const LIMIT: usize = 400;
const RETRY_COOLDOWN: Duration = Duration::from_secs(300);

#[derive(Clone, Copy)]
enum LookState {
    InFlight,
    RetryAfter(Instant),
}

struct LookGuard {
    id: String,
    succeeded: bool,
}

impl LookGuard {
    fn mark_succeeded(&mut self) {
        self.succeeded = true;
    }
}

impl Drop for LookGuard {
    fn drop(&mut self) {
        finish_at(&self.id, self.succeeded, Instant::now());
    }
}

pub(super) fn clean(words: &str) -> Option<String> {
    let plain: String = words
        .chars()
        .map(|c| {
            if c.is_control() || matches!(c, '*' | '_' | '#' | '`' | '>' | '|' | '•') {
                ' '
            } else {
                c
            }
        })
        .collect();
    let look = plain
        .split_whitespace()
        .filter(|word| *word != "-")
        .collect::<Vec<_>>()
        .join(" ");
    let look = clamp(&look);
    (!look.is_empty() && human_message_is_cozy_safe(&look)).then_some(look)
}

fn clamp(look: &str) -> String {
    if look.chars().count() <= LIMIT {
        return look.to_owned();
    }
    let head: String = look.chars().take(LIMIT).collect();
    if let Some(end) = head
        .rfind(['.', '!', '?'])
        .filter(|end| *end >= head.len() / 2)
    {
        return head[..=end].to_owned();
    }
    let words = match head.rfind(' ') {
        Some(space) => &head[..space],
        None => &head,
    };
    words.trim_end_matches([',', ';', ':', ' ']).to_owned()
}

pub(super) fn save(dir: &Path, look: &str) -> std::io::Result<()> {
    atomic_write(dir, &dir.join(FILE), look.as_bytes())
}

fn read(dir: &Path) -> Option<String> {
    clean(&std::fs::read_to_string(dir.join(FILE)).ok()?)
}

pub(crate) async fn elysium_look(state: &AppState, id: &str) -> Option<String> {
    let resident = resident(id)?;
    let dir = directory(&state.generated_asset_dir, resident);
    let (look, portrait) = tokio::task::spawn_blocking(move || {
        let look = read(&dir);
        let portrait = look.is_none().then(|| read_portrait(&dir)).flatten();
        (look, portrait)
    })
    .await
    .ok()?;
    if let Some(png) = portrait.filter(|_| begin_at(id, Instant::now())) {
        let state = state.clone();
        let resident_id = id.to_owned();
        tokio::spawn(async move {
            let mut guard = LookGuard {
                id: resident_id,
                succeeded: false,
            };
            match describe(&state, resident, &png).await {
                Some(look) => {
                    let dir = directory(&state.generated_asset_dir, resident);
                    match tokio::task::spawn_blocking(move || save(&dir, &look)).await {
                        Ok(Ok(())) => guard.mark_succeeded(),
                        Ok(Err(error)) => tracing::warn!(
                            resident = resident.id,
                            error = %error,
                            "elysium appearance save failed"
                        ),
                        Err(error) => tracing::warn!(
                            resident = resident.id,
                            error = %error,
                            "elysium appearance save task failed"
                        ),
                    }
                }
                None => tracing::warn!(
                    resident = resident.id,
                    "elysium appearance description unavailable"
                ),
            }
        });
    }
    look
}

fn look_states() -> &'static Mutex<HashMap<String, LookState>> {
    static STATES: std::sync::OnceLock<Mutex<HashMap<String, LookState>>> =
        std::sync::OnceLock::new();
    STATES.get_or_init(|| Mutex::new(HashMap::new()))
}

fn begin_at(id: &str, now: Instant) -> bool {
    let mut states = look_states()
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner());
    match states.get(id) {
        Some(LookState::InFlight) => false,
        Some(LookState::RetryAfter(until)) if *until > now => false,
        _ => {
            states.insert(id.to_owned(), LookState::InFlight);
            true
        }
    }
}

fn finish_at(id: &str, succeeded: bool, now: Instant) {
    let mut states = look_states()
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner());
    if succeeded {
        states.remove(id);
    } else {
        states.insert(id.to_owned(), LookState::RetryAfter(now + RETRY_COOLDOWN));
    }
}

async fn describe(state: &AppState, resident: &'static Resident, png: &[u8]) -> Option<String> {
    let mut config = state.ai_config.as_ref().clone()?;
    config
        .capability_models
        .insert(ModelCapability::WorldContent, resident.model.into());
    config.reasoning_effort = None;
    tune_elysium_voice(&mut config, Some(resident.model));
    let selection = config.pin_model(ModelCapability::WorldContent).ok()?;
    if !selection.candidate().accepts_image_input() {
        return None;
    }
    let small = image::load_from_memory_with_format(png, ImageFormat::Png)
        .ok()?
        .resize(512, 768, FilterType::Triangle);
    let mut bytes = Vec::new();
    small
        .write_to(&mut std::io::Cursor::new(&mut bytes), ImageFormat::Png)
        .ok()?;
    let url = format!(
        "data:image/png;base64,{}",
        base64::engine::general_purpose::STANDARD.encode(bytes)
    );
    let user = format!(
        "Your Void is {}. This is your portrait as you now appear. Describe how you look in it: only visible physical features and clothing, in no more than {LIMIT} characters.",
        resident.setting
    );
    let request = ChatCompletionRequest {
        feature: "elysium_identity",
        prompt_version: "elysium-appearance/1",
        capability: ModelCapability::WorldContent,
        system: "You are a resident in the fantastical Elysium game. Answer in character. Use only this public setting.",
        user: &user,
        temperature: 0.4,
        max_tokens: 1024,
        timeout: Duration::from_secs(30),
        max_attempts: 1,
        referer: "https://lonelyforest.com",
        response_format: None,
        room_id: None,
    };
    let output = request_voice_completion(&config, request, "", &[url])
        .await
        .ok()?;
    if elysium_model_mismatch(Some(resident.model), &output.resolved_model_id) {
        return None;
    }
    clean(&output.text)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn a_saved_appearance_is_read_back_and_bad_words_are_not() {
        let mut state = crate::test_support::test_app_state(None);
        let root = std::env::temp_dir().join(format!("void-look-{}", crate::random_hex(8)));
        state.generated_asset_dir = std::sync::Arc::new(root.clone());
        assert_eq!(elysium_look(&state, "elysium-claude").await, None);
        let dir = root.join("elysium-models/elysium-claude");
        std::fs::create_dir_all(&dir).unwrap();
        save(&dir, "Dark braided hair, a teal and gold coat.").unwrap();
        assert_eq!(
            elysium_look(&state, "elysium-claude").await.as_deref(),
            Some("Dark braided hair, a teal and gold coat.")
        );
        assert_eq!(clean(&"x".repeat(LIMIT + 1)), Some("x".repeat(LIMIT)));
        assert_eq!(clean("  two\n words "), Some("two words".into()));
        assert_eq!(clean(" \n**\u{7}** "), None);
        assert_eq!(clean("See https://example.com"), None);
        let _ = std::fs::remove_dir_all(root);
    }

    #[test]
    fn a_long_markdown_reply_is_trimmed_at_a_sentence_and_kept() {
        let reply = "**Appearance:**\n\n- A tall, slender figure of woven thistle-down and pale silver wire, my face a smooth oval with no features but a faint glow where eyes would be.\n- I wear a long cloak of layered grey feathers that ripple like wind over a field, fastened at the throat with a brass vane shaped like an arrow.\n- My hands are long and jointed like reeds, tipped with tiny seed-pod lanterns.\n- Around my ankles drift loose threads of light, and my bare feet never quite touch the ground beneath me.";
        assert!(reply.chars().count() > LIMIT);
        let look = clean(reply).unwrap();
        assert!(look.chars().count() <= LIMIT);
        assert!(look.starts_with("Appearance: A tall, slender figure"));
        assert!(look.ends_with("seed-pod lanterns."));
        assert!(!look.contains(['*', '\n']));
        let words = "word ".repeat(120);
        let cut = clean(&words).unwrap();
        assert!(cut.chars().count() <= LIMIT && cut.ends_with("word"));
    }

    #[test]
    fn failed_appearance_retries_after_cooldown_and_clears_on_success() {
        let id = format!("test-look-{}", crate::random_hex(6));
        let now = Instant::now();
        assert!(begin_at(&id, now));
        assert!(!begin_at(&id, now));
        finish_at(&id, false, now);
        assert!(!begin_at(&id, now + Duration::from_secs(60)));
        assert!(begin_at(&id, now + RETRY_COOLDOWN));
        finish_at(&id, true, now + RETRY_COOLDOWN);
        assert!(begin_at(&id, now + RETRY_COOLDOWN));
        finish_at(&id, true, now + RETRY_COOLDOWN);
    }

    #[test]
    fn failed_portraits_back_off_to_about_once_a_day() {
        use super::super::{drawing_lease, portrait_backoff, PORTRAIT_RETRY};
        use std::fs;
        assert_eq!(portrait_backoff(1), PORTRAIT_RETRY);
        assert_eq!(portrait_backoff(2), PORTRAIT_RETRY * 2);
        assert_eq!(portrait_backoff(9), portrait_backoff(40));
        assert!(portrait_backoff(40) < Duration::from_secs(24 * 3600));
        let dir = std::env::temp_dir().join(format!("elysium-lease-{}", crate::random_hex(8)));
        drop(drawing_lease(&dir).unwrap().unwrap());
        assert!(drawing_lease(&dir).unwrap().is_none());
        assert_eq!(fs::read_to_string(dir.join(".portrait.lock")).unwrap(), "1");
        fs::write(dir.join(".portrait.lock"), "7").unwrap();
        assert!(drawing_lease(&dir).unwrap().is_none());
        fs::remove_dir_all(dir).unwrap();
    }
}
