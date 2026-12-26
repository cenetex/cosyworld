//! A spoken line is a moment in a conversation (owner, 2026-11-02). My own
//! first-person view is my assistant turn, with no instructions: who I am,
//! where I am, what I hold and know, and the talk I remember (2026-11-03: a
//! view in the system or user turn read as someone else's "I"). The user
//! turn is only the line I answer. No cue ("Vale:") and no scene scaffold
//! reach it, so a chat-tuned model answers a person, the view stays out of
//! the reply, and the words are stable across attempts.
#[path = "station_talk.rs"]
pub(super) mod station_talk;
use super::{
    answered, custody, kind, name, names, person, profiles, senses, waking, witnessed, Context,
    Entity, Envelope, Part, Reflection, Section,
};

use super::{
    elysium, knowledge, speak_with_delivery, AiConfig, Introduction, SceneClosed, VoiceSettings,
};
use serde::{Deserialize, Deserializer, Serialize};
use std::collections::BTreeMap;

#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub(super) struct Desire {
    pub(super) items: Vec<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub(super) lit: Option<bool>,
    pub(super) location: Option<String>,
    pub(super) avatars: Vec<String>,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub(super) struct Goal {
    kind: GoalKind,
    text: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    after: Option<String>,
}

#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub(super) enum GoalKind {
    Want,
    Taken,
}

#[derive(Clone, Debug, Default, Deserialize, Serialize)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub(super) struct SpokenLine {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub(super) witnesses: Option<Vec<String>>,
    pub(super) actor_id: String,
    pub(super) text: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub(super) signed: Option<Envelope>,
    #[serde(
        default,
        skip_serializing_if = "Option::is_none",
        deserialize_with = "present_name"
    )]
    pub(super) elysium_name: Option<Option<String>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub(super) elysium_name_signed: Option<Envelope>,
}

fn present_name<'de, D: Deserializer<'de>>(
    deserializer: D,
) -> Result<Option<Option<String>>, D::Error> {
    Option::deserialize(deserializer).map(Some)
}

#[derive(Serialize)]
pub(super) struct Entry {
    pub(super) id: String,
    pub(super) text: String,
    pub(super) model: String,
    #[serde(rename = "voiceDelivery", skip_serializing_if = "Option::is_none")]
    pub(super) voice_delivery: Option<&'static str>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(super) disclosed: Option<super::knowledge::Receipt>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(super) reflection: Option<Reflection>,
    #[serde(rename = "elysiumName", skip_serializing_if = "Option::is_none")]
    pub(super) elysium_name: Option<Option<String>>,
}

impl Entry {
    pub(super) fn spoken(id: &str, text: String, model: String) -> Self {
        Self {
            id: id.to_owned(),
            text,
            model,
            voice_delivery: None,
            disclosed: None,
            reflection: None,
            elysium_name: elysium::is_resident(id).then_some(None),
        }
    }
}

pub(super) async fn prepare_resident<'a>(
    context: &Context,
    introduction: Option<&'a Introduction>,
    deadline: tokio::time::Instant,
) -> Option<(&'a str, Option<String>, Option<String>)> {
    let (state, target, world) = introduction?;
    let (name, look) = tokio::time::timeout_at(deadline, async {
        tokio::join!(
            elysium::prepare_name(state, context, target, world.as_deref()),
            crate::card_shared::elysium_look(state, target),
        )
    })
    .await
    .unwrap_or_default();
    Some((target, name, look))
}

#[allow(clippy::too_many_arguments)]
pub(super) async fn exchange(
    config: &AiConfig,
    context: &Context,
    character_models: &BTreeMap<String, String>,
    settings: &VoiceSettings,
    deadline: tokio::time::Instant,
    (actor, target): (&str, &str),
    on_delta: Option<&(dyn Fn(&str) -> bool + Send + Sync)>,
    lines: &mut BTreeMap<String, Entry>,
    introduction: Option<&Introduction>,
) -> Result<(), SceneClosed> {
    let reserve = reply_reserve(settings.scene_timeout);
    let opener_deadline = deadline - reserve;
    let opener_ids = [actor.to_string()];
    let opener = voice_lines(
        config,
        context,
        character_models,
        settings,
        opener_deadline,
        &opener_ids,
        on_delta,
        lines,
        None,
    );
    let (said, resident) = tokio::join!(
        opener,
        prepare_resident(
            context,
            introduction.filter(|(_, id, _)| id == target),
            opener_deadline
        )
    );
    said?;
    let Some(heard) = lines
        .get(actor)
        .and_then(|line| with_line(context, actor, &line.text))
        .or_else(|| {
            copy_context(context).map(|mut next| {
                next.no_fresh_opener = true;
                next
            })
        })
    else {
        return Ok(());
    };
    voice_lines(
        config,
        &heard,
        character_models,
        settings,
        deadline,
        &[target.to_string()],
        on_delta,
        lines,
        resident,
    )
    .await
}

/// Keep validated lines up to the scene deadline. Dropping the stream cancels
/// the pending requests.
#[allow(clippy::too_many_arguments)]
pub(super) async fn voice_lines(
    config: &AiConfig,
    context: &Context,
    character_models: &BTreeMap<String, String>,
    settings: &VoiceSettings,
    deadline: tokio::time::Instant,
    ids: &[String],
    on_delta: Option<&(dyn Fn(&str) -> bool + Send + Sync)>,
    lines: &mut BTreeMap<String, Entry>,
    resident: Option<(&str, Option<String>, Option<String>)>,
) -> Result<(), SceneClosed> {
    let prepared = resident.as_ref().and_then(|(target, name, look)| {
        let mut next = copy_context(context)?;
        elysium::add_talk_facts(&mut next, target, name.as_deref(), look.as_deref());
        Some(next)
    });
    let context = prepared.as_ref().unwrap_or(context);
    // An owned id: a borrowed one makes the scene future too general for `tokio::spawn`.
    #[allow(clippy::unnecessary_to_owned)]
    let jobs = ids.to_vec().into_iter().map(|id| async move {
        let voice = speak_with_delivery(
            config,
            context,
            character_models,
            settings,
            deadline,
            &id,
            Part::Line,
        );
        let (text, model, delivery) = tokio::time::timeout_at(deadline, voice).await.ok()?.ok()?;
        let mut entry = Entry::spoken(&id, text, model);
        entry.voice_delivery = delivery;
        // Once accepted, a line still publishes if its optional evidence check times out.
        knowledge::confirm(config, context, &mut entry, deadline).await;
        Some(entry)
    });
    let mut results = futures_util::StreamExt::buffer_unordered(
        futures_util::stream::iter(jobs),
        settings.parallel.max(1),
    );
    while let Some(result) = futures_util::StreamExt::next(&mut results).await {
        let Some(mut entry) = result else {
            continue;
        };
        if let Some((_, name, _)) = resident.as_ref().filter(|(target, _, _)| {
            *target == entry.id && elysium::needs_introduction(context, target)
        }) {
            entry.elysium_name = Some(name.clone());
        }
        publish_line(context, on_delta, lines, entry)?;
    }
    Ok(())
}

