use super::super::mentions;
use super::{holder, name, transfers, Context, TurnOutcome};

pub(super) fn claimed(text: &str, context: &Context, speaker: &str, outcome: &TurnOutcome) -> bool {
    let mut refused = if outcome.card.accepted == Some(false) {
        transfers(context)
    } else {
        Vec::new()
    };
    if let Some(ask) = &outcome.refused_ask {
        if !refused.iter().any(|&(id, _, _)| id == ask.item) {
            refused.push((&ask.item, &ask.holder, &ask.requester));
        }
    }
    let unambiguous = refused.len() == 1;
    refused.into_iter().any(|(item, from, to)| {
        if (speaker != from && speaker != to) || holder(outcome, item) != Some(from) {
            return false;
        }
        let label = name(item).to_lowercase().replace('’', "'");
        let noun = label.split_whitespace().last().unwrap_or(&label);
        let participants = [name(from).to_lowercase(), name(to).to_lowercase()];
        let mut pronoun = unambiguous;
        for sentence in text.split_inclusive(['.', '!', '?', ';', '\n']) {
            let line = sentence.trim().to_lowercase().replace('’', "'");
            let conditional = "if when unless once remember yesterday before earlier";
            if line.ends_with('?') || conditional.split_whitespace().any(|w| mentions(&line, w)) {
                continue;
            }
            if speaker == from
                && unambiguous
                && line.strip_prefix("keep ").is_some_and(|rest| {
                    let object = rest.trim_end_matches(['.', '!', ';']);
                    let object = object
                        .strip_prefix("your ")
                        .or_else(|| object.strip_prefix("the "))
                        .unwrap_or(object);
                    (pronoun && object == "it") || object == label || object == noun
                })
            {
                return true;
            }
            let named = mentions(&line, &label) || mentions(&line, &format!("the {noun}"));
            if named {
                pronoun = true;
            } else if outcome
                .items
                .iter()
                .any(|other| other.id != item && mentions(&line, &name(&other.id).to_lowercase()))
            {
                pronoun = false;
            }
            if !(named || pronoun && mentions(&line, "it")) {
                continue;
            }
            for clause in line
                .split([',', '—', ':'])
                .flat_map(|s| s.split(" and "))
                .flat_map(|s| s.split(" but "))
            {
                if completed(clause.trim(), &label, noun, pronoun, &participants) {
                    return true;
                }
            }
        }
        false
    })
}

fn completed(
    clause: &str,
    label: &str,
    noun: &str,
    pronoun: bool,
    participants: &[String; 2],
) -> bool {
    let clause = clause
        .trim_end_matches(['.', '!', ';'])
        .trim_start_matches("then ");
    let Some(action) = participants
        .iter()
        .map(String::as_str)
        .chain([
            "i", "you", "they", "he", "she", "i've", "you've", "they've", "i'm", "you're",
            "they're",
        ])
        .find_map(|subject| clause.strip_prefix(subject)?.strip_prefix(' '))
    else {
        return false;
    };
    let action = action
        .trim_start_matches("have ")
        .trim_start_matches("has ")
        .trim_start_matches("just ")
        .trim_start_matches("am ")
        .trim_start_matches("is ")
        .trim_start_matches("are ");
    let Some((verb, rest)) = action.split_once(' ') else {
        return false;
    };
    const TRANSFERS: &str = "give gives gave given giving hand hands handed handing pass passes passed passing return returns returned returning receive receives received receiving";
    if !TRANSFERS.split_whitespace().any(|word| verb == word) {
        return false;
    }
    let rest = rest.trim_start_matches("over ").trim_start_matches("back ");
    let object = participants
        .iter()
        .map(String::as_str)
        .chain(["me", "you", "him", "her", "them"])
        .find_map(|who| rest.strip_prefix(who)?.strip_prefix(' '))
        .unwrap_or(rest);
    let object = object.trim_start_matches("the ");
    [
        Some(label.strip_prefix("the ").unwrap_or(label)),
        Some(noun),
        pronoun.then_some("it"),
    ]
    .into_iter()
    .flatten()
    .filter_map(|item| object.strip_prefix(item))
    .any(|tail| {
        tail.is_empty()
            || [" to ", " from ", " back", " over", " away", " now"]
                .iter()
                .any(|part| tail.starts_with(part))
    })
}
