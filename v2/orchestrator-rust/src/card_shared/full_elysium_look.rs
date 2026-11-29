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
use std::{collections::HashSet, path::Path, sync::Mutex, time::Duration};

const FILE: &str = "appearance.txt";
const LIMIT: usize = 400;

pub(super) fn clean(words: &str) -> Option<String> {
    let look = words.split_whitespace().collect::<Vec<_>>().join(" ");
    (!look.is_empty()
        && look.chars().count() <= LIMIT
        && !words.chars().any(|c| c.is_control() && !c.is_whitespace())
        && human_message_is_cozy_safe(&look))
    .then_some(look)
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
    if let Some(png) = portrait.filter(|_| begin(id)) {
        let state = state.clone();
        tokio::spawn(async move {
            if let Some(look) = describe(&state, resident, &png).await {
                let dir = directory(&state.generated_asset_dir, resident);
                let _ = tokio::task::spawn_blocking(move || save(&dir, &look)).await;
            }
        });
    }
    look
}

fn begin(id: &str) -> bool {
    static STARTED: Mutex<Option<HashSet<String>>> = Mutex::new(None);
    STARTED.lock().is_ok_and(|mut started| {
        started
            .get_or_insert_with(HashSet::new)
            .insert(id.to_owned())
    })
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
        assert_eq!(clean(&"x".repeat(LIMIT + 1)), None);
        assert_eq!(clean("  two\n words "), Some("two words".into()));
        let _ = std::fs::remove_dir_all(root);
    }
}