fn publish_line(
    context: &Context,
    on_delta: Option<&(dyn Fn(&str) -> bool + Send + Sync)>,
    lines: &mut BTreeMap<String, Entry>,
    line: Entry,
) -> Result<(), SceneClosed> {
    if context.speakers.contains(&line.id)
        && on_delta.is_some_and(|emit| !emit(&serde_json::json!(line).to_string()))
    {
        return Err(SceneClosed);
    }
    lines.insert(line.id.clone(), line);
    Ok(())
}

pub(super) const CHAT_LINES: usize = 6;
/// And at most about this many characters (about 100 tokens), so a
/// conversation prompt stays near #1537's 350 tokens.
const CHAT_CHARS: usize = 400;

/// Characters' and things' spoken lines use this shape. Places,
/// reflections and a player's avatar still waking unnamed keep their own.
pub(super) fn applies(context: &Context, entity: &Entity, part: Part) -> bool {
    part == Part::Line
        && !kind(&entity.id, "location")
        && !waking::applies(context, &entity.id, part)
}

/// The line this speaker answers: in a Talk, the actor's; otherwise the latest heard here, if not mine.
pub(super) fn heard<'a>(context: &'a Context, entity: &Entity) -> Option<&'a SpokenLine> {
    // Exchange contexts contain prior-turn speech only; fresh line chaining
    // belongs to Talk. Keep old promises in chat(), not as this play's result.
    if context.no_fresh_opener || custody::exchange(context, &entity.id) {
        return None;
    }
    if let Some(partner) = context
        .outcome
        .as_ref()
        .filter(|o| {
            o.card.kind == "talk"
                && !context.channel
                && entity.id == super::grounding::acting_avatar(context)
        })
        .and_then(|o| o.card.target.as_deref())
    {
        let mut recent = context
            .conversation
            .iter()
            .rev()
            .filter(|line| witnessed(entity, line))
            .peekable();
        if recent.peek()?.actor_id == entity.id {
            return None;
        }
        return recent.find(|line| line.actor_id == partner);
    }
    answered(context, entity).or_else(|| {
        context
            .conversation
            .iter()
            .rev()
            .find(|line| witnessed(entity, line))
            .filter(|line| line.actor_id != entity.id)
    })
}

fn here(context: &Context, id: &str) -> Vec<String> {
    let mut here: Vec<String> = context
        .outcome
        .iter()
        .flat_map(|o| &o.avatars)
        .filter(|a| a.id != id && a.location == context.location)
        .map(|a| a.id.clone())
        .collect();
    if context.outcome.is_none() {
        here.extend(super::listener(context, id));
    }
    for other in &context.present {
        if other != id && !here.contains(other) {
            here.push(other.clone());
        }
    }
    here
}

pub(super) fn pronouns(context: &Context, entity: &Entity, skip: Option<&str>) -> Option<String> {
    let known: Vec<String> = here(context, &entity.id)
        .into_iter()
        .filter(|other| Some(other.as_str()) != skip && !senses::hidden(context, entity, other))
        .filter_map(|other| {
            profiles()[other.as_str()]["pronouns"]
                .as_str()
                .map(|p| (name(&other), p.to_string()))
        })
        .enumerate()
        .map(|(at, (who, p))| match at {
            0 => format!("{who} goes by {p}"),
            _ => format!("{who} by {p}"),
        })
        .collect();
    (!known.is_empty()).then(|| format!("{}.", known.join(", ")))
}

pub(super) fn presence(context: &Context, id: &str) -> String {
    let here = here(context, id);
    match here.len() {
        0 => "I'm alone here.".into(),
        1 => format!("{} is here with me.", names(&here)),
        _ => format!("{} are here with me.", names(&here)),
    }
}

pub(super) const THINK: &str = "What do you think to yourself? One short sentence.";
pub(super) const FACE: &str = "What do you say?";
pub(super) const NOTICE: &str = "In one short sentence, what do you notice here?";

/// Who a speaker addresses: Vale answers the first other speaker; everyone
/// else answers Vale when Vale speaks, or the first other speaker.
pub(super) fn listener(context: &Context, id: &str) -> Option<String> {
    if !context.speakers.iter().any(|s| s == id) {
        return None;
    }
    let others: Vec<_> = context.speakers.iter().filter(|s| *s != id).collect();
    let actor = super::grounding::acting_avatar(context);
    if id != actor && others.iter().any(|s| *s == actor) {
        Some(actor.to_string())
    } else {
        others.first().map(|s| s.to_string()).or_else(|| {
            answered(context, super::entity(context, id)).map(|line| line.actor_id.clone())
        })
    }
}

fn facing(context: &Context, entity: &Entity) -> Option<String> {
    match super::listener(context, &entity.id) {
        Some(listener) => (context.no_fresh_opener
            || entity.perception.is_some()
            || custody::exchange(context, &entity.id))
        .then_some(listener),
        None => actor_here(context, entity),
    }
}

fn actor_here(context: &Context, entity: &Entity) -> Option<String> {
    let actor = super::grounding::acting_avatar(context);
    let hidden = context
        .concealed
        .iter()
        .chain(&context.covered)
        .any(|id| id == actor);
    let here = context
        .outcome
        .iter()
        .flat_map(|o| &o.avatars)
        .any(|a| a.id == actor && a.location == context.location);
    (entity.id != actor && !hidden && here).then(|| actor.to_string())
}

/// A speaking voice after a play, with no line to answer and nobody to face.
fn lone(context: &Context, entity: &Entity) -> bool {
    context.outcome.is_some()
        && heard(context, entity).is_none()
        && facing(context, entity).is_none()
        && super::system_voice(entity, Part::Line).starts_with("You are ")
}

pub(super) fn place(context: &Context, seen: &str) -> String {
    let sense = super::perception::anchor(&context.location).filter(|sense| {
        !context.concealed.contains(&context.location) && !seen.contains(sense.as_str())
    });
    let here = format!("You are standing in {}.", name(&context.location));
    [here]
        .into_iter()
        .chain(sense)
        .collect::<Vec<_>>()
        .join(" ")
}

fn alone(context: &Context, entity: &Entity) -> String {
    let mine = context.outcome.iter().flat_map(|o| &o.avatars);
    let came = mine
        .filter(|a| a.id == entity.id)
        .filter_map(|a| a.travel.as_ref())
        .find(|t| t.to == context.location && t.from != context.location);
    match came {
        Some(t) => format!("You arrive from {}. {NOTICE}", name(&t.from)),
        None => format!("You wait a moment. {THINK}"),
    }
}

