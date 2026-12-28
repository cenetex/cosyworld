use super::super::{channel, custody, grounding, mentions, name, observations, Context, Entity};

pub(in super::super) fn authored_goal(
    entity: &Entity,
    covered: &[String],
    concealed: &[String],
) -> Option<super::Goal> {
    use super::{Goal, GoalKind};
    let goal = entity.goal.as_ref()?;
    let desire = entity.desire.as_ref()?;
    if goal.kind != GoalKind::Want || desire.lit.is_some() || !entity.senses.is_empty() {
        return None;
    }
    let hidden = |id: &str| covered.iter().chain(concealed).any(|i| i == id);
    if hidden("lamp") {
        return None;
    }
    let want = &channel::forest_data()["people"][&entity.id]["want"];
    let pond = name("pond");
    let lamp = name("lamp");
    let place = match desire.location.as_deref() {
        Some("pond") if !hidden("pond") => pond.as_str(),
        None => "a place I haven't found yet",
        _ => return None,
    };
    let (expected, text) = match entity.id.as_str() {
        "moth"
            if want["then"]["target"] == "pond"
                && want["then"]["step"]["verb"] == "lay"
                && want["then"]["step"]["items"][0] == "lamp" =>
        {
            (
                format!("the {lamp} laid in {place}"),
                format!("the {lamp} laid in {place}"),
            )
        }
        "keeper"
            if want["target"] == "pond" && want["step"]["verb"] == "call" && !hidden("cloth") =>
        {
            let cloth = name("cloth");
            (format!("for you to call the ship: hold {cloth} at {place} while {lamp} burns on the ground there"),
             format!("I want to call the ship. That takes the {cloth} held at {place} and the {lamp} burning on the ground there."))
        }
        _ => return None,
    };
    (expected == goal.text).then_some(Goal {
        kind: GoalKind::Want,
        text,
        after: None,
    })
}

pub(in super::super) fn paths(context: &Context, entity: &Entity) -> Option<Vec<String>> {
    if context.location != "station"
        || context.channel
        || !entity.senses.is_empty()
        || context.outcome.as_ref()?.card.kind != "talk"
        || !context.speakers.contains(&entity.id)
    {
        return None;
    }
    let station = context.entities.iter().find(|e| e.id == context.location)?;
    let visible = station
        .facts
        .iter()
        .find_map(|f| f.strip_prefix("Paths visible now: "))?;
    let exits = channel::forest_data()["places"][&context.location]["exits"].as_array()?;
    Some(
        exits
            .iter()
            .filter_map(|id| id.as_str())
            .filter(|id| {
                !context
                    .concealed
                    .iter()
                    .chain(&context.covered)
                    .any(|hidden| hidden == id)
            })
            .map(name)
            .filter(|place| {
                visible
                    .trim_end_matches('.')
                    .split(", ")
                    .any(|p| p == place)
            })
            .collect(),
    )
}

#[derive(Clone, Copy, PartialEq)]
enum Decision {
    Carry,
    Lead,
    Company,
    Darkness,
}

fn decision(line: &str) -> Option<Decision> {
    let lower = line.to_lowercase();
    if ["lead", "follow", "go first", "go ahead"]
        .iter()
        .any(|term| mentions(&lower, term))
    {
        Some(Decision::Lead)
    } else if ["walk with me", "walk with you", "walk together"]
        .iter()
        .any(|p| mentions(&lower, p))
    {
        Some(Decision::Company)
    } else if mentions(&lower, "lamp")
        && ["carry", "hold", "take"]
            .iter()
            .any(|verb| mentions(&lower, verb))
    {
        Some(Decision::Carry)
    } else {
        None
    }
}

#[derive(PartialEq)]
enum Plan {
    Open,
    Proposed { mine: bool },
    Agreed,
    Declined,
}

fn conditional(text: &str) -> bool {
    ["if", "unless", "maybe", "might", "provided"]
        .iter()
        .any(|w| mentions(text, w))
}

#[path = "walk_plan.rs"]
mod walk_plan;
use walk_plan::invitation as walk_invitation;

fn invites(clause: &str, topic: Decision) -> bool {
    match topic {
        Decision::Company => walk_invitation(clause),
        Decision::Darkness => {
            seek_dark(clause)
                && ["let's ", "shall we ", "want to ", "do you want to "]
                    .iter()
                    .any(|prefix| clause.starts_with(prefix))
        }
        _ => false,
    }
}

fn seek_dark(clause: &str) -> bool {
    [
        "dark room",
        "dark place",
        "somewhere dark",
        "the dark",
        "darkness",
    ]
    .iter()
    .any(|place| mentions(clause, place))
        && ["find", "look for", "seek", "go into", "head into"]
            .iter()
            .any(|verb| mentions(clause, verb))
}

