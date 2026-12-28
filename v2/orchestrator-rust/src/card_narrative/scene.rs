use super::{
    atmosphere, card_exchange, conversation, custody, dream, grounded, grounding, kind, knowledge,
    listener, mentions, name, names, observations, perception, person, profiles, recall, recital,
    senses, sentence, tagged, waking, Context, Entity, InnerMoment, Part, Section, SpokenLine,
};
use std::collections::BTreeSet;

pub(super) const THOUGHT_GAP: u64 = 18;
/// The dream a long rest may bring by the rules: the halfway glimpse, once a
/// level (rules 133; the level quest no longer dreams).
pub(super) const DREAMS: [&str; 1] = ["glimpse"];

pub(super) fn reflection_due(context: &Context, entity: &Entity) -> (bool, bool) {
    let resting = context.resting.as_ref() == Some(&entity.id);
    if !kind(&entity.id, "avatar")
        || context.turn == 0
        || !(resting || context.residents.contains(&entity.id))
    {
        return (false, false);
    }
    // Waking from a long rest always brings a thought; a dream only when the
    // rest dreamed.
    if resting && context.rest.as_deref() == Some("long") {
        return (true, context.dream.is_some());
    }
    let life = entity.inner_life.as_ref();
    let last = life.and_then(|l| l.thoughts.last()).map(|m| m.turn);
    let changed = entity
        .memories
        .iter()
        .any(|m| m.kind == "event" && last.is_none_or(|turn| m.turn > turn));
    let reflect =
        changed && last.is_none_or(|turn| context.turn >= turn.saturating_add(THOUGHT_GAP));
    (reflect, false)
}

/// The speakers, then the place, then the item in play. Everyone else keeps
/// the words already on their card.
pub(super) fn voiced(context: &Context) -> Vec<String> {
    let mut ids: Vec<String> = Vec::new();
    for id in context
        .speakers
        .iter()
        .chain(context.scenery.then_some(&context.location))
        .chain(context.focus.iter())
    {
        if !ids.contains(id) && context.entities.iter().any(|e| &e.id == id) {
            ids.push(id.clone());
        }
    }
    ids
}

pub(super) fn entity<'a>(context: &'a Context, id: &str) -> &'a Entity {
    context
        .entities
        .iter()
        .find(|e| e.id == id)
        .expect("voiced entities come from the scene")
}

/// Names in the scene or learned by this speaker; a reply naming anyone else is rejected.
pub(super) fn known(context: &Context, entity: &Entity) -> BTreeSet<String> {
    let mut ids: BTreeSet<String> = context.entities.iter().map(|e| e.id.clone()).collect();
    ids.insert(context.location.clone());
    for line in &context.conversation {
        ids.insert(line.actor_id.clone());
    }
    for e in &context.entities {
        if let Some(poem) = &e.poem {
            ids.extend(
                poem.stanzas
                    .iter()
                    .filter_map(|stanza| stanza.author_id.clone()),
            );
        }
        if let Some(desire) = &e.desire {
            ids.extend(desire.items.iter().cloned());
            ids.extend(desire.avatars.iter().cloned());
            ids.extend(desire.location.iter().cloned());
        }
        ids.extend(e.perception.iter().flat_map(perception::named).cloned());
        ids.extend(e.recall.iter().flat_map(recall::named).cloned());
    }
    if let Some(outcome) = &context.outcome {
        for avatar in &outcome.avatars {
            ids.insert(avatar.id.clone());
            ids.insert(avatar.location.clone());
            ids.extend(avatar.holding.iter().cloned());
            if let Some(trip) = &avatar.travel {
                ids.insert(trip.from.clone());
                ids.insert(trip.to.clone());
            }
        }
        for item in &outcome.items {
            ids.insert(item.id.clone());
            ids.insert(item.location.clone());
        }
        let card = &outcome.card;
        ids.extend(
            [&card.target, &card.item, &card.receive, &card.destination]
                .into_iter()
                .flatten()
                .cloned(),
        );
    }
    let text = [
        context.action.iter().collect::<Vec<_>>(),
        context.events.iter().collect(),
    ]
    .concat()
    .into_iter()
    .chain(context.entities.iter().flat_map(|e| e.facts.iter()))
    .chain(
        context
            .entities
            .iter()
            .flat_map(|e| &e.between)
            .flat_map(|b| &b.facts),
    )
    .chain(entity.place_memory.iter())
    .chain(context.disclosures.iter().map(|d| &d.text))
    .chain(
        context
            .conversation
            .iter()
            .filter(|line| witnessed(entity, line))
            .map(|line| &line.text),
    )
    .map(String::as_str)
    .collect::<Vec<_>>()
    .join(" ");
    for (id, profile) in profiles().as_object().expect("profiles") {
        if profile["name"]
            .as_str()
            .is_some_and(|name| mentions(&text, name))
        {
            ids.insert(id.clone());
        }
    }
    ids.retain(|id| !context.concealed.contains(id));
    ids.extend(
        card_exchange::reserved_names(context, &entity.id)
            .into_iter()
            .cloned(),
    );
    ids
}

