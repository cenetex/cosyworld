use super::{lamp_full, oil_requested, Context};

pub(super) fn empty_flask(text: &str) -> bool {
    let text = text
        .to_lowercase()
        .replace('’', "'")
        .replace("oil flask", "flask");
    text.split_inclusive(['.', '?', '!', ';', '\n'])
        .any(|line| {
            if line.ends_with('?') || !line.contains("flask") {
                return false;
            }
            line.split([',', '—'])
                .flat_map(|s| s.split(" but "))
                .any(|clause| {
                    let word = |w| {
                        clause
                            .split(|c: char| !c.is_alphabetic() && c != '\'')
                            .any(|s| s == w)
                    };
                    if [
                        "not", "isn't", "never", "if", "when", "once", "was", "were", "until",
                    ]
                    .into_iter()
                    .any(word)
                    {
                        return false;
                    }
                    [
                        "empty flask",
                        "dry flask",
                        "flask is empty",
                        "flask's empty",
                        "flask is dry",
                        "flask's dry",
                        "flask has no oil",
                        "flask is drained",
                    ]
                    .iter()
                    .any(|claim| clause.contains(claim))
                })
        })
}

pub(super) fn unsupported(text: &str, context: &Context, speaker: &str, mut topic: bool) -> bool {
    let full = lamp_full(context, speaker);
    let refused = context.outcome.as_ref().is_some_and(|turn| {
        turn.refused_ask
            .as_ref()
            .is_some_and(|ask| ask.item == "oil")
            || turn.card.kind == "ask"
                && turn.card.accepted == Some(false)
                && turn.card.item.as_deref() == Some("oil")
    });
    if !full && !refused {
        return false;
    }
    let lower = text.to_lowercase().replace('’', "'");
    lower.split(['.', '!', '?', ';', '\n']).any(|sentence| {
        let conditional = ["when ", "once ", "if ", "until ", "after "]
            .iter().any(|s| sentence.trim().starts_with(s));
        let missing_flask = sentence.contains("without")
            && ["oil", "flask", "fuel"].iter().any(|s| sentence.contains(s));
        if conditional && !missing_flask {
            return false;
        }
        sentence.split([',', ':', '—']).flat_map(|s| s.split(" but ")).any(|clause| {
            let words: Vec<_> = clause.split(|c: char| !c.is_alphanumeric() && c != '\'')
                .filter(|w| !w.is_empty()).collect();
            let any = |terms: &str| terms.split_whitespace().any(|w| words.contains(&w));
            let lamp = any("lamp lamp's wick flame")
                || topic && any("it it's it'll its") && !any("flask")
                || speaker == "lamp" && any("i my i'm");
            topic |= lamp;
            if any("was were yesterday earlier said thought") {
                return false;
            }
            let fuel = any("oil fuel");
            let denied = any("not never") || words.iter().any(|w| w.ends_with("n't"));
            if lamp && refused && (!any("until unless") || fuel || any("flask")) {
                let future = missing_flask || any("will shall won't cannot can't wouldn't it'll without")
                    || any("then so") && any("stay stays remain remains");
                let no_light = any("won't cannot can't wouldn't") && any("light burn shine glow")
                    && !any("dry out");
                let extinction = any("dark unlit lightless") ||
                    ["go out", "goes out", "burn out", "burns out"].iter().any(|s| clause.contains(s));
                if future && (extinction && !denied || no_light) {
                    return true;
                }
            }
            if denied || any("spare extra backup reserve later when once until") {
                return false;
            }
            let shortage = ["out of oil", "no oil left", "out of fuel", "no fuel left", "running low", "running out"]
                .iter().any(|s| clause.contains(s));
            if (lamp || any("we we're we've") && (refused || fuel)) && shortage {
                return true;
            }
            if lamp && !any("flask") && (any("dry empty drained starved") || clause.contains("run out") || clause.contains("runs out")) {
                return true;
            }
            let for_lamp = lamp || !oil_requested(context, speaker)
                && !any("for keep keeping hold holding") && (refused || topic || any("we i"));
            full && for_lamp && (fuel || any("refill refueling refilling") || lamp && any("flask"))
                && !any("enough plenty no") && any("need needs lacks require requires short low worry worried find fetch buy trade borrow get")
        })
    })
}