fn revisiting(context: &Context, entity: &Entity, line: &SpokenLine) -> bool {
    !context.channel
        && !station_talk::pending_request(context, entity)
        && entity.id == super::grounding::acting_avatar(context)
        && context
            .outcome
            .as_ref()
            .is_some_and(|o| o.card.kind == "talk")
        && (line
            .signed
            .as_ref()
            .is_some_and(|signed| context.turn.saturating_sub(signed.claims.turn) > 1)
            || context
                .conversation
                .iter()
                .rev()
                .find(|l| witnessed(entity, l))
                .is_some_and(|last| !std::ptr::eq(last, line)))
}

/// The user turn: what I just heard, as `Pip says, "…"`; else who I face, and a
/// speaking voice is asked what it says ("Pip is here." drew "He is.", 2026-11-25);
/// a lone voice's question; or silence for a gesture or emoji voice alone.
pub(super) fn user(context: &Context, entity: &Entity) -> String {
    if adding(context, entity) {
        return FOLLOW_UP.into();
    }
    match heard(context, entity) {
        Some(line) if revisiting(context, entity, line) => {
            format!("You face {} again. {FACE}", name(&line.actor_id))
        }
        Some(line) => format!("{} says, “{}”", name(&line.actor_id), line.text),
        None if lone(context, entity) => alone(context, entity),
        None => facing(context, entity).map_or_else(
            || crate::ai_gateway::SILENCE.into(),
            |l| match super::system_voice(entity, Part::Line) {
                shaped if shaped.starts_with(crate::ai_gateway::SHAPE) => {
                    format!("You face {}.", name(&l))
                }
                _ => format!("You face {}. {FACE}", name(&l)),
            },
        ),
    }
}

/// On Discord, when the speaker's own line is the newest, it adds to it.
fn adding(context: &Context, entity: &Entity) -> bool {
    let last = context.conversation.last();
    context.channel && last.is_some_and(|l| l.actor_id == entity.id)
}

/// A remembered line, "Name: words", as "Pip said: "words"" or, for my
/// own, "I said: "words"".
pub(super) fn said(text: &str, own: &str) -> String {
    match text.split_once(": ") {
        Some((who, words)) if who == own => format!("I said: \"{words}\""),
        Some((who, words)) => format!("{who} said: \"{words}\""),
        None => text.to_string(),
    }
}

/// The talk at this place that the speaker heard, oldest first, as
/// remembered lines. A line keeps the last few, bounded by lines and
/// characters; the answered line is the user message, so it is not
/// repeated here. Reflection remembers the whole talk.
pub(super) fn chat(context: &Context, entity: &Entity, part: Part) -> Vec<String> {
    let answer = part == Part::Line && !adding(context, entity);
    let skip = heard(context, entity).filter(|line| answer && !revisiting(context, entity, line));
    let own = name(&entity.id);
    let mut lines: Vec<String> = context
        .conversation
        .iter()
        .filter(|line| witnessed(entity, line))
        .filter(|line| !skip.is_some_and(|heard| std::ptr::eq(*line, heard)))
        .map(|line| said(&format!("{}: {}", name(&line.actor_id), line.text), &own))
        .collect();
    if part != Part::Line {
        return lines;
    }
    let start = lines.len().saturating_sub(CHAT_LINES);
    lines.drain(..start);
    while lines.len() > 1 && lines.iter().map(|l| l.chars().count() + 1).sum::<usize>() > CHAT_CHARS
    {
        lines.remove(0);
    }
    lines
}

/// Other speakers' lines the reply must not parrot. Its own lines are checked
/// by `repeat` as whole lines. The line answered is left out: an answer
/// may echo its question ("Ships for Signal Jetty leave from the east
/// quay."); only a whole-line copy of it is a repeat.
pub(super) fn others_lines(context: &Context, entity: &Entity) -> Vec<String> {
    let skip = heard(context, entity);
    context
        .conversation
        .iter()
        .filter(|line| line.actor_id != entity.id && witnessed(entity, line))
        .filter(|line| !skip.is_some_and(|heard| std::ptr::eq(*line, heard)))
        .map(|line| line.text.clone())
        .collect()
}

/// Arrange the view for the system message: here and now, then what I know
/// and want, what is between me and the person I face, and the talk I
/// remember, each as its own paragraph. No labels.
pub(super) fn frame(
    context: &Context,
    entity: &Entity,
    part: Part,
    lines: Vec<(Section, String)>,
    mentions: Vec<String>,
) -> Vec<(Section, String)> {
    let between = if part == Part::Line {
        super::between::lines(context, entity)
    } else {
        Vec::new()
    };
    // A fact shown in our history is not said twice.
    let once = |(section, text): (Section, String)| {
        let text = between
            .iter()
            .fold(text, |t, line| t.replace(line.as_str(), ""));
        let text = text.split_whitespace().collect::<Vec<_>>().join(" ");
        (!text.is_empty()).then_some((section, text))
    };
    let (known, mut out): (Vec<_>, Vec<_>) = lines
        .into_iter()
        .partition(|(section, _)| matches!(section, Section::Facts | Section::Inner));
    let partner = context
        .outcome
        .as_ref()
        .filter(|o| part == Part::Line && o.card.kind == "talk" && !context.channel)
        .and_then(|_| listener(context, &entity.id))
        .map(|id| name(&id));
    let satisfied = partner.is_some()
        && super::observations::light_plan(context, &entity.id).is_some()
        && super::observations::fuel_satisfied(context, &entity.id);
    if partner.is_some() && entity.perception.is_some() {
        if let Some(likes) =
            super::channel::forest_data()["people"][&entity.id]["tastes"]["likes"].as_str()
        {
            out.push((Section::Inner, format!("I like {}.", likes.to_lowercase())));
        }
    }
    let handoff = satisfied && station_talk::paths(context, entity).is_some()
        || super::observations::stowed_lamp(context, &entity.id);
    let mut offers = std::collections::BTreeSet::new();
    let known: Vec<_> = known
        .into_iter()
        .filter_map(once)
        .filter(|(section, text)| {
            if !(satisfied || handoff) || *section != Section::Facts {
                return true;
            }
            !text.contains("Touches:")
                && !text.starts_with("Lamp: ")
                && !(text.contains(&name("oil"))
                    && (text.starts_with("Oil flask:")
                        || text.starts_with("If ")
                        || text.starts_with("No item ")
                        || text.contains("trade")))
        })
        .filter_map(|(section, text)| {
            let offer = partner
                .as_deref()
                .filter(|_| section == Section::Facts)
                .and_then(|who| person::talk_fact(&text, who));
            match offer {
                Some(_) if handoff => None,
                Some(fact) => offers.insert(fact.clone()).then_some((section, fact)),
                None => Some((section, text)),
            }
        })
        .collect();
    // A reserved fact I already witnessed is not said twice.
    let fresh: Vec<_> = mentions
        .into_iter()
        .filter(|fact| !known.iter().any(|(_, text)| text.contains(fact.as_str())))
        .map(|fact| {
            (
                Section::Facts,
                format!("Something I know and can bring up if it fits the conversation: {fact}"),
            )
        })
        .collect();
    let known: Vec<_> = known.into_iter().chain(fresh).collect();
    let between = between.iter().map(|l| (Section::Conversation, l.clone()));
    let chat = chat(context, entity, part)
        .into_iter()
        .map(|l| (Section::Conversation, l));
    let goal = goal(context, entity, part)
        .into_iter()
        .map(|l| (Section::Conversation, l));
    for block in [known, between.collect(), chat.collect(), goal.collect()] {
        if !block.is_empty() {
            out.push((Section::Now, String::new()));
            out.extend(block);
        }
    }
    if part == Part::Line && entity.perception.is_none() {
        if let Some(plan) = super::observations::light_plan(context, &entity.id) {
            out.push((Section::Directions, plan.into()));
        }
    }
    out
}

