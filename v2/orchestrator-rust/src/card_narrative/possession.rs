//! Ground explicit, present-tense claims about game items before a speaker's
//! words become part of the conversation.
use super::{custody, kind, listener, name, profiles, Context};
use std::collections::BTreeMap;
use std::sync::OnceLock;

fn words(text: &str) -> Vec<String> {
    let mut result = Vec::new();
    let normalized = text.to_lowercase().replace('’', "'").replace(',', " , ");
    for word in normalized.split(|c: char| !c.is_alphanumeric() && !matches!(c, '\'' | ',')) {
        let word = word.trim_start_matches('\'').trim_end_matches('\'');
        if word.is_empty() {
            continue;
        }
        if let Some((stem, suffix)) = word.rsplit_once('\'') {
            let expanded = match suffix {
                "m" => Some("am"),
                "re" => Some("are"),
                "ve" => Some("have"),
                "s" => Some("'s"),
                _ => None,
            };
            if let Some(expanded) = expanded {
                result.extend([stem.into(), expanded.into()]);
                continue;
            }
        }
        result.push(word.into());
    }
    result
}

// Longest full names win. Short names can represent several real items: a
// speaker carrying Olive Oil may call it oil, but cannot call it Black cloth.
#[derive(Default)]
struct Names {
    labels: BTreeMap<Vec<String>, Vec<String>>,
    max_words: usize,
}

impl Names {
    fn insert(&mut self, label: &[String], id: &str) {
        if !label.is_empty() {
            self.max_words = self.max_words.max(label.len());
            self.labels
                .entry(label.to_vec())
                .or_default()
                .push(id.into());
        }
    }

    fn prefix(&self, words: &[String]) -> Option<(&[String], usize)> {
        (1..=words.len().min(self.max_words)).rev().find_map(|len| {
            self.labels
                .get(&words[..len])
                .map(|ids| (ids.as_slice(), len))
        })
    }
}

#[derive(Default)]
struct Catalog {
    items: Names,
    actors: Names,
}

fn catalog() -> &'static Catalog {
    static CATALOG: OnceLock<Catalog> = OnceLock::new();
    CATALOG.get_or_init(|| {
        let mut catalog = Catalog::default();
        let mut aliases = Names::default();
        let mut actor_aliases = Names::default();
        for (id, profile) in profiles().as_object().expect("profiles") {
            let Some(name) = profile["name"].as_str() else {
                continue;
            };
            let label = words(name);
            let label = label.strip_prefix(&["the".to_owned()]).unwrap_or(&label);
            if label.is_empty() {
                continue;
            }
            match profile["kind"].as_str() {
                Some("item") => {
                    catalog.items.insert(label, id);
                    // Last nouns cover Olive Oil, Black cloth, Household Token, etc.
                    if label.len() > 1 {
                        let noun = &label[label.len() - 1..];
                        if noun[0].len() >= 3 {
                            aliases.insert(noun, id);
                        }
                    }
                    if id == "oil" {
                        aliases.insert(&["oil".into()], id);
                    }
                }
                Some("avatar") => {
                    catalog.actors.insert(label, id);
                    if label.len() > 1 && !matches!(label[0].as_str(), "a" | "an" | "king" | "the")
                    {
                        actor_aliases.insert(&label[..1], id);
                    }
                }
                _ => {}
            }
        }
        for (names, aliases) in [
            (&mut catalog.items, aliases),
            (&mut catalog.actors, actor_aliases),
        ] {
            for (alias, ids) in aliases.labels {
                if !names.labels.contains_key(&alias) {
                    for id in ids {
                        names.insert(&alias, &id);
                    }
                }
            }
        }
        catalog
    })
}

fn first(words: &[String]) -> &str {
    words.first().map_or("", String::as_str)
}

fn skip<'a>(words: &'a [String], choices: &[&str]) -> &'a [String] {
    if choices.contains(&first(words)) {
        &words[1..]
    } else {
        words
    }
}