fn plan(context: &Context, entity: &Entity, topic: Decision) -> Plan {
    let actor = grounding::acting_avatar(context);
    let Some(scene) = context.outcome.as_ref() else {
        return Plan::Open;
    };
    let Some(target) = scene.card.target.as_deref() else {
        return Plan::Open;
    };
    if entity.id != actor && entity.id != target {
        return Plan::Open;
    }
    let mut state = Plan::Open;
    let mut proposal = None;
    for line in &context.conversation {
        let listener = if line.actor_id == actor {
            target
        } else {
            actor
        };
        if (line.actor_id != actor && line.actor_id != target)
            || !super::witnessed(entity, line)
            || line
                .witnesses
                .as_ref()
                .is_some_and(|ids| !ids.iter().any(|id| id == listener))
        {
            proposal = None;
            continue;
        }
        let mine = line.actor_id == entity.id;
        let answer = proposal.take().filter(|(author, _)| *author != mine);
        let text = line.text.to_lowercase().replace('’', "'");
        let clause = text
            .split(['.', '!', ';', '—', '–'])
            .next()
            .unwrap_or("")
            .trim();
        let clause = if topic == Decision::Company {
            clause.split_inclusive('?').next().unwrap_or("")
        } else {
            clause
        };
        if scene.avatars.iter().any(|a| {
            if a.id == listener {
                return false;
            }
            let who = name(&a.id).to_lowercase();
            let who = who.strip_prefix("the ").unwrap_or(&who);
            clause.starts_with(&format!("{who}, "))
                || clause.trim_end_matches('?').ends_with(&format!(", {who}"))
        }) {
            continue;
        }
        let who = name(listener).to_lowercase();
        let who = who.strip_prefix("the ").unwrap_or(&who);
        let clause = clause.strip_prefix(&format!("{who}, ")).unwrap_or(clause);
        let clause = clause.strip_suffix(&format!(", {who}")).unwrap_or(clause);
        let question = clause
            .strip_suffix(&format!(", {who}?"))
            .filter(|_| topic == Decision::Company)
            .map(|s| format!("{s}?"));
        let clause = question.as_deref().unwrap_or(clause);
        let has = |term| mentions(clause, term);
        let head = clause.split(',').next().unwrap_or("").trim();
        let ready =
            topic == Decision::Company && matches!(head, "ready" | "i'm ready" | "i am ready");
        let asking = topic == Decision::Company && clause.ends_with('?');
        let proposal_in_line = invites(clause, topic)
            || (topic == Decision::Company && answer.is_none() && walk_plan::follow_on(&text, who));
        let scope = if answer.is_some() || asking || proposal_in_line {
            text.as_str()
        } else {
            clause
        };
        if conditional(scope)
            || (topic == Decision::Company && answer.is_some() && walk_plan::redirects(scope))
            || (asking && text.matches('?').count() > 1)
            || ((ready
                || super::super::framing::agrees(head)
                || matches!(head, "gladly" | "lovely"))
                && answer.is_some()
                && ["won't", "not", "no", "rather", "alone", "changed my mind"]
                    .iter()
                    .any(|w| mentions(scope, w)))
        {
            continue;
        }
        let relevant = if topic == Decision::Darkness {
            seek_dark(clause)
        } else {
            decision(clause) == Some(topic)
        };
        if (relevant && (has("won't") || has("changed my mind") || has("don't want to")))
            || (answer.is_some() && matches!(head, "no" | "no thanks" | "not now"))
            || (topic == Decision::Company
                && (has("i'll walk alone") || has("rather walk alone") || has("won't walk")))
            || ((answer.is_some() || state == Plan::Agreed)
                && matches!(clause, "i changed my mind" | "i've changed my mind"))
        {
            state = Plan::Declined;
        } else if topic == Decision::Company
            && answer.is_some()
            && walk_plan::accepts(clause, &text, who)
        {
            state = Plan::Agreed;
        } else if proposal_in_line {
            if state != Plan::Agreed {
                state = Plan::Proposed { mine };
            }
            proposal = Some((mine, false));
        } else if clause.contains('?') {
            continue;
        } else if relevant
            && !(topic == Decision::Company && state == Plan::Agreed)
            && topic != Decision::Darkness
            && (has("i'll") || has("i will") || has("you lead") || has("you go first"))
        {
            let my_role = topic != Decision::Company
                && mine != (has("follow") || has("you lead") || has("you go first"));
            state = if answer.is_some_and(|(_, prior)| my_role == prior) {
                Plan::Agreed
            } else {
                Plan::Proposed { mine }
            };
            proposal = Some((mine, my_role));
        } else if answer.is_some()
            && (ready
                || super::super::framing::agrees(head)
                || matches!(
                    head,
                    "i'll take you up on that"
                        | "i'd love to"
                        | "count me in"
                        | "i like that"
                        | "gladly"
                        | "lovely"
                ))
        {
            state = Plan::Agreed;
        } else if relevant && !matches!(topic, Decision::Darkness | Decision::Company) {
            state = Plan::Open;
        }
    }
    state
}

pub(in super::super) fn reopens(context: &Context, entity: &Entity, text: &str) -> bool {
    let Some(listener) = super::listener(context, &entity.id) else {
        return false;
    };
    let who = name(&listener).to_lowercase();
    let who = who.strip_prefix("the ").unwrap_or(&who);
    let lower = text.to_lowercase().replace('’', "'");
    lower
        .split_inclusive(['.', '!', '?', ';', '—', '–'])
        .any(|sentence| {
            if conditional(sentence) || mentions(sentence, "alone") {
                return false;
            }
            let part = sentence
                .trim()
                .trim_end_matches(['.', '!', ';', '?', '—', '–']);
            let part = part.strip_prefix(&format!("{who}, ")).unwrap_or(part);
            let part = part.strip_suffix(&format!(", {who}")).unwrap_or(part);
            let settled =
                |topic| invites(part, topic) && plan(context, entity, topic) == Plan::Agreed;
            (walk_plan::departure(part) && plan(context, entity, Decision::Company) == Plan::Agreed)
                || context.location == "station" && settled(Decision::Darkness)
        })
}

pub(in super::super) fn needs_contribution(context: &Context, entity: &Entity) -> bool {
    context.location == "station"
        && !context.channel
        && !context.no_fresh_opener
        && context.outcome.as_ref().is_some_and(|o| {
            o.card.kind == "talk"
                && o.card.target.as_ref() == Some(&entity.id)
                && o.observations.iter().any(|v| v.id == "lamp-flame")
        })
        && entity
            .desire
            .as_ref()
            .is_some_and(|wish| wish.lit == Some(true))
}

fn asks_for_lamp(part: &str) -> bool {
    ["hand", "give", "pass", "lend"].iter().any(|verb| {
        ["me the lamp", "the lamp to me", "it to me", "me it"]
            .iter()
            .any(|object| mentions(part, &format!("{verb} {object}")))
    })
}

pub(in super::super) fn pending_request(context: &Context, entity: &Entity) -> bool {
    if context.location != "station"
        || context.channel
        || context.no_fresh_opener
        || grounding::acting_avatar(context) != entity.id
    {
        return false;
    }
    let Some(card) = context
        .outcome
        .as_ref()
        .map(|o| &o.card)
        .filter(|c| c.kind == "talk")
    else {
        return false;
    };
    let mut lines = context
        .conversation
        .iter()
        .rev()
        .filter(|l| super::witnessed(entity, l));
    let Some(last) = lines.next() else {
        return false;
    };
    if card.target.as_ref() != Some(&last.actor_id)
        || lines.next().is_none_or(|l| l.actor_id != entity.id)
        || last
            .signed
            .as_ref()
            .is_some_and(|s| context.turn.saturating_sub(s.claims.turn) > 2)
    {
        return false;
    }
    last.text
        .to_lowercase()
        .replace('’', "'")
        .split_inclusive(['.', '!', '?', ';'])
        .any(|part| {
            let part = part.trim();
            if (asks_for_lamp(part) || mentions(part, "let me carry the lamp"))
                && entity.senses.is_empty()
                && custody::visible_holder(context, &entity.id, "lamp") == Some(&last.actor_id)
            {
                return false;
            }
            part.starts_with("please ")
                || part.contains("i'd like you to ")
                || part.contains("i'd like your help ")
                || part.contains("i need you to ")
                || (part.ends_with('?')
                    && ["will you", "can you", "could you", "would you"]
                        .iter()
                        .any(|term| mentions(part, term)))
        })
}