fn goal(context: &Context, entity: &Entity, part: Part) -> Option<String> {
    let talk = context
        .outcome
        .as_ref()
        .is_some_and(|o| o.card.kind == "talk");
    if !(talk && !context.channel && applies(context, entity, part)) {
        return None;
    }
    if let Some(lit) = entity.desire.as_ref().and_then(|d| d.lit) {
        let holding = already_have(context, entity, "lamp");
        let flame = context
            .outcome
            .as_ref()?
            .observations
            .iter()
            .find(|o| o.id == "lamp-flame")
            .map(|o| o.value);
        if holding && flame == Some(lit) {
            return None;
        }
        let state = if lit { "lit" } else { "unlit" };
        let need = if holding {
            format!("I have the lamp. I want it {state}.")
        } else {
            format!("I want to have the lamp {state}.")
        };
        return Some(format!("What I want from this talk: {need}"));
    }
    match &entity.goal {
        Some(goal) => {
            let text = goal.text.trim().trim_end_matches('.').trim();
            let after = goal
                .after
                .as_deref()
                .map(|a| a.trim().trim_end_matches('.').trim());
            if matches!(goal.kind, GoalKind::Want) && already_have(context, entity, text) {
                return after
                    .filter(|a| !a.is_empty())
                    .map(|a| format!("Still to do after this: {a}."));
            }
            let after = match after.filter(|a| !a.is_empty()) {
                Some(a) => format!(" Still to do after this: {a}."),
                None => String::new(),
            };
            (!text.is_empty()).then(|| match goal.kind {
                GoalKind::Want => format!("What I want from this talk: {text}.{after}"),
                GoalKind::Taken => format!("I've taken it on: {text}."),
            })
        }
        None => {
            top_want(context, entity).map(|want| format!("What I want from this talk: {want}."))
        }
    }
}

fn already_have(context: &Context, entity: &Entity, text: &str) -> bool {
    context.outcome.as_ref().is_some_and(|o| {
        o.items.iter().filter(|i| i.holder == entity.id).any(|i| {
            let label = name(&i.id);
            text.eq_ignore_ascii_case(&label) || text.eq_ignore_ascii_case(&person::the(&label))
        })
    })
}

pub(super) fn top_want(context: &Context, entity: &Entity) -> Option<String> {
    let said = entity
        .facts
        .iter()
        .find_map(|f| f.strip_prefix("I want "))
        .map(|want| {
            let want = want.replace(" I would be glad of your help.", "");
            want.trim().trim_end_matches('.').trim().to_string()
        })
        .filter(|want| !want.is_empty() && !already_have(context, entity, want));
    said.or_else(|| {
        let desire = entity.desire.as_ref()?;
        let holding = |item: &String| {
            context.outcome.as_ref().is_some_and(|o| {
                o.items
                    .iter()
                    .any(|i| &i.id == item && i.holder == entity.id)
                    || o.avatars
                        .iter()
                        .any(|a| a.id == entity.id && a.holding.contains(item))
            })
        };
        if let Some(item) = desire.items.iter().find(|item| !holding(item)) {
            return Some(person::the(&name(item)));
        }
        if let Some(place) = &desire.location {
            return Some(format!("to be at {}", name(place)));
        }
        let who = desire.avatars.first()?;
        Some(format!("to see {}", name(who)))
    })
}

/// Words no prompt holds any more, or mechanics a learning fact holds,
/// lowercased: a reply holding one reads a scaffold back, whatever its case.
pub(super) const SCAFFOLD: &[&str] = &[
    "what do you ask or offer now",
    "what i want from this talk:",
    "let your tastes guide your choice",
    "start from your own wish or a change you witnessed",
    "leave settled questions closed",
    "a brief agreement or refusal can settle it",
    "if it fits the conversation",
    "what i know:",
    "recent talk here",
    "between us:",
    "my next words are fresh",
    "helped reach my goal",
    "measured attempt",
    "introduce yourself to the traveler in your own words",
];

/// Whether a lowercased reply reads back a prompt label, in any case.
pub(super) fn reads_label(lower: &str, label: &str) -> bool {
    lower.contains(&label.to_lowercase())
}

/// Whether a fact is what the speaker learned about its own approaches
/// (`learningFacts` in learning.mjs): planning, not something to say.
pub(super) fn strategy(fact: &str) -> bool {
    fact.contains(" measured attempt")
        || fact.contains("This approach helped reach my goal")
        || fact.contains("This was my first measured try")
        || (fact.starts_with("I tried ") && fact.contains(" while seeking "))
        || (fact.starts_with("I expected ")
            && (fact.contains(" to agree. ") || fact.contains(" to decline. ")))
}

/// The one command a spoken line's system turn carries (owner, 2026-11-04).
/// Without it a chat model continues my first-person view as narration
/// ("I tilt the Lamp…"); with it Luna's clean speech rose from 5 to 14 of
/// 20 lines, with no assistant voice or echo. It must stay a command: "What
/// you write is what you say aloud." did not work.
pub(super) const SAY_ALOUD: &str = "Reply with only what you say aloud, in one or two sentences that ask, answer, offer or refuse something.";
const OPEN_TALK: &str = "Speak from what matters to you now. Leave settled questions closed.";
const INITIATE_TALK: &str = "Speak first. Start from your own wish or a change you witnessed.";
pub(super) const ANSWER_TALK: &str = "Respond in your own words. Answer a request directly. A brief agreement or refusal can settle it.";
const DIRECT: &str = "One short sentence of everyday speech. Let your tastes guide your choice without reciting them. Trust current observations over claims. No invented reasons or details, narration or recap.";
const NANO_DELIVERY: &str = "Say your line. If delivery matters, you can start with (I whisper.), (I sigh.), or (I laugh.).";
pub(super) const FOLLOW_UP: &str =
    "You wait a moment. What do you add to what you just said? One short sentence.";

