//! Occasional place captions share scene facts while characters keep dialogue.
use super::{card_exchange, mentions, name, observations, profiles, Context, Entity};

pub(super) fn legacy_scenery() -> bool {
    true
}

/// A place whose pack gives it a `voice` narrates in its own first person.
fn narrator(id: &str) -> bool {
    profiles()[id]["voice"].is_string()
}

pub(super) fn voice(id: &str) -> String {
    let voice = profiles()[id]["voice"]
        .as_str()
        .unwrap_or("An atmospheric caption in the third person.");
    format!("{voice} One sensory detail from this scene in a single sentence of 5 to 10 words.")
}

pub(super) fn transcript(context: &Context, entity: &Entity) -> String {
    let own = name(&entity.id);
    let setting = profiles()[&entity.id]["persona"]
        .as_str()
        .unwrap_or_default()
        .split_inclusive('.')
        .next()
        .unwrap_or_default()
        .to_string();
    if let Some(target) = card_exchange::subject(context, &entity.id) {
        let item = name(target);
        let object = super::person::the(&item);
        return format!("{own}. {setting}\n{item} is missing. Give one sound or texture from this setting. End with “without {object}” or “waits for {object}”. Five to eight words. Only the line.");
    }
    let mut lines = vec!["Current scene:".into(), format!("{own}.")];
    if !setting.is_empty() {
        lines.push(format!("Setting: {setting}"));
    }
    lines.push("Visible facts:".into());
    lines.extend(entity.facts.iter().cloned());
    for fact in observations::facts(context)
        .as_array()
        .into_iter()
        .flatten()
    {
        if let Some(text) = fact["fact"].as_str() {
            lines.push(text.into());
        }
    }
    if let Some(previous) = entity.previous.as_deref().filter(|text| short(text)) {
        lines.push(format!("Earlier atmosphere: {previous}"));
    }
    lines.push(format!("{own}:"));
    super::person::moments(&lines.join("\n"))
}

fn short(text: &str) -> bool {
    text.split_whitespace().nth(12).is_none()
}

pub(super) fn on_subject(text: &str, item_name: &str) -> bool {
    let line = text.to_lowercase().replace('’', "'");
    let item = item_name.to_lowercase().replace('’', "'");
    let noun = item.strip_prefix("the ").unwrap_or(&item);
    let Some((before, after)) = line.trim_end_matches(['.', '!', '…']).split_once(noun) else {
        return false;
    };
    let head = noun.split_whitespace().next_back().unwrap_or(noun);
    if [head, "it", "its"]
        .iter()
        .any(|word| mentions(after, word) || mentions(before, word))
    {
        return false;
    }
    let before = before.strip_suffix("the ").unwrap_or(before);
    match before {
        "without " => after
            .strip_prefix(", ")
            .is_some_and(|tail| tail.split_whitespace().count() >= 2),
        "" => [" is missing", " is gone", " is absent"]
            .iter()
            .any(|relation| {
                after.strip_prefix(relation).is_some_and(|rest| {
                    rest.is_empty() || rest.starts_with(", ") || rest.starts_with(" from ")
                })
            }),
        _ => after.is_empty() && (before.ends_with(" without ") || before.ends_with(" waits for ")),
    }
}