pub(super) fn focus(context: &Context, entity: &Entity, other: &str) -> String {
    if context.location != "station" || context.channel {
        return if !context.channel && plan(context, entity, Decision::Company) == Plan::Agreed {
            "You've agreed to walk together. Skip invitations. ".into()
        } else {
            String::new()
        };
    }
    let id = entity.id.as_str();
    let visible = custody::visible_item(context, id, "lamp");
    let together = plan(context, entity, Decision::Company) == Plan::Agreed;
    let mut direction = match paths(context, entity) {
        Some(_) if together => "You're still at the station. ".into(),
        Some(ways) if !ways.is_empty() => {
            let directions: Vec<_> = ways
                .iter()
                .map(|path| {
                    let path = path.to_lowercase();
                    if path.starts_with("behind ") {
                        path
                    } else {
                        format!("toward {path}")
                    }
                })
                .collect();
            format!(
                "You're already at the station. You can walk {}. ",
                super::person::list(&directions)
            )
        }
        Some(_) => "You're at the station. No route is in sight. ".into(),
        None => String::new(),
    };
    direction.push_str(match id {
        "vale" => "Keep the tone wry and curious. ",
        "moth" => "Keep the tone prim and playful. ",
        "keeper" => "Keep the tone measured. ",
        _ => "",
    });
    let holds =
        entity.senses.is_empty() && custody::visible_holder(context, id, "lamp") == Some(other);
    let in_hand = custody::hand_item(context, id) == Some("lamp");
    if holds {
        direction.push_str("Your companion has the lamp in hand. ");
    } else if !in_hand && visible && super::already_have(context, entity, "lamp") {
        direction.push_str("Your lamp is packed away. ");
    }
    if visible
        && entity.senses.is_empty()
        && context.outcome.as_ref().is_some_and(|scene| {
            scene
                .observations
                .iter()
                .any(|o| o.id == "lamp-flame" && !o.value)
        })
    {
        direction.push_str("Unlit lamp. No light or heat from it. ");
    }
    if super::super::shared_answers::answered(context, entity, other).is_some() {
        direction.push_str("Who holds what is already answered. Move on to a different subject. ");
    }
    if entity.senses.is_empty()
        && super::heard(context, entity).is_some_and(|line| {
            line.text.contains('?') && mentions(&line.text.to_lowercase(), "lamp")
        })
    {
        if !visible {
            direction.push_str("You can't see the lamp. Don't guess its condition. ");
        } else if let Some(oil) = observations::lamp_oil(context, id) {
            direction.push_str(oil.fact());
            direction.push(' ');
        }
    }
    if together {
        direction.push_str("Skip the invitation and recap (already agreed to walk together). ");
    }
    if pending_request(context, entity) {
        direction.push_str("Answer their request directly. You can decline. ");
    } else {
        let asked = context
            .conversation
            .iter()
            .rev()
            .take(super::CHAT_LINES)
            .find(|line| line.actor_id == entity.id && super::witnessed(entity, line))
            .is_some_and(|line| line.text.trim_end().ends_with('?'));
        if asked && grounding::acting_avatar(context) == entity.id {
            direction.push_str("Skip the name and the question this time. ");
        }
        for (topic, subject) in [
            (Decision::Darkness, "looking for a dark place"),
            (Decision::Lead, "walking order"),
            (Decision::Company, "walking together"),
            (Decision::Carry, "carrying the lamp"),
        ] {
            if topic == Decision::Company && together
                || topic == Decision::Carry && (holds || in_hand)
            {
                continue;
            }
            let cue = match plan(context, entity, topic) {
                Plan::Agreed if topic == Decision::Darkness => {
                    direction.push_str("Skip proposing the search for darkness you both chose. ");
                    continue;
                }
                _ if context.no_fresh_opener => continue,
                Plan::Agreed => "Keep your agreement about",
                Plan::Declined => "Respect the refusal about",
                Plan::Proposed { mine: false } => "Consider their offer about",
                Plan::Proposed { mine: true } => "They haven't agreed to your proposal about",
                Plan::Open => continue,
            };
            direction.push_str(&format!("{cue} {subject}. "));
        }
    }
    direction
}

