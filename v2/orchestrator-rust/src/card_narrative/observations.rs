use super::Context;
#[path = "lamp_claims.rs"]
mod lamp_claims;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::{collections::BTreeSet, sync::OnceLock};

#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub(super) struct Observation {
    pub id: String,
    pub value: bool,
}

#[derive(Deserialize)]
struct Definition {
    id: String,
    entity: String,
    subjects: Vec<String>,
    values: Values,
    note: Option<String>,
}
#[derive(Deserialize)]
struct Values {
    #[serde(rename = "true")]
    yes: Meaning,
    #[serde(rename = "false")]
    no: Meaning,
}
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Meaning {
    fact: String,
    claims: Vec<String>,
    legacy_token: Option<String>,
}
impl Definition {
    fn meaning(&self, value: bool) -> &Meaning {
        if value {
            &self.values.yes
        } else {
            &self.values.no
        }
    }
    fn visible_place(&self, context: &Context) -> bool {
        self.entity == context.location
            && super::kind(&self.entity, "location")
            && !context.covered.contains(&self.entity)
            && !context.concealed.contains(&self.entity)
            && context.entities.iter().any(|e| e.id == self.entity)
    }
    fn current(&self, context: &Context) -> Option<bool> {
        if super::kind(&self.entity, "location") && !self.visible_place(context) {
            return None;
        }
        if let Some(value) = context
            .outcome
            .as_ref()
            .and_then(|o| o.observations.iter().find(|v| v.id == self.id))
        {
            return Some(value.value);
        }
        // Earlier browser releases send observable states as fact tokens.
        let entity = context.entities.iter().find(|e| e.id == self.entity)?;
        [true, false].into_iter().find(|value| {
            self.meaning(*value)
                .legacy_token
                .as_ref()
                .is_some_and(|token| {
                    entity.facts.iter().any(|fact| {
                        fact.trim_end_matches('.')
                            .split("; ")
                            .any(|field| field == token)
                    })
                })
        })
    }
}

fn definitions() -> &'static Vec<Definition> {
    static DEFINITIONS: OnceLock<Vec<Definition>> = OnceLock::new();
    DEFINITIONS.get_or_init(|| {
        let packs: Value = serde_json::from_str(cosyworld_orchestrator::card_assets::text(
            "card-game/packs.json",
        ))
        .expect("compiled card packs");
        std::iter::once(&packs["hub"])
            .chain(packs["packs"].as_array().expect("packs"))
            .flat_map(|pack| pack["observations"].as_array().into_iter().flatten())
            .map(|value| serde_json::from_value(value.clone()).expect("compiled observation"))
            .collect()
    })
}

pub(super) fn valid(context: &Context) -> bool {
    valid_with(context, definitions())
}

fn valid_with(context: &Context, catalog: &[Definition]) -> bool {
    let Some(outcome) = &context.outcome else {
        return true;
    };
    let values = &outcome.observations;
    values.len() <= 32
        && values.iter().map(|v| &v.id).collect::<BTreeSet<_>>().len() == values.len()
        && values.iter().all(|v| {
            catalog.iter().any(|d| {
                d.id == v.id
                    && (outcome.items.iter().any(|i| i.id == d.entity)
                        || outcome.avatars.iter().any(|a| a.id == d.entity)
                        || d.visible_place(context))
            })
        })
}

pub(super) fn facts(context: &Context) -> Value {
    json!(definitions()
        .iter()
        .filter_map(|d| d.current(context).map(
            |value| json!({"id": d.id, "entity": d.entity, "value": value,
            "fact": d.meaning(value).fact, "note": d.note})
        ))
        .collect::<Vec<_>>())
}

pub(super) fn consistent(text: &str, context: &Context) -> bool {
    definitions().iter().all(|d| {
        d.current(context)
            .is_none_or(|value| matches_state(text, d, value))
    })
}

#[derive(Clone, Copy)]
pub(super) enum Oil {
    Empty,
    Low,
    Present,
}

pub(super) fn lamp_full(context: &Context, speaker: &str) -> bool {
    let fuel = context.outcome.as_ref().and_then(|o| o.lamp_fuel);
    fuel.is_some_and(|f| f.charges == f.capacity) && lamp_oil(context, speaker).is_some()
}

fn visible(context: &Context, speaker: &str, item: &str) -> bool {
    super::custody::visible_item(context, speaker, item)
        && !context
            .entities
            .iter()
            .any(|e| e.id == speaker && super::senses::hidden(context, e, item))
}

pub(super) fn lamp_oil(context: &Context, speaker: &str) -> Option<Oil> {
    if !visible(context, speaker, "lamp") {
        return None;
    }
    oil_fact(context, speaker)
}

pub(super) fn flask_full(context: &Context, speaker: &str) -> bool {
    visible(context, speaker, "oil")
        && context
            .entities
            .iter()
            .any(|e| e.id == "oil" && e.facts.iter().any(|fact| fact.starts_with("Full.")))
}

pub(super) fn stowed_lamp(context: &Context, speaker: &str) -> bool {
    let Some(scene) = context.outcome.as_ref() else {
        return false;
    };
    if context.channel
        || scene.card.kind != "talk"
        || context.location != "station"
        || oil_fact(context, speaker).is_none()
        || !scene
            .observations
            .iter()
            .any(|o| o.id == "lamp-flame" && !o.value)
        || context
            .concealed
            .iter()
            .chain(&context.covered)
            .any(|id| id == "lamp")
    {
        return false;
    }
    scene.items.iter().any(|item| {
        item.id == "lamp"
            && item.holder != speaker
            && item.location == context.location
            && scene.avatars.iter().any(|a| {
                a.id == item.holder
                    && a.location == context.location
                    && a.held_item.as_deref() != Some("lamp")
            })
    })
}

