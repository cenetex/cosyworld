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
                    if label.len() > 1 {
                        let noun = &label[label.len() - 1..];
                        if noun[0].len() >= 3
                            && !super::grounding::generic_noun(&noun[0])
                            && !figurative(&noun[0])
                        {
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
                return if owner == self.speaker {
                    custody::hand_item(ctx, owner) == Some(id)
                } else {
                    custody::visible_holder(ctx, self.speaker, id) == Some(owner)
                };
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

    fn owner_verb<'a, 'b>(
        &'a self,
        words: &'b [String],
    ) -> Option<(Vec<&'a str>, bool, &'b [String])> {
        const ADVERBS: &[&str] = &["now", "still", "already", "currently"];
        let (owners, len) = self.owner(words)?;
        let after_owner = &words[len..];
        let after_subject = if matches!(first(words), "my" | "your" | "his" | "her" | "their")
            || first(after_owner) == "'s"
        {
            let hand = skip(after_owner, &["'s"]);
            if matches!(first(hand), "hand" | "hands") {
                &hand[1..]
            } else {
                after_owner
            }
        } else {
            after_owner
        };
        let after_subject = skip(after_subject, ADVERBS);
        let verb = skip(skip(after_subject, &["am", "are", "is", "'s"]), ADVERBS);
        let hand = match first(verb) {
            "hold" | "holds" | "holding" | "clutch" | "clutches" | "clutching" | "grip"
            | "grips" | "gripping" | "cradle" | "cradles" | "cradling" | "wield" | "wields"
            | "wielding" => true,
            "carry" | "carries" | "carrying" | "have" | "has" => false,
            "got" if first(after_subject) == "'s" => false,
            _ => return None,
        };
        let object = skip(&verb[1..], &["got"]);
        let object = match object {
            [nothing, but, tail @ ..] if nothing == "nothing" && but == "but" => tail,
            _ => object,
        };
        (first(object) != "to").then_some((owners, hand, object))
    }

    fn pronoun_claim(&self, owners: &[&str], object: &[String], hand: bool) -> Option<bool> {
        if !matches!(first(object), "it" | "them") {
            return None;
        }
        let tail = skip(&object[1..], &["now", "still"]);
        let explicit_hand = self.hand_owner(tail);
        if !tail.is_empty() && explicit_hand.is_none() {
            return None;
        }
        let ctx = self.context;
        let named = ctx
            .outcome
            .as_ref()
            .filter(|o| o.card.receive.is_none())
            .and_then(|o| o.card.item.as_deref())
            .or_else(|| ctx.focus.as_deref().filter(|id| kind(id, "item")));
        if let Some(id) = named {
            return Some(
                !owners.is_empty()
                    && owners.iter().all(|owner| self.holds(owner, id, hand))
                    && explicit_hand.is_none_or(|hands| {
                        !hands.is_empty() && hands.iter().all(|owner| self.holds(owner, id, true))
                    }),
            );
        }
        let owners = explicit_hand.as_deref().unwrap_or(owners);
        (hand || explicit_hand.is_some()).then(|| {
            !owners.is_empty()
                && owners.iter().all(|owner| {
                    custody::hand_item(ctx, owner).is_some_and(|id| self.holds(owner, id, true))
                })
        })
    }

    fn subject_claim(&self, words: &[String]) -> Option<bool> {
        let (owners, hand, object) = self.owner_verb(words)?;
        if let Some(supported) = self.pronoun_claim(&owners, object, hand) {
            return Some(supported);
        }
        let (items, rest) = item_list(object);
        if items.is_empty() {
            let verb = words[..words.len() - object.len()]
                .last()
                .map(String::as_str);
            return (verb == Some("holding") && physical_noun(object, hand)).then_some(false);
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
            if physical_noun(words, true)
                && words.iter().skip(2).take(4).enumerate().any(|(i, w)| {
                    w == "in"
                        && words[1..i + 2]
                            .iter()
                            .all(|w| !matches!(w.as_str(), "," | "and" | "with" | "for"))
                        && self.hand_owner(&words[i + 2..]).is_some()
                })
            {
                return Some(false);
            }
            return None;
        }
        if let Some((owners, hand, object)) = self.owner_verb(skip(rest, &["that", "which"])) {
            if !object
                .first()
                .is_some_and(|w| matches!(w.as_str(), "a" | "an" | "the" | "my" | "your"))
            {
                return Some(self.supported(&owners, &items, hand));
            }
        }
        let verb = skip(rest, &["is", "are", "'s", "rests", "lies"]);
        let tail = skip(verb, &["now", "still", "already"]);
        if let Some(owners) = self.hand_owner(tail) {
            return Some(self.supported(&owners, &items, true));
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

    fn hand_owner(&self, words: &[String]) -> Option<Vec<&str>> {
        if first(words) != "in" {
            return None;
        }
        let (owners, len) = self.owner(&words[1..])?;
        let end = skip(
            skip(&words[1 + len..], &["'s"]),
            &["left", "right", "own", "two", "bare"],
        );
        matches!(first(end), "hands" | "hand" | "grasp" | "grip").then_some(owners)
    }
}

fn physical_noun(object: &[String], hand: bool) -> bool {
    let noun = skip(
        object,
        &[
            "a", "an", "the", "this", "that", "my", "your", "his", "her", "their",
        ],
    );
    hand && noun.len() < object.len() && !noun.is_empty() && !figurative(first(noun))
}

fn figurative(noun: &str) -> bool {
    const IDIOMS: &str = "breath gaze ground tongue place hand hands head arm arms wrist eyes attention \
        peace course line hope thought space promise memory word heart life future fate grudge view opinion door";
    IDIOMS.split_whitespace().any(|word| word == noun)
}

fn scoped_out(words: &[String], at: usize, scene: &Scene) -> bool {
    const CONDITIONAL: &str =
        "if when once unless whether wish hope imagine suppose perhaps maybe would \
        could might remember remembered yesterday saw said";
    const INTENT: &[&str] = &[
        "put", "place", "lay", "take", "bring", "want", "need", "let", "help", "helping",
    ];
    let start = words[..at]
        .iter()
        .rposition(|w| matches!(w.as_str(), "," | "but" | "yet"))
        .map_or(0, |i| i + 1);
    let clause = &words[start..at];
    if clause
        .iter()
        .any(|word| CONDITIONAL.split_whitespace().any(|mark| mark == word))
    {
        return true;
    }
    // "and cloth" is another object of the negated verb. "and you have"
    // introduces a separate assertion with its own subject and polarity.
    let independent = (start..at)
        .rev()
        .find(|&i| words[i] == "and" && scene.owner_verb(&words[i + 1..]).is_some());
    let clause = &words[independent.map_or(start, |i| i + 1)..at];
    matches!(first(skip(clause, &["please", "now"])), "hold" | "keep")
        || clause.iter().any(|word| {
            INTENT.contains(&word.as_str())
                || matches!(word.as_str(), "was" | "were" | "had" | "never" | "not")
                || word.ends_with("n't")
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
        let mut at = 0;
        while at < words.len() {
            let tail = &words[at..];
            if !scoped_out(&words, at, &scene)
                && (scene.subject_claim(tail) == Some(false)
                    || scene.item_claim(tail) == Some(false))
            {
                return false;
            }
            at += catalog().items.prefix(tail).map_or(1, |(_, len)| len);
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
            ("greek-ismene", "Vale clutches the cloth."),
            ("greek-ismene", "Your hands hold the oil."),
            ("greek-ismene", "Vale’s hands are gripping the oil."),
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
            ("vale", "I'm holding it."),
            ("greek-ismene", "You have it."),
            ("vale", "I see a jeweled dagger in your hand."),
            ("greek-ismene", "I see the oil you’re holding."),
            ("greek-ismene", "Look at the cloth Vale is carrying."),
            (
                "greek-ismene",
                "I don’t have the cloth and you have the oil.",
            ),
            ("greek-ismene", "I know you’re holding oil."),
            ("greek-ismene", "I see you with oil in your hand."),
            ("greek-ismene", "I see you holding oil."),
            ("greek-ismene", "You have nothing but oil."),
        ] {
            assert!(!consistent(line, &c, speaker), "{line}");
        }
        for (speaker, line) in [
            ("vale", "Ismene has the oil and the household token."),
            ("vale", "She is holding the oil."),
            ("vale", "Your hands cradle the Olive Oil."),
            ("vale", "I see the oil in your hands."),
            ("vale", "The Olive Oil is with Ismene now."),
            ("greek-ismene", "The token is mine."),
            ("vale", "If I have the oil, we can begin."),
            ("vale", "I remember the cloth in my hands."),
            ("vale", "Do you have the cloth?"),
            ("vale", "Put the cloth in my hands."),
            ("vale", "I don't have the oil."),
            ("vale", "I don't have oil and cloth in my hands."),
            ("greek-ismene", "Happy to help you carry the oil, Vale."),
            ("greek-ismene", "Show me the cloth you have to bring."),
            ("vale", "I have a question."),
            ("vale", "You have it all wrong."),
            ("vale", "I hold my breath."),
            ("vale", "I hold a grudge."),
            ("vale", "I hold the door open."),
            ("vale", "You have my heart."),
            ("vale", "Tell me if you have oil."),
            ("vale", "Hold the lamp in your hand."),
            ("vale", "Keep the oil in your hands."),
            ("vale", "I see the oil you’re holding."),
        ] {
            assert!(consistent(line, &c, speaker), "{line}");
        }
    }

    #[test]
    fn physical_pronouns_use_the_focused_item_or_the_visible_hand() {
        let mut c = scene();
        c.focus = Some("greek-oil-flask".into());
        assert!(consistent("You have it.", &c, "vale"));
        assert!(!consistent("You have it.", &c, "greek-ismene"));
        c.focus = None;
        assert!(consistent("You're holding it.", &c, "vale"));
        assert!(!consistent("You're holding it.", &c, "greek-ismene"));
    }

    #[test]
    fn full_card_names_and_the_selected_hand_are_authoritative() {
        let mut c = scene();
        let id = "greek-story-aeschylus-agamemnon-object";
        let outcome = c.outcome.as_mut().unwrap();
        outcome.avatars[0].holding.push(id.into());
        outcome.avatars[0].held_item = Some(id.into());
        outcome.items.push(super::super::ItemOutcome {
            id: id.into(),
            holder: "vale".into(),
            location: c.location.clone(),
        });
        assert!(consistent(
            "I have the Purple Welcome Cloth in my hands.",
            &c,
            "vale"
        ));
        assert!(!consistent(
            "I have the Black cloth in my hands.",
            &c,
            "vale"
        ));
        c.outcome.as_mut().unwrap().avatars[0].held_item = None;
        assert!(consistent("I carry the Purple Welcome Cloth.", &c, "vale"));
        assert!(!consistent("I hold the Purple Welcome Cloth.", &c, "vale"));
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
