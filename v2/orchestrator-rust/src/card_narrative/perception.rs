//! What a character notices this moment (P3), in its own words: where it
//! has just come from, one authored line of the place, what it holds, the
//! one or two changes the narrator ranked as most about it, a pull toward
//! its want, and last the person it is talking with. No rosters, no exit
//! lists and no "I'm at". The narrator chooses (perception.mjs); this words.
use super::{
    custody, kind, name, observations, person, profiles, seed_sentence, sentence, Context, Entity,
    Section,
};
use serde::{Deserialize, Serialize};

/// The narrator's choice for one speaker. Every field is optional, because
/// a tab from an older release sends none of it.
#[derive(Clone, Debug, Default, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub(super) struct Perception {
    /// Indices into the scene's events, the most involving first.
    #[serde(default)]
    pub changes: Vec<usize>,
    #[serde(default)]
    pub arrival: Option<Arrival>,
    /// A place my want points to, one path away.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub pull: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub seen: Option<Seen>,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub(super) struct Seen {
    pub of: String,
    pub at: String,
}

/// My latest arrival compared with the visit before it.
#[derive(Clone, Debug, Default, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub(super) struct Arrival {
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub first: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub gone: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub came: Option<String>,
}

/// About this many tokens (chars / 4) at most.
pub(super) const TOKENS: usize = 70;

pub(super) fn append_blocks(
    view: &mut Vec<(Section, String)>,
    context: &Context,
    entity: &Entity,
    p: &Perception,
) {
    let id = entity.id.as_str();
    let memory: Vec<_> = match &entity.place_evidence {
        Some(_) => entity
            .place_memory
            .iter()
            .map(|text| (Section::Memories, format!("What I remember here: {text}")))
            .collect(),
        None => entity
            .recall
            .iter()
            .flat_map(|r| super::recall::lines(context, entity, r))
            .map(|text| (Section::Memories, text))
            .collect(),
    };
    let plan = if observations::lamp_full(context, id) {
        let lit = context
            .outcome
            .as_ref()
            .and_then(|o| o.observations.iter().find(|v| v.id == "lamp-flame"))
            .is_some_and(|v| v.value);
        Some(if lit {
            "The lamp is lit and full."
        } else {
            "The lamp is full and unlit. It lights itself in dark rooms when carried in hand."
        })
    } else {
        observations::light_plan(context, id)
    };
    let directions = custody::facts(context, id)
        .into_iter()
        .chain(
            plan.or_else(|| observations::lamp_oil(context, id).map(|oil| oil.fact()))
                .map(str::to_owned),
        )
        .chain(super::dialogue_memory::observations(context, entity))
        .map(|line| (Section::Directions, line));
    let present: Vec<_> = custody::carrying(context, entity)
        .into_iter()
        .map(|line| (Section::Directions, line))
        .chain(custody::hand(context, id).map(|line| (Section::Now, line)))
        .chain(directions)
        .collect();
    if !memory.is_empty() {
        view.push((Section::Now, String::new()));
        view.extend(memory);
    }
    view.push((Section::Now, String::new()));
    view.extend(present);
    super::card_exchange::focus(context, entity, view);
    view.extend(lines(context, entity, p));
}

pub(super) fn valid(context: &Context, p: &Perception) -> bool {
    let entity = |id: &String| ["avatar", "item"].iter().any(|k| kind(id, k));
    p.changes.len() <= 2
        && p.changes.iter().all(|i| *i < context.events.len())
        && p.pull.as_ref().is_none_or(|id| kind(id, "location"))
        && p.seen
            .as_ref()
            .is_none_or(|s| entity(&s.of) && kind(&s.at, "location"))
        && p.arrival.as_ref().is_none_or(|a| {
            a.gone.as_ref().is_none_or(entity) && a.came.as_ref().is_none_or(entity)
        })
}

/// Ids this view names beyond the scene's own.
pub(super) fn named(p: &Perception) -> impl Iterator<Item = &String> {
    let arrival = p.arrival.iter().flat_map(|a| a.gone.iter().chain(&a.came));
    let seen = p.seen.iter().flat_map(|s| [&s.of, &s.at]);
    arrival.chain(&p.pull).chain(seen)
}

/// Keep the chosen events in step when unauthored ones are left out.
pub(super) fn reindex(p: &mut Perception, kept: &[bool]) {
    p.changes = p
        .changes
        .iter()
        .filter(|i| kept.get(**i) == Some(&true))
        .map(|i| kept[..*i].iter().filter(|k| **k).count())
        .collect();
}