#[cfg(test)]
mod tests {
    use super::super::super::{entity, messages, outcome::valid_outcome, tests, Check, Part};
    use super::super::fuel_matches;
    use super::*;
    use serde_json::json;

    fn refusal() -> Context {
        let mut c = tests::context();
        c.focus = None;
        c.entities[0].desire = None;
        c.entities[0].facts.clear();
        c.entities[0].perception = Some(Default::default());
        c.entities[2].facts = vec!["Has oil; unlit.".into()];
        c.entities
            .push(serde_json::from_value(json!({"id":"keeper","facts":[],"memories":[]})).unwrap());
        c.outcome = Some(serde_json::from_value(json!({
            "card":{"kind":"ask","item":"oil","target":"keeper","accepted":false},
            "avatars":[
                {"id":"vale","location":"station","holding":[]},
                {"id":"keeper","location":"station","holding":["oil"],"heldItem":"oil"},
                {"id":"moth","location":"station","holding":["lamp"],"heldItem":"lamp"}
            ],
            "items":[{"id":"oil","location":"station","holder":"keeper"},{"id":"lamp","location":"station","holder":"moth"}],
            "lampFuel":{"charges":3,"capacity":3},
            "observations":[{"id":"lamp-flame","value":false}]
        })).unwrap());
        c
    }

    #[test]
    fn refused_flask_does_not_disable_a_fueled_lamp() {
        for legacy in [false, true] {
            let mut c = refusal();
            if legacy {
                c.outcome.as_mut().unwrap().lamp_fuel = None;
            }
            for speaker in ["keeper", "vale"] {
                if speaker == "vale" {
                    let turn = c.outcome.as_mut().unwrap();
                    turn.card = serde_json::from_value(json!({"kind":"wait"})).unwrap();
                    let ask = json!({"requester":"vale","holder":"keeper","item":"oil"});
                    turn.refused_ask = serde_json::from_value(ask).unwrap();
                }
                c.speakers = vec![speaker.into()];
                let entity = entity(&c, speaker);
                let view = messages(&c, entity, Part::Line);
                assert_eq!(view.system.contains("flask is unnecessary"), !legacy);
                if speaker == "vale" {
                    assert_eq!(view.assistant.contains("lamp is full and unlit"), !legacy);
                }
                let check = Check::new(&c, entity, Part::Line);
                assert_eq!(lamp_full(&c, speaker), !legacy);
                for bad in [
                    "The keeper keeps it. The lamp stays alight. I will wait elsewhere.",
                    "The lamp burns.",
                    "The glass is hot.",
                    "Then the lamp shall remain dark.",
                    "Then the lamp shall burn dry.",
                    "Without that flask, the lamp stays dark.",
                    "The lamp will go out without your oil.",
                    "Should I refill the lamp?",
                ] {
                    for finished in [false, true] {
                        let reply = check.for_publication(bad, finished);
                        assert_eq!(reply, Err("observable_state"), "{speaker}: {bad}");
                    }
                }
                let retry = |reason| check.system_for_attempt("Scene.", Some(reason));
                assert_ne!(retry("observable_state"), "Scene.");
                for good in [
                    "The lamp is unlit.",
                    "The lamp won't burn dry.",
                    "The lamp won't go out.",
                    "The lamp stays dark until we enter the woods.",
                    "We don't need more oil.",
                    "When the lamp runs dry, ask again.",
                ] {
                    assert!(check.for_publication(good, true).is_ok(), "{good}");
                }
            }
        }
    }

    #[test]
    fn the_same_charges_support_a_lit_lamp_when_the_flame_is_observed() {
        let mut c = refusal();
        c.outcome.as_mut().unwrap().observations[0].value = true;
        c.entities[2].facts = vec!["Has oil; lit.".into()];
        let check = Check::new(&c, entity(&c, "keeper"), Part::Line);
        assert!(check
            .for_publication("The lamp stays alight.", true)
            .is_ok());
        assert!(check.for_publication("The lamp burns.", true).is_ok());
    }