pub(in super::super) fn unsupported(context: &Context, entity: &Entity, text: &str) -> bool {
    if context.location != "station"
        || context.channel
        || context
            .outcome
            .as_ref()
            .is_none_or(|o| o.card.kind != "talk")
    {
        return false;
    }
    let paths = paths(context, entity);
    let routes = paths.as_deref().unwrap_or_default();
    let lower = text.to_lowercase().replace('’', "'");
    let words: Vec<_> = lower
        .split(|c: char| !c.is_alphabetic())
        .filter(|s| !s.is_empty())
        .collect();
    let here = name(&context.location).to_lowercase();
    let place = here.strip_prefix("empty ").unwrap_or(&here);
    let travel = words.iter().any(|w| {
        matches!(
            *w,
            "go" | "head" | "walk" | "come" | "take" | "lead" | "travel" | "going" | "return"
        )
    });
    if (travel
        && (mentions(&lower, &format!("to {here}"))
            || mentions(&lower, &format!("to the {here}"))
            || mentions(&lower, &format!("to the {place}"))))
        || routes.iter().any(|p| {
            let direction = p.to_lowercase();
            direction.starts_with("behind ") && mentions(&lower, &format!("to {direction}"))
        })
    {
        return true;
    }
    let detail = (entity.perception.is_some() && !context.concealed.contains(&context.location))
        .then(|| super::super::perception::anchor(&context.location))
        .flatten()
        .unwrap_or_default()
        .to_lowercase();
    let known = |noun: &str| {
        routes
            .iter()
            .any(|place| mentions(&place.to_lowercase(), noun))
            || context
                .entities
                .iter()
                .any(|e| mentions(&name(&e.id).to_lowercase(), noun))
    };
    if paths.is_some()
        && words.windows(3).any(|w| {
            matches!(
                w[0],
                "to" | "toward"
                    | "towards"
                    | "through"
                    | "past"
                    | "at"
                    | "into"
                    | "from"
                    | "across"
            ) && w[1] == "the"
                && !known(w[2])
                && !(w[0] == "at" && mentions(&detail, w[2]))
                && !matches!(
                    w[2],
                    "dark"
                        | "light"
                        | "other"
                        | "same"
                        | "next"
                        | "two"
                        | "end"
                        | "way"
                        | "path"
                        | "first"
                        | "last"
                        | "moment"
                )
        })
    {
        return true;
    }
    let stowed = observations::stowed_lamp(context, &entity.id);
    let hand = custody::hand_item(context, &entity.id);
    let owns = super::already_have(context, entity, "lamp");
    let visible = custody::visible_holder(context, &entity.id, "lamp");
    let partner_has = visible.is_some()
        && visible
            == context
                .outcome
                .as_ref()
                .and_then(|o| o.card.target.as_deref());
    if owns
        && lower.split_inclusive(['.', '?', '!', ';']).any(|sentence| {
            let Some(question) = sentence.trim().strip_suffix('?') else {
                return false;
            };
            ["the lamp", "my lamp"].iter().any(|item| {
                question.strip_suffix(item).is_some_and(|prefix| {
                    matches!(
                        prefix.trim(),
                        "still got"
                            | "you got"
                            | "have you got"
                            | "do you have"
                            | "do you still have"
                            | "have you still got"
                    )
                })
            })
        })
    {
        return true;
    }
    if lower.split(['.', '?', '!', ';']).any(|part| {
        if (owns && asks_for_lamp(part))
            || (partner_has
                && [
                    "here, take the lamp",
                    "hand you the lamp",
                    "give you the lamp",
                    "pass you the lamp",
                    "here, take it",
                    "hand it to you",
                    "give it to you",
                ]
                .iter()
                .any(|s| mentions(part, s))
                && !["already", "did", "can't", "won't", "not"]
                    .iter()
                    .any(|w| mentions(part, w)))
        {
            return true;
        }
        if !mentions(part, "lamp") {
            return false;
        }
        let hypothetical = [
            "when", "if", "once", "will", "could", "not", "was", "isn't", "don't",
        ]
        .iter()
        .any(|term| mentions(part, term));
        !hypothetical
            && hand != Some("lamp")
            && (part.contains("lamp in my hand")
                || part.contains("lamp's in my hand")
                || part.contains("lamp is in my hand"))
    }) {
        return true;
    }
    if !stowed
        && (!observations::fuel_satisfied(context, &entity.id)
            || observations::light_plan(context, &entity.id).is_none())
    {
        return false;
    }
    let holder = if owns {
        Some(entity.id.as_str())
    } else {
        visible
    };
    if lower.contains("lights itself when you hold") && !lower.contains("dark") {
        return true;
    }
    if (stowed || holder.is_some_and(|who| who != entity.id))
        && lower.split(['.', '!', '?', ';']).any(|part| {
            let held = part
                .trim()
                .strip_prefix("i'm holding ")
                .or_else(|| part.trim().strip_prefix("i'm carrying "))
                .or_else(|| part.trim().strip_prefix("i have "));
            held.is_some_and(|item| {
                matches!(
                    item.trim(),
                    "the lamp" | "the empty lamp" | "the unlit lamp" | "your lamp"
                )
            })
        })
    {
        return true;
    }
    if (lower.contains("i'll lead") && lower.contains("or you can follow"))
        || (lower.contains("you lead") && lower.contains("or i can follow"))
    {
        return true;
    }
    if holder == Some("moth")
        && context
            .outcome
            .as_ref()
            .and_then(|o| o.card.target.as_deref())
            == holder
        && words
            .iter()
            .any(|w| matches!(*w, "trade" | "swap" | "exchange" | "bargain"))
        && (words.contains(&"lamp") || lower.contains("that trade"))
        && !["already", "no need", "don't need"]
            .iter()
            .any(|w| lower.contains(w))
    {
        return true;
    }
    if lower.split(['.', '?', '!', ';']).any(|sentence| {
        let conditional = ["if ", "when ", "once ", "until "]
            .iter()
            .any(|w| sentence.contains(w));
        (!conditional
            && [
                "lamp's lit",
                "lamp is lit",
                "lamp's burning",
                "lamp is burning",
            ]
            .iter()
            .any(|w| sentence.contains(w)))
            || [
                "light it",
                "light the lamp",
                "lighting it",
                "lighting the lamp",
                "open the oil",
                "oil's still sealed",
            ]
            .iter()
            .any(|w| mentions(sentence, w))
                && ![
                    "no need",
                    "don't need",
                    "don't have to",
                    "doesn't need",
                    "no one needs",
                ]
                .iter()
                .any(|w| sentence.contains(w))
            || entity
                .desire
                .as_ref()
                .is_some_and(|d| d.items.iter().any(|item| item == "lamp"))
                && [
                    "don't want the lamp",
                    "don't want to carry the lamp",
                    "won't carry the lamp",
                ]
                .iter()
                .any(|w| sentence.contains(w))
    }) {
        return true;
    }
    let opener = grounding::acting_avatar(context) == entity.id;
    if pending_request(context, entity) {
        return text
            .trim_start()
            .split_inclusive(['.', '!', '?'])
            .next()
            .is_some_and(|s| s.ends_with('?'));
    }
    opener
        && text.split_inclusive(['.', '!', '?']).any(|sentence| {
            sentence.ends_with('?')
                && decision(sentence) == Some(Decision::Lead)
                && plan(context, entity, Decision::Lead) == Plan::Agreed
        })
}

#[cfg(test)]
mod tests {
    use super::super::super::tests::{context, solo_departure};
    use super::*;

    pub(super) fn lamp_talk() -> Context {
        let mut c = context();
        c.entities[0].desire.as_mut().unwrap().items.clear();
        c.entities[1].facts = vec!["Paths visible now: Behind the Station.".into()];
        c.entities[2].facts = vec!["Has oil; unlit.".into()];
        c.entities[3].desire.as_mut().unwrap().lit = Some(true);
        let mut scene = solo_departure();
        scene.card.kind = "talk".into();
        scene.card.target = Some("moth".into());
        scene.avatars[0].holding = vec!["lamp".into()];
        scene.avatars[1].holding = vec!["cloth".into()];
        scene.avatars[1].location = "station".into();
        scene.avatars[1].travel = None;
        scene.items[0].location = "station".into();
        scene.items[0].holder = "vale".into();
        scene.items[1].location = "station".into();
        scene.observations.push(observations::Observation {
            id: "lamp-flame".into(),
            value: false,
        });
        c.outcome = Some(scene);
        c
    }

