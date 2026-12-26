use super::super::{channel, custody, grounding, mentions, name, observations, Context, Entity};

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

#[derive(PartialEq)]
enum Decision {
    Carry,
    Lead,
}

fn decision(line: &str) -> Option<Decision> {
    let lower = line.to_lowercase();
    if ["lead", "follow", "go first", "go ahead"]
        .iter()
        .any(|term| mentions(&lower, term))
    {
        Some(Decision::Lead)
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

fn discussed(context: &Context, entity: &Entity, topic: Decision) -> bool {
    context.conversation.iter().any(|line| {
        context.speakers.contains(&line.actor_id)
            && super::witnessed(entity, line)
            && decision(&line.text).as_ref() == Some(&topic)
    })
}

pub(super) fn focus(context: &Context, entity: &Entity, other: &str) -> String {
    let id = entity.id.as_str();
    let ready = observations::fuel_satisfied(context, id)
        && observations::light_plan(context, id).is_some();
    let mut direction = match paths(context, entity) {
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
    if observations::stowed_lamp(context, id) {
        direction.push_str("Answer from your own plans and preferences. You cannot inspect other people's belongings. Leave equipment, fuel and bargains out of your answer. ");
        return direction;
    }
    if !ready {
        return direction;
    }
    direction.push_str("Use current holdings over old offers. Leave the automatic lighting and other equipment details unspoken. Speak about your plans or feelings. ");
    let owns = super::already_have(context, entity, "lamp");
    let asked = grounding::acting_avatar(context) != id;
    let wants = entity
        .desire
        .as_ref()
        .is_some_and(|d| d.lit == Some(true) && d.items.iter().any(|item| item == "lamp"));
    let prior = context
        .conversation
        .iter()
        .any(|l| l.actor_id == other && super::witnessed(entity, l));
    let holds = custody::visible_holder(context, id, "lamp") == Some(other);
    let intent = match (asked, owns, wants) {
        (true, true, true) if discussed(context, entity, Decision::Lead) =>
            "Respect any agreement about who goes first. Answer with one personal reason or concern. ",
        (true, true, true) => "The handoff is over. Decide who should lead and why. ",
        (true, false, true) => "You want to carry it yourself. Give a personal reason beyond wanting light. ",
        (true, _, _) => "Answer from your own plans. A place you hope to reach may have no visible path yet. ",
        (false, _, _) if holds && discussed(context, entity, Decision::Lead) =>
            "Your companion has the lamp now. Leave the walking order settled. Ask what they hope to find or what worries them. ",
        (false, _, _) if prior && holds =>
            "Your companion has the lamp now. The handoff is over. Offer to go first or ask who should lead. ",
        (false, _, _) if holds =>
            "Your companion has the lamp. Ask where they want to take it. ",
        (false, true, _) if other == "moth" && !prior => "Find out whether they want to carry the lamp. ",
        (false, true, _) if other == "moth" => "You still have the lamp. Make a direct offer to hand it over, without another question. ",
        (false, _, _) if prior => "Build on their answer. Offer a specific way to help without repeating a settled question. ",
        (false, _, _) => "Ask an open question about their plans, without suggesting a destination. ",
    };
    direction.push_str(intent);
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
    if !stowed
        && (!observations::fuel_satisfied(context, &entity.id)
            || observations::light_plan(context, &entity.id).is_none())
    {
        return false;
    }
    let holder = if super::already_have(context, entity, "lamp") {
        Some(entity.id.as_str())
    } else {
        custody::visible_holder(context, &entity.id, "lamp")
    };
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
    if opener
        && text.split_inclusive(['.', '!', '?']).any(|sentence| {
            sentence.ends_with('?')
                && decision(sentence).is_some_and(|topic| discussed(context, entity, topic))
        })
    {
        return true;
    }
    opener
        && !text.contains('?')
        && !lower.contains("let's")
        && !lower.contains("i'll ")
        && !lower.contains("i can ")
        && !lower.contains("i could ")
}

#[cfg(test)]
mod tests {
    use super::super::super::tests::{context, solo_departure};
    use super::*;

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
        assert!(observations::talk_matches(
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
        assert!(focus(&c, pip, "vale").contains("who should lead"));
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
        let next = super::super::with_line(&c, "moth", "I'll follow with the lamp.").unwrap();
        let vale = &next.entities[0];
        assert!(focus(&next, vale, "moth").contains("walking order settled"));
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
        c.concealed.push("pond".into());
        assert_eq!(paths(&c, &c.entities[0]).unwrap(), ["Behind the Station"]);
        c.entities[0].senses.push("blind".into());
        assert!(paths(&c, &c.entities[0]).is_none());
    }
}
