use super::{lamp_full, oil_requested, Context};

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
        if conditional && !sentence.contains("without") {
            return false;
        }
        sentence.split([',', ':', '—']).flat_map(|s| s.split(" but ")).any(|clause| {
            let words: Vec<_> = clause.split(|c: char| !c.is_alphanumeric() && c != '\'')
                .filter(|w| !w.is_empty()).collect();
            let any = |terms: &str| terms.split_whitespace().any(|w| words.contains(&w));
            let lamp = any("lamp lamp's wick flame")
                    || topic && any("it it's it'll its")
                    || speaker == "lamp" && any("i my i'm");
            topic |= lamp;
            if any("was were yesterday earlier said thought") {
                return false;
            }
            let fuel = any("oil fuel");
            let denied = any("not never") || words.iter().any(|w| w.ends_with("n't"));
            let spare = any("spare extra backup reserve later");
            if lamp && refused && (!any("until unless") || fuel || any("flask")) {
                let future = any("will shall won't cannot can't wouldn't it'll then so without");
                if future && (any("dark unlit lightless") && !denied
                    || any("won't cannot can't wouldn't") && any("light burn shine glow")) {
                    return true;
                }
            }
            if denied || spare || any("when once until") {
                return false;
            }
            if lamp && (any("dry empty drained starved") || clause.contains("run out")
                || clause.contains("runs out") || clause.contains("running out")) {
                return true;
            }
            if !full {
                return false;
            }
            let for_lamp = lamp || !oil_requested(context, speaker)
                && !any("for") && (refused || topic || any("we i"));
            if lamp && fuel && any("lacks needs") && !any("no enough") {
                return true;
            }
            if for_lamp && (fuel || any("refill refueling refilling") || lamp && any("flask"))
                && !any("enough plenty no") && any("need needs require requires short low worry worried find fetch buy trade borrow get") {
                return true;
            }
            fuel && (lamp || refused) && (clause.contains("running low")
                || clause.contains("running out") || clause.contains("no oil left"))
        })
    })
}

#[cfg(test)]
mod tests {
    use super::super::super::{tests, Check, Part};
    use super::*;
    use serde_json::json;

    fn refusal() -> Context {
        let mut c = tests::context();
        c.focus = None;
        c.entities[0].desire = None;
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
                    turn.refused_ask = Some(
                        serde_json::from_value(
                            json!({"requester":"vale","holder":"keeper","item":"oil"}),
                        )
                        .unwrap(),
                    );
                }
                c.speakers = vec![speaker.into()];
                let entity = c.entities.iter().find(|e| e.id == speaker).unwrap();
                let check = Check::new(&c, entity, Part::Line);
                assert_eq!(lamp_full(&c, speaker), !legacy);
                for bad in [
                    "Then the lamp shall remain dark.",
                    "Then the lamp shall burn dry.",
                    "The lamp won't light without that flask.",
                    "Should I refill the lamp?",
                ] {
                    for finished in [false, true] {
                        assert_eq!(
                            check.for_publication(bad, finished),
                            Err("observable_state"),
                            "{speaker}: {bad}"
                        );
                    }
                }
                assert_ne!(
                    check.system_for_attempt("Scene.", Some("observable_state")),
                    "Scene."
                );
                for good in [
                    "The lamp is unlit.",
                    "The lamp won't run dry.",
                    "We don't need more oil.",
                    "When the lamp runs dry, ask again.",
                ] {
                    assert!(
                        check.for_publication(good, true).is_ok(),
                        "{speaker}: {good}"
                    );
                }
            }
        }
    }

    #[test]
    fn no_charge_disclosure_or_false_link_to_an_unrelated_refusal() {
        let mut c = refusal();
        c.outcome.as_mut().unwrap().card.item = Some("cloth".into());
        assert!(super::super::fuel_matches(
            "Then the lamp shall remain dark.",
            &c,
            "vale"
        ));
        assert!(!super::super::fuel_matches("Do we need oil?", &c, "vale"));
        c.entities[0].senses.push("blind".into());
        assert!(!lamp_full(&c, "vale"));
        c.entities[0].senses.clear();
        c.outcome.as_mut().unwrap().avatars[2].held_item = None;
        assert!(!lamp_full(&c, "vale"));
        c.covered.push("lamp".into());
        assert!(!lamp_full(&c, "moth"));
    }

    #[test]
    fn charges_distinguish_an_unnecessary_refill_from_a_real_oil_request() {
        let mut c = refusal();
        for bad in [
            "Do we need oil?",
            "Find more oil for the lamp.",
            "Will the lamp run dry?",
            "Can we top up the lamp?",
            "The lamp needs the flask.",
        ] {
            assert!(!super::super::fuel_matches(bad, &c, "vale"), "{bad}");
        }
        for good in [
            "The flask is yours.",
            "I need a spare flask.",
            "Your oil stays with you.",
            "No need to refill the lamp.",
            "The lamp is full.",
            "I need oil for my boots.",
        ] {
            assert!(super::super::fuel_matches(good, &c, "vale"), "{good}");
        }
        c.outcome
            .as_mut()
            .unwrap()
            .lamp_fuel
            .as_mut()
            .unwrap()
            .charges = 1;
        assert!(super::super::fuel_matches(
            "The lamp is low on oil.",
            &c,
            "vale"
        ));
        c.outcome
            .as_mut()
            .unwrap()
            .lamp_fuel
            .as_mut()
            .unwrap()
            .charges = 0;
        assert!(super::super::fuel_matches(
            "The lamp needs oil.",
            &c,
            "vale"
        ));
        assert!(super::super::fuel_matches(
            "Can I refill the lamp?",
            &c,
            "vale"
        ));
    }
}