    #[test]
    fn a_flame_cannot_be_sustained_before_it_exists() {
        use super::super::super::{Check, Part};
        let mut c = lamp_talk();
        let mut keeper = lamp_talk();
        keeper.entities[3].id = "keeper".into();
        keeper.entities[3].desire = None;
        keeper.speakers[1] = "keeper".into();
        let scene = keeper.outcome.as_mut().unwrap();
        scene.card.target = Some("keeper".into());
        scene.avatars[2].location = "station".into();
        let reply =
            super::super::with_line(&keeper, "vale", "What will you do with the lamp?").unwrap();
        let check = Check::new(&reply, &reply.entities[3], Part::Line);
        assert!(check
            .for_publication("I plan to keep it burning through the dark.", true)
            .is_err());
        for hand in [None, Some("lamp".into())] {
            c.outcome.as_mut().unwrap().avatars[0].held_item = hand;
            let vale = Check::new(&c, &c.entities[0], Part::Line);
            for line in [
                "I'm keeping the lamp lit for you. What are you planning to do with it?",
                "Can you keep the lamp burning?",
                "How long will the lamp stay lit?",
                "I'll keep this little lamp alight.",
                "Shall we follow the lamp's glow?",
                "The lamp lights the path. Shall we go?",
            ] {
                assert!(vale.for_publication(line, true).is_err(), "{line}");
            }
            let next =
                super::super::with_line(&c, "vale", "What are you planning to do with the lamp?")
                    .unwrap();
            let pip = Check::new(&next, &next.entities[3], Part::Line);
            for line in [
                "I plan to keep it burning through the dark.",
                "It’s already lit.",
                "I'll keep it lit for us.",
            ] {
                assert!(pip.for_publication(line, true).is_err(), "{line}");
            }
            for line in [
                "Once it lights, I'll keep it burning.",
                "I want it lit so I can see my way.",
                "I’ll keep it close while you lead.",
            ] {
                assert!(pip.for_publication(line, true).is_ok(), "{line}");
            }
        }
        c.outcome.as_mut().unwrap().observations[0].value = true;
        c.entities[2].facts = vec!["Has oil; lit.".into()];
        let vale = Check::new(&c, &c.entities[0], Part::Line);
        assert!(vale
            .for_publication("Can you keep the lamp burning?", true)
            .is_ok());
    }

    #[test]
    fn a_reply_adds_a_choice_or_a_reason() {
        use super::super::super::{Check, Part};
        let c = lamp_talk();
        for (ask, echo) in [
            ("Would you like to carry the lamp?", "I’ll carry the lamp."),
            (
                "Do you want to lead, or should I go first?",
                "I'll lead with the Lamp.",
            ),
            (
                "You want to carry the lamp?",
                "Yes, I want to carry the lamp.",
            ),
            ("Would you like to lead, Pip?", "I'd like to lead."),
            ("Would you like to carry the lamp?", "I can carry it."),
            ("Will you carry the lamp?", "Yes. I will carry the lamp."),
            (
                "I'm walking behind the station. You want to carry the lamp?",
                "I'll hold the lamp.",
            ),
        ] {
            let next = super::super::with_line(&c, "vale", ask).unwrap();
            let pip = Check::new(&next, &next.entities[3], Part::Line);
            assert!(pip.for_publication(echo, true).is_err(), "{echo}");
            for answer in [
                "If you stay close.",
                "I’d rather have both hands free.",
                "I can carry it. Will you walk beside me?",
            ] {
                assert!(pip.for_publication(answer, true).is_ok(), "{answer}");
            }
        }
    }

    #[test]
    fn a_short_answer_can_settle_a_request() {
        use super::super::super::{Check, Part};
        let c = lamp_talk();
        let mut next = super::super::with_line(&c, "vale", "Will you walk with me?").unwrap();
        let pip = Check::new(&next, &next.entities[3], Part::Line);
        for word in ["Yes.", "No.", "Of course.", "All right."] {
            assert!(pip.for_publication(word, true).is_ok(), "{word}");
            let end = super::super::with_line(&next, "moth", word).unwrap();
            let expected = if word == "No." {
                Plan::Declined
            } else {
                Plan::Agreed
            };
            assert!(plan(&end, &end.entities[0], Decision::Company) == expected);
        }
        assert!(pip
            .system_for_attempt("Talk.", Some("repeat"))
            .contains("own answer"));
        assert_eq!(pip.system_for_attempt("Talk.", None), "Talk.");
        assert!(pip
            .system_for_attempt("Talk.", Some("observable_state"))
            .contains("own reaction"));
        next.no_fresh_opener = true;
        let pip = Check::new(&next, &next.entities[3], Part::Line);
        assert!(super::super::super::answered(&next, &next.entities[3]).is_none());
        assert!(pip
            .system_for_attempt("Talk.", Some("repeat"))
            .contains("Speak first"));
        assert!(!pip
            .system_for_attempt("Talk.", Some("observable_state"))
            .contains("oil"));
    }

    #[test]
    fn answer_a_request_after_the_handoff_instead_of_asking_it_back() {
        use super::super::super::{Check, Part};
        let c = lamp_talk();
        let mut c = super::super::with_line(&c, "vale", "What will you do with it?").unwrap();
        let scene = c.outcome.as_mut().unwrap();
        scene.avatars[0].holding.clear();
        scene.avatars[1].holding = vec!["lamp".into()];
        scene.avatars[1].held_item = Some("lamp".into());
        scene.items[0].holder = "moth".into();
        let next =
            super::super::with_line(&c, "moth", "Would you help me keep it steady?").unwrap();
        let mut next = super::super::super::untrusted::signed(&next);
        next.turn += 2;
        let vale = Check::new(&next, &next.entities[0], Part::Line);
        assert!(vale
            .for_publication(
                "Pip, can I help you keep the lamp steady on the walk behind the station?",
                true
            )
            .is_err());
        assert!(vale
            .for_publication("I'll walk on your left so you can lean on me.", true)
            .is_ok());
        let system = super::super::system(&next, &next.entities[0]);
        assert!(system.contains("Answer their request"));
        assert!(!system.contains("Ask what they need"));
        assert!(super::super::user(&next, &next.entities[0]).contains("Would you help"));
        for (who, text) in [("vale", "I'll help."), ("keeper", "Who is there?")] {
            let later = super::super::with_line(&next, who, text).unwrap();
            assert!(
                !super::super::system(&later, &later.entities[0]).contains("Answer their request")
            );
        }
        let past = super::super::with_line(&c, "moth", "I already asked you to help.").unwrap();
        assert!(!super::super::system(&past, &past.entities[0]).contains("Answer their request"));
        next.turn += 1;
        assert!(!super::super::system(&next, &next.entities[0]).contains("Answer their request"));
    }