/// One authored sense of the place: its `sense` line, or for now the first
/// sentence of its description when that is plainly a scene.
pub(super) fn anchor(place: &str) -> Option<String> {
    let profile = &profiles()[place];
    if let Some(sense) = profile["sense"].as_str() {
        return Some(sense.to_string());
    }
    let persona = profile["persona"].as_str()?;
    let first = persona.split_inclusive(". ").next()?.trim();
    let meta = ["This ", "A shared road", "Describe", "The keeper tells"];
    (first.ends_with('.') && first.len() <= 90 && !meta.iter().any(|m| first.starts_with(m)))
        .then(|| first.to_string())
}

fn used_detail(context: &Context, entity: &Entity, detail: &str) -> bool {
    if context.channel
        || context
            .outcome
            .as_ref()
            .is_none_or(|o| o.card.kind != "talk")
    {
        return false;
    }
    let detail = detail.to_lowercase();
    let overlaps = |line: &str| {
        let text = line.to_lowercase();
        detail
            .split(|c: char| !c.is_alphabetic())
            .filter(|w| w.chars().count() >= 5)
            .any(|w| super::mentions(&text, w))
    };
    if super::conversation::heard(context, entity)
        .is_some_and(|line| line.text.contains('?') && overlaps(&line.text))
    {
        return false;
    }
    context
        .conversation
        .iter()
        .rev()
        .filter(|line| super::witnessed(entity, line))
        .take(super::conversation::CHAT_LINES)
        .any(|line| line.actor_id == entity.id && overlaps(&line.text))
}

pub(super) fn talk_focus(context: &Context, entity: &Entity) -> &'static str {
    let mut seen = context
        .conversation
        .iter()
        .rev()
        .filter(|line| super::witnessed(entity, line))
        .take(super::conversation::CHAT_LINES);
    if !seen.any(|line| line.actor_id == entity.id) {
        return "";
    }
    if entity
        .perception
        .as_ref()
        .is_some_and(|p| !p.changes.is_empty())
    {
        return "React to the change you just noticed. ";
    }
    if !context.concealed.contains(&context.location)
        && entity.senses.is_empty()
        && anchor(&context.location).is_some_and(|detail| used_detail(context, entity, &detail))
    {
        return "You've mentioned the setting. Focus on the person this time. ";
    }
    "Revisit an earlier thought only to add something. "
}

/// "Pip, a moth" from the seed "Pip, a moth.", articles lowered.
fn who(context: &Context, id: &str) -> String {
    let seed = context
        .entities
        .iter()
        .find(|e| e.id == id)
        .and_then(|e| e.seed.clone())
        .unwrap_or_else(|| seed_sentence(id));
    let seed = seed.trim_end_matches('.');
    match ["The ", "A ", "An "].iter().find(|a| seed.starts_with(**a)) {
        Some(a) => format!("{}{}", a.to_lowercase(), &seed[a.len()..]),
        None => seed.to_string(),
    }
}

/// The pack's state sentences for things I or my listener hold, as
/// "My Lamp is burning." or "Vale's Lamp is unlit."
fn states(context: &Context, id: &str, listener: Option<&str>) -> Vec<String> {
    let Some(outcome) = &context.outcome else {
        return vec![];
    };
    let mut out: Vec<(String, Vec<String>)> = Vec::new();
    for fact in observations::facts(context)
        .as_array()
        .into_iter()
        .flatten()
    {
        let (Some(entity), Some(text)) = (fact["entity"].as_str(), fact["fact"].as_str()) else {
            continue;
        };
        let Some(item) = outcome.items.iter().find(|i| i.id == entity) else {
            continue;
        };
        if !custody::visible_item(context, id, entity) {
            continue;
        }
        let whose = if item.holder == context.location {
            "The".to_string()
        } else if item.holder == id {
            "My".to_string()
        } else if Some(item.holder.as_str()) == listener {
            format!("{}'s", name(&item.holder))
        } else {
            continue;
        };
        let text = text.trim_end_matches('.').trim_end_matches(" now");
        let subject = sentence(person::the(&name(entity)));
        let Some(state) = text.strip_prefix(&format!("{subject} is ")) else {
            continue;
        };
        let thing = subject.strip_prefix("The ").unwrap_or(&subject).to_string();
        let lead = format!("{whose} {thing}");
        match out.iter_mut().find(|(l, _)| *l == lead) {
            Some((_, all)) => all.push(state.to_string()),
            None => out.push((lead, vec![state.to_string()])),
        }
    }
    out.into_iter()
        .take(2)
        .map(|(lead, all)| format!("{lead} is {}.", person::list(&all)))
        .collect()
}