type Items = Vec<&'static [String]>;

fn item_list(mut words: &[String]) -> (Items, &[String]) {
    let mut items = vec![];
    let mut tail = words;
    loop {
        words = skip(
            words,
            &[
                "the", "a", "an", "this", "that", "some", "my", "your", "his", "her", "their",
            ],
        );
        let Some((ids, len)) = catalog().items.prefix(words) else {
            break;
        };
        items.push(ids);
        tail = &words[len..];
        if !matches!(first(tail), "," | "and" | "plus") {
            break;
        }
        words = skip(&tail[1..], &["and"]);
    }
    (items, tail)
}

struct Scene<'a> {
    context: &'a Context,
    speaker: &'a str,
    listener: Option<String>,
    cast: Vec<&'a str>,
}

impl Scene<'_> {
    // An empty candidate set means the words name a person whose current
    // inventory cannot be verified. Never guess between ambiguous pronouns.
    fn owner<'a>(&'a self, words: &[String]) -> Option<(Vec<&'a str>, usize)> {
        let token = first(words);
        let ids = match token {
            "i" | "me" | "my" | "mine" => vec![self.speaker],
            "you" | "your" | "yours" => self.listener.as_deref().into_iter().collect(),
            "he" | "him" | "his" | "she" | "her" | "hers" | "they" | "them" | "their"
            | "theirs" => {
                let pronoun = match token {
                    "he" | "him" | "his" => "he/",
                    "she" | "her" | "hers" => "she/",
                    _ => "they/",
                };
                self.cast
                    .iter()
                    .copied()
                    .filter(|&id| {
                        id != self.speaker
                            && profiles()[id]["pronouns"]
                                .as_str()
                                .is_some_and(|p| p.starts_with(pronoun))
                    })
                    .collect()
            }
            _ => {
                let words_after_the = skip(words, &["the"]);
                let (ids, len) = catalog().actors.prefix(words_after_the)?;
                let present = ids
                    .iter()
                    .filter(|id| self.cast.contains(&id.as_str()))
                    .map(String::as_str)
                    .collect();
                return Some((present, len + words.len() - words_after_the.len()));
            }
        };
        Some((ids, 1))
    }

    fn holds(&self, owner: &str, id: &str, in_hand: bool) -> bool {
        let ctx = self.context;
        if ctx
            .covered
            .iter()
            .chain(&ctx.concealed)
            .any(|hidden| hidden == id || hidden == owner)
        {
            return false;
        }
        if let Some(outcome) = &ctx.outcome {
            if in_hand {
                if owner != self.speaker {
                    return custody::visible_holder(ctx, self.speaker, id) == Some(owner);
                }
                if outcome
                    .avatars
                    .iter()
                    .any(|actor| actor.id == owner && actor.held_item.is_some())
                {
                    return custody::hand_item(ctx, owner) == Some(id);
                }
            }
            // The item table may omit entries at its cap. If present, its
            // final holder wins over an older or contradictory avatar row.
            if let Some(holder) = custody::holder(outcome, id) {
                return holder == owner;
            }
            return outcome
                .avatars
                .iter()
                .any(|a| a.id == owner && a.holding.iter().any(|item| item == id));
        }
        // Older local saves sent a bounded list of named holdings as a fact.
        let label = name(id);
        ctx.entities
            .iter()
            .filter(|e| e.id == owner)
            .flat_map(|e| &e.facts)
            .filter_map(|fact| fact.strip_prefix("Holding: "))
            .flat_map(|list| list.trim_end_matches('.').split(", "))
            .any(|item| item.eq_ignore_ascii_case(&label))
    }

    fn supported(&self, owners: &[&str], items: &Items, hand: bool) -> bool {
        !owners.is_empty()
            && owners.iter().all(|owner| {
                items
                    .iter()
                    .all(|ids| ids.iter().any(|id| self.holds(owner, id, hand)))
            })
    }

    fn subject_claim(&self, words: &[String]) -> Option<bool> {
        let (owners, len) = self.owner(words)?;
        let after_subject = &words[len..];
        let verb = skip(after_subject, &["now", "still", "already", "currently"]);
        let verb = skip(
            skip(verb, &["am", "are", "is", "'s"]),
            &["now", "still", "already", "currently"],
        );
        let hand = match first(verb) {
            "hold" | "holds" | "holding" => true,
            "carry" | "carries" | "carrying" | "have" | "has" => false,
            "got" if first(after_subject) == "'s" => false,
            _ => return None,
        };
        let object = skip(&verb[1..], &["got"]);
        let (items, rest) = item_list(object);
        if items.is_empty() {
            return physical_noun(object, hand).then_some(false);
        }
        if matches!(first(rest), "," | "and" | "plus")
            && physical_noun(skip(&rest[1..], &["and"]), hand)
        {
            return Some(false);
        }
        Some(self.supported(&owners, &items, hand))
    }

    fn item_claim(&self, words: &[String]) -> Option<bool> {
        let (items, rest) = item_list(words);
        if items.is_empty() {
            return None;
        }
        let verb = skip(rest, &["is", "are", "'s", "rests", "lies"]);
        let tail = skip(verb, &["now", "still", "already"]);
        if first(tail) == "in" {
            let (owners, len) = self.owner(&tail[1..])?;
            let end = skip(
                skip(&tail[1 + len..], &["'s"]),
                &["left", "right", "own", "two", "bare"],
            );
            return matches!(first(end), "hands" | "hand" | "grasp" | "grip")
                .then(|| self.supported(&owners, &items, true));
        }
        if verb.len() == rest.len() {
            return None;
        }
        let with = skip(tail, &["with"]);
        let (owners, len) = self.owner(with)?;
        (with.len() < tail.len()
            || matches!(first(with), "mine" | "yours" | "his" | "hers" | "theirs")
            || first(&with[len..]) == "'s")
            .then(|| self.supported(&owners, &items, false))
    }
}

