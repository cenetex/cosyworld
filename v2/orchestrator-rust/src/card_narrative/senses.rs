use super::{
    grounding::acting_avatar, kind, named_spans, perception, Context, Entity, Prompt, Section,
};

const SENSES: [&str; 1] = ["blind"];

pub(super) fn valid(entity: &Entity) -> bool {
    let voice = entity.expression.as_deref();
    (voice.is_none() || (matches!(voice, Some("emoji" | "movement")) && kind(&entity.id, "avatar")))
        && (entity.senses.is_empty()
            || (kind(&entity.id, "avatar")
                && entity.senses.len() <= SENSES.len()
                && entity
                    .senses
                    .iter()
                    .all(|sense| SENSES.contains(&sense.as_str()))))
}

pub(super) fn seed_valid(entity: &Entity) -> bool {
    entity.seed.as_ref().is_none_or(|seed| {
        kind(&entity.id, "avatar")
            && !seed.trim().is_empty()
            && !seed.contains('\n')
            && seed.chars().count() <= 120
    })
}

pub(super) fn unseen_text(context: &Context, entity: &Entity, text: &str) -> String {
    let facts = text
        .split("\n\n")
        .map(|fact| (Section::Now, fact.to_string()))
        .collect();
    unseen(context, entity, facts)
        .into_iter()
        .map(|(_, fact)| fact)
        .collect::<Vec<_>>()
        .join("\n\n")
}

fn sightless(entity: &Entity) -> bool {
    entity.senses.iter().any(|sense| sense == "blind")
}

fn in_hand<'a>(context: &'a Context, id: &str) -> Option<&'a str> {
    context
        .outcome
        .as_ref()?
        .avatars
        .iter()
        .find(|avatar| avatar.id == id)?
        .held_item
        .as_deref()
}

fn talk_partner<'a>(context: &'a Context, id: &str) -> Option<&'a str> {
    let outcome = context.outcome.as_ref()?;
    let partner = if outcome.card.kind == "talk" {
        outcome.card.target.as_deref()
    } else {
        outcome.talk_from.as_deref()
    }
    .filter(|id| kind(id, "avatar"))?;
    let actor = acting_avatar(context);
    if id == actor {
        Some(partner)
    } else if id == partner && kind(actor, "avatar") {
        Some(actor)
    } else {
        None
    }
}

pub(super) fn unseen(
    context: &Context,
    entity: &Entity,
    lines: Vec<(Section, String)>,
) -> Vec<(Section, String)> {
    if !sightless(entity) {
        return lines;
    }
    let anchor = perception::anchor(&context.location);
    let held = in_hand(context, &entity.id);
    lines
        .into_iter()
        .filter(|(section, line)| {
            !matches!(section, Section::Directions)
                && anchor.as_deref().is_none_or(|sight| !line.contains(sight))
                && (!matches!(section, Section::Now)
                    || named_spans(line)
                        .iter()
                        .all(|(_, id)| !kind(id, "item") || held == Some(id.as_str())))
        })
        .collect()
}

fn known(context: &Context, entity: &Entity, id: &str) -> bool {
    id == entity.id
        || in_hand(context, &entity.id) == Some(id)
        || talk_partner(context, &entity.id) == Some(id)
}

pub(super) fn hidden(context: &Context, entity: &Entity, id: &str) -> bool {
    sightless(entity) && !known(context, entity, id)
}

pub(super) fn blur_text(context: &Context, entity: &Entity, text: &mut String) {
    if !sightless(entity) {
        return;
    }
    for (span, id) in named_spans(text).into_iter().rev() {
        let word = match () {
            _ if known(context, entity, id) => continue,
            _ if kind(id, "location") => "somewhere",
            _ if kind(id, "item") => "something",
            _ if kind(id, "avatar") => "someone",
            _ => continue,
        };
        let before = &text[..span.start];
        let article = span.start.saturating_sub(4);
        let start = if before
            .get(article..)
            .is_some_and(|word| word.eq_ignore_ascii_case("the "))
            && before[..article]
                .chars()
                .next_back()
                .is_none_or(|c| !c.is_alphanumeric())
        {
            article
        } else {
            span.start
        };
        let opens = text[..start]
            .trim_end()
            .chars()
            .next_back()
            .is_none_or(|c| ".!?:".contains(c));
        let word = if opens {
            format!("{}{}", word[..1].to_uppercase(), &word[1..])
        } else {
            word.to_string()
        };
        text.replace_range(start..span.end, &word);
    }
    for place in [" in somewhere", " at somewhere"] {
        *text = text.replace(place, " somewhere");
    }
}

pub(super) fn blur(context: &Context, entity: &Entity, prompt: &mut Prompt) {
    if !sightless(entity) {
        return;
    }
    let anchor = perception::anchor(&context.location);
    for text in [
        &mut prompt.system,
        &mut prompt.lead,
        &mut prompt.assistant,
        &mut prompt.user,
    ] {
        if let Some(sight) = anchor.as_deref() {
            *text = text.replace(sight, "").replace(" \n", "\n");
        }
        blur_text(context, entity, text);
    }
    if !prompt.system.is_empty() {
        prompt.system.push_str("\n\n");
    }
    prompt.system.push_str(
        "Keep places and paths anonymous. Name only yourself, the person you are talking to, and the item in your hand.",
    );
}

#[cfg(test)]
#[path = "senses_tests.rs"]
mod tests;