    #[test]
    fn no_charge_disclosure_or_false_link_to_an_unrelated_refusal() {
        let mut c = refusal();
        c.outcome.as_mut().unwrap().card.item = Some("cloth".into());
        assert!(fuel_matches("Then the lamp shall remain dark.", &c, "vale"));
        assert!(!fuel_matches("Do we need oil?", &c, "vale"));
        c.entities[0].senses.push("blind".into());
        assert!(!lamp_full(&c, "vale"));
        c.entities[0].senses.clear();
        c.outcome.as_mut().unwrap().avatars[2].held_item = None;
        assert!(!lamp_full(&c, "vale"));
        c.covered.push("lamp".into());
        assert!(!lamp_full(&c, "moth"));
    }

    #[test]
    fn the_lamp_and_the_refused_flask_have_independent_contents() {
        let mut c = refusal();
        c.entities.push(serde_json::from_value(json!({"id":"oil","facts":["Full. Held with an empty Lamp, it fills it."],"memories":[]})).unwrap());
        c.speakers = vec!["keeper".into()];
        let keeper = entity(&c, "keeper");
        let check = Check::new(&c, keeper, Part::Line);
        assert!(messages(&c, keeper, Part::Line)
            .system
            .contains("full Oil flask"));
        for line in [
            "The lamp is full. Keep your empty flask.",
            "The flask's empty.",
            "Keep your flask.",
            "Keep it.",
        ] {
            assert!(check.for_publication(line, true).is_err(), "{line}");
        }
        for line in [
            "I'm keeping it.",
            "The flask isn't empty.",
            "When the flask is empty, ask again.",
        ] {
            assert!(check.for_publication(line, true).is_ok(), "{line}");
        }
        assert!(Check::new(&c, entity(&c, "vale"), Part::Line)
            .for_publication("Keep it.", true)
            .is_ok());
        c.outcome
            .as_mut()
            .unwrap()
            .lamp_fuel
            .as_mut()
            .unwrap()
            .charges = 0;
        assert!(!fuel_matches("The flask is empty.", &c, "keeper"));
        assert!(fuel_matches("The lamp is empty.", &c, "keeper"));
        c.covered.push("oil".into());
        assert!(!super::super::flask_full(&c, "keeper"));
    }

    #[test]
    fn charges_distinguish_an_unnecessary_refill_from_a_real_oil_request() {
        let mut c = refusal();
        for bad in [
            "Do we need oil?",
            "We’re out of oil.",
            "We've got no oil left.",
            "Find more oil for the lamp.",
            "Will the lamp run dry?",
            "Can we top up the lamp?",
            "The lamp needs the flask.",
        ] {
            assert!(!fuel_matches(bad, &c, "vale"), "{bad}");
        }
        for good in [
            "No need to refill the lamp.",
            "I need oil for my boots.",
            "We're not out of oil.",
            "I need to keep the oil.",
            "The lamp is full. The flask is empty.",
        ] {
            assert!(fuel_matches(good, &c, "vale"), "{good}");
        }
        for (charges, line) in [
            (2, "The lamp has oil."),
            (1, "The lamp is low on oil."),
            (0, "The lamp needs oil."),
            (0, "Can I refill the lamp?"),
        ] {
            let turn = c.outcome.as_mut().unwrap();
            turn.lamp_fuel.as_mut().unwrap().charges = charges;
            assert!(valid_outcome(turn));
            assert!(fuel_matches(line, &c, "vale"));
            assert!(!lamp_full(&c, "vale"));
        }
        let turn = c.outcome.as_mut().unwrap();
        turn.observations[0].value = true;
        assert!(!valid_outcome(turn));
        turn.lamp_fuel.as_mut().unwrap().charges = 4;
        assert!(!valid_outcome(turn));
    }
}