/// The thing I want, when someone here holds it.
fn wanted(context: &Context, entity: &Entity, id: &str) -> Option<String> {
    let outcome = context.outcome.as_ref()?;
    let desire = entity.desire.as_ref()?;
    desire.items.iter().find_map(|item| {
        let held = outcome.items.iter().find(|i| &i.id == item)?;
        custody::visible_holder(context, id, item)
            .is_some()
            .then(|| {
                format!(
                    "{} is holding {}.",
                    name(&held.holder),
                    person::the(&name(item))
                )
            })
    })
}

/// The view's last paragraph, my present, in at most `TOKENS` tokens: my
/// trip and arrival, the place, what I hold, then what changed, what I want
/// and where it pulls, and last my listener.
pub(super) fn lines(context: &Context, entity: &Entity, p: &Perception) -> Vec<(Section, String)> {
    let id = entity.id.as_str();
    let own = name(id);
    let listener = super::listener(context, id);
    let mut pinned: Vec<String> = Vec::new();
    let mine = context
        .outcome
        .iter()
        .flat_map(|o| &o.avatars)
        .find(|a| a.id == id);
    if let Some(t) = mine.and_then(|a| a.travel.as_ref()) {
        let with = match t.companions.as_slice() {
            [] => String::new(),
            c => format!(" with {}", super::names(c)),
        };
        pinned.push(match t.from == context.location {
            true => format!("I'm leaving {} for {}{with}.", name(&t.from), name(&t.to)),
            false => format!(
                "I've just come to {} from {}{with}.",
                name(&t.to),
                name(&t.from)
            ),
        });
    }
    let thing = |id: &str| match kind(id, "item") {
        true => sentence(person::the(&name(id))),
        false => name(id),
    };
    pinned.extend(
        p.arrival
            .as_ref()
            .and_then(|a| match (a.first, &a.gone, &a.came) {
                (true, ..) => Some("I've never been here before.".to_string()),
                (_, Some(gone), _) => Some(format!("{} was here last time I came.", thing(gone))),
                (_, _, Some(came)) => {
                    Some(format!("{} wasn't here last time I came.", thing(came)))
                }
                _ => None,
            }),
    );
    if !context.concealed.contains(&context.location) {
        if observations::light_plan(context, id).is_some() {
            let detail = (context.location == "station" && entity.senses.is_empty())
                .then(|| anchor(&context.location))
                .flatten()
                .and_then(|line| {
                    line.rsplit_once("; ")
                        .map(|(_, detail)| sentence(detail.into()))
                });
            pinned.push(
                detail
                    .filter(|detail| !used_detail(context, entity, detail))
                    .unwrap_or_else(|| format!("We're at {}.", name(&context.location))),
            );
        } else {
            pinned.extend(
                anchor(&context.location).filter(|detail| !used_detail(context, entity, detail)),
            );
        }
    }
    // "Between us" may already tell a deed ("Pip threatened me…").
    let between = super::between::lines(context, entity);
    let stem = |line: &str| -> Vec<String> {
        line.split_whitespace()
            .take(2)
            .map(|w| w.chars().take(5).collect())
            .collect()
    };
    let told = |line: &str| between.iter().any(|b| stem(b) == stem(line));
    let changes: Vec<String> = p
        .changes
        .iter()
        .filter_map(|i| context.events.get(*i))
        .map(|e| person::shift(e, &own))
        .filter(|line| !told(line))
        .collect();
    // In order, each with the rank it keeps when the view is too long.
    let mut extra: Vec<(u8, String)> = states(context, id, listener.as_deref())
        .into_iter()
        .zip([4, 2])
        .map(|(line, rank)| (rank, line))
        .collect();
    extra.extend(
        changes
            .into_iter()
            .zip([5, 1])
            .map(|(line, rank)| (rank, line)),
    );
    let seen = p
        .seen
        .as_ref()
        .filter(|s| !context.concealed.contains(&s.at));
    let mid = |id: &str| {
        let said = match kind(id, "item") {
            true => person::the(&name(id)),
            false => name(id),
        };
        match said.strip_prefix("The ") {
            Some(rest) => format!("the {rest}"),
            None => said,
        }
    };
    extra.extend(
        wanted(context, entity, id)
            .filter(|line| !custody::visible_holding(context, id).contains(line))
            .or_else(|| seen.map(|s| format!("I last saw {} at {}.", mid(&s.of), mid(&s.at))))
            .map(|line| (3, line)),
    );
    extra.extend(
        p.pull
            .as_ref()
            .map(|to| (0, format!("The way to {} starts here.", name(to)))),
    );
    let last = match &listener {
        Some(l) if observations::light_plan(context, id).is_some() => {
            format!("I'm talking with {}.", name(l))
        }
        Some(l) => match profiles()[l.as_str()]["pronouns"].as_str() {
            Some(p) => format!(
                "{} is right here; I'm talking with {}.",
                sentence(who(context, l)),
                p.split('/').nth(1).unwrap_or(p)
            ),
            None => format!("I'm talking with {}.", who(context, l)),
        },
        None if super::leaving(context, id) => "I'm saying goodbye to those staying.".into(),
        None => super::conversation::presence(context, id),
    };
    let last = match super::conversation::pronouns(context, entity, listener.as_deref()) {
        Some(known) => format!("{last} {known}"),
        None => last,
    };
    let size = |extra: &[(u8, String)]| {
        let all = pinned
            .iter()
            .chain(extra.iter().map(|(_, l)| l))
            .chain([&last]);
        all.map(|l| l.chars().count() + 1)
            .sum::<usize>()
            .div_ceil(4)
    };
    while size(&extra) > TOKENS && !extra.is_empty() {
        let lowest = (0..extra.len()).min_by_key(|i| extra[*i].0).unwrap_or(0);
        extra.remove(lowest);
    }
    let extra = extra.into_iter().map(|(_, line)| line);
    pinned
        .into_iter()
        .chain(extra)
        .chain([last])
        .map(|l| (Section::Now, l))
        .collect()
}