/// Who I am, then the one command, for a speaking voice. A body-language or
/// emoji voice keeps its own reply shape.
fn system(context: &Context, entity: &Entity) -> String {
    let voice = super::system_voice(entity, Part::Line);
    if voice.starts_with("You are ") {
        let actor = super::grounding::acting_avatar(context);
        let talk = context.outcome.as_ref().filter(|o| {
            !context.channel
                && context.elysium_introducer.is_none()
                && o.card.kind == "talk"
                && (actor == entity.id || o.card.target.as_deref() == Some(&entity.id))
        });
        if let Some(target) = talk.and_then(|o| o.card.target.as_deref()) {
            let other = if actor == entity.id { target } else { actor };
            let cue = match heard(context, entity) {
                None if context.no_fresh_opener => INITIATE_TALK,
                Some(line) if !revisiting(context, entity, line) => ANSWER_TALK,
                _ => OPEN_TALK,
            };
            let focus = station_talk::focus(context, entity, other);
            return format!(
                "{voice}\nSpeak directly to {} as “you”. {DIRECT} {focus}{cue}",
                name(other)
            );
        }
        format!("{voice} {SAY_ALOUD}")
    } else {
        voice
    }
}

pub(super) fn messages(context: &Context, entity: &Entity) -> super::Prompt {
    let assistant = [
        super::own_view(entity, Part::Line),
        super::transcript(context, entity, Part::Line),
    ]
    .join("\n\n");
    let lone = lone(context, entity);
    let mut system = if lone {
        super::system_voice(entity, Part::Line)
    } else {
        system(context, entity)
    };
    if context.shared_voice_delivery
        && entity.id != super::grounding::acting_avatar(context)
        && kind(&entity.id, "avatar")
        && super::expression::of(entity) == super::expression::Mode::Speech
    {
        if let Some(voice) = system.strip_suffix(SAY_ALOUD) {
            system.truncate(voice.len());
        } else {
            system.push(' ');
        }
        system.push_str(NANO_DELIVERY);
    }
    if context.elysium_introducer.as_deref() == Some(entity.id.as_str()) {
        system.push(' ');
        system.push_str(elysium::SELF_INTRODUCTION);
    }
    super::Prompt {
        system,
        lead: match lone {
            true => place(context, &assistant),
            false => String::new(),
        },
        assistant,
        user: user(context, entity),
    }
}

/// The context with the actor's fresh line added to the table talk, so the
/// Talk target answers it. Everyone voiced this turn heard it. The line was
/// generated and validated on this server this turn, after the browser's
/// lines were verified (`untrusted::trusted`), so it needs no envelope.
pub(super) fn copy_context(context: &Context) -> Option<Context> {
    Some(context.clone())
}

pub(super) fn with_line(context: &Context, actor: &str, text: &str) -> Option<Context> {
    let mut next = copy_context(context)?;
    let mut witnesses = context.speakers.clone();
    if !witnesses.iter().any(|id| id == actor) {
        witnesses.push(actor.to_string());
    }
    next.conversation.push(SpokenLine {
        witnesses: Some(witnesses),
        actor_id: actor.to_string(),
        text: text.to_string(),
        signed: None,
        ..Default::default()
    });
    Some(next)
}

/// The part of the scene kept for the Talk target's reply: the actor
/// finishes within the first 55%, so at the hosted 22 s the reply always
/// has about 10 s.
pub(super) fn reply_reserve(scene: std::time::Duration) -> std::time::Duration {
    scene * 45 / 100
}

/// The Talk target who answers the actor's line this turn, when both speak.
pub(super) fn reply_target(context: &Context, voiced: &[String]) -> Option<(String, String)> {
    let actor = super::grounding::acting_avatar(context);
    reply_target_for(context, voiced, actor)
}

pub(super) fn reply_target_for(
    context: &Context,
    voiced: &[String],
    actor: &str,
) -> Option<(String, String)> {
    let card = &context.outcome.as_ref()?.card;
    let target = card.target.as_deref()?;
    (card.kind == "talk"
        && target != actor
        && voiced.iter().any(|id| id == actor)
        && voiced.iter().any(|id| id == target))
    .then(|| (actor.to_string(), target.to_string()))
}

#[cfg(test)]
mod tests {
    use super::super::tests::{context, serve, solo_departure, stem_of, stem_reply, test_config};
    use super::super::{complete_selected, prose, transcript, valid, Check, VoiceSettings};
    use super::*;
    use axum::{routing::post, Json, Router};
    use serde_json::{json, Value};
    use std::{
        collections::BTreeMap,
        sync::{Arc, Mutex},
        time::Duration,
    };

    /// Vale talks with Pip at the station, both present.
    fn talk() -> Context {
        let mut c = context();
        c.scenery = false;
        c.focus = None;
        c.outcome = Some(solo_departure());
        let outcome = c.outcome.as_mut().unwrap();
        outcome.avatars[1].travel = None;
        outcome.avatars[1].location = "station".into();
        for item in &mut outcome.items {
            if item.holder == "moth" {
                item.location = "station".into();
            }
        }
        outcome.card.kind = "talk".into();
        outcome.card.target = Some("moth".into());
        assert!(valid(&c));
        c
    }

    #[test]
    fn a_talk_answers_the_partner_and_keeps_bystanders_in_memory() {
        let mut c = talk();
        c.entities[0].perception = Some(Default::default());
        let c = with_line(&c, "keeper", "Did the boat leave?").unwrap();
        let opener = messages(&c, &c.entities[0]);
        assert!(opener.system.ends_with(OPEN_TALK));
        assert!(opener.system.contains("Speak directly to Pip as “you”"));
        assert!(opener.assistant.contains("Did the boat leave?"));
        assert!(!opener.user.contains("Did the boat leave?"));
        let c = with_line(&c, "vale", "Do you need a light?").unwrap();
        let reply = messages(&c, &c.entities[3]);
        assert!(reply.system.ends_with(ANSWER_TALK));
        assert!(reply.system.contains("Speak directly to Vale as “you”"));
        assert!(reply.user.contains("Do you need a light?"));
        assert!(!reply.assistant.contains("Do you need a light?"));
        let c = with_line(&c, "moth", "Can I borrow yours?").unwrap();
        let c = with_line(&c, "keeper", "Time to go.").unwrap();
        let follow_up = messages(&c, &c.entities[0]);
        assert!(follow_up.system.ends_with(OPEN_TALK));
        assert!(follow_up.assistant.contains("Can I borrow yours?"));
    }

    #[test]
    fn an_intervening_play_moves_the_last_offer_into_history() {
        let c = with_line(&talk(), "moth", "Can I borrow yours?").unwrap();
        let mut c = super::super::untrusted::signed(&c);
        c.turn += 1;
        assert!(messages(&c, &c.entities[0])
            .user
            .contains("Can I borrow yours?"));
        c.turn += 1;
        let p = messages(&c, &c.entities[0]);
        assert!(p.assistant.contains("Can I borrow yours?"));
        assert!(!p.user.contains("Can I borrow yours?"));
        assert!(p.system.ends_with(OPEN_TALK));
    }