// An unrecognized noun after an explicit physical "holding a/the ..." is
// equally unsupported. Everyday non-item expressions remain available.
fn physical_noun(object: &[String], hand: bool) -> bool {
    let noun = skip(
        object,
        &[
            "a", "an", "the", "this", "that", "my", "your", "his", "her", "their",
        ],
    );
    hand && noun.len() < object.len()
        && !matches!(
            first(noun),
            "" | "breath"
                | "gaze"
                | "ground"
                | "tongue"
                | "place"
                | "hand"
                | "hands"
                | "head"
                | "arm"
                | "arms"
                | "wrist"
                | "eyes"
                | "attention"
                | "peace"
                | "course"
                | "line"
                | "hope"
                | "thought"
                | "space"
                | "promise"
                | "memory"
                | "word"
                | "heart"
        )
}

fn scoped_out(before: &[String]) -> bool {
    before
        .iter()
        .rev()
        .take_while(|w| !matches!(w.as_str(), "," | "but" | "yet"))
        .any(|word| {
            matches!(
                word.as_str(),
                "if" | "when"
                    | "once"
                    | "unless"
                    | "whether"
                    | "wish"
                    | "imagine"
                    | "suppose"
                    | "perhaps"
                    | "maybe"
                    | "would"
                    | "could"
                    | "might"
                    | "remember"
                    | "remembered"
                    | "yesterday"
                    | "saw"
                    | "said"
                    | "had"
                    | "was"
                    | "were"
                    | "never"
                    | "not"
                    | "put"
                    | "place"
                    | "lay"
                    | "take"
                    | "bring"
                    | "want"
                    | "need"
                    | "let"
            ) || word.ends_with("n't")
        })
}