#[cfg(test)]
mod tests {
    use super::super::{tests::context, valid, Part};
    use super::*;

    #[test]
    fn agreement_and_tone_do_not_supply_a_line_to_recite() {
        use super::super::conversation::{messages, with_line};
        let mut c = context();
        c.focus = None;
        c.scenery = false;
        let mut scene = super::super::tests::solo_departure();
        scene.card.kind = "talk".into();
        scene.card.target = Some("moth".into());
        scene.avatars[1].location = "station".into();
        scene.avatars[1].travel = None;
        c.outcome = Some(scene);
        for i in [0, 3] {
            c.entities[i].perception = Some(Default::default());
        }
        let offer = with_line(&c, "vale", "Pip, shall we walk behind the station?").unwrap();
        for answer in [
            "I’d love to, Vale—let’s walk behind the station.",
            "Sounds good, Vale.",
        ] {
            let yes = with_line(&offer, "moth", answer).unwrap();
            for i in [0, 3] {
                let prompt = messages(&yes, &yes.entities[i]);
                assert_eq!(prompt.system.matches("agreed to walk together").count(), 1);
                let input = format!("{} {}", prompt.system, prompt.assistant);
                for label in [
                    "Drawn to",
                    "interesting routes",
                    "decent bargain",
                    "The plan stands",
                ] {
                    assert!(!input.contains(label), "{label}");
                }
            }
        }
    }

    #[test]
    fn a_place_detail_can_return_for_a_question_after_the_speaker_has_used_it() {
        use super::super::conversation::{messages, with_line};
        let mut c = context();
        c.focus = None;
        c.scenery = false;
        c.outcome = Some(super::super::tests::solo_departure());
        let o = c.outcome.as_mut().unwrap();
        o.card.kind = "talk".into();
        o.card.target = Some("moth".into());
        o.avatars[1].location = "station".into();
        o.avatars[1].travel = None;
        for item in &mut o.items {
            if item.holder == "moth" {
                item.location = "station".into();
            }
        }
        c.entities[0].perception = Some(Default::default());
        let cue = |c: &Context| messages(c, &c.entities[0]);
        assert!(cue(&c).assistant.contains("clock face ticks"));
        let mut used = with_line(&c, "vale", "The timetable keeps secrets.").unwrap();
        let view = cue(&used);
        assert!(view.assistant.contains("The timetable keeps secrets."));
        assert!(!view.assistant.contains("clock face ticks"));
        assert!(view.system.contains("Focus on the person"));
        let question = with_line(&used, "moth", "Where is the clock?").unwrap();
        assert!(cue(&question).assistant.contains("clock face ticks"));
        let mut changed = used.clone();
        changed.events = vec!["Pip takes the Lamp.".into()];
        changed.entities[0].perception.as_mut().unwrap().changes = vec![0];
        assert!(cue(&changed).system.contains("React to the change"));
        used.conversation[0].witnesses = Some(vec!["moth".into()]);
        assert!(cue(&used).assistant.contains("clock face ticks"));
        assert!(!cue(&used).system.contains("Focus on the person"));
    }