pub(super) fn consistent(text: &str, id: &str) -> bool {
    if !short(text) {
        return false;
    }
    let banned: &[&str] = if narrator(id) {
        &["you", "your", "yours"]
    } else {
        &[
            "i", "my", "mine", "me", "we", "our", "ours", "you", "your", "yours",
        ]
    };
    let personal = text
        .split(|c: char| !c.is_alphabetic())
        .map(str::to_lowercase)
        .any(|word| banned.contains(&word.as_str()));
    let character = profiles()
        .as_object()
        .into_iter()
        .flatten()
        .any(|(_, profile)| {
            profile["kind"] == "avatar"
                && profile["name"]
                    .as_str()
                    .is_some_and(|name| mentions(text, name))
        });
    !personal && !character
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn places_publish_only_one_short_image() {
        use super::super::{messages, tests, Check, Part};
        for (place, line) in [
            (
                "ratiradio-dispatch-window",
                "The clock ticks behind wired glass.",
            ),
            ("willows-thicket", "Our roots drink the rain."),
        ] {
            let mut c = tests::context();
            c.location = place.into();
            c.entities[1].id = c.location.clone();
            let place = &c.entities[1];
            let prompt = messages(&c, place, Part::Line);
            assert!(prompt.system.contains("5 to 10 words"));
            let check = Check::new(&c, place, Part::Line);
            for finished in [true, false] {
                let two = format!("{line} The wind rises.");
                assert_eq!(check.for_publication(&two, finished).unwrap().0, line);
                let long = "The clock without numbers keeps its own hours over the wired glass, and the empty desk beyond the hatch holds the night shift alone.";
                assert_eq!(check.for_publication(long, finished), Err("atmosphere"));
            }
        }
    }

    #[test]
    fn a_place_reveal_evicts_the_previous_caption() {
        use super::super::{messages, tests, Check, Part};
        use serde_json::json;
        let mut c = tests::context();
        c.location = "ratiradio-dispatch-window".into();
        c.speakers.clear();
        c.focus = None;
        c.entities[1].id = c.location.clone();
        c.entities[1].previous = Some("The clock ticks behind wired glass.".into());
        let mut outcome = tests::solo_departure();
        outcome.avatars[0].location = c.location.clone();
        c.outcome = Some(outcome);
        c.card_exchange = serde_json::from_value(json!([{
            "from": c.location, "to": "vale", "kind": "want",
            "owner": c.location, "id": "ratiradio-thermos", "targetKind": "item"
        }]))
        .unwrap();
        let place = &c.entities[1];
        let prompt = messages(&c, place, Part::Line);
        assert!(prompt.user.contains("Thermos is missing."));
        assert!(prompt.user.contains("without the Thermos"));
        assert!(!prompt.user.contains("Earlier atmosphere"));
        let check = Check::new(&c, place, Part::Line);
        let line = "An empty shelf waits for the Thermos.";
        assert_eq!(check.for_publication(line, true).unwrap().0, line);
        let recovered = card_exchange::recover(&c, &c.location, 240).unwrap();
        assert!(on_subject(&recovered.text, "Thermos"));
        for finished in [true, false] {
            for text in [
                "Thermos left alone on an empty shelf.",
                "The missing Thermos sits on the counter.",
                "The Thermos is missing its lid.",
                "Without the mug, the Thermos rattles.",
                "Without the Thermos, the Thermos rattles.",
                "Without the Thermos, it sits on a shelf.",
                "The Thermos is gone, but it's right here.",
            ] {
                assert_eq!(
                    check.for_publication(text, finished),
                    Err("card subject"),
                    "{text}"
                );
            }
            let text = "Without the Thermos, the counter feels cold.";
            assert_eq!(check.for_publication(text, finished).unwrap().0, text);
        }
        assert!(on_subject(
            "Red Beanie is gone, a quiet loss.",
            "Red Beanie"
        ));
        assert!(on_subject(
            "Thermos is missing from the cold wooden counter.",
            "Thermos"
        ));
        assert!(on_subject(
            "The reeds sigh without the Swede’s Pipe.",
            "The Swede's Pipe"
        ));
    }

    #[test]
    fn captions_stay_with_physical_details() {
        assert!(consistent("A faint shimmer rests on the water.", "attic"));
        assert!(consistent("Old boards creak beneath the dust.", "attic"));
        for text in [
            "My boards creak.",
            "I remember your journey.",
            "You gave away the bell.",
            "Vale gives the keeper a bell.",
            "I’ll remember that.",
        ] {
            assert!(!consistent(text, "attic"), "{text}");
        }
    }

    #[test]
    fn narrator_places_keep_their_own_voice() {
        assert!(narrator("willows-thicket"));
        assert!(!narrator("attic"));
        assert!(voice("willows-camp").contains("first person"));
        assert!(consistent(
            "I feel the tent rope pull against my sand.",
            "willows-camp"
        ));
        assert!(consistent("We lean to count again.", "willows-thicket"));
        for text in ["You should leave.", "The Swede is frightened."] {
            assert!(!consistent(text, "willows-camp"), "{text}");
        }
    }
}