/// The transcript's lines, each tagged with the prompt section it belongs to
/// so voice metrics can measure where a prompt's tokens go.
pub(super) fn transcript_sections(
    context: &Context,
    entity: &Entity,
    part: Part,
) -> Vec<(Section, String)> {
    if kind(&entity.id, "location") {
        return vec![(Section::Now, atmosphere::transcript(context, entity))];
    }
    if part == Part::Dream {
        return vec![(Section::Now, dream::transcript(context, entity))];
    }
    if waking::applies(context, &entity.id, part) {
        let woke = waking::transcript(context, entity);
        return vec![(Section::Now, senses::unseen_text(context, entity, &woke))];
    }
    let id = entity.id.as_str();
    let own = name(id);
    let avatar = kind(id, "avatar");
    let mut lines: Vec<(Section, String)> = Vec::new();
    let company = |companions: &[String]| {
        if companions.is_empty() {
            " on my own".to_string()
        } else {
            format!(" with {}", names(companions))
        }
    };
    let theirs = |companions: &[String]| {
        if companions.is_empty() {
            ", alone".to_string()
        } else {
            format!(", with {}", names(companions))
        }
    };
    let outcome = context.outcome.as_ref();
    let mut told = false;
    if let Some(outcome) = outcome {
        for other in &outcome.avatars {
            let trip = other.travel.as_ref();
            if other.id == id {
                lines.push((
                    Section::Now,
                    match trip {
                        Some(t) if t.from == context.location => format!(
                            "I'm leaving {} for {}{}.",
                            name(&t.from),
                            name(&t.to),
                            company(&t.companions)
                        ),
                        Some(t) => format!(
                            "I've just come to {} from {}{}.",
                            name(&t.to),
                            name(&t.from),
                            company(&t.companions)
                        ),
                        None => format!("I'm at {}.", name(&other.location)),
                    },
                ));
                continue;
            }
            match trip {
                Some(t) if t.from == context.location && t.to != context.location => lines.push((
                    Section::Now,
                    format!(
                        "{} is leaving for {}{}.",
                        name(&other.id),
                        name(&t.to),
                        theirs(&t.companions)
                    ),
                )),
                Some(t) if t.to == context.location => lines.push((
                    Section::Now,
                    format!(
                        "{} has just come from {}{}.",
                        name(&other.id),
                        name(&t.from),
                        theirs(&t.companions)
                    ),
                )),
                _ => {}
            }
        }
    }
    lines.push((Section::Now, conversation::presence(context, id)));
    lines.extend(tagged(
        Section::Now,
        conversation::pronouns(context, entity, None),
    ));
    lines.extend(tagged(Section::Now, custody::carrying(context, entity)));
    lines.extend(tagged(Section::Now, custody::hand(context, id)));
    if let Some(outcome) = outcome {
        let ground: Vec<_> = outcome
            .items
            .iter()
            .filter(|i| {
                i.holder == context.location
                    && !context.concealed.contains(&i.id)
                    && !context.covered.contains(&i.id)
            })
            .map(|i| person::the(&name(&i.id)))
            .collect();
        if !ground.is_empty() {
            let verb = if ground.len() == 1 { "is" } else { "are" };
            lines.push((
                Section::Now,
                sentence(format!(
                    "{} {verb} on the ground here.",
                    person::list(&ground)
                )),
            ));
        }
        let card = &outcome.card;
        let stance = match card.kind.as_str() {
            "threaten" => Some("threatening"),
            "attack" => Some("attacking"),
            "guard" => Some("guarding against"),
            _ => None,
        };
        // The play itself, once, for the two it joins: a gift as custody
        // tells it ("I gave the Bell to The keeper."), a stance here.
        let actor = grounding::acting_avatar(context);
        told = (id == actor || card.target.as_deref() == Some(id))
            && ((card.kind == "give" && card.accepted != Some(false)) || stance.is_some());
        if let (Some(stance), Some(target)) = (stance, card.target.as_deref()) {
            if id == actor {
                lines.push((Section::Now, format!("I'm {stance} {}.", name(target))));
            } else if id == target {
                lines.push((Section::Now, format!("{} is {stance} me.", name(actor))));
            }
        }
    }
    lines.extend(tagged(Section::Directions, custody::facts(context, id)));
    // A Talk is the conversation itself: its caption is not a line to echo.
    let chatting = conversation::applies(context, entity, part)
        && outcome.is_some_and(|o| o.card.kind == "talk");
    if let Some(action) = context.action.as_ref().filter(|_| !chatting && !told) {
        lines.push((Section::Now, person::shift(action, &own)));
    }
    lines.extend(tagged(
        Section::Now,
        context
            .events
            .iter()
            .filter(|event| context.action.as_ref() != Some(event))
            .map(|event| person::shift(event, &own)),
    ));
    // The resolved turn above already covers this entity's own trip.
    let restated = |fact: &String| {
        outcome.is_some()
            && (fact.starts_with("Just arrived from ") || fact.starts_with("Leaving "))
    };
    // What the speaker learned about its approaches is for planning, not
    // speech: said aloud it is mechanics ("This approach helped reach my
    // goal 0 times."), so a line never sees it.
    lines.extend(tagged(
        Section::Facts,
        entity
            .facts
            .iter()
            .filter(|f| !restated(f) && !f.starts_with("Holding: "))
            .filter(|f| part != Part::Line || !conversation::strategy(f))
            .filter(|f| context.channel || !f.starts_with("I want "))
            .filter_map(|f| person::fact(f, id, outcome.is_some())),
    ));
    let mentions = if part == Part::Line {
        knowledge::background(context, id)
    } else {
        Vec::new()
    };
    for fact in observations::facts(context)
        .as_array()
        .into_iter()
        .flatten()
    {
        if fact["entity"]
            .as_str()
            .is_some_and(|item| kind(item, "item") && !custody::visible_item(context, id, item))
        {
            continue;
        }
        if let Some(text) = fact["fact"].as_str() {
            let text = text
                .strip_suffix(" now.")
                .map_or(text.to_string(), |t| format!("{t}."));
            lines.push((Section::Directions, text));
        }
    }
    if part == Part::Line && context.focus.as_deref() == Some(id) && kind(id, "item") {
        lines.push((Section::Directions, "I answer the last play in one short line, as the object I am. I stay in my present state. I invent no events or surroundings.".into()));
    }
    // Spoken lines are not replayed to a speaker (#1537): the voice comes
    // from the authored idiolect, and `repeat` reads the
    // speaker's own recent lines server-side. Reflection still sees them.
    for memory in &entity.memories {
        let text = memory.text.strip_prefix("World: ").unwrap_or(&memory.text);
        let event = person::shift(text, &own);
        lines.push(match memory.kind.as_str() {
            // Now, not a log (#1537): a line sees this beat, not past deeds
            // in the present tense ("Vale gives the Lamp to Pip").
            _ if part == Part::Line && !(context.channel && memory.kind == "event") => continue,
            "expression" => (Section::Earlier, conversation::said(text, &own)),
            _ if lines.iter().any(|(_, line)| *line == event) => continue,
            _ if part == Part::Thought
                && entity
                    .inner_life
                    .as_ref()
                    .and_then(|life| life.thoughts.last())
                    .is_some_and(|last| memory.turn > last.turn) =>
            {
                (
                    Section::Memories,
                    format!("Since my last reflection: {event}"),
                )
            }
            _ => (Section::Memories, format!("I remember: {event}")),
        });
    }
    // A thought colours speech for a few turns; a dream only on waking.
    // Reflection itself sees every kept thought.
    if let Some(life) = &entity.inner_life {
        let fresh = |m: &&InnerMoment, turns: u64| {
            part != Part::Line || context.turn <= m.turn.saturating_add(turns)
        };
        let known = known(context, entity);
        let kept = |m: &&InnerMoment| grounded(&m.text, &known);
        if let Some(thought) = life
            .thoughts
            .last()
            .filter(|m| fresh(m, THOUGHT_GAP) && kept(m))
        {
            lines.push((Section::Inner, format!("On my mind: {}", thought.text)));
        }
        if let Some(dream) = life.dreams.last().filter(|m| fresh(m, 2) && kept(m)) {
            lines.push((Section::Inner, format!("I dreamed: {}", dream.text)));
        }
    }
    if avatar && part == Part::Line {
        if let Some(listener) = listener(context, id) {
            lines.push((
                Section::Now,
                format!("I'm talking with {}.", name(&listener)),
            ));
        } else if leaving(context, id) {
            lines.push((Section::Now, "I'm saying goodbye to those staying.".into()));
        }
    }
    if let Some(poem) = &entity.poem {
        lines.extend(tagged(Section::Facts, recital::prompt_lines(poem)));
    }
    // A line's present is the narrator's choice, worded last, next to the
    // line I answer (P3). An older tab sends none and keeps the scene above.
    let perceived = entity
        .perception
        .as_ref()
        .filter(|_| avatar && part == Part::Line);
    if perceived.is_some() {
        lines.retain(|(section, _)| !matches!(section, Section::Now | Section::Directions));
    }
    // No authored sample lines (#1537): the voice comes from the idiolect
    // and the world, never from example utterances.
    let mut view = conversation::frame(context, entity, part, lines, mentions);
    if let Some(p) = perceived {
        perception::append_blocks(&mut view, context, entity, p);
    } else if avatar && part == Part::Line {
        card_exchange::focus(context, entity, &mut view);
    }
    senses::unseen(context, entity, view)
}

