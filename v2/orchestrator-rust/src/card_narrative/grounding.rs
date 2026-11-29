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
