use super::{
    atmosphere, conversation, expression, kind, knowledge, name, named_spans, own_i_am, profiles,
    senses, transcript_sections, waking, Context, Entity, Part,
};

/// The entity's own first-person words, with the persona its reflections grew.
pub(super) fn idiolect(entity: &Entity, part: Part) -> String {
    if kind(&entity.id, "location") {
        return atmosphere::voice(&entity.id);
    }
    if part == Part::Dream {
        return String::new();
    }
    let profile = &profiles()[&entity.id];
    let mut text = if kind(&entity.id, "avatar") {
        own_i_am(entity)
    } else {
        profile["idiolect"]
            .as_str()
            .map(str::to_owned)
            .unwrap_or_else(|| {
                let own = format!("I am {}.", name(&entity.id));
                [
                    Some(own.as_str()),
                    profile["persona"].as_str(),
                    profile["voice"].as_str(),
                ]
                .into_iter()
                .flatten()
                .filter(|line| !line.is_empty())
                .collect::<Vec<_>>()
                .join("\n")
            })
    };
    if let Some(persona) = entity
        .inner_life
        .as_ref()
        .and_then(|l| l.persona.as_deref())
    {
        text.push_str("\n\n");
        text.push_str(persona);
    }
    text
}

/// My own words at the head of my view. Its "I am …" goes when the system
/// turn already says who I am ("You are Vale, the Lamplighter.").
pub(super) fn own_view(entity: &Entity, part: Part) -> String {
    let own = idiolect(entity, part);
    if !system_voice(entity, part).starts_with("You are ") {
        return own;
    }
    own.strip_prefix(&own_i_am(entity))
        .map_or(own.clone(), |rest| rest.trim_start().to_string())
}

/// The system turn: who an avatar is ("You are Vale, the Lamplighter."),
/// identity rather than direction (owner, 2026-11-03). A body-language or
/// emoji voice keeps the shape its own check reads instead.
pub(super) fn system_voice(entity: &Entity, part: Part) -> String {
    let mode = expression::of(entity);
    if part == Part::Line && mode != expression::Mode::Speech {
        return expression::direction(mode, &name(&entity.id));
    }
    if kind(&entity.id, "avatar") {
        own_i_am(entity).replacen("I am ", "You are ", 1)
    } else {
        String::new()
    }
}

/// The speaker's own first words for a call that answers no one: a thought,
/// who I am now, or last night's dream. Each is the speaker's own voice,
/// not a request.
pub(super) fn cue(part: Part) -> &'static str {
    match part {
        Part::Line => "",
        Part::Thought => "I think to myself:",
        Part::Persona => "Who I am now:",
        Part::Dream => "Last night I dreamed:",
    }
}

/// A call's turns (owner, 2026-11-03: "put it in the assistant block, keep
/// system block clear"). A character speaks as itself: its own first-person
/// view is its assistant turn and what it just heard is the user turn, with
/// no system voice but a gesture or emoji voice's shape. A place keeps its
/// system voice and scene. Every attempt sends the same words.
#[derive(Debug, PartialEq)]
pub(super) struct Prompt {
    pub(super) system: String,
    pub(super) lead: String,
    pub(super) assistant: String,
    pub(super) user: String,
}

/// The call's transcript: a character's own first-person view of this
/// moment, with no instructions, or a place's caption frame. Other
/// characters' private memories never appear here.
pub(super) fn transcript(context: &Context, entity: &Entity, part: Part) -> String {
    transcript_sections(context, entity, part)
        .iter()
        .map(|(_, line)| line.as_str())
        .collect::<Vec<_>>()
        .join("\n")
}

pub(super) fn sentence(text: String) -> String {
    let mut chars = text.chars();
    chars
        .next()
        .map_or(text.clone(), |c| c.to_uppercase().chain(chars).collect())
}

/// My view as it is sent: short prose, a paragraph per part rather than a
/// fact per line, which a model reads as a list to recite. My own first
/// words ("I think to myself:") stay last, on their own.
pub(super) fn prose(view: &str) -> String {
    let (view, cue) = match view.rsplit_once('\n') {
        Some((head, cue)) if cue.ends_with(':') => (head, Some(cue)),
        _ => (view, None),
    };
    view.split("\n\n")
        .map(|part| part.split_whitespace().collect::<Vec<_>>().join(" "))
        .chain(cue.map(str::to_string))
        .filter(|part| !part.is_empty())
        .collect::<Vec<_>>()
        .join("\n\n")
}

pub(super) fn messages(context: &Context, entity: &Entity, part: Part) -> Prompt {
    let mut prompt = scene_messages(context, entity, part);
    if !context.concealed.is_empty() {
        let disclosed = knowledge::reserved_names(context, &entity.id, part);
        let Prompt {
            system,
            lead,
            assistant,
            user,
        } = &mut prompt;
        for text in [system, lead, assistant, user] {
            for (span, id) in named_spans(text).into_iter().rev() {
                if context.concealed.contains(id) && !disclosed.contains(&id) {
                    text.replace_range(span, "something unnamed");
                }
            }
        }
    }
    senses::blur(context, entity, &mut prompt);
    prompt
}

