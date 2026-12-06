use super::{
    conversation, kind, memory_summaries, named_spans, senses, AiConfig, Context, Entity, Part,
    VoiceSettings,
};
use std::collections::BTreeMap;
use tokio::time::{timeout, Instant};

pub(super) async fn prepare(
    config: &AiConfig,
    models: &BTreeMap<String, String>,
    settings: &VoiceSettings,
    deadline: Instant,
    context: &Context,
    entity: &Entity,
    part: Part,
) -> Option<Entity> {
    let deeds = entity.place_evidence.as_ref()?;
    if deeds.is_empty()
        || !kind(&entity.id, "avatar")
        || !conversation::applies(context, entity, part)
    {
        return None;
    }
    let hidden = |id: &String| context.covered.contains(id) || context.concealed.contains(id);
    if hidden(&context.location) || hidden(&entity.id) {
        return None;
    }
    let witnessed: Vec<_> = deeds
        .iter()
        .filter(|deed| {
            named_spans(deed)
                .iter()
                .all(|(_, id)| !hidden(id) && !senses::hidden(context, entity, id))
        })
        .cloned()
        .collect();
    if witnessed.is_empty() {
        return None;
    }
    let budget =
        (deadline.saturating_duration_since(Instant::now()) / 3).min(settings.call_timeout);
    let model = settings
        .reflection_model
        .as_deref()
        .or_else(|| models.get(&entity.id).map(String::as_str));
    let text = timeout(
        budget,
        memory_summaries::for_dialogue(
            config,
            model,
            budget,
            &entity.id,
            &context.location,
            &witnessed,
        ),
    )
    .await
    .ok()??;
    let mut speaker = entity.clone();
    speaker.place_memory = Some(text);
    Some(speaker)
}

pub(super) fn observations(context: &Context, entity: &Entity) -> Vec<String> {
    let Some(outcome) = context
        .outcome
        .as_ref()
        .filter(|_| entity.place_evidence.is_some())
    else {
        return Vec::new();
    };
    let here = |id: &str| {
        outcome
            .avatars
            .iter()
            .find(|a| a.id == id && a.location == context.location)
    };
    let visible = |id: &String| {
        !context.covered.contains(id)
            && !context.concealed.contains(id)
            && !senses::hidden(context, entity, id)
    };
    if here(&entity.id).is_none() || !visible(&context.location) {
        return Vec::new();
    }
    let mut lines = Vec::new();
    if let Some(other) = super::listener(context, &entity.id)
        .as_deref()
        .and_then(here)
    {
        if visible(&other.id) && other.holding.is_empty() && other.held_item.is_none() {
            lines.push(format!("{} has empty hands.", super::name(&other.id)));
        }
    }
    let memory = entity.place_memory.as_deref().unwrap_or_default();
    let on_ground: Vec<_> = outcome
        .items
        .iter()
        .filter(|item| {
            item.holder == context.location
                && item.location == context.location
                && visible(&item.id)
        })
        .filter(|item| {
            super::mentions(memory, &super::name(&item.id))
                || entity
                    .desire
                    .as_ref()
                    .is_some_and(|want| want.items.contains(&item.id))
        })
        .take(3)
        .map(|item| super::person::the(&super::name(&item.id)))
        .collect();
    if !on_ground.is_empty() {
        let verb = if on_ground.len() == 1 { "is" } else { "are" };
        lines.push(super::sentence(format!(
            "{} {verb} on the ground here.",
            super::person::list(&on_ground)
        )));
    }
    lines
}