fn oil_fact(context: &Context, speaker: &str) -> Option<Oil> {
    if let Some(fuel) = context.outcome.as_ref().and_then(|o| o.lamp_fuel) {
        return Some(match fuel.charges {
            0 => Oil::Empty,
            1 => Oil::Low,
            _ => Oil::Present,
        });
    }
    let facts = |id: &str| {
        context
            .entities
            .iter()
            .find(|e| e.id == id)
            .into_iter()
            .flat_map(|e| &e.facts)
    };
    facts("lamp")
        .map(String::as_str)
        .chain(facts(speaker).filter_map(|f| f.strip_prefix("Lamp: ")))
        .find_map(|fact| match fact {
            "Has oil; lit." | "Has oil; unlit." => Some(Oil::Present),
            "Running low on oil; lit." | "Running low on oil; unlit." => Some(Oil::Low),
            "Empty; lit." | "Empty; unlit." => Some(Oil::Empty),
            _ => None,
        })
}

impl Oil {
    pub(super) fn fact(self) -> &'static str {
        match self {
            Self::Empty => "The lamp is out of oil.",
            Self::Low => "There's a little oil left in the lamp.",
            Self::Present => "The lamp already has oil in it.",
        }
    }

    fn matches(self, text: &str, lamp_topic: bool, lighting: bool) -> bool {
        let text = text
            .to_lowercase()
            .replace('’', "'")
            .replace("needs more oil", "needs oil")
            .replace("'s low on oil", " is low on oil");
        text.split_inclusive(['.', '!', '?', ';', '\n'])
            .all(|sentence| {
                if sentence.ends_with('?') || !sentence.contains("oil") {
                    return true;
                }
                const QUALIFIED: &str =
                    "if when maybe perhaps later extra spare more backup reserve wish hope thought said";
                if sentence.split(|c: char| !c.is_alphabetic())
                    .any(|word| QUALIFIED.split_whitespace().any(|w| word == w)) {
                    return true;
                }
                sentence
                    .split([',', ':', '—'])
                    .flat_map(|s| s.split(" but "))
                    .all(|s| {
                        let s = s.trim().replace(" still ", " ").replace(" already ", " ").replace("'s out of oil", " is out of oil");
                        let lamp = ["the lamp ", "my lamp ", "your lamp ", "lamp "]
                            .iter()
                            .find_map(|lead| s.strip_prefix(lead))
                            .or_else(|| s.strip_prefix("it ").filter(|_| lamp_topic))
                            .or_else(|| (lamp_topic && s.starts_with("needs ")).then_some(s.as_str()));
                        let has = lamp.is_some_and(|s| {
                            s.starts_with("has oil") || s.starts_with("has enough oil")
                        });
                        let dry = lamp.is_some_and(|s| {
                            s.starts_with("is out of oil")
                                || s.starts_with("has no oil")
                                || s.starts_with("doesn't have oil")
                        });
                        let low = lamp.is_some_and(|s| s.starts_with("is low on oil"));
                        let need = s.strip_prefix("i need oil").or_else(|| s.strip_prefix("we need oil"));
                        let needs = lamp.is_some_and(|s| {
                            s.strip_prefix("needs ").is_some_and(|item| {
                                ["oil", "a little oil", "a bit of oil", "a drop of oil", "a full oil flask"]
                                    .iter().any(|fuel| item.starts_with(fuel))
                            })
                        }) ||
                            need.is_some_and(|tail| tail.contains("lamp") ||
                                lighting && matches!(tail.trim_end_matches(['.', '!']), "" | " first"));
                        match self {
                            Self::Empty => !has && !low,
                            Self::Low => !dry,
                            Self::Present => !dry && !needs && !low,
                        }
                    })
            })
    }
}

fn lamplight(sentence: &str) -> bool {
    sentence
        .split(|c: char| !c.is_alphabetic() && !matches!(c, '-' | '‐' | '‑' | '–'))
        .filter_map(|w| w.strip_prefix("lamp"))
        .any(|w| {
            matches!(
                w.trim_start_matches(['-', '‐', '‑', '–']),
                "lit" | "light" | "glow" | "beam"
            )
        })
}