/// Whether the entity heard a table line.
pub(super) fn witnessed(entity: &Entity, line: &SpokenLine) -> bool {
    line.witnesses.as_ref().map_or_else(
        || {
            entity.memories.iter().any(|m| {
                m.kind == "expression"
                    && m.text == format!("{}: {}", name(&line.actor_id), line.text)
            })
        },
        |ids| ids.contains(&entity.id),
    )
}

/// The one past line a speaker answers: the acting avatar's latest line
/// it heard, when this turn's Talk is aimed at it.
pub(super) fn answered<'a>(context: &'a Context, entity: &Entity) -> Option<&'a SpokenLine> {
    let actor = grounding::acting_avatar(context);
    if context.no_fresh_opener {
        return None;
    }
    let card = &context.outcome.as_ref()?.card;
    if card.kind != "talk" || card.target.as_deref() != Some(&entity.id) || entity.id == actor {
        return None;
    }
    context
        .conversation
        .iter()
        .rev()
        .find(|line| line.actor_id == actor && witnessed(entity, line))
}

/// The speaker's last three spoken lines, read from its memories, its
/// previous reply and the table lines it spoke. None of them is sent.
pub(super) fn recent_own_lines(context: &Context, entity: &Entity) -> Vec<String> {
    let own = format!("{}: ", name(&entity.id));
    let mut lines: Vec<String> = Vec::new();
    let spoken = entity
        .memories
        .iter()
        .filter(|m| m.kind == "expression")
        .filter_map(|m| m.text.strip_prefix(&own).map(str::to_string))
        .chain(
            context
                .conversation
                .iter()
                .filter(|line| line.actor_id == entity.id)
                .map(|line| line.text.clone()),
        )
        .chain(entity.previous.clone());
    for line in spoken {
        lines.retain(|kept| *kept != line);
        lines.push(line);
    }
    let start = lines.len().saturating_sub(3);
    lines.split_off(start)
}

pub(super) fn leaving(context: &Context, id: &str) -> bool {
    context.outcome.as_ref().is_some_and(|o| {
        o.avatars.iter().any(|a| {
            a.id == id
                && a.travel
                    .as_ref()
                    .is_some_and(|t| t.from == context.location && t.to != context.location)
        })
    })
}