    #[test]
    fn a_completed_handoff_resolves_the_transfer_but_not_a_request_for_support() {
        let mut c = lamp_talk();
        c.outcome.as_mut().unwrap().avatars[0].held_item = None;
        let vale = &c.entities[0];
        assert!(unsupported(
            &c,
            vale,
            "I'm standing here with the lamp in my hand. What would you do with it?"
        ));
        assert!(focus(&c, vale, "moth").contains("packed away"));
        let c = super::super::with_line(&c, "vale", "What would you do with the lamp?").unwrap();
        let mut next =
            super::super::with_line(&c, "moth", "Would you hand it to me for the walk?").unwrap();
        assert!(pending_request(&next, &next.entities[0]));
        let scene = next.outcome.as_mut().unwrap();
        scene.avatars[0].holding.clear();
        scene.avatars[1].holding = vec!["lamp".into()];
        scene.avatars[1].held_item = Some("lamp".into());
        scene.items[0].holder = "moth".into();
        let vale = &next.entities[0];
        assert!(!pending_request(&next, vale));
        assert!(!focus(&next, vale, "moth").contains("transfer"));
        assert!(!unsupported(&next, vale, "Right beside you."));
        assert!(unsupported(
            &next,
            vale,
            "Here, take the lamp. I'll follow."
        ));
        assert!(!unsupported(&next, vale, "Where will you take the lamp?"));
        assert!(unsupported(
            &next,
            vale,
            "It lights itself when you hold it. Ready?"
        ));
        assert!(!unsupported(
            &next,
            vale,
            "It lights itself when you hold it in the dark. Ready?"
        ));
        assert!(!observations::speech_matches(
            "I’d like to check if the lamp’s unlit because it’s out of oil.",
            &next,
            "vale"
        ));
        assert!(observations::speech_matches(
            "What if the lamp runs out of oil later?",
            &next,
            "vale"
        ));
        next.conversation.last_mut().unwrap().text = "Would you walk with me?".into();
        assert!(pending_request(&next, &next.entities[0]));
        assert!(!unsupported(&next, &next.entities[0], "Of course."));
        let yes = super::super::with_line(&next, "vale", "Of course.").unwrap();
        assert!(plan(&yes, &yes.entities[3], Decision::Company) == Plan::Agreed);
        next.conversation.last_mut().unwrap().text =
            "It's heavy, and I’d like your help carrying the lamp.".into();
        assert!(pending_request(&next, &next.entities[0]));
    }

    #[test]
    fn an_accepted_walk_stays_settled_through_a_talk_with_the_keeper() {
        let c = lamp_talk();
        assert!(unsupported(&c, &c.entities[0], "Still got my Lamp?"));
        assert!(!unsupported(&c, &c.entities[3], "Still got the lamp?"));
        let offered =
            super::super::with_line(&c, "vale", "Still fancy a walk behind the station, Pip?")
                .unwrap();
        for reply in [
            "Only if you know the way.",
            "I might.",
            "I'll take you up on that if it's lit.",
        ] {
            let next = super::super::with_line(&offered, "moth", reply).unwrap();
            assert!(plan(&next, &next.entities[0], Decision::Company) != Plan::Agreed);
        }
        let yes = super::super::with_line(&offered, "moth", "I'll take you up on that.").unwrap();
        let next = super::super::with_line(&yes, "keeper", "I trust Pip's hands more than yours.")
            .unwrap();
        assert!(focus(&next, &next.entities[0], "moth").contains("agreed to walk together"));
        let repeated = super::super::with_line(
            &next,
            "vale",
            "Want to take a walk behind the station, Pip?",
        )
        .unwrap();
        assert!(plan(&repeated, &repeated.entities[3], Decision::Company) == Plan::Agreed);
        assert!(!walk_invitation("who took a walk?"));
        assert!(focus(&yes, &yes.entities[0], "moth").contains("Skip the name"));
        assert!(!focus(&yes, &yes.entities[3], "vale").contains("Skip the name"));
    }

    #[test]
    fn a_walk_can_be_settled_before_the_end_of_the_line() {
        use super::super::with_line;
        let c = lamp_talk();
        let offer = with_line(&c, "vale", "Ready to walk? Let's see what's out there.").unwrap();
        let yes = with_line(
            &offer,
            "moth",
            "Ready, Vale. Let’s walk behind the station.",
        )
        .unwrap();
        let next = with_line(&yes, "vale", "After you, Pip—mind the overgrown path.").unwrap();
        let next = with_line(
            &next,
            "moth",
            "After you, Vale—overgrown paths are best by moonlight.",
        )
        .unwrap();
        for (i, other) in [(0, "moth"), (3, "vale")] {
            assert!(focus(&next, &next.entities[i], other).contains("agreed to walk together"));
        }
        let walk = |ctx: &Context| plan(ctx, &ctx.entities[0], Decision::Company);
        let variant = with_line(&c, "vale", "Are you ready for a walk, Pip?").unwrap();
        assert!(walk(&with_line(&variant, "moth", "I'm ready.").unwrap()) == Plan::Agreed);
        assert!(walk(&with_line(&offer, "moth", "No, thanks.").unwrap()) == Plan::Declined);
        for reply in [
            "Ready?",
            "Ready if you lead.",
            "Ready. But only if you lead.",
            "Not ready.",
            "Ready, Keeper.",
        ] {
            assert!(
                walk(&with_line(&offer, "moth", reply).unwrap()) != Plan::Agreed,
                "{reply}"
            );
        }
        for question in [
            "Ready to walk alone?",
            "Ready to walk? Or would you rather stay?",
            "Ready to walk, Keeper? Let's go.",
            "Ready to walk if it clears?",
            "Ready to lead?",
        ] {
            let offered = with_line(&c, "vale", question).unwrap();
            assert!(
                walk(&with_line(&offered, "moth", "Ready.").unwrap()) == Plan::Open,
                "{question}"
            );
        }
    }

