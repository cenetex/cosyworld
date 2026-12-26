use super::{conditional, mentions};

fn route(action: &str) -> bool {
    let direction = " behind the station";
    if let Some((movement, tail)) = action.split_once(direction) {
        if (tail.is_empty() || tail.starts_with(" for "))
            && (movement.starts_with("follow ")
                || matches!(
                    movement,
                    "walk" | "check" | "look" | "explore" | "see what's" | "see what lies"
                ))
        {
            return true;
        }
    }
    let directed = action.contains(direction);
    let act = action.replace(direction, "");
    let verb = act
        .trim_end_matches(" together")
        .trim_end_matches(" with me");
    matches!(
        verb,
        "fancy a walk" | "ready for a walk" | "take a walk" | "walk"
    ) || (verb != act || directed) && matches!(verb, "go" | "come" | "head")
        || directed && verb.starts_with("take ") && verb.ends_with(" path")
}

pub(super) fn invitation(clause: &str) -> bool {
    let mut act = clause.trim_end_matches('?');
    for prefix in [
        "then ",
        "still ",
        "are you ",
        "do you ",
        "would you ",
        "will you ",
        "can we ",
        "shall we ",
        "let's ",
        "still ",
        "like to ",
        "want to ",
        "ready to ",
    ] {
        act = act.strip_prefix(prefix).unwrap_or(act);
    }
    matches!(act, "take the path" | "take the trail" | "take the tunnel")
        || route(act)
        || act
            .strip_prefix("i'll ")
            .or_else(|| act.strip_prefix("i will "))
            .and_then(|line| line.strip_suffix(" with you"))
            .is_some_and(route)
}

pub(super) fn departure(clause: &str) -> bool {
    let act = clause.strip_prefix("then ").unwrap_or(clause);
    invitation(act)
        || matches!(
            act,
            "let's go" | "let's head out" | "let's get going" | "let's be off"
        )
}

pub(super) fn accepts(clause: &str, line: &str) -> bool {
    if line.contains('?')
        || conditional(line)
        || [
            "no",
            "not",
            "alone",
            "instead",
            "rather",
            "won't",
            "wait",
            "changed my mind",
        ]
        .iter()
        .any(|w| mentions(line, w))
    {
        return false;
    }
    let act = clause.strip_prefix("then ").unwrap_or(clause);
    act.starts_with("let's ") && departure(act)
        || matches!(
            act,
            "lead on" | "i'll follow" | "i'll follow you" | "after you" | "i'm with you"
        )
}

#[cfg(test)]
mod tests {
    use super::super::super::super::{Check, Part};
    use super::super::super::with_line;
    use super::super::{focus, reopens, tests::lamp_talk};

    #[test]
    fn accepting_by_action_ends_the_invitation_and_keeps_the_useful_reply() {
        let c = lamp_talk();
        for (question, answer) in [
            (
                "Pip, shall we walk behind the station?",
                "Let’s go, Vale; I’d love a walk behind the station.",
            ),
            (
                "Pip, shall we check behind the station?",
                "Yes—let’s walk behind the station together.",
            ),
            ("Ready for a walk?", "Lead on, Vale."),
            (
                "Want to walk behind the station with me, Pip?",
                "Aye, Vale. I’d like that—let’s walk together.",
            ),
            (
                "A warm draft beats the main platform, Pip. Let’s take the tunnel.",
                "Aye, Vale. Tunnel it is—lead the way.",
            ),
            (
                "I’ll walk behind the station with you, Pip.",
                "Lovely, Vale—let’s ask the keeper how to light my lamp.",
            ),
            (
                "Shall we follow the keeper behind the station?",
                "Yes, let’s follow them behind the station.",
            ),
        ] {
            let offered = with_line(&c, "vale", question).unwrap();
            let next = with_line(&offered, "moth", answer).unwrap();
            for (i, who) in [(0, "moth"), (3, "vale")] {
                let cue = focus(&next, &next.entities[i], who);
                assert!(
                    cue.contains("agreed to walk together") && !cue.contains("You can walk"),
                    "{cue}"
                );
            }
            let check = Check::new(&next, &next.entities[0], Part::Line);
            for repeat in [
                "I’d love that too, Pip—let’s walk behind the station.",
                "The lamp’s ready; let’s see what’s behind the station.",
                "Want to walk behind the station together, Pip?",
            ] {
                assert_eq!(
                    check.for_publication(repeat, true),
                    Err("repeat"),
                    "{repeat}"
                );
            }
            let response = with_line(&next, "vale", "Mind the steps.").unwrap();
            let check = Check::new(&response, &response.entities[3], Part::Line);
            assert_eq!(
                check
                    .verdict("Then let’s go, Vale. I’ll watch my feet.", true)
                    .unwrap()
                    .0,
                "I’ll watch my feet."
            );
            for changed in [
                "Shall we walk to the pond?",
                "Let's check the lamp.",
                "Will you lead?",
                "Let's go if it clears.",
            ] {
                assert!(!reopens(&next, &next.entities[0], changed), "{changed}");
            }
        }
    }

    #[test]
    fn a_counteroffer_is_not_an_agreement() {
        let c = lamp_talk();
        let offer = with_line(&c, "vale", "Shall we walk behind the station?").unwrap();
        for answer in [
            "Let's go alone.",
            "Let's go to the pond instead.",
            "Let's go, if the lamp lights.",
            "Let's go?",
            "Let's go, Keeper.",
        ] {
            let next = with_line(&offer, "moth", answer).unwrap();
            assert!(
                !focus(&next, &next.entities[0], "moth").contains("agreed to walk together"),
                "{answer}"
            );
        }
    }
}