fn assumes_flame(text: &str, heard: Option<&str>, in_hand: bool, own: bool) -> bool {
    let lamp =
        |word: &str| matches!(word, "lamp" | "glass" | "wick" | "flame") || (own && word == "i");
    let mut topic = heard.is_some_and(|line| {
        line.to_lowercase()
            .split(|c: char| !c.is_alphabetic())
            .any(lamp)
    });
    let lower = text.to_lowercase().replace('’', "'");
    lower
        .split_inclusive(['.', '!', '?', ';', '\n'])
        .any(|sentence| {
            let words: Vec<_> = sentence
                .split(|c: char| !c.is_alphabetic())
                .filter(|s| !s.is_empty())
                .collect();
            let named = words.iter().any(|w| lamp(w));
            let refers = topic && words.contains(&"it")
                || in_hand
                    && words.windows(2).any(|pair| {
                        pair[0] == "it" && matches!(pair[1], "lit" | "alight" | "burning")
                    });
            let beam = (topic || named || in_hand)
                && words
                    .windows(2)
                    .any(|pair| matches!(pair, ["its" | "the", "beam"]))
                && !words.windows(2).any(|pair| pair == ["beam", "of"]);
            topic = named || refers;
            let sourced = words.windows(3).any(|triple| {
                matches!(
                    triple,
                    ["lamp", "s", "beam" | "glow" | "light"]
                        | ["beam" | "glow" | "light", "from", "it"]
                )
            }) && topic
                || words.windows(4).any(|w| {
                    matches!(
                        w,
                        [
                            "light" | "beam" | "glow",
                            "from" | "of",
                            "the" | "that" | "my" | "your",
                            "lamp"
                        ]
                    )
                });
            if (beam
                || sourced
                || lamplight(sentence)
                || words.windows(2).any(|w| {
                    matches!(
                        w,
                        ["lamp", "showing" | "reveals" | "illuminating" | "casting"]
                    )
                }))
                && !words.iter().any(|w| {
                    matches!(
                        *w,
                        "when"
                            | "once"
                            | "if"
                            | "after"
                            | "no"
                            | "not"
                            | "without"
                            | "hope"
                            | "want"
                            | "wish"
                            | "need"
                            | "miss"
                            | "remember"
                            | "imagine"
                            | "until"
                            | "might"
                            | "could"
                            | "would"
                            | "will"
                            | "never"
                            | "isn"
                    )
                })
            {
                return true;
            }
            if !topic {
                return false;
            }
            words.iter().enumerate().any(|(index, state)| {
                let before = &words[..index];
                let after = &words[index + 1..];
                let burning = matches!(*state, "lit" | "alight" | "burning" | "glowing" | "aflame")
                    || matches!(*state, "bright" | "shining")
                        && matches!(before.last(), Some(&("lamp" | "flame" | "it")));
                let heat = !sentence.contains("in here")
                    && (matches!(*state, "warm" | "hot" | "heated" | "scalding")
                        || matches!(*state, "heat" | "warmth")
                            && before.last() == Some(&"s")
                            && matches!(
                                after.first(),
                                Some(&("is" | "feels" | "remains" | "seems"))
                            ));
                let illuminates = matches!(
                    *state,
                    "lights" | "illuminates" | "glows" | "shines" | "burns"
                ) && !after.starts_with(&["itself"]);
                let appears = before.last() == Some(&"flame")
                    && matches!(
                        *state,
                        "rises"
                            | "flickers"
                            | "appears"
                            | "dances"
                            | "catches"
                            | "burns"
                            | "springs"
                    );
                let extinguish = matches!(*state, "go" | "going") && after.first() == Some(&"out");
                if !burning && !heat && !illuminates && !appears && !extinguish {
                    return false;
                }
                let Some(subject) = before
                    .iter()
                    .rposition(|w| lamp(w) || (*w == "it" && topic))
                else {
                    return false;
                };
                let prefix = &before[..subject];
                let predicate = &before[subject + 1..];
                let qualified = before.iter().any(|w| {
                    matches!(
                        *w,
                        "once"
                            | "until"
                            | "when"
                            | "unless"
                            | "after"
                            | "whether"
                            | "yesterday"
                            | "was"
                            | "were"
                            | "said"
                            | "never"
                            | "not"
                            | "isn"
                    )
                }) || (before.contains(&"if")
                    && !before.windows(2).any(|w| w == ["see", "if"]));
                if qualified {
                    return false;
                }
                if extinguish {
                    return (predicate.is_empty()
                        && matches!(
                            prefix,
                            [.., "let"] | [.., "let", "the" | "that" | "your" | "my"]
                        ))
                        || (predicate == ["from"] && prefix.contains(&"keep"));
                }
                let ongoing = prefix
                    .iter()
                    .rev()
                    .take(5)
                    .any(|w| matches!(*w, "keep" | "keeps" | "keeping" | "kept"))
                    || predicate.iter().any(|w| {
                        matches!(
                            *w,
                            "stay" | "stays" | "still" | "remain" | "remains" | "already"
                        )
                    });
                if ongoing && burning {
                    return true;
                }
                if sentence.ends_with('?')
                    || before.iter().any(|w| {
                        matches!(
                            *w,
                            "will"
                                | "might"
                                | "maybe"
                                | "could"
                                | "may"
                                | "wish"
                                | "hope"
                                | "want"
                                | "like"
                                | "need"
                        )
                    })
                {
                    return false;
                }
                appears
                    || (illuminates && predicate.is_empty())
                    || predicate.iter().any(|w| {
                        matches!(*w, "is" | "s" | "am" | "m" | "feels" | "too" | "getting")
                    })
                    || (predicate.is_empty() && after.first() == Some(&"now"))
            })
        })
}

fn unsupported_item_condition(text: &str, context: &Context, speaker: &str) -> bool {
    let Some(outcome) = &context.outcome else {
        return false;
    };
    let lower = text.to_lowercase().replace('’', "'");
    let lit = outcome
        .observations
        .iter()
        .any(|o| o.id == "lamp-flame" && o.value);
    lower.split_inclusive(['.', '!', '?', ';']).any(|line| {
        if line.ends_with('?')
            || [
                "if", "when", "might", "could", "wish", "once", "said", "not", "isn't",
            ]
            .iter()
            .any(|w| super::mentions(line, w))
        {
            return false;
        }
        let condition = ["warm", "hot", "warms", "heats", "scalding", "damp", "wet"]
            .into_iter()
            .find(|w| super::mentions(line, w));
        let Some(condition) = condition else {
            return false;
        };
        let claim = ["is ", "'s ", "feels ", "still ", "gets ", "it "]
            .iter()
            .any(|lead| line.contains(&format!("{lead}{condition}")));
        let moisture = matches!(condition, "damp" | "wet");
        if (!claim && !moisture) || line.contains("in here") {
            return false;
        }
        let mut named = false;
        for item in &outcome.items {
            let name = super::name(&item.id).to_lowercase();
            let Some(noun) = name.split_whitespace().last() else {
                continue;
            };
            if !super::mentions(line, noun)
                || !moisture && !super::custody::visible_item(context, speaker, &item.id)
            {
                continue;
            }
            named = true;
            if moisture
                && !line.contains(&format!("{condition} {noun}"))
                && !line.contains(&format!("{condition} {name}"))
                && ![" is ", " feels ", " still ", "'s "]
                    .iter()
                    .any(|verb| line.contains(&format!("{noun}{verb}{condition}")))
            {
                continue;
            }
            if item.id == "lamp" && lit && !moisture {
                continue;
            }
            let supported = context
                .entities
                .iter()
                .filter(|e| e.id == item.id)
                .flat_map(|e| &e.facts)
                .any(|f| super::mentions(&f.to_lowercase(), condition));
            if !supported {
                return true;
            }
        }
        !named
            && !lit
            && (line.contains("it warms")
                || line.contains("it heats")
                || ((line.contains("it's ") || line.contains("it is "))
                    && line.contains("in my hands")))
    })
}

fn oil_requested(context: &Context, speaker: &str) -> bool {
    context.entities.iter().any(|e| {
        e.id == speaker
            && e.desire
                .as_ref()
                .is_some_and(|d| d.items.iter().any(|i| i == "oil"))
    })
}

