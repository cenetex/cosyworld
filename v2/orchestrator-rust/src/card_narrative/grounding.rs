//! Inner life stays the avatar's own first person about things the scene
//! knows (#1850): no dialogue tags, narrators, or invented items.
use super::*;

/// Verbs that tag a quotation with its speaker.
const SAID: &str = "say says said ask asks asked call calls called tell tells told reply replies \
    replied answer answers answered whisper whispers whispered murmur murmurs murmured \
    mutter mutters muttered shout shouts shouted add adds added cry cries cried sigh \
    sighs sighed continue continues continued";

/// A closing quote after `,`, `!` or `?`, then a speaker and a speech verb:
/// `first," she called`, `back," I say`, `"Stay," says Pip`. A quotation
/// inside speech (`"Keep it lit," my mother told me`) is not a tag.
pub(super) fn dialogue_tag(text: &str) -> bool {
    text.match_indices(['"', '\u{201d}']).any(|(at, quote)| {
        let words: Vec<_> = text[at + quote.len()..]
            .split_whitespace()
            .take(2)
            .map(|w| w.trim_end_matches(|c: char| !c.is_alphanumeric()))
            .collect();
        let said = |i: usize| {
            words
                .get(i)
                .is_some_and(|w| SAID.split(' ').any(|said| said.eq_ignore_ascii_case(w)))
        };
        let speaker = words.first().is_some_and(|w| {
            ["I", "he", "she", "they", "we"].contains(w) || w.starts_with(char::is_uppercase)
        });
        text[..at].ends_with([',', '!', '?'])
            && text[at + quote.len()..].starts_with(' ')
            && ((speaker && said(1)) || said(0))
    })
}

pub(super) fn first_person(text: &str) -> bool {
    text.split(|c: char| !c.is_alphanumeric() && c != '\'' && c != '\u{2019}')
        .map(|word| word.to_lowercase().replace('\u{2019}', "'"))
        .any(|word| {
            [
                "i", "i'm", "i've", "i'll", "i'd", "me", "my", "mine", "myself",
            ]
            .contains(&word.as_str())
        })
}

/// Whether a text names an item kind (a name's last word) no known item shares (#1850).
pub(super) fn generic_noun(noun: &str) -> bool {
    static NOUNS: std::sync::OnceLock<Vec<String>> = std::sync::OnceLock::new();
    NOUNS
        .get_or_init(|| {
            serde_json::from_str(card_assets::text("card-game/generic-nouns.json"))
                .expect("generic-nouns.json")
        })
        .iter()
        .any(|n| n == noun)
}

pub(super) fn named(label: &serde_json::Value, span: &str) -> bool {
    label.as_str() == Some(span) && !generic_noun(&span.to_lowercase())
}

pub(super) fn invents_item(text: &str, known: &BTreeSet<String>) -> bool {
    let lower = text.to_lowercase();
    let mut nouns: BTreeMap<String, bool> = BTreeMap::new();
    for (id, profile) in profiles().as_object().expect("profiles") {
        let noun = match profile["name"]
            .as_str()
            .and_then(|n| n.split_whitespace().last())
        {
            Some(noun) if profile["kind"] == "item" => noun.to_lowercase(),
            _ => continue,
        };
        if noun.len() > 2 && !generic_noun(&noun) {
            *nouns.entry(noun).or_default() |= known.contains(id);
        }
    }
    nouns.iter().any(|(noun, seen)| {
        !seen && (mentions(&lower, noun) || mentions(&lower, &format!("{noun}s")))
    })
}

/// A kept thought or dream the prompt may carry: it names no one and no
/// item kind the scene does not know, so a retired or invented thing in an
/// old save does not return.
pub(super) fn grounded(text: &str, known: &BTreeSet<String>) -> bool {
    !invents_item(text, known)
        && profiles()
            .as_object()
            .expect("profiles")
            .iter()
            .all(|(id, p)| {
                known.contains(id) || !p["name"].as_str().is_some_and(|n| mentions(text, n))
            })
}

fn item_names() -> &'static [(String, String)] {
    static ITEMS: std::sync::OnceLock<Vec<(String, String)>> = std::sync::OnceLock::new();
    ITEMS.get_or_init(|| {
        profiles()
            .as_object()
            .expect("profiles")
            .iter()
            .filter(|(_, p)| p["kind"] == "item")
            .filter_map(|(id, p)| {
                let name = p["name"].as_str()?.to_lowercase();
                let name = name.strip_prefix("the ").unwrap_or(&name).to_string();
                Some((id.clone(), name))
            })
            .collect()
    })
}

pub(super) fn false_claims(context: &Context, speaker: &str, text: &str) -> Vec<String> {
    const HOLD: &[&str] = &[
        "i have ",
        "i've got ",
        "i hold ",
        "i'm holding ",
        "i am holding ",
        "i carry ",
        "i'm carrying ",
    ];
    const DEED: &[(&str, &[&str])] = &[
        ("i gave ", &["gives", "gave"]),
        ("i took ", &["takes", "took"]),
        ("i lit ", &["lights", "lit"]),
        ("i rang ", &["rings", "rang"]),
        ("i covered ", &["covers", "covered"]),
        ("i found ", &["finds", "found"]),
        ("i brought ", &["brings", "brought"]),
    ];
    let entity = entity(context, speaker);
    let own = name(speaker).to_lowercase();
    let holds = |item: &str, label: &str| match &context.outcome {
        Some(outcome) => outcome
            .avatars
            .iter()
            .any(|a| a.id == speaker && a.holding.iter().any(|h| h == item)),
        None => entity.facts.iter().any(|f| {
            let f = f.to_lowercase();
            f.starts_with("holding") && f.contains(label)
        }),
    };
    let record: Vec<String> = context
        .action
        .iter()
        .chain(context.events.iter())
        .chain(entity.memories.iter().map(|m| &m.text))
        .chain(entity.facts.iter())
        .map(|t| t.to_lowercase())
        .collect();
    let did = |label: &str, forms: &[&str]| {
        record.iter().any(|t| {
            t.contains(label)
                && forms.iter().any(|form| {
                    t.contains(&format!("{own} {form}")) || t.contains(&format!("i {form}"))
                })
        })
    };
    let mut claims = Vec::new();
    for sentence in text.split_inclusive(['.', '!', '?', ';']) {
        if sentence.trim_end().ends_with('?') {
            continue;
        }
        let s = format!(" {}", sentence.to_lowercase().replace('\u{2019}', "'"));
        for (id, label) in item_names() {
            let deeds = DEED.iter().map(|(verb, forms)| (*verb, Some(*forms)));
            for (verb, forms) in HOLD.iter().map(|verb| (*verb, None)).chain(deeds) {
                let claimed = [
                    "", "the ", "my ", "your ", "a ", "an ", "you the ", "him the ", "her the ",
                ]
                .iter()
                .any(|det| s.contains(&format!(" {verb}{det}{label}")));
                let supported = match forms {
                    None => holds(id, label),
                    Some(forms) => did(label, forms),
                };
                if claimed && !supported {
                    claims.push(format!("{verb}{label}"));
                }
            }
        }
    }
    claims
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn plain_nouns_come_from_the_file_the_card_game_reads() {
        let file: Vec<String> =
            serde_json::from_str(include_str!("../../../card-game/generic-nouns.json")).unwrap();
        assert!(file.contains(&"water".to_string()));
        assert!(file.iter().all(|noun| generic_noun(noun)));
        assert!(!generic_noun("map"));
    }
}