    #[test]
    fn walking_is_agreed_even_if_the_answer_also_mentions_the_lamp() {
        use super::super::super::{Check, Part};
        use super::super::with_line;
        let c = lamp_talk();
        let offer = with_line(&c, "vale", "Shall we walk behind the station, Pip?").unwrap();
        let again = "Pip, shall we walk behind the station together?";
        for reply in [
            "Gladly, Vale—though I’m keeping the Lamp in hand.",
            "Yes, I'll take the lamp.",
            "Gladly, Vale—lead on, but let’s keep near the lamplight.",
        ] {
            let yes = with_line(&offer, "moth", reply).unwrap();
            let next = with_line(
                &yes,
                "vale",
                "Good. I’ll keep pace—and my hands off the Lamp.",
            )
            .unwrap();
            let next = with_line(
                &next,
                "moth",
                "Perfect, Vale. Keep me company, and I’ll mind the Lamp.",
            )
            .unwrap();
            let mut next: Context =
                serde_json::from_value(serde_json::to_value(next).unwrap()).unwrap();
            assert!(reopens(&next, &next.entities[0], again));
            for (actor, words) in [
                ("vale", "Hear that ticking?"),
                ("moth", "The clock sounds hungry."),
                ("vale", "So do you."),
                ("moth", "I could eat a timetable."),
            ] {
                next = with_line(&next, actor, words).unwrap();
            }
            let chat = super::super::chat(&next, &next.entities[0], Part::Line);
            assert!(!chat.join(" ").contains("Shall we walk"));
            assert!(focus(&next, &next.entities[0], "moth").contains("agreed to walk"));
            assert!(focus(&next, &next.entities[3], "vale").contains("agreed to walk"));
            for invite in [
                "Do you still want to walk with me?",
                "Would you like to walk together?",
            ] {
                assert!(reopens(&next, &next.entities[0], invite));
            }
            let check = Check::new(&next, &next.entities[0], Part::Line);
            assert_eq!(check.for_publication(again, true), Err("repeat"));
            let reply = with_line(&next, "vale", "I'll lead.").unwrap();
            assert!(reopens(
                &reply,
                &reply.entities[3],
                "Then walk with me behind the station, Vale."
            ));
            for line in [
                "Will you lead?",
                "Shall we walk to the pond?",
                "Walk with me if you like.",
                "Where shall we walk?",
            ] {
                assert!(!reopens(&next, &next.entities[0], line), "{line}");
            }
            let no = with_line(&next, "moth", "I changed my mind.").unwrap();
            assert!(!reopens(&no, &no.entities[0], again));
        }
        for line in [
            "Gladly, Keeper—lead on.",
            "Yes—if the lamp lights.",
            "Sure, but not with you.",
        ] {
            let next = with_line(&offer, "moth", line).unwrap();
            assert!(!reopens(&next, &next.entities[0], again), "{line}");
        }
    }

    #[test]
    fn a_shared_search_survives_the_handoff_without_reopening_the_offer() {
        use super::super::with_line;
        let c = lamp_talk();
        let offered = with_line(
            &c,
            "vale",
            "Let’s find a dark room and see what the Lamp reveals.",
        )
        .unwrap();
        let mut yes = with_line(&offered, "moth", "I like that. Lead the way, Vale.").unwrap();
        let scene = yes.outcome.as_mut().unwrap();
        scene.avatars[0].holding.clear();
        scene.avatars[1].holding.push("lamp".into());
        scene.avatars[1].held_item = Some("lamp".into());
        scene.items[0].holder = "moth".into();
        for (i, other) in [(0, "moth"), (3, "vale")] {
            let cue = focus(&yes, &yes.entities[i], other);
            assert!(cue.contains("both chose") && !cue.contains("offer"));
        }
        let callback = with_line(&yes, "vale", "What do you hope to find in the dark?").unwrap();
        let search = |c: &Context| plan(c, &c.entities[0], Decision::Darkness);
        assert!(search(&callback) == Plan::Agreed);
        let repeat =
            with_line(&yes, "vale", "Pip, shall we find a dark room for the Lamp?").unwrap();
        assert!(search(&repeat) == Plan::Agreed);
        assert!(search(&with_line(&yes, "moth", "I changed my mind.").unwrap()) == Plan::Declined);
        for reply in [
            "No, thanks.",
            "Maybe.",
            "Only if you lead.",
            "I like that, Keeper.",
        ] {
            assert!(search(&with_line(&offered, "moth", reply).unwrap()) != Plan::Agreed);
        }
        for line in [
            "Keeper, let's find a dark room.",
            "Let's find somewhere dark if you like.",
        ] {
            let proposal = with_line(&c, "vale", line).unwrap();
            assert!(search(&with_line(&proposal, "moth", "Sure.").unwrap()) == Plan::Open);
        }
        yes.conversation[0].witnesses = Some(vec!["vale".into()]);
        assert!(search(&yes) == Plan::Open);
    }

    #[test]
    fn a_question_is_not_a_decision() {
        let c = lamp_talk();
        assert!(!focus(&c, &c.entities[0], "moth").contains("Ask"));
        let next = super::super::with_line(&c, "vale", "I'd like to lead.").unwrap();
        assert!(plan(&next, &next.entities[3], Decision::Lead) == Plan::Open);
        let next = super::super::with_line(&c, "vale", "Would you like to lead?").unwrap();
        assert!(plan(&next, &next.entities[3], Decision::Lead) == Plan::Open);
        let next = super::super::with_line(&next, "moth", "I'll lead if you want me to.").unwrap();
        assert!(plan(&next, &next.entities[0], Decision::Lead) == Plan::Open);
        let next = super::super::with_line(&next, "moth", "I'll lead. Stay close.").unwrap();
        assert!(focus(&next, &next.entities[0], "moth").contains("their offer"));
        let next = super::super::with_line(&next, "vale", "I'll follow.").unwrap();
        assert!(plan(&next, &next.entities[0], Decision::Lead) == Plan::Agreed);
        let next = super::super::with_line(&next, "moth", "I won't lead.").unwrap();
        assert!(plan(&next, &next.entities[0], Decision::Lead) == Plan::Declined);
        let next = super::super::with_line(&next, "vale", "I'll lead.").unwrap();
        assert!(focus(&next, &next.entities[0], "moth").contains("your proposal"));
    }

    #[test]
    fn a_question_about_the_lamp_establishes_the_subject_without_disclosing_fuel() {
        let mut c = super::super::with_line(
            &lamp_talk(),
            "vale",
            "Can you tell whether the lamp needs anything?",
        )
        .unwrap();
        for visible in [false, true] {
            c.outcome.as_mut().unwrap().avatars[0].held_item = visible.then(|| "lamp".into());
            assert_eq!(
                custody::irrelevant_hint(&c, &c.entities[3], "I can ask Vale where to find Lamp."),
                visible
            );
            for (fact, needs) in [("Has oil; unlit.", false), ("Empty; unlit.", true)] {
                c.entities[2].facts = vec![fact.into()];
                for answer in [
                    "It needs oil, obviously.",
                    "Needs oil.",
                    "Yes, it needs a little oil.",
                    "Needs more oil.",
                ] {
                    assert_eq!(
                        observations::speech_matches(answer, &c, "moth"),
                        visible && needs,
                        "{answer}"
                    );
                }
                let prompt = focus(&c, &c.entities[3], "vale");
                assert_eq!(prompt.contains("can't see the lamp"), !visible);
                assert_eq!(prompt.contains("oil"), visible);
                assert_eq!(
                    observations::speech_matches("It has oil.", &c, "moth"),
                    visible && !needs
                );
                assert!(observations::speech_matches("I can't tell.", &c, "moth"));
            }
        }
    }