fn scene_messages(context: &Context, entity: &Entity, part: Part) -> Prompt {
    if kind(&entity.id, "location") {
        return Prompt {
            system: idiolect(entity, part),
            lead: String::new(),
            assistant: String::new(),
            user: transcript(context, entity, part),
        };
    }
    if conversation::applies(context, entity, part) {
        return conversation::messages(context, entity);
    }
    let wakes = waking::applies(context, &entity.id, part);
    let own = (part != Part::Dream && !wakes).then(|| own_view(entity, part));
    let view = [
        own.clone().unwrap_or_default(),
        transcript(context, entity, part),
    ];
    let mut assistant = view.join("\n\n").trim().to_string();
    if matches!(part, Part::Thought | Part::Persona) {
        let question = if part == Part::Thought {
            "What did I learn from what happened? What am I still unsure of?"
        } else {
            "What does that change about how I see myself? Which part of me still holds true?"
        };
        assistant = [assistant.as_str(), question, cue(part)].join("\n\n");
    }
    Prompt {
        system: own.map(|_| system_voice(entity, part)).unwrap_or_default(),
        lead: if wakes {
            waking::lead(context)
        } else {
            String::new()
        },
        assistant,
        user: match wakes {
            true => waking::asked(),
            false => crate::ai_gateway::SILENCE.into(),
        },
    }
}

pub(super) fn refusal(context: &Context, entity: &Entity) -> Option<String> {
    if context.channel || expression::of(entity) != expression::Mode::Speech {
        return None;
    }
    let turn = context.outcome.as_ref()?;
    let card = &turn.card;
    let (requester, holder, item): (&str, &str, &str) = match card.kind.as_str() {
        "ask" if card.accepted == Some(false) => (
            super::grounding::acting_avatar(context),
            card.target.as_deref()?,
            card.item.as_deref()?,
        ),
        "wait" => {
            let ask = turn.refused_ask.as_ref()?;
            (&ask.requester, &ask.holder, &ask.item)
        }
        _ => return None,
    };
    let hidden = |id: &str| {
        context
            .covered
            .iter()
            .chain(&context.concealed)
            .any(|h| h == id)
            || senses::hidden(context, entity, id)
    };
    let kept = turn
        .items
        .iter()
        .any(|i| i.id == item && i.holder == holder);
    if !kept || [requester, holder, item].into_iter().any(hidden) {
        return None;
    }
    let thing = if item == "oil" && super::observations::flask_full(context, &entity.id) {
        format!("the full {}", name(item))
    } else {
        super::person::the(&name(item))
    };
    let effect = if item == "oil" && super::observations::lamp_full(context, &entity.id) {
        " The lamp is full. The flask is unnecessary for light. Answer the person and leave the lamp out of it."
    } else {
        ""
    };
    if entity.id == holder {
        let who = name(requester);
        Some(format!(
            "{who} asked for {thing}. You kept it. Refuse {who} directly.{effect}"
        ))
    } else if entity.id == requester {
        let who = name(holder);
        Some(format!("{who} refused your request and still has {thing}. Nothing changed hands. React to the refusal without asking again.{effect}"))
    } else {
        None
    }
}

#[cfg(test)]
mod tests {
    use super::super::{
        entity,
        tests::{context, solo_departure},
    };
    use super::*;

    #[test]
    fn refusal_guides_each_side_even_after_a_contradictory_line() {
        let mut c = context();
        c.focus = None;
        let mut turn = solo_departure();
        turn.avatars[1].location = c.location.clone();
        turn.avatars[1].travel = None;
        for i in turn.items.iter_mut().filter(|i| i.holder == "moth") {
            i.location = c.location.clone();
        }
        turn.card.kind = "ask".into();
        turn.card.item = Some("lamp".into());
        turn.card.target = Some("moth".into());
        turn.card.accepted = Some(false);
        c.outcome = Some(turn);
        let prompt = messages(&c, entity(&c, "moth"), Part::Line);
        assert!(prompt
            .system
            .contains("Vale asked for the Lamp. You kept it."));
        c.outcome.as_mut().unwrap().card.accepted = Some(true);
        assert!(refusal(&c, entity(&c, "moth")).is_none());

        let mut c = conversation::with_line(&c, "moth", "I handed it over.").unwrap();
        let turn = c.outcome.as_mut().unwrap();
        turn.card = solo_departure().card;
        turn.refused_ask = Some(super::super::outcome::RefusedAsk {
            requester: "vale".into(),
            holder: "moth".into(),
            item: "lamp".into(),
        });
        assert!(super::super::outcome::valid_outcome(turn));
        let prompt = messages(&c, entity(&c, "vale"), Part::Line);
        assert!(prompt
            .system
            .contains("Pip refused your request and still has the Lamp."));
        assert!(prompt.user.contains("Pip says"));
        c.covered.push("lamp".into());
        assert!(refusal(&c, entity(&c, "vale")).is_none());
        c.covered.clear();
        let changed = c.outcome.as_mut().unwrap();
        changed.items[0].holder = "vale".into();
        assert!(!super::super::outcome::valid_outcome(changed));
        assert!(refusal(&c, entity(&c, "vale")).is_none());
    }
}