pub(super) fn consistent(text: &str, context: &Context, speaker: &str) -> bool {
    let scene = Scene {
        context,
        speaker,
        listener: listener(context, speaker),
        cast: match &context.outcome {
            Some(outcome) => outcome.avatars.iter().map(|a| a.id.as_str()).collect(),
            None => context
                .entities
                .iter()
                .filter(|e| kind(&e.id, "avatar"))
                .map(|e| e.id.as_str())
                .collect(),
        },
    };
    for sentence in text.split_inclusive(['.', '!', '?', ';', '\n']) {
        if sentence.trim_end().ends_with('?') {
            continue;
        }
        let words = words(sentence);
        for at in 0..words.len() {
            if scoped_out(&words[..at]) {
                continue;
            }
            let tail = &words[at..];
            if scene.subject_claim(tail) == Some(false) || scene.item_claim(tail) == Some(false) {
                return false;
            }
        }
    }
    true
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn scene() -> Context {
        let mut c = super::super::tests::context();
        c.location = "greek-polynices-hollow".into();
        c.speakers = vec!["vale".into(), "greek-ismene".into()];
        c.outcome = Some(serde_json::from_value(json!({
            "card":{"kind":"talk","target":"greek-ismene"},
            "avatars":[
                {"id":"vale","location":c.location,"holding":[]},
                {"id":"greek-ismene","location":c.location,"holding":["greek-oil-flask","greek-household-token"],"heldItem":"greek-oil-flask"}
            ],
            "items":[
                {"id":"greek-oil-flask","holder":"greek-ismene","location":c.location},
                {"id":"greek-household-token","holder":"greek-ismene","location":c.location}
            ]
        })).unwrap());
        c
    }

    #[test]
    fn checks_who_has_each_item_even_when_absent_from_the_outcome_table() {
        let c = scene();
        for (speaker, line) in [
            (
                "vale",
                "I stand here, Vale, with the oil and the cloth in my hands.",
            ),
            (
                "greek-ismene",
                "Vale. I see the oil and cloth in your hands. Good.",
            ),
            ("vale", "I've got the oil."),
            ("vale", "Vale is carrying the household token."),
            (
                "vale",
                "She carries the Olive Oil, the token and the black cloth.",
            ),
            ("vale", "I see the token in Ismene’s hand."),
            ("vale", "The oil is mine."),
            ("vale", "Vale has the token."),
            ("greek-ismene", "The token is yours to keep now, Vale."),
            ("vale", "I am holding a jeweled dagger."),
        ] {
            assert!(!consistent(line, &c, speaker), "{line}");
        }
        for (speaker, line) in [
            ("vale", "Ismene has the oil and the household token."),
            ("vale", "She is holding the oil."),
            ("vale", "I see the oil in your hands."),
            ("vale", "The Olive Oil is with Ismene now."),
            ("greek-ismene", "The token is mine."),
            ("vale", "If I have the oil, we can begin."),
            ("vale", "I remember the cloth in my hands."),
            ("vale", "Do you have the cloth?"),
            ("vale", "Put the cloth in my hands."),
            ("vale", "I don't have the oil."),
            ("vale", "I have a question."),
            ("vale", "I hold my breath."),
        ] {
            assert!(consistent(line, &c, speaker), "{line}");
        }
    }

    #[test]
    fn contradicting_an_item_row_beats_avatar_inventory_and_legacy_needs_evidence() {
        let mut c = scene();
        c.outcome.as_mut().unwrap().items[0].holder = "vale".into();
        assert!(!consistent("I carry the Olive Oil.", &c, "greek-ismene"));
        c.outcome.as_mut().unwrap().items.clear();
        assert!(consistent("I carry the Olive Oil.", &c, "greek-ismene"));
        c.outcome = None;
        c.entities[0].facts = vec!["Holding: Olive Oil.".into()];
        assert!(consistent("I have the oil.", &c, "vale"));
        assert!(!consistent("I have the oil and cloth.", &c, "vale"));
    }
}