pub(super) fn fuel_satisfied(context: &Context, speaker: &str) -> bool {
    lamp_oil(context, speaker).is_some_and(|oil| enough_for_talk(context, speaker, oil))
}

fn enough_for_talk(context: &Context, speaker: &str, oil: Oil) -> bool {
    !context.channel
        && context
            .outcome
            .as_ref()
            .is_some_and(|o| o.card.kind == "talk")
        && matches!(oil, Oil::Present)
        && !oil_requested(context, speaker)
}

pub(super) fn light_plan(context: &Context, speaker: &str) -> Option<&'static str> {
    let scene = context.outcome.as_ref()?;
    let wants_light = context
        .entities
        .iter()
        .any(|e| e.id == speaker && e.desire.as_ref().is_some_and(|d| d.lit == Some(true)));
    let station = context.location == "station"
        && context
            .speakers
            .iter()
            .any(|id| matches!(id.as_str(), "moth" | "keeper"));
    if context.channel
        || !(wants_light || station)
        || scene.card.kind != "talk"
        || !scene
            .observations
            .iter()
            .any(|o| o.id == "lamp-flame" && !o.value)
    {
        return None;
    }
    match lamp_oil(context, speaker)? {
        Oil::Empty => {
            Some("The lamp is dry. Whoever carries it needs a full oil flask to refill it.")
        }
        Oil::Low => Some("The lamp is low. It can only be refilled when empty."),
        Oil::Present => Some(
            "The lamp is unlit now. The lamp already has oil in it. It lights itself in a dark room when carried in hand.",
        ),
    }
}

fn premature_refill(text: &str, context: &Context, speaker: &str) -> bool {
    let lower = text.to_lowercase().replace('’', "'");
    let mut lamp = super::custody::hand_item(context, speaker) == Some("lamp")
        || context
            .entities
            .iter()
            .find(|e| e.id == speaker)
            .and_then(|e| super::answered(context, e))
            .is_some_and(|line| super::mentions(&line.text.to_lowercase(), "lamp"));
    lower.split(['.', '?', '!', ';']).any(|sentence| {
        lamp |= super::mentions(sentence, "lamp");
        if [
            "when it runs out",
            "when it's empty",
            "when the lamp is empty",
            "once it's empty",
            "if it runs out",
            "if it's empty",
            "once it runs out",
            "when it needs",
            "if it needs",
            "if we run out",
            "when we run out",
        ]
        .iter()
        .any(|s| sentence.contains(s))
        {
            return false;
        }
        sentence.split(" but ").any(|clause| {
            let words: Vec<_> = clause
                .split(|c: char| !c.is_alphabetic() && c != '\'')
                .filter(|w| !w.is_empty())
                .collect();
            words.iter().enumerate().any(|(i, verb)| {
                if !matches!(
                    *verb,
                    "fill"
                        | "refill"
                        | "refuel"
                        | "top"
                        | "pour"
                        | "add"
                        | "topping"
                        | "refilling"
                        | "filling"
                ) {
                    return false;
                }
                let before = &words[..i];
                let object = &words[i + 1..];
                if matches!(*verb, "top" | "topping")
                    && !object.contains(&"up")
                    && !object.contains(&"off")
                {
                    return false;
                }
                let denied = before.iter().rev().take(5).any(|w| {
                    w.ends_with("n't") || matches!(*w, "no" | "not" | "never" | "without")
                });
                !denied
                    && (object.contains(&"lamp")
                        || (lamp && object.contains(&"it"))
                        || object.contains(&"oil") && matches!(*verb, "add" | "pour")
                        || object.is_empty() && matches!(*verb, "refuel" | "refill"))
            })
        })
    })
}

fn redundant_fuel_plan(text: &str, context: &Context, speaker: &str) -> bool {
    let lower = text.to_lowercase().replace('’', "'");
    let flask = super::custody::visible_item(context, speaker, "oil");
    lower.split(['.', '!', '?', ';', '\n']).any(|sentence| {
        let mut mentioned = false;
        sentence.split([',', ':', '—']).flat_map(|s| s.split(" but ")).any(|line| {
            let words: Vec<_> = line
                .split(|c: char| !c.is_alphabetic() && c != '\'')
                .filter(|w| !w.is_empty())
                .collect();
            let any = |list: &str| list.split_whitespace().any(|w| words.contains(&w));
            let direct = any("oil fuel") || flask && any("flask");
            let refers = mentioned && any("it") && any("get fetch trade swap");
            mentioned = direct;
            if !(direct || refers) || words.iter().any(|w| w.ends_with("n't"))
                || any("no not never without spare extra reserve backup later journey olive said thought")
                || line.contains("enough oil") || line.contains("oil left") {
                return false;
            }
            if refers || line.contains("flask is yours") || line.contains("oil please") {
                return true;
            }
            let Some(index) = words.iter().position(|w| matches!(*w, "oil" | "fuel" | "flask")) else {return false};
            let before = &words[..index];
            const EXCHANGE: &str = "trade swap exchange bargain buy sell pay get fetch give bring lend borrow offer find take ask pass hand share love want refill fill pour";
            before.iter().rev().take_while(|w| !matches!(**w, "and"|"has"|"holds"|"contains"|"got"|"with"))
                .any(|w| EXCHANGE.split_whitespace().any(|verb| verb == *w))
        })
    })
}

