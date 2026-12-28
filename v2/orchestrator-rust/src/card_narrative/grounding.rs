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
    invents_unheard_item(text, known, "")
}

fn invents_unheard_item(text: &str, known: &BTreeSet<String>, evidence: &str) -> bool {
    let heard = evidence.to_lowercase();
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
        let plural = format!("{noun}s");
        !seen
            && (mentions(&lower, noun) || mentions(&lower, &plural))
            && !mentions(&heard, noun)
            && !mentions(&heard, &plural)
    })
}

pub(super) fn acting_avatar(context: &Context) -> &str {
    context
        .acting_avatar
        .as_deref()
        .or_else(|| {
            context
                .outcome
                .as_ref()
                .and_then(|outcome| outcome.avatars.first())
                .map(|avatar| avatar.id.as_str())
        })
        .unwrap_or("vale")
}

/// A kept thought or dream the prompt may carry: it names no one and no
/// item kind the scene does not know, so a retired or invented thing in an
/// old save does not return.
pub(super) fn grounded(text: &str, known: &BTreeSet<String>) -> bool {
    grounded_in_evidence(text, known, "")
}

pub(super) fn grounded_in_evidence(text: &str, known: &BTreeSet<String>, evidence: &str) -> bool {
    let norm = text.replace('\u{2019}', "'");
    let lower = norm.to_lowercase();
    !invents_unheard_item(&norm, known, evidence)
        && profiles()
            .as_object()
            .expect("profiles")
            .iter()
            .all(|(id, p)| {
                known.contains(id)
                    || !p["name"].as_str().is_some_and(|n| {
                        let n_norm = n.replace('\u{2019}', "'");
                        let n_lower = n_norm.to_lowercase();
                        mentions(&norm, &n_norm)
                            || (!generic_noun(&n_lower) && mentions(&lower, &n_lower))
                    })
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
                let name = p["name"].as_str()?.to_lowercase().replace('\u{2019}', "'");
                let name = name.strip_prefix("the ").unwrap_or(&name).to_string();
                Some((id.clone(), name))
            })
            .collect()
    })
}

fn has_claim(sentence: &str, verb: &str, label: &str) -> bool {
    const DETS: &[&str] = &[
        "", "the ", "my ", "your ", "a ", "an ", "you the ", "him the ", "her the ",
    ];
    sentence.match_indices(verb).any(|(at, _)| {
        at > 0
            && sentence.as_bytes()[at - 1] == b' '
            && DETS.iter().any(|det| {
                sentence[at + verb.len()..]
                    .strip_prefix(det)
                    .and_then(|after_det| after_det.strip_prefix(label))
                    .is_some_and(|tail| tail.chars().next().is_none_or(|c| !c.is_alphanumeric()))
            })
    })
}

pub(super) fn unsupported_object(context: &Context, speaker: &str, text: &str) -> bool {
    let Some(outcome) = &context.outcome else {
        return false;
    };
    let wants = entity(context, speaker)
        .desire
        .iter()
        .flat_map(|d| &d.items);
    let names = |id: &str, noun: &str| mentions(&name(id).to_lowercase(), noun);
    let lower = text.to_lowercase().replace('’', "'");
    lower.split_inclusive(['.', '!', '?', ';']).any(|sentence| {
        let words: Vec<_> = sentence
            .split(|c: char| !c.is_alphabetic())
            .filter(|w| !w.is_empty())
            .collect();
        const QUALIFIED: &str = "if maybe might could unless wish hope said without not don";
        if QUALIFIED.split_whitespace().any(|w| words.contains(&w)) {
            return false;
        }
        words.iter().enumerate().any(|(i, word)| {
            let prior = &words[..i];
            let spare = matches!(prior.last(), Some(&"extra" | &"spare" | &"another"));
            let definite = matches!(
                prior.last(),
                Some(&"the" | &"my" | &"your" | &"this" | &"that")
            );
            const TRADE: &[&str] = &["hand", "give", "offer", "have", "got", "trade"];
            let offering = !sentence.ends_with('?')
                && prior
                    .iter()
                    .rev()
                    .take(4)
                    .take_while(|w| !matches!(**w, "to" | "for" | "and" | "but"))
                    .any(|w| TRADE.contains(w));
            let prop = match *word {
                "wick" | "glass" => spare && offering,
                "flint" | "match" if prior.contains(&"strike") && !sentence.ends_with('?') => true,
                "box" | "match" | "key" | "flint" => definite || offering,
                "oil" => false,
                _ => {
                    offering
                        && (definite || spare || matches!(prior.last(), Some(&"a" | &"an")))
                        && !generic_noun(word)
                        && item_names()
                            .iter()
                            .any(|(_, label)| label.split_whitespace().last() == Some(*word))
                }
            };
            prop && !outcome.items.iter().any(|item| {
                names(&item.id, word)
                    && (!offering
                        || item.holder == speaker
                        || custody::visible_item(context, speaker, &item.id))
            }) && (offering || !wants.clone().any(|id| names(id, word)))
        })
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
        .chain(
            entity
                .memories
                .iter()
                .filter(|m| m.kind == "event")
                .map(|m| &m.text),
        )
        .chain(entity.facts.iter())
        .map(|t| t.to_lowercase().replace('\u{2019}', "'"))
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
        if ["if", "when", "wish", "thought", "said", "unless"]
            .iter()
            .any(|word| mentions(s.split(',').next().unwrap_or(&s), word))
        {
            continue;
        }
        for (id, label) in item_names() {
            if !s.contains(label.as_str()) {
                continue;
            }
            let deeds = DEED.iter().map(|(verb, forms)| (*verb, Some(*forms)));
            for (verb, forms) in HOLD.iter().map(|verb| (*verb, None)).chain(deeds) {
                let claimed = has_claim(&s, verb, label);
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

    #[test]
    fn acting_avatar_resolves_local_outcome_actor_before_defaulting_to_vale() {
        let mut c = super::super::tests::context();
        c.acting_avatar = None;
        c.outcome = Some(TurnOutcome {
            lamp_fuel: None,
            refused_ask: None,
            talk_from: None,
            card: CardOutcome {
                kind: "talk".into(),
                target: Some("moth".into()),
                item: None,
                receive: None,
                destination: None,
                accepted: None,
                want_met: None,
            },
            avatars: vec![AvatarOutcome {
                id: "mara".into(),
                location: "pond".into(),
                holding: vec![],
                held_item: None,
                travel: None,
            }],
            items: vec![],
            observations: vec![],
        });
        assert_eq!(acting_avatar(&c), "mara");
        c.acting_avatar = Some("ash".into());
        assert_eq!(acting_avatar(&c), "ash");
        c.acting_avatar = None;
        c.outcome = None;
        assert_eq!(acting_avatar(&c), "vale");
    }

    #[test]
    fn false_claims_enforce_word_boundaries_and_normalize_apostrophes() {
        let c = super::super::tests::context();
        assert!(false_claims(&c, "vale", "I have honeyed tea.").is_empty());
        assert!(!false_claims(&c, "vale", "I have the honey.").is_empty());
        if let Some((_, label)) = item_names().iter().find(|(_, l)| l.contains('\'')) {
            let line = format!("I have {label}.");
            assert!(
                !false_claims(&c, "vale", &line).is_empty(),
                "expected claim for {label}"
            );
        }
    }
}