    #[test]
    fn returning_to_pip_after_a_side_conversation_revisits_their_words() {
        let mut c = talk();
        c.entities[0].perception = Some(Default::default());
        let c = with_line(&c, "moth", "Can I borrow yours?").unwrap();
        let c = with_line(&c, "vale", "Do you have oil?").unwrap();
        assert!(heard(&c, &c.entities[0]).is_none());
        let mut c = with_line(&c, "keeper", "There's some left.").unwrap();
        let p = messages(&c, &c.entities[0]);
        assert_eq!(p.user, "You face Pip again. What do you say?");
        assert!(p.assistant.contains("There's some left."));
        assert!(p.assistant.contains("Can I borrow yours?"));
        c.conversation[0].witnesses = Some(vec!["moth".into()]);
        assert!(heard(&c, &c.entities[0]).is_none());
    }

    #[test]
    fn talk_describes_a_trade_once_without_losing_the_gift_decision() {
        let mut c = talk();
        let out = c.outcome.as_mut().unwrap();
        out.items
            .iter_mut()
            .find(|i| i.id == "lamp")
            .unwrap()
            .holder = "vale".into();
        out.avatars[1].holding.retain(|id| id != "lamp");
        out.avatars[0].holding.push("lamp".into());
        c.entities[3].perception = Some(Default::default());
        c.entities[3].facts = vec![
            "If Vale asked me for Black cloth, I would refuse to give it.".into(),
            "I would trade my Black cloth for Lamp.".into(),
            "I would accept Lamp from Vale in trade for my Black cloth now.".into(),
            "If Vale offered me Lamp, I would take it.".into(),
        ];
        let c = with_line(&c, "vale", "Would you like my lamp?").unwrap();
        let pip = messages(&c, &c.entities[3]);
        assert_eq!(
            pip.assistant
                .matches("I'd trade my Black cloth for the Lamp.")
                .count(),
            1
        );
        assert!(pip.assistant.contains("I won't give the Black cloth away."));
        assert!(pip
            .assistant
            .contains("I'd take the Lamp if Vale offered it."));
        assert!(!pip.assistant.contains("for Lamp"));
        assert!(!messages(&c, &c.entities[0]).assistant.contains("I'd trade"));
        assert!(!super::super::promise::kept(
            "I will give you the Black cloth.",
            &c,
            "moth"
        ));
    }

    #[test]
    fn receiving_a_lamp_resolves_the_want_but_not_the_next_step() {
        let mut c = talk();
        c.entities[3].goal = Some(Goal {
            kind: GoalKind::Want,
            text: "the Lamp".into(),
            after: None,
        });
        assert!(goal(&c, &c.entities[3], Part::Line).is_none());
        c.entities[3].goal.as_mut().unwrap().text = "the Lamp lit".into();
        assert!(goal(&c, &c.entities[3], Part::Line)
            .unwrap()
            .contains("the Lamp lit"));
        c.entities[3].facts.push("I want the Lamp.".into());
        assert_ne!(top_want(&c, &c.entities[3]).as_deref(), Some("the Lamp"));
    }

    #[test]
    fn a_request_for_light_survives_a_handoff_until_the_lamp_burns() {
        let mut c = talk();
        c.entities[0].perception = Some(Default::default());
        c.entities[2].facts = vec!["Has oil; unlit.".into()];
        c.entities[3].perception = Some(Default::default());
        c.entities[3].desire.as_mut().unwrap().lit = Some(true);
        c.outcome
            .as_mut()
            .unwrap()
            .observations
            .push(super::super::observations::Observation {
                id: "lamp-flame".into(),
                value: false,
            });
        assert!(valid(&c));
        c.entities[0].desire.as_mut().unwrap().items.clear();
        c.outcome.as_mut().unwrap().avatars[1].held_item = Some("lamp".into());
        let vale = messages(&c, &c.entities[0]);
        assert!(
            vale.assistant.contains("lights itself in a dark room"),
            "{}",
            vale.assistant
        );
        assert!(vale
            .assistant
            .contains("I like interesting routes and a decent bargain."));
        assert!(vale.system.contains("Your companion has the lamp"));
        c.entities[1]
            .facts
            .push("Paths visible now: Black pond.".into());
        let mut c = with_line(&c, "vale", "Mind the glass, it's hot.").unwrap();
        let pip = messages(&c, &c.entities[3]);
        assert!(pip.user.contains("it's hot"));
        assert!(!pip.assistant.contains("it's hot"));
        assert!(pip.assistant.contains("I like warm light"));
        assert!(pip.assistant.contains("I have the lamp. I want it lit."));
        assert!(pip.assistant.contains("in a dark room"));
        assert!(!pip.assistant.contains("lead the way"));
        assert!(!pip.assistant.contains("bargain"));
        assert!(!messages(&c, &c.entities[0])
            .assistant
            .contains("I like warm light"));
        c.outcome.as_mut().unwrap().observations[0].value = true;
        assert!(!messages(&c, &c.entities[3])
            .assistant
            .contains("I want it lit."));
        c.entities[3].desire.as_mut().unwrap().items = vec!["cloth".into()];
        assert!(!valid(&c));
    }

    #[test]
    fn only_an_active_want_replaces_the_speakers_need_for_light() {
        let mut c = talk();
        let pip = &mut c.entities[3];
        let desire = pip.desire.as_mut().unwrap();
        desire.location = None;
        desire.lit = Some(true);
        pip.goal = Some(Goal {
            kind: GoalKind::Want,
            text: "the Lamp".into(),
            after: Some("I want the Lamp laid in Black pond.".into()),
        });
        assert!(!messages(&c, &c.entities[3])
            .assistant
            .contains("laid in Black pond"));
        c.outcome
            .as_mut()
            .unwrap()
            .observations
            .push(super::super::observations::Observation {
                id: "lamp-flame".into(),
                value: true,
            });
        assert!(goal(&c, &c.entities[3], Part::Line).is_none());
        let pip = &mut c.entities[3];
        let desire = pip.desire.as_mut().unwrap();
        desire.items.clear();
        desire.lit = None;
        desire.location = Some("pond".into());
        pip.goal = Some(Goal {
            kind: GoalKind::Want,
            text: "the Lamp laid in Black pond".into(),
            after: None,
        });
        let pip = messages(&c, &c.entities[3]);
        assert!(pip.assistant.contains("the Lamp laid in Black pond"));
        assert!(!pip.assistant.contains("I want it lit"));
        assert!(!messages(&c, &c.entities[0])
            .assistant
            .contains("laid in Black pond"));
        c.entities[3].goal = None;
        assert!(goal(&c, &c.entities[3], Part::Line)
            .unwrap()
            .contains("to be at Black pond"));
    }

    #[test]
    fn an_absent_opener_leaves_the_last_question_in_history() {
        let mut c = with_line(&talk(), "vale", "Will you trade?").unwrap();
        c.no_fresh_opener = true;
        let pip = messages(&c, &c.entities[3]);
        assert!(pip.assistant.contains("Vale said: \"Will you trade?\""));
        assert_eq!(pip.user, "You face Vale. What do you say?");
        assert!(pip.system.ends_with(INITIATE_TALK));
        assert!(!pip.assistant.contains(INITIATE_TALK));
        assert!(!pip.assistant.contains(DIRECT));
    }