fn fuel_matches(text: &str, context: &Context, speaker: &str) -> bool {
    if flask_full(context, speaker) && lamp_claims::empty_flask(text) {
        return false;
    }
    let stowed = stowed_lamp(context, speaker);
    let fuel = if stowed {
        oil_fact(context, speaker)
    } else {
        lamp_oil(context, speaker)
    };
    if let Some(oil) = fuel {
        let holds = super::custody::hand_item(context, speaker) == Some("lamp");
        let lighting = context
            .entities
            .iter()
            .find(|e| e.id == speaker)
            .and_then(|e| super::answered(context, e))
            .is_some_and(|line| {
                let question = line.text.to_lowercase();
                question.contains("lamp") && question.contains("light ")
            });
        let lower = text.to_lowercase();
        if enough_for_talk(context, speaker, oil)
            && lower
                .replace('’', "'")
                .split(['.', '?', '!', ';'])
                .any(|part| {
                    part.contains("lamp")
                        && part.contains("out of oil")
                        && (part.contains("because")
                            || part.contains("check if")
                            || part.contains("check whether"))
                        && !["not out", "isn't out", "once ", "later", "when ", "was "]
                            .iter()
                            .any(|word| part.contains(word))
                })
        {
            return false;
        }
        if !matches!(oil, Oil::Empty)
            && (lower.contains("empty lamp")
                || lower.contains("once it's filled")
                || lower.contains("once it’s filled")
                || lower.contains("lamp is empty")
                || lower.contains("lamp's empty"))
            && ![
                "if ",
                "when ",
                "once it's empty",
                "until ",
                "was ",
                "isn't ",
                "is not ",
            ]
            .iter()
            .any(|cue| lower.contains(cue))
        {
            return false;
        }
        let lamp_topic = speaker == "lamp"
            || holds
            || heard(context, speaker).is_some_and(|s| super::mentions(&s.to_lowercase(), "lamp"));
        if stowed
            && (!Oil::Present.matches(text, lamp_topic, lighting)
                || !Oil::Empty.matches(text, lamp_topic, lighting))
        {
            return false;
        }
        if !oil.matches(text, lamp_topic, lighting)
            || matches!(oil, Oil::Present)
                && lamp_claims::unsupported(text, context, speaker, lamp_topic)
            || !matches!(oil, Oil::Empty) && premature_refill(text, context, speaker)
            || enough_for_talk(context, speaker, oil) && redundant_fuel_plan(text, context, speaker)
        {
            return false;
        }
    }
    true
}

fn heard<'a>(context: &'a Context, speaker: &str) -> Option<&'a str> {
    context
        .entities
        .iter()
        .find(|e| e.id == speaker)
        .and_then(|e| super::conversation::heard(context, e))
        .map(|line| line.text.as_str())
}

pub(super) fn speech_matches(text: &str, context: &Context, speaker: &str) -> bool {
    if unsupported_item_condition(text, context, speaker) || !fuel_matches(text, context, speaker) {
        return false;
    }
    let heard = heard(context, speaker);
    definitions().iter().all(|d| {
        let check_item = (d.id == "lamp-flame"
            && !context.covered.contains(&d.entity)
            && !context.concealed.contains(&d.entity))
            || super::custody::visible_item(context, speaker, &d.entity);
        if super::kind(&d.entity, "item") && !check_item {
            return true;
        }
        d.current(context).is_none_or(|value| {
            matches_state(text, d, value)
                && !(d.id == "lamp-flame"
                    && if value {
                        asks_to_light(text)
                    } else {
                        let in_hand = super::custody::hand_item(context, speaker) == Some("lamp")
                            || super::custody::visible_holder(context, speaker, "lamp")
                                .is_some_and(|owner| {
                                    super::conversation::listener(context, speaker).as_deref()
                                        == Some(owner)
                                });
                        assumes_flame(text, heard, in_hand, speaker == "lamp")
                    })
        })
    })
}

fn asks_to_light(text: &str) -> bool {
    let text = text.to_lowercase().replace('’', "'");
    let mut lamp = false;
    text.split(['.', '!', '?', ';', '\n']).any(|sentence| {
        let words: Vec<_> = sentence
            .split(|c: char| !c.is_alphabetic() && c != '\'')
            .filter(|w| !w.is_empty())
            .collect();
        lamp |= words.contains(&"lamp");
        if words.iter().any(|w| {
            matches!(
                *w,
                "if" | "when" | "once" | "later" | "tomorrow" | "after" | "unless" | "before"
            )
        }) {
            return false;
        }
        sentence.split([',', ':', '—']).any(|clause| {
            let words: Vec<_> = clause.split_whitespace().collect();
            let request = match words.as_slice() {
                ["can" | "will" | "would" | "could", "you", body @ ..]
                | ["shall" | "should" | "can", "i", body @ ..]
                | ["let", "me", body @ ..]
                | ["i", "can", body @ ..]
                | ["i'll" | "please", body @ ..] => body,
                body => body,
            };
            let Some(object) = request.strip_prefix(&["light"]) else {
                return false;
            };
            matches!(
                object,
                ["lamp"]
                    | ["the" | "my" | "your" | "this" | "that", "lamp"]
                    | [
                        "the" | "my" | "your" | "this" | "that",
                        "lamp",
                        "now" | "please"
                    ]
            ) || (lamp && object == ["it"])
        })
    })
}