    #[test]
    fn a_stowed_lamp_constrains_plans_without_disclosing_its_fuel() {
        let mut c = context();
        c.entities[0].desire.as_mut().unwrap().items.clear();
        c.entities[2].facts = vec!["Has oil; unlit.".into()];
        c.entities[3].desire.as_mut().unwrap().lit = Some(true);
        let mut scene = solo_departure();
        scene.card.kind = "talk".into();
        scene.card.target = Some("moth".into());
        scene.avatars[0].holding = vec!["lamp".into(), "cloth".into()];
        scene.avatars[1].holding.clear();
        scene.avatars[1].location = "station".into();
        scene.avatars[1].travel = None;
        for item in &mut scene.items[..2] {
            item.location = "station".into();
            item.holder = "vale".into();
        }
        scene.observations.push(observations::Observation {
            id: "lamp-flame".into(),
            value: false,
        });
        c.outcome = Some(scene);
        for hand in [None, Some("cloth".into())] {
            c.outcome.as_mut().unwrap().avatars[0].held_item = hand;
            let pip = &c.entities[3];
            assert!(observations::lamp_oil(&c, "moth").is_none());
            assert!(observations::light_plan(&c, "moth").is_none());
            let check = super::super::super::Check::new(&c, pip, super::super::super::Part::Line);
            for line in ["Yes, Vale—I’d love to carry the lamp, though I still need to find oil to light it.", "Can you fill the lamp with oil now?", "I'll carry it if you light it first.", "I want to see what the Lamp does once it's filled."] {
                assert!(check.for_publication(line,true).is_err(),"{line}");
            }
            assert!(check
                .for_publication("I'll carry it if you stay close.", true)
                .is_ok());
        }
        let before = focus(&c, &c.entities[3], "vale");
        c.entities[2].facts = vec!["Empty; unlit.".into()];
        assert_eq!(before, focus(&c, &c.entities[3], "vale"));
        assert!(observations::speech_matches(
            "Could you find oil for the lamp?",
            &c,
            "moth"
        ));
    }

    #[test]
    fn fueled_lamp_needs_a_carrier_not_a_firestarter() {
        let mut c = context();
        c.entities[0].desire.as_mut().unwrap().items.clear();
        c.entities[1].facts = vec!["Paths visible now: Behind the Station.".into()];
        c.entities[2].facts = vec!["Has oil; unlit.".into()];
        c.entities[3].desire.as_mut().unwrap().lit = Some(true);
        let mut o = solo_departure();
        o.card.kind = "talk".into();
        o.card.target = Some("moth".into());
        o.avatars[1].location = "station".into();
        o.avatars[1].held_item = Some("lamp".into());
        o.items[0].location = "station".into();
        o.observations.push(observations::Observation {
            id: "lamp-flame".into(),
            value: false,
        });
        c.outcome = Some(o);
        let pip = &c.entities[3];
        assert!(!focus(&c, pip, "vale").contains("lead"));
        for line in [
            "I'll trade you my cloth for the lamp.",
            "Let's go to the Empty station.",
            "Let's go to Behind the Station.",
            "I need you to light it.",
            "I’m keeping the lamp and lighting it.",
            "I don't want the lamp itself.",
            "You said the lamp’s lit.",
        ] {
            assert!(unsupported(&c, pip, line), "{line}");
        }
        for line in [
            "I'll walk behind the station with you.",
            "I want to stay at the station.",
            "Will you lead until the lamp is lit?",
            "It'll light itself. I'll go first.",
            "You don't need to light it.",
            "I’ll carry it if you lead.",
        ] {
            assert!(!unsupported(&c, pip, line), "{line}");
        }
        let mut no_map = super::super::with_line(&c, "vale", "Will you carry the lamp?").unwrap();
        no_map.entities[1].facts.clear();
        for line in [
            "I'll carry the lamp if you light it first.",
            "I'll take it if you light it first.",
        ] {
            assert!(unsupported(&no_map, &no_map.entities[3], line), "{line}");
        }
        let vale = &no_map.entities[0];
        assert!(unsupported(
            &no_map,
            vale,
            "I'm holding the Empty lamp. Are you ready?"
        ));
        assert!(unsupported(
            &no_map,
            vale,
            "I'll lead, or you can follow. Which do you want?"
        ));
        let offer = super::super::with_line(&c, "vale", "I'll lead.").unwrap();
        let next = super::super::with_line(&offer, "moth", "I'll follow with the lamp.").unwrap();
        let vale = &next.entities[0];
        assert!(focus(&next, vale, "moth").contains("agreement about walking order"));
        assert!(unsupported(
            &next,
            vale,
            "Should I lead or would you like to?"
        ));
        assert!(!unsupported(&next, vale, "What do you hope to find there?"));
        assert!(!unsupported(&next, vale, "I’ll lead. What worries you?"));
        c.entities[2].facts = vec!["Empty; unlit.".into()];
        assert!(!focus(&c, &c.entities[3], "vale").contains("lights itself"));
    }

    #[test]
    fn travel_stays_on_visible_exits() {
        let mut c = context();
        c.outcome = Some(solo_departure());
        let card = &mut c.outcome.as_mut().unwrap().card;
        card.kind = "talk".into();
        card.target = Some("moth".into());
        let station = c.entities.iter_mut().find(|e| e.id == "station").unwrap();
        station.facts =
            vec!["Paths visible now: Black pond, Behind the Station, Imaginary City.".into()];
        let vale = &c.entities[0];
        assert_eq!(
            paths(&c, vale).unwrap(),
            ["Black pond", "Behind the Station"]
        );
        assert!(unsupported(
            &c,
            vale,
            "Should we head to the lighthouse now?"
        ));
        assert!(unsupported(
            &c,
            vale,
            "Will you walk with me to the ferry dock?"
        ));
        assert!(!unsupported(
            &c,
            vale,
            "Could you carry the lamp to the pond?"
        ));
        c.entities[0].perception = Some(Default::default());
        assert!(!unsupported(&c, &c.entities[0], "Look at the clock."));
        assert!(unsupported(&c, &c.entities[0], "Look at the lighthouse."));
        c.concealed.push("pond".into());
        assert_eq!(paths(&c, &c.entities[0]).unwrap(), ["Behind the Station"]);
        c.entities[0].senses.push("blind".into());
        assert!(paths(&c, &c.entities[0]).is_none());
    }
}