    #[test]
    fn a_talk_ends_the_view_on_my_goal_for_it() {
        let mut c = talk();
        let vale = c.entities.iter_mut().find(|e| e.id == "vale").unwrap();
        vale.facts
            .push("I want the Bell given to Pip. I would be glad of your help.".into());
        assert!(valid(&c));
        let prompt = messages(&c, super::super::entity(&c, "vale"));
        let view = prose(&prompt.assistant);
        let goal = "What I want from this talk: the Bell given to Pip.";
        assert_eq!(view.matches(goal).count(), 1, "{view}");
        assert!(!view.contains("glad of your help"), "{view}");
        assert!(view.split("\n\n").any(|p| p == goal), "{view}");
        let pip = prose(&messages(&c, super::super::entity(&c, "moth")).assistant);
        assert!(!pip.contains(goal), "{pip}");
        assert!(
            pip.ends_with("What I want from this talk: to be at Black pond."),
            "{pip}"
        );
        c.outcome.as_mut().unwrap().card.kind = "wait".into();
        let waiting = prose(&messages(&c, super::super::entity(&c, "vale")).assistant);
        assert!(!waiting.contains("What I want from this talk"), "{waiting}");
    }

    #[test]
    fn a_talk_goal_from_the_browser_names_my_want_or_the_quest_i_took() {
        let mut c = talk();
        let vale = c.entities.iter_mut().find(|e| e.id == "vale").unwrap();
        vale.facts.push("I want the Bell given to Pip.".into());
        vale.goal = Some(super::Goal {
            kind: super::GoalKind::Taken,
            text: "bring Pip to Black pond".into(),
            after: None,
        });
        let pip = c.entities.iter_mut().find(|e| e.id == "moth").unwrap();
        pip.goal = Some(super::Goal {
            kind: super::GoalKind::Want,
            text: "to see the Oak, at Black pond.".into(),
            after: Some("I want the Bell brought to Black pond.".into()),
        });
        assert!(valid(&c));
        let view = prose(&messages(&c, super::super::entity(&c, "vale")).assistant);
        assert!(
            view.ends_with("I've taken it on: bring Pip to Black pond."),
            "{view}"
        );
        assert!(!view.contains("What I want from this talk"), "{view}");
        let pip = prose(&messages(&c, super::super::entity(&c, "moth")).assistant);
        assert!(
            pip.ends_with("What I want from this talk: to see the Oak, at Black pond. Still to do after this: I want the Bell brought to Black pond."),
            "{pip}"
        );
        c.outcome.as_mut().unwrap().card.kind = "wait".into();
        let waiting = prose(&messages(&c, super::super::entity(&c, "vale")).assistant);
        assert!(!waiting.contains("taken it on"), "{waiting}");
    }

    #[test]
    fn a_talk_goal_arrives_as_json_and_rejects_an_unknown_kind() {
        let goal: super::super::Goal =
            serde_json::from_value(json!({"kind": "taken", "text": "bring Pip to Black pond"}))
                .unwrap();
        assert_eq!(goal.kind, super::GoalKind::Taken);
        assert!(
            serde_json::from_value::<super::super::Goal>(json!({"kind": "hope", "text": "x"}))
                .is_err()
        );
    }

    #[test]
    fn exchange_results_keep_earlier_promises_as_memory_not_the_reply_cue() {
        let mut c = talk();
        c.conversation = vec![SpokenLine {
            signed: None,
            witnesses: Some(vec!["vale".into(), "moth".into()]),
            actor_id: "moth".into(),
            text: "You can borrow my lamp.".into(),
            ..Default::default()
        }];
        for verb in ["ask", "give", "trade"] {
            let card = &mut c.outcome.as_mut().unwrap().card;
            card.kind = verb.into();
            card.item = Some("lamp".into());
            card.receive = (verb == "trade").then(|| "bell".into());
            for accepted in [false, true] {
                c.outcome.as_mut().unwrap().card.accepted = Some(accepted);
                assert!(valid(&c));
                let prompt = messages(&c, super::super::entity(&c, "vale"));
                assert_eq!(prompt.user, "You face Pip. What do you say?");
                assert!(prompt
                    .assistant
                    .contains("Pip said: \"You can borrow my lamp.\""));
                assert!(heard(&c, super::super::entity(&c, "moth")).is_none());
            }
        }
        c.outcome.as_mut().unwrap().card.kind = "talk".into();
        assert_eq!(
            heard(&c, super::super::entity(&c, "vale")).unwrap().text,
            "You can borrow my lamp."
        );
    }

    #[test]
    fn a_resident_speaking_alone_after_a_play_faces_the_actor() {
        let mut c = talk();
        c.speakers = vec!["moth".into()];
        for (verb, accepted) in [("give", false), ("trade", false), ("give", true)] {
            let card = &mut c.outcome.as_mut().unwrap().card;
            card.kind = verb.into();
            card.item = Some("lamp".into());
            card.receive = (verb == "trade").then(|| "bell".into());
            card.accepted = Some(accepted);
            let prompt = messages(&c, super::super::entity(&c, "moth"));
            assert_eq!(
                prompt.user, "You face Vale. What do you say?",
                "{verb} {accepted}"
            );
            assert_eq!(prompt.lead, "");
            assert!(prompt.system.ends_with(SAY_ALOUD), "{}", prompt.system);
        }
        for (id, shape) in [("skull", "body language"), ("whiskerwind", "symbols only")] {
            let text = serde_json::to_string(&c)
                .unwrap()
                .replace("\"moth\"", &format!("{id:?}"));
            let gesture: Context = serde_json::from_str(&text).unwrap();
            let prompt = messages(&gesture, super::super::entity(&gesture, id));
            assert!(prompt.system.contains(shape), "{}", prompt.system);
            assert_eq!(prompt.user, "You face Vale.", "{id}");
        }
        c.speakers = vec!["vale".into()];
        c.outcome.as_mut().unwrap().card.kind = "wait".into();
        let prompt = messages(&c, super::super::entity(&c, "vale"));
        assert_eq!(prompt.user, format!("You wait a moment. {THINK}"));
        assert!(prompt
            .lead
            .starts_with("You are standing in Empty station."));
        assert!(!prompt.system.contains(SAY_ALOUD));
    }

    #[test]
    fn shared_nano_residents_can_choose_one_delivery_cue() {
        let mut c = talk();
        let resident =
            |context: &Context| messages(context, super::super::entity(context, "moth")).system;
        assert!(!resident(&c).contains(NANO_DELIVERY));
        c.shared_voice_delivery = true;
        c.acting_avatar = Some("vale".into());
        assert!(resident(&c).ends_with(NANO_DELIVERY));
        assert!(!resident(&c).contains(SAY_ALOUD));
        assert!(!messages(&c, super::super::entity(&c, "vale"))
            .system
            .contains(NANO_DELIVERY));
    }