// A bounded check for direct present-tense claims authored by the pack.
// General English scope rules preserve questions, memories and wishes.
fn matches_state(text: &str, definition: &Definition, current: bool) -> bool {
    let text = text.to_lowercase().replace('’', "'");
    text.split_inclusive(['.', '!', '?', ';', '\n'])
        .all(|sentence| {
            if sentence.ends_with('?') || sentence.contains(['"', '“', '”']) {
                return true;
            }
            sentence
                .split(',')
                .flat_map(|clause| clause.split(" but "))
                .all(|clause| {
                    let words: Vec<_> = clause
                        .split(|c: char| !c.is_alphabetic() && c != '\'')
                        .filter(|s| !s.is_empty())
                        .collect();
                    (0..words.len()).all(|index| {
                        if words[..index].iter().any(|w| {
                            matches!(
                                *w,
                                "if" | "unless"
                                    | "when"
                                    | "once"
                                    | "whether"
                                    | "wish"
                                    | "hope"
                                    | "remember"
                                    | "remembered"
                                    | "said"
                                    | "thought"
                                    | "dream"
                                    | "dreamed"
                                    | "imagine"
                                    | "imagined"
                                    | "suppose"
                                    | "perhaps"
                                    | "maybe"
                                    | "think"
                            )
                        }) {
                            return true;
                        }
                        definition.subjects.iter().all(|subject| {
                            let subject: Vec<_> = subject.split_whitespace().collect();
                            if index + subject.len() > words.len() {
                                return true;
                            }
                            let actual = &words[index..index + subject.len()];
                            let contraction = actual.last().is_some_and(|w| w.ends_with("'s"));
                            if !actual.iter().zip(&subject).enumerate().all(|(i, (a, b))| {
                                (if i + 1 == subject.len() {
                                    a.trim_end_matches("'s")
                                } else {
                                    a
                                }) == *b
                            }) {
                                return true;
                            }
                            let tail: Vec<_> = contraction
                                .then_some("is")
                                .into_iter()
                                .chain(words[index + subject.len()..].iter().copied())
                                .filter(|w| {
                                    !matches!(
                                        *w,
                                        "now"
                                            | "still"
                                            | "currently"
                                            | "already"
                                            | "finally"
                                            | "really"
                                    )
                                })
                                .collect();
                            // The longest phrase wins: "burns out" outranks "burns".
                            let matched = [true, false]
                                .into_iter()
                                .flat_map(|value| {
                                    let tail = &tail;
                                    definition.meaning(value).claims.iter().filter_map(
                                        move |claim| {
                                            let claim: Vec<_> = claim.split_whitespace().collect();
                                            tail.starts_with(&claim).then_some((claim.len(), value))
                                        },
                                    )
                                })
                                .max_by_key(|(length, _)| *length);
                            matched.is_none_or(|(_, value)| value == current)
                        })
                    })
                })
        })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_pickup_keeps_the_item_and_scene_in_their_observed_state() {
        use super::super::{messages, tests, Check, Part};
        let mut scene = tests::context();
        let mut outcome = tests::solo_departure();
        outcome.card.kind = "take".into();
        outcome.card.item = Some("lamp".into());
        outcome.items[0].location = "station".into();
        outcome.items[0].holder = "vale".into();
        outcome.observations.push(Observation {
            id: "lamp-flame".into(),
            value: false,
        });
        scene.outcome = Some(outcome);
        scene.speakers.clear();
        scene.entities[2].facts = vec!["Has oil; unlit.".into()];
        let lamp = &scene.entities[2];
        let prompt = messages(&scene, lamp, Part::Line);
        assert!(prompt.assistant.contains("Lamp is unlit"), "{prompt:?}");
        let check = Check::new(&scene, lamp, Part::Line);
        for line in [
            "The flame catches, and the glass begins to glow amber in the dimness. I incline the spout toward them.",
            "I'm burning brightly.",
            "My flame flickers.",
        ] {
            assert_eq!(check.for_publication(line, true), Err("observable_state"), "{line}");
        }
        assert!(check
            .for_publication("My wick is still cold.", true)
            .is_ok());
        let place = Check::new(&scene, &scene.entities[1], Part::Line);
        assert_eq!(
            place.for_publication("The lamp-lit tiles gleam.", true),
            Err("observable_state")
        );
        scene.outcome.as_mut().unwrap().observations[0].value = true;
        let lit = Check::new(&scene, &scene.entities[2], Part::Line);
        assert!(lit.for_publication("My flame flickers.", true).is_ok());
    }

    #[test]
    fn talk_follows_the_visible_flame_and_current_inventory() {
        use super::super::{tests, Check, Part};
        let mut scene = tests::context();
        let mut outcome = tests::solo_departure();
        outcome.card.kind = "talk".into();
        outcome.card.target = Some("moth".into());
        outcome.avatars[1].location = "station".into();
        outcome.avatars[1].travel = None;
        outcome.avatars[1].held_item = Some("lamp".into());
        outcome.items[0].location = "station".into();
        outcome.observations.push(Observation {
            id: "lamp-flame".into(),
            value: true,
        });
        scene.outcome = Some(outcome);
        let check = Check::new(&scene, &scene.entities[0], Part::Line);
        for line in [
            "The lamp is out.",
            "Shall I light the lamp?",
            "You hesitate with the Lamp. I ask you: will you light it?",
        ] {
            assert_eq!(check.verdict(line, true), Err("observable_state"), "{line}");
        }
        for line in ["I have the lamp.", "I'll trade my lamp for the cloth."] {
            assert_eq!(check.verdict(line, true), Err("custody"), "{line}");
        }
        for line in [
            "Is the lamp lit?",
            "You have the lamp.",
            "I had the lamp.",
            "If it goes out, will you light the lamp?",
            "Do I have the lamp?",
            "I'll trade my lamp if I get it back.",
        ] {
            assert!(check.verdict(line, true).is_ok(), "{line}");
        }
        scene.covered.push("lamp".into());
        assert!(speech_matches("Light the lamp.", &scene, "vale"));
        scene.covered.clear();
        scene.outcome.as_mut().unwrap().observations[0].value = false;
        assert!(speech_matches("Light the lamp.", &scene, "vale"));
        assert!(!speech_matches("The lamp is burning.", &scene, "moth"));
        scene.speakers = vec!["vale".into(), "moth".into()];
        let keep = "Good. Keep it lit.";
        assert!(!speech_matches(keep, &scene, "vale"));
        let reply = super::super::conversation::with_line(&scene, "vale", keep).unwrap();
        assert!(!speech_matches(
            "I’ll keep it lit, Vale—warm light suits me.",
            &reply,
            "moth"
        ));
        for line in [
            "Is it lit?",
            "Once it lights, keep it lit.",
            "Keep it steady.",
            "Keep the room lit.",
        ] {
            assert!(speech_matches(line, &scene, "vale"), "{line}");
        }
        let mut hidden = scene.clone();
        hidden.covered.push("lamp".into());
        assert!(speech_matches(keep, &hidden, "vale"));
        hidden.covered.push("cloth".into());
        assert!(!speech_matches(
            "The Black cloth is damp, Pip.",
            &hidden,
            "vale"
        ));
        let mut lit = scene.clone();
        lit.outcome.as_mut().unwrap().observations[0].value = true;
        assert!(speech_matches(keep, &lit, "vale"));
        for line in [
            "What do you see in the lamp-lit dark, Pip?",
            "Shall we follow that lamp‑lit path?",
            "Is anyone else in this lamplit room?",
            "The lamplight suits you.",
            "Who’s dancing in the lamp’s beam?",
            "What do you see by the glow of the lamp?",
            "The lamp’s glow spills across the tracks.",
            "Still unlit. It's a good lamp, Pip. Don't let it go out.",
            "Keep the flame from going out.",
            "Don't let that lamp go out.",
        ] {
            assert!(!speech_matches(line, &scene, "vale"), "{line}");
            assert!(speech_matches(line, &lit, "vale"), "{line}");
        }
        for line in [
            "Is the lamp lit, Pip?",
            "Does the lamp glow?",
            "I wish we had lamplight.",
            "No lamp-lit path tonight.",
            "Once it lights, follow the lamp’s glow.",
            "See the moon’s beam on the tracks?",
            "The moonlit path suits you.",
            "A lamplighter would be handy.",
            "Once we light the lamp, don't let it go out.",
            "Did the flame go out?",
            "Leave the lamp here. Let Pip go out.",
        ] {
            assert!(speech_matches(line, &scene, "vale"), "{line}");
        }
        let c = super::super::conversation::with_line(
            &scene,
            "vale",
            "The glass is hot. Take the key.",
        )
        .unwrap();
        let check = Check::new(&c, &c.entities[3], Part::Line);
        for line in [
            "Thanks, Pip. Just mind the glass—it's hot.",
            "I'll mind the glass. I know it's hot from the oil.",
            "Lead on, but keep that lamp bright.",
            "Stay close, Vale—I’ll keep the lamp bright.",
            "The lamp is warm.",
            "The lamp’s warmth is faint.",
            "Quite right, Vale. I’ll keep the beam politely downward.",
            "What’s that lamp showing you, Pip?",
            "Let’s see what the lamp reveals.",
            "Damp cloth—a nuisance in this light.",
            "The black cloth is wet.",
            "The black cloth is warm.",
            "I hold it up and it warms, but I don't know what else it does.",
            "Yeah, it's warm in my hands.",
            "I'll cover it and we'll see if the flame stays lit.",
            "I'll hand you a spare wick from my pocket. Want it?",
            "Where's the key to the box?",
            "I have a spare match.",
            "The lamp's glass is cool against my palm. I strike the flint. A steady flame rises.",
            "I strike a match.",
            "I strike the flint.",
            "A steady flame rises.",
            "The flame flickers.",
            "Cloth stays, lamp glows—let’s go.",
        ] {
            assert_eq!(check.verdict(line, true), Err("observable_state"), "{line}");
        }
        for line in [
            "Is the glass hot?",
            "Is the black cloth warm?",
            "I like warm light.",
            "I miss the lamp’s warmth.",
            "Once it's lit, keep the beam low.",
            "What might the lamp reveal?",
            "The lamp has no beam.",
            "Is the cloth damp?",
            "If the cloth is damp, leave it.",
            "The air is damp. Keep the cloth safe.",
            "I have a warm place for the lamp.",
            "I want a warm lamp.",
            "It's hot in here.",
            "When the lamp burns, its glass might get hot.",
            "Once the lamp is burning, can you keep it lit?",
            "Once it lights, keep the lamp bright.",
            "Keep that lamp. Bright idea.",
            "The glass isn't hot.",
            "Let's check the wick.",
            "Could we find a spare wick?",
            "Could we find some flint?",
            "Once the flame rises, let's go.",
            "What if the flame flickers?",
            "Once the lamp glows, we'll see.",
            "I'm carrying the lamp.",
        ] {
            assert!(check.verdict(line, true).is_ok(), "{line}");
        }
    }

    #[test]
    fn a_visible_unlit_lamp_can_have_oil_after_a_handoff() {
        use super::super::{tests, transcript, untrusted, Part};
        let mut c = tests::context();
        for e in &mut c.entities {
            e.memories.clear();
        }
        let mut outcome = tests::solo_departure();
        outcome.card.kind = "talk".into();
        outcome.card.target = Some("moth".into());
        outcome.avatars[1].location = "station".into();
        outcome.avatars[1].held_item = Some("lamp".into());
        outcome.avatars[1].travel = None;
        outcome.items[0].location = "station".into();
        c.outcome = Some(outcome);
        c.entities[2].facts = vec!["Has oil; unlit.".into()];
        c.entities[3].perception = Some(Default::default());
        let mut c = untrusted::trusted(c).unwrap();
        let prompt = transcript(&c, &c.entities[3], Part::Line);
        assert!(prompt.contains(Oil::Present.fact()), "{prompt}");
        assert!(prompt.to_lowercase().contains("lamp is unlit"), "{prompt}");
        for line in [
            "You did, Vale. It’s mine now, but it still needs oil and a light.",
            "I still need oil and a light before I can use the Lamp.",
            "The lamp's out of oil.",
        ] {
            assert!(!speech_matches(line, &c, "moth"), "{line}");
        }
        for line in [
            "Does the lamp need oil?",
            "I need spare oil for the lamp.",
            "The lamp has oil.",
        ] {
            assert!(speech_matches(line, &c, "moth"), "{line}");
        }
        assert!(speech_matches("I need oil first.", &c, "moth"));
        let question = "Fine, I'll keep it. Are you going to light that Lamp or not?";
        let next = super::super::conversation::with_line(&c, "vale", question).unwrap();
        assert!(!speech_matches("Not yet, I need oil first.", &next, "moth"));
        assert!(speech_matches("I need oil for the journey.", &next, "moth"));
        let trade = "Would you like me to trade the black cloth to the keeper for the oil flask?";
        assert!(speech_matches(trade, &c, "vale"));
        assert!(!speech_matches(trade, &c, "moth"));
        c.entities[0].desire.as_mut().unwrap().items.clear();
        let outcome = c.outcome.as_mut().unwrap();
        outcome.avatars[2].location = "station".into();
        outcome.avatars[2].held_item = Some("oil".into());
        outcome.items[2].location = "station".into();
        for line in [
            trade,
            "Can you fill the lamp with oil now so it's ready when it gets dark?",
            "I am holding the Empty lamp. It does not light without oil.",
            "I can fill the lamp when I need it.",
            "Will you top up the lamp?",
            "Pour some oil into the lamp.",
            "You know the lamp's unlit, right? Can I get you the oil flask or would you rather I light it for you?",
            "I’d love the oil flask, please.",
            "Will you trade me your oil flask for this black cloth?",
            "Should I just take the flask and do it myself?",
            "Then trade me the Black cloth, and the Oil flask is yours; I’m not sure what bargain you had in mind, so I won’t hand it over without one.",
            "Yes, please—the oil flask is with the keeper, and the black cloth should get it. I’d still need the lamp lit afterward.",
        ] {
            for speaker in ["moth", "vale"] {
                assert!(!speech_matches(line, &c, speaker), "{line}");
            }
        }
        for line in [
            "We don't need to trade for oil.",
            "There is no need to fill the lamp.",
            "I can refill the lamp when it's empty.",
            "The lamp’s already got oil, and it needs darkness to light.",
            "The keeper has the oil flask.",
            "I want to leave, the lamp has oil.",
            "I want to go now that the lamp has oil.",
            "I have the oil flask, if you need it.",
            "Would you trade the lamp for my cloth?",
            "Could you get some spare oil for later?",
        ] {
            assert!(speech_matches(line, &c, "vale"), "{line}");
        }
        let next =
            super::super::conversation::with_line(&c, "vale", "Will you fill the lamp?").unwrap();
        assert!(!speech_matches(
            "I'll fill it once it's dark, not now.",
            &next,
            "moth"
        ));
        c.entities[2].facts.clear();
        assert!(speech_matches(trade, &c, "vale"));
        c.entities[2].facts = vec!["Running low on oil; unlit.".into()];
        assert!(speech_matches(trade, &c, "vale"));
        c.entities[2].facts = vec!["Empty; unlit.".into()];
        assert!(speech_matches(trade, &c, "vale"));
        assert!(!speech_matches("The lamp has oil.", &c, "vale"));
        assert!(speech_matches("The lamp needs oil.", &c, "moth"));
        assert!(speech_matches(
            "Will you fill the lamp with oil?",
            &c,
            "moth"
        ));
        c.entities[2].facts = vec!["Has oil; unlit.".into()];
        c.covered.push("lamp".into());
        assert!(speech_matches(trade, &c, "vale"));
        assert!(lamp_oil(&c, "moth").is_none());
    }

    #[test]
    fn place_claims_require_the_visible_scene_and_match_its_state() {
        let door: Definition = serde_json::from_value(json!({
            "id":"station-door", "entity":"station", "subjects":["doorway"],
            "values":{"true":{"fact":"The doorway is open.","claims":["is open"]},
                      "false":{"fact":"The doorway is shut.","claims":["is shut"]}}
        }))
        .unwrap();
        let catalog = std::slice::from_ref(&door);
        let mut scene = super::super::tests::context();
        let mut outcome = super::super::tests::solo_departure();
        outcome.observations.push(Observation {
            id: door.id.clone(),
            value: true,
        });
        scene.outcome = Some(outcome);
        assert!(valid_with(&scene, catalog));
        let open = door.current(&scene).unwrap();
        assert!(matches_state("The doorway is open.", &door, open));
        assert!(!matches_state("The doorway is shut.", &door, open));
        scene.covered.push("station".into());
        assert!(!valid_with(&scene, catalog));
        assert_eq!(door.current(&scene), None);
        scene.covered.clear();
        scene.location = "pond".into();
        assert!(!valid_with(&scene, catalog));
        assert_eq!(door.current(&scene), None);
    }

    #[test]
    fn pack_claims_preserve_scope_and_check_both_states() {
        let lamp = definitions().iter().find(|d| d.id == "lamp-flame").unwrap();
        for text in [
            "The lamp burns now.",
            "The lamp is lit.",
            "Your lamp is still burning.",
            "The lamp's alight.",
            "The lamp isn't unlit.",
        ] {
            assert!(matches_state(text, lamp, true), "{text}");
            assert!(!matches_state(text, lamp, false), "{text}");
        }
        for text in [
            "I just want some warmth, but the lamp is not lit.",
            "The lamp is unlit.",
            "The lamp isn't burning.",
            "The lamp’s out.",
            "The lamp burns out.",
        ] {
            assert!(matches_state(text, lamp, false), "{text}");
            assert!(!matches_state(text, lamp, true), "{text}");
        }
        for text in [
            "If the lamp is lit, I will stay.",
            "I hope the lamp burns again.",
            "Is the lamp lit?",
            "The lamp is lit?",
            "The lamp was lit yesterday.",
            "The lamp will be lit soon.",
            "The lamp might be lit later.",
            "You said the lamp is lit.",
            "You said, “the lamp is lit.”",
            "The lamp lit the room yesterday.",
            "The lamp is not mine.",
        ] {
            for value in [true, false] {
                assert!(matches_state(text, lamp, value), "{text}");
            }
        }
    }

    #[test]
    fn mounted_avatar_and_new_item_use_the_same_checker() {
        let badger = definitions()
            .iter()
            .find(|d| d.id == "badger-awake")
            .unwrap();
        assert!(!matches_state("Badger is sleeping.", badger, true));
        assert!(!matches_state("Grumpy Badger is awake.", badger, false));
        // An author's new item needs data only, including its chosen vocabulary.
        let gate: Definition = serde_json::from_value(json!({
            "id":"test-gate", "entity":"test-gate", "subjects":["iron gate"],
            "values":{"true":{"fact":"The gate is open.","claims":["is open"]},
                      "false":{"fact":"The gate is closed.","claims":["is closed"]}}
        }))
        .unwrap();
        assert!(!matches_state("The iron gate is closed.", &gate, true));
        assert!(matches_state("The iron gate is open.", &gate, true));
    }
}
