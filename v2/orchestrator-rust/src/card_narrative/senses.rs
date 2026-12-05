use super::{kind, named_spans, perception, Context, Entity, Prompt, Section};
use std::collections::BTreeSet;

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

fn in_hand<'a>(context: &'a Context, id: &str) -> BTreeSet<&'a str> {
    context
        .outcome
        .iter()
        .flat_map(|outcome| &outcome.items)
        .filter(|item| item.holder == id)
        .map(|item| item.id.as_str())
        .collect()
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
            anchor.as_deref().is_none_or(|sight| !line.contains(sight))
                && (!matches!(section, Section::Now | Section::Directions)
                    || named_spans(line)
                        .iter()
                        .all(|(_, id)| !kind(id, "item") || held.contains(id.as_str())))
        })
        .collect()
}

fn known(context: &Context, entity: &Entity, id: &str) -> bool {
    id == entity.id
        || in_hand(context, &entity.id).contains(id)
        || (context.conversation.iter().any(|line| line.actor_id == id)
            && entity.between.iter().any(|shared| shared.with == id))
}

pub(super) fn hidden(context: &Context, entity: &Entity, id: &str) -> bool {
    sightless(entity) && !known(context, entity, id)
}

fn foreseen(text: &str, span: &std::ops::Range<usize>) -> bool {
    text[..span.start].ends_with("I know ") && text[span.end..].starts_with(" will die at home")
}

pub(super) fn blur(context: &Context, entity: &Entity, prompt: &mut Prompt) {
    if !sightless(entity) {
        return;
    }
    let known = |id: &str| known(context, entity, id);
    let anchor = perception::anchor(&context.location);
    for text in [&mut prompt.lead, &mut prompt.assistant, &mut prompt.user] {
        if let Some(sight) = anchor.as_deref() {
            *text = text.replace(sight, "").replace(" \n", "\n");
        }
        for (span, id) in named_spans(text).into_iter().rev() {
            let word = match () {
                _ if known(id) || foreseen(text, &span) => continue,
                _ if kind(id, "location") => "somewhere",
                _ if kind(id, "item") => "something",
                _ if kind(id, "avatar") => "someone",
                _ => continue,
            };
            let opens = text[..span.start]
                .trim_end()
                .chars()
                .next_back()
                .is_none_or(|c| ".!?:".contains(c));
            let word = if opens {
                format!("{}{}", word[..1].to_uppercase(), &word[1..])
            } else {
                word.to_string()
            };
            text.replace_range(span, &word);
        }
        for place in [" in somewhere", " at somewhere"] {
            *text = text.replace(place, " somewhere");
        }
    }
}

#[cfg(test)]
#[path = "senses_tests.rs"]
mod tests;