    #[test]
    fn chosen_events_follow_the_authored_ones_kept() {
        let mut p = Perception {
            changes: vec![2, 0],
            ..Default::default()
        };
        reindex(&mut p, &[true, false, true]);
        assert_eq!(p.changes, vec![1, 0]);
        reindex(&mut p, &[false, true]);
        assert_eq!(p.changes, vec![0]);
    }

    #[test]
    fn a_view_names_only_events_and_entities_that_exist() {
        let mut c = context();
        c.events = vec!["Pip waits one turn.".into()];
        let with = |p: Perception, c: &mut Context| {
            c.entities[0].perception = Some(p);
            valid(c)
        };
        let ok = Perception {
            changes: vec![0],
            arrival: Some(Arrival {
                gone: Some("moth".into()),
                ..Default::default()
            }),
            pull: Some("pond".into()),
            seen: Some(Seen {
                of: "keeper".into(),
                at: "attic".into(),
            }),
        };
        assert!(with(ok, &mut c));
        let lost = Perception {
            seen: Some(Seen {
                of: "keeper".into(),
                at: "moth".into(),
            }),
            ..Default::default()
        };
        assert!(!with(lost, &mut c));
        let late = Perception {
            changes: vec![1],
            ..Default::default()
        };
        assert!(!with(late, &mut c));
        let nowhere = Perception {
            pull: Some("moth".into()),
            ..Default::default()
        };
        assert!(!with(nowhere, &mut c));
    }

    #[test]
    fn i_say_where_i_last_saw_who_i_want_unless_the_place_is_hidden() {
        let mut c = context();
        let p = Perception {
            seen: Some(Seen {
                of: "keeper".into(),
                at: "attic".into(),
            }),
            ..Default::default()
        };
        let said = |c: &Context| lines(c, &c.entities[0], &p).into_iter().map(|(_, l)| l);
        let line = "I last saw the keeper at Mirror attic.";
        assert!(
            said(&c).any(|l| l == line),
            "{:?}",
            said(&c).collect::<Vec<_>>()
        );
        c.concealed = vec!["attic".into()];
        assert!(!said(&c).any(|l| l.starts_with("I last saw")));
    }

    const HARBOR: &str = "import { greek, wait } from './test/fixtures/card-branch-ways.mjs'; \
        console.log(JSON.stringify({ open: wait(wait(greek())) }));";

    #[test]
    fn shared_prompts_name_a_way_on_one_branch_only_to_who_settled_it() {
        let root = std::path::Path::new(env!("CARGO_MANIFEST_DIR"));
        let output = std::process::Command::new("node")
            .current_dir(root.parent().unwrap().parent().unwrap())
            .args(["--input-type=module", "-e", HARBOR])
            .output()
            .expect("Node builds the harbour worlds");
        assert!(
            output.status.success(),
            "{}",
            String::from_utf8_lossy(&output.stderr)
        );
        let worlds: serde_json::Value = serde_json::from_slice(&output.stdout).unwrap();
        let (tomb, beach) = ("Proteus's Tomb in Egypt", "The Homecoming Beach");
        let tomb_walk = format!("The way to {tomb} is open.");
        for (case, world) in worlds.as_object().unwrap() {
            let request = serde_json::json!({"world": world, "actor": "vale"});
            let shared = crate::card_shared::narrator_context(&request).unwrap();
            let c: Context = serde_json::from_value(shared).unwrap();
            for entity in &c.entities {
                let prompt: String = [Part::Line, Part::Thought, Part::Persona]
                    .map(|part| {
                        let p = super::super::messages(&c, entity, part);
                        [p.system, p.lead, p.assistant, p.user].concat()
                    })
                    .concat();
                let id = &entity.id;
                assert!(!prompt.contains(&tomb_walk), "{case} {id}: {prompt}");
                assert!(!prompt.contains(beach), "{case} {id}: {prompt}");
            }
        }
    }
}