    /// A provider whose replies take `delay(stem)` before they come back.
    fn slow_provider(seen: Arc<Mutex<Vec<Value>>>, delay: fn(&str) -> u64) -> Router {
        Router::new().route(
            "/chat/completions",
            post(move |Json(body): Json<Value>| {
                let seen = seen.clone();
                async move {
                    seen.lock().unwrap().push(body.clone());
                    let stem = stem_of(&body);
                    tokio::time::sleep(Duration::from_millis(delay(&stem))).await;
                    let text = match stem.as_str() {
                        "Vale:" => "The clock stopped again, Pip.".into(),
                        _ => stem_reply(&stem),
                    };
                    Json(json!({"model":body["model"],"choices":[{"message":{"content":text},"finish_reason":"stop"}]}))
                }
            }),
        )
    }

    fn quick() -> VoiceSettings {
        VoiceSettings {
            call_timeout: Duration::from_millis(1000),
            scene_timeout: Duration::from_millis(1000),
            parallel: 4,
            ..VoiceSettings::hosted()
        }
    }

    fn pip_requests(seen: &Mutex<Vec<Value>>) -> Vec<Value> {
        let seen = seen.lock().unwrap();
        seen.iter()
            .filter(|r| stem_of(r) == "Pip:")
            .cloned()
            .collect()
    }

    /// A slow actor beside a bystander that never answers still leaves the
    /// Talk target time to reply: it starts once the actor's line is in.
    #[tokio::test]
    async fn a_slow_actor_still_leaves_the_target_time_to_reply() {
        let seen = Arc::new(Mutex::new(Vec::new()));
        let (address, server) = serve(slow_provider(seen.clone(), |stem| match stem {
            "Vale:" => 400,
            "Pip:" => 300,
            _ => 5_000,
        }))
        .await;
        let ids = vec!["vale".to_string(), "moth".into(), "lamp".into()];
        let result = complete_selected(
            &test_config(address),
            &talk(),
            &BTreeMap::new(),
            &quick(),
            &ids,
            false,
            None,
        )
        .await
        .unwrap();
        let spoke: Vec<_> = result["entries"]
            .as_array()
            .unwrap()
            .iter()
            .map(|e| e["id"].as_str().unwrap().to_string())
            .collect();
        assert_eq!(spoke, ["vale", "moth"]);
        let pip = pip_requests(&seen);
        assert_eq!(pip.len(), 1);
        let heard = super::super::tests::turn_of(&pip[0], "user");
        assert_eq!(
            heard,
            "Vale says, \u{201c}The clock stopped again, Pip.\u{201d}"
        );
        server.abort();
    }

    /// With no line from the actor this turn, the target does not answer
    /// one from an earlier turn.
    #[tokio::test]
    async fn a_resident_responds_without_an_opener_from_this_turn() {
        let seen = Arc::new(Mutex::new(Vec::new()));
        let (address, server) = serve(slow_provider(seen.clone(), |stem| match stem {
            "Vale:" => 5_000,
            _ => 0,
        }))
        .await;
        let mut c = talk();
        c.conversation = vec![SpokenLine {
            signed: None,
            witnesses: Some(vec!["vale".into(), "moth".into()]),
            actor_id: "vale".into(),
            text: "An old question from yesterday.".into(),
            ..Default::default()
        }];
        let ids = vec!["vale".to_string(), "moth".into()];
        let started = tokio::time::Instant::now();
        let result = complete_selected(
            &test_config(address),
            &c,
            &BTreeMap::new(),
            &quick(),
            &ids,
            false,
            None,
        )
        .await;
        let result = result.unwrap();
        assert_eq!(result["entries"].as_array().unwrap().len(), 1);
        assert_eq!(result["entries"][0]["id"], "moth");
        assert!(started.elapsed() < Duration::from_millis(900));
        let pip = pip_requests(&seen);
        assert_eq!(pip.len(), 1);
        assert!(!super::super::tests::turn_of(&pip[0], "user").contains("yesterday"));
        server.abort();
    }

    /// Strategy lines are planning, not speech: a line's prompt leaves them
    /// out, and a reply that says them anyway reads the mechanics back.
    #[test]
    fn strategy_lines_stay_out_of_speech() {
        let mut c = talk();
        let lines = [
            "I tried waiting while seeking Lamp. My goal is still open. I had 1 earlier attempt at waiting to compare.",
            "Asking Vale for Lamp: 1 measured attempt. This approach helped reach my goal 0 times.",
            "I expected Vale to agree. Vale declined. I will give them time and talk first.",
        ];
        c.entities[3]
            .facts
            .extend(lines.iter().map(|l| l.to_string()));
        let pip = &c.entities[3];
        let prompt = transcript(&c, pip, Part::Line);
        for line in lines {
            assert!(strategy(line));
            assert!(!prompt.contains(line), "{line}");
        }
        assert!(!strategy("Holding the black cloth."));
        let check = Check::new(&c, pip, Part::Line);
        assert_eq!(
            check.clean(
                "My goal is still open. This approach helped reach my goal 0 times.",
                true
            ),
            Err("echoed brief")
        );
    }

    /// A scaffold's words, in any case, are a read-back; "here" in speech
    /// is not.
    #[test]
    fn scaffold_words_in_any_case_are_read_back() {
        let c = talk();
        let check = Check::new(&c, &c.entities[0], Part::Line);
        for leak in [
            "what i know: the clock stopped.",
            "If it fits the conversation, I'd say the clock stopped.",
            "Recent talk here was all about the clock.",
            "What I want from this talk: the clock.",
        ] {
            assert_eq!(check.clean(leak, true), Err("echoed brief"), "{leak}");
        }
        let fine = "Come over here: the clock stopped.";
        assert_eq!(check.clean(fine, true), Ok(fine.into()));
    }

    /// An answer may echo its question; parroting someone else, or the
    /// whole question, is still a repeat.
    #[test]
    fn an_answer_may_echo_the_question() {
        let mut c = talk();
        let all = Some(vec!["vale".to_string(), "moth".into(), "keeper".into()]);
        c.conversation = vec![
            SpokenLine {
                signed: None,
                witnesses: all.clone(),
                actor_id: "keeper".into(),
                text: "The night boats for the far shore are late again.".into(),
                ..Default::default()
            },
            SpokenLine {
                signed: None,
                witnesses: all,
                actor_id: "vale".into(),
                text: "Which boats for the far shore leave from the east quay, Pip?".into(),
                ..Default::default()
            },
        ];
        let pip = &c.entities[3];
        let check = Check::new(&c, pip, Part::Line);
        let answer = "Boats for the far shore leave from the east quay.";
        assert_eq!(check.clean(answer, true), Ok(answer.into()));
        assert_eq!(
            check.clean("The night boats for the far shore are late.", true),
            Err("repeat")
        );
        assert_eq!(
            check.clean(
                "Which boats for the far shore leave from the east quay, Pip?",
                true
            ),
            Err("repeat")
        );
    }
}
