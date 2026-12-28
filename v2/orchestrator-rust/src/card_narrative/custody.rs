use super::{kind, listener, name, person, Context, Entity, TurnOutcome};

#[path = "refused_transfer.rs"]
mod refused_transfer;

fn holder<'a>(outcome: &'a TurnOutcome, item: &str) -> Option<&'a str> {
    let mut current = item;
    for _ in 0..=outcome.items.len() {
        let entry = outcome.items.iter().find(|entry| entry.id == current)?;
        if !kind(&entry.holder, "item") {
            return Some(&entry.holder);
        }
        current = &entry.holder;
    }
    None
}

// The committed inventory survives the optional fact list's length limit.
// Covered objects keep only their existing unnamed sense description.
pub(super) fn carrying(context: &Context, entity: &Entity) -> Option<String> {
    let fact = entity.facts.iter().find(|f| f.starts_with("Holding: "));
    let Some((outcome, avatar)) = context.outcome.as_ref().and_then(|outcome| {
        outcome
            .avatars
            .iter()
            .find(|avatar| avatar.id == entity.id)
            .map(|avatar| (outcome, avatar))
    }) else {
        return fact
            .and_then(|f| person::fact(f, &entity.id, true))
            .map(|text| {
                text.replace("I'm holding ", "I'm carrying ")
                    .replace("My hands are empty.", "I'm carrying nothing.")
            });
    };
    let hidden = |id: &String| context.concealed.contains(id) || context.covered.contains(id);
    let obscured = context
        .concealed
        .iter()
        .chain(&context.covered)
        .any(|id| kind(id, "item"));
    let mut things: Vec<_> = avatar
        .holding
        .iter()
        .filter(|id| {
            !hidden(id) && holder(outcome, id).is_none_or(|owner| owner == entity.id.as_str())
        })
        .map(|id| person::the(&name(id)))
        .collect();
    things.extend(
        fact.into_iter()
            .flat_map(|f| {
                f.trim_start_matches("Holding: ")
                    .trim_end_matches('.')
                    .split(", ")
            })
            .filter(|thing| obscured && thing.starts_with("something "))
            .map(String::from),
    );
    if things.is_empty() {
        return (!obscured).then(|| "I'm carrying nothing.".into());
    }
    Some(format!("I'm carrying {}.", person::list(&things)))
}

pub(super) fn hand_item<'a>(context: &'a Context, speaker: &str) -> Option<&'a str> {
    let outcome = context.outcome.as_ref()?;
    let avatar = outcome.avatars.iter().find(|a| a.id == speaker)?;
    let item = avatar.held_item.as_ref()?;
    (!context.concealed.contains(item)
        && !context.covered.contains(item)
        && outcome
            .items
            .iter()
            .any(|i| &i.id == item && i.holder == speaker))
    .then_some(item.as_str())
}

fn packed<'a>(context: &'a Context, speaker: &str) -> Vec<&'a str> {
    let Some(scene) = context.outcome.as_ref().filter(|o| o.card.kind == "talk") else {
        return Vec::new();
    };
    let Some(avatar) = scene.avatars.iter().find(|a| a.id == speaker) else {
        return Vec::new();
    };
    avatar
        .holding
        .iter()
        .filter(|id| {
            avatar.held_item.as_ref() != Some(*id)
                && !context.concealed.contains(id)
                && !context.covered.contains(id)
                && holder(scene, id).is_none_or(|owner| owner == speaker)
        })
        .map(String::as_str)
        .collect()
}

pub(super) fn hand(context: &Context, speaker: &str) -> Option<String> {
    let held = hand_item(context, speaker)
        .map(|item| format!("I'm holding {}.", person::the(&name(item))));
    let stowed: Vec<_> = packed(context, speaker)
        .into_iter()
        .map(|id| person::the(&name(id)))
        .collect();
    if stowed.is_empty() {
        return held;
    }
    let note = format!("I have {} packed away.", person::list(&stowed));
    Some(match held {
        Some(line) => format!("{line} {note}"),
        None => note,
    })
}

pub(super) fn attributes_held_item_to_listener(
    text: &str,
    context: &Context,
    speaker: &str,
) -> bool {
    let Some(item) = hand_item(context, speaker) else {
        return false;
    };
    let label = name(item).to_lowercase().replace('\u{2019}', "'");
    let objects = [person::the(&label), label];
    let text = text.to_lowercase().replace('\u{2019}', "'");
    text.split(['.', '!', '?', ',', ';', ':', '\n'])
        .any(|clause| {
            let clause = clause.trim().trim_start_matches("who are you that ");
            [
                "you hold ",
                "you are holding ",
                "you're holding ",
                "you carry ",
                "you are carrying ",
                "you're carrying ",
                "why do you hold ",
                "why are you holding ",
                "how are you holding ",
            ]
            .iter()
            .filter_map(|prefix| clause.strip_prefix(prefix))
            .any(|rest| object_tail(rest, &objects).is_some_and(|tail| !tail.starts_with('\'')))
                || object_tail(clause, &objects)
                    .is_some_and(|tail| tail.starts_with(" is in your hand"))
        })
}

pub(super) fn visible_holder<'a>(
    context: &'a Context,
    speaker: &str,
    item: &str,
) -> Option<&'a str> {
    let outcome = context.outcome.as_ref()?;
    let observer = outcome.avatars.iter().find(|a| a.id == speaker)?;
    let owner = outcome
        .avatars
        .iter()
        .find(|a| a.held_item.as_deref() == Some(item))?;
    let visible = |id: &str| {
        !context
            .concealed
            .iter()
            .chain(&context.covered)
            .any(|hidden| hidden == id)
    };
    (owner.id != speaker
        && observer.location == context.location
        && owner.location == context.location
        && visible(item)
        && visible(&owner.id)
        && outcome
            .items
            .iter()
            .any(|i| i.id == item && i.holder == owner.id && i.location == owner.location))
    .then_some(owner.id.as_str())
}

pub(super) fn irrelevant_hint(context: &Context, entity: &Entity, text: &str) -> bool {
    if text.starts_with("Oil flask: Full. Held with an empty ") {
        return super::observations::lamp_full(context, &entity.id);
    }
    let Some((_, label)) = text
        .strip_prefix("I can ask ")
        .and_then(|s| s.strip_suffix('.'))
        .and_then(|s| s.split_once(" where to find "))
    else {
        return false;
    };
    entity.senses.is_empty()
        && context.outcome.as_ref().is_some_and(|scene| {
            scene
                .items
                .iter()
                .any(|i| name(&i.id) == label && visible_item(context, &entity.id, &i.id))
        })
}

pub(super) fn visible_item(context: &Context, speaker: &str, item: &str) -> bool {
    if context
        .concealed
        .iter()
        .chain(&context.covered)
        .any(|id| id == item)
    {
        return false;
    }
    if speaker == item && context.focus.as_deref() == Some(item) {
        return true;
    }
    context.outcome.as_ref().is_none_or(|outcome| {
        holder(outcome, item) == Some(speaker)
            || visible_holder(context, speaker, item).is_some()
            || outcome
                .items
                .iter()
                .any(|i| i.id == item && i.holder == context.location)
                && outcome
                    .avatars
                    .iter()
                    .any(|a| a.id == speaker && a.location == context.location)
    })
}

pub(super) fn visible_holding(context: &Context, speaker: &str) -> Vec<String> {
    let Some(outcome) = &context.outcome else {
        return vec![];
    };
    let listener = listener(context, speaker);
    let mut avatars: Vec<_> = outcome.avatars.iter().collect();
    avatars.sort_by_key(|a| Some(&a.id) != listener.as_ref());
    avatars
        .into_iter()
        .filter_map(|avatar| {
            let item = avatar.held_item.as_ref()?;
            let owner = visible_holder(context, speaker, item)?;
            Some(format!(
                "{} is holding {}.",
                name(owner),
                person::the(&name(item))
            ))
        })
        .take(3)
        .collect()
}

// The transfers this play proposed, independent of whether they happened.
fn transfers(context: &Context) -> Vec<(&str, &str, &str)> {
    let Some(outcome) = &context.outcome else {
        return vec![];
    };
    let actor = super::grounding::acting_avatar(context);
    let card = &outcome.card;
    let (Some(item), Some(target)) = (card.item.as_deref(), card.target.as_deref()) else {
        return vec![];
    };
    match card.kind.as_str() {
        "ask" => vec![(item, target, actor)],
        "give" => vec![(item, actor, target)],
        "trade" => card.receive.as_deref().map_or_else(Vec::new, |receive| {
            vec![(item, actor, target), (receive, target, actor)]
        }),
        _ => vec![],
    }
}

pub(super) fn exchange(context: &Context, speaker: &str) -> bool {
    transfers(context)
        .iter()
        .any(|(_, from, to)| speaker == *from || speaker == *to)
}

pub(super) fn facts(context: &Context, speaker: &str) -> Vec<String> {
    let Some(outcome) = &context.outcome else {
        return vec![];
    };
    let mut facts = Vec::new();
    // Older Give contexts omitted the answer. Ask and Trade need a recorded one.
    let accepted = outcome
        .card
        .accepted
        .or_else(|| (outcome.card.kind == "give").then_some(true));
    for (item, from, to) in transfers(context) {
        if context
            .concealed
            .iter()
            .chain(&context.covered)
            .any(|id| id == item)
        {
            continue;
        }
        let (verb, other) = match (speaker == to, speaker == from, accepted) {
            (true, _, Some(true)) => ("received", from),
            (true, _, Some(false)) => ("did not receive", from),
            (_, true, Some(true)) => ("gave", to),
            (_, true, Some(false)) => ("did not give", to),
            _ => continue,
        };
        let direction = if speaker == to { "from" } else { "to" };
        facts.push(format!(
            "I {verb} {} {direction} {}.",
            person::the(&name(item)),
            name(other)
        ));
    }
    if accepted == Some(false) && exchange(context, speaker) {
        facts.push("This exchange was refused; no item changed hands in it.".into());
    }
    facts.extend(visible_holding(context, speaker));
    facts
}

// A future custodial undertaking presupposes receipt. Explicit acquisition
// conditions keep a hypothetical loan distinct from a completed exchange.
fn undertaking(statement: &str, item: &str, pronoun: bool) -> bool {
    let label = name(item).to_lowercase().replace('\u{2019}', "'");
    let objects = ["it".into(), label.clone(), person::the(&label)];
    let conditional = ["if ", "when ", "once ", "provided "].iter().any(|marker| {
        statement.match_indices(*marker).any(|(at, marker)| {
            let condition = &statement[at + marker.len()..];
            let condition = condition.strip_prefix("that ").unwrap_or(condition);
            let receiving = [
                "i get ",
                "i receive ",
                "i borrow ",
                "i can borrow ",
                "i'm given ",
                "you let me borrow ",
                "you let me have ",
            ];
            let acquired = receiving.iter().any(|start| {
                condition
                    .strip_prefix(*start)
                    .is_some_and(|rest| object_tail(rest, &objects).is_some())
            });
            let handed = ["you give ", "you lend ", "you hand "].iter().any(|start| {
                condition.strip_prefix(*start).is_some_and(|rest| {
                    if let Some(rest) = rest.strip_prefix("me ") {
                        return object_tail(rest, &objects).is_some();
                    }
                    object_tail(rest, &objects).is_some_and(|tail| {
                        tail.strip_prefix(" to me").is_some_and(|end| {
                            !end.chars().next().is_some_and(char::is_alphanumeric)
                        })
                    })
                })
            });
            acquired || handed
        })
    });
    if conditional {
        return false;
    }
    // A Trade names two items; bare "it" may mean my retained payment.
    let referents = if pronoun { &objects[..] } else { &objects[1..] };
    statement.split([',', '\u{2014}']).any(|clause| {
        let clause = clause.trim().trim_start_matches("and ");
        let Some(promise) = clause
            .strip_prefix("i'll ")
            .or_else(|| clause.strip_prefix("i will "))
        else {
            return false;
        };
        [
            "take care of ",
            "take good care of ",
            "look after ",
            "keep ",
            "return ",
            "bring ",
            "give ",
        ]
        .iter()
        .any(|verb| {
            let Some(rest) = promise.strip_prefix(*verb) else {
                return false;
            };
            object_tail(rest, referents).is_some_and(|tail| match *verb {
                "bring " | "give " => tail.starts_with(" back"),
                "keep " => {
                    tail.chars().all(|c| !c.is_alphanumeric())
                        || [
                            " safe", " secure", " close", " with me", " for you", " until ",
                        ]
                        .iter()
                        .any(|end| tail.starts_with(end))
                }
                _ => true,
            })
        })
    })
}

fn object_tail<'a>(text: &'a str, objects: &[String]) -> Option<&'a str> {
    objects.iter().find_map(|object| {
        text.strip_prefix(object.as_str())
            .filter(|tail| !tail.chars().next().is_some_and(char::is_alphanumeric))
    })
}

// A present transfer is a claim about custody, not an offer. Match only
// explicit objects and recipients; conditionals and memories remain speech.
fn transfer_claim<'a>(
    statement: &str,
    item: &str,
    context: &'a Context,
    speaker: &str,
) -> Option<&'a str> {
    if statement.contains(" if ") || statement.contains(" when ") {
        return None;
    }
    let outcome = context.outcome.as_ref()?;
    let label = name(item).to_lowercase().replace('\u{2019}', "'");
    let objects = [person::the(&label), label];
    let addressed = listener(context, speaker);
    for verb in ["give", "hand", "pass", "place", "put"] {
        let Some(rest) = statement.strip_prefix(&format!("i {verb} ")) else {
            continue;
        };
        let Some(tail) = object_tail(rest, &objects) else {
            continue;
        };
        for avatar in &outcome.avatars {
            let own = name(&avatar.id).to_lowercase().replace('\u{2019}', "'");
            let mut destinations = vec![
                format!(" to {own}"),
                format!(" in {own}'s hands"),
                format!(" into {own}'s hands"),
            ];
            if addressed.as_deref() == Some(avatar.id.as_str()) {
                destinations.extend([
                    " to you".into(),
                    " in your hands".into(),
                    " into your hands".into(),
                ]);
            }
            if destinations.iter().any(|destination| {
                tail.strip_prefix(destination)
                    .is_some_and(|rest| rest.is_empty() || rest.starts_with(['.', '!', ',', ';']))
            }) {
                return Some(&avatar.id);
            }
        }
    }
    None
}

fn claimed_item(statement: &str) -> Option<(bool, &str, &str)> {
    let clause = statement
        .trim()
        .trim_start_matches("and ")
        .trim_start_matches("but ")
        .trim_start_matches("then ");
    let (who, rest) = clause.split_once(' ')?;
    let own = matches!(who, "i" | "i've" | "i'll" | "i'm");
    let rest = rest.trim_start_matches("still ");
    let verbs: &[&str] = match who {
        "i" | "you"
            if rest.starts_with("got ")
                && (rest.contains(" in your hand") || rest.contains(" in my hand")) =>
        {
            &["got "]
        }
        "i" => &["have ", "hold ", "carry ", "keep ", "am keeping "],
        "i'm" => &["keeping "],
        "you" => &["have ", "hold ", "carry "],
        "i've" | "you've" => &["got "],
        "i'll" => &["trade ", "give you ", "offer "],
        _ => return None,
    };
    let verb = verbs.iter().find(|&&v| rest.starts_with(v))?;
    let thing = &rest[verb.len()..];
    if verb.contains("keep")
        && ["in mind", "in sight", "in view"]
            .iter()
            .any(|p| super::mentions(thing, p))
    {
        return None;
    }
    Some((
        own,
        *verb,
        thing
            .strip_prefix("the ")
            .or_else(|| thing.strip_prefix("that "))
            .or_else(|| thing.strip_prefix("this "))
            .or_else(|| thing.strip_prefix(if own { "my " } else { "your " }))
            .unwrap_or(thing),
    ))
}

fn already_received(statement: &str, label: &str, pronoun: bool, own: bool) -> bool {
    const QUALIFIED: &str =
        "if when once unless later tomorrow said thought remember might could would again told needed";
    if QUALIFIED
        .split_whitespace()
        .any(|word| super::mentions(statement, word))
    {
        return false;
    }
    let mut objects = vec![format!("the {label}"), label.to_string()];
    if pronoun {
        objects.push("it".into());
    }
    if own {
        return ["i'll take ", "i will take ", "i'll get ", "i will get "]
            .iter()
            .filter_map(|lead| statement.strip_prefix(lead))
            .filter_map(|s| object_tail(s, &objects))
            .any(|tail| {
                tail.strip_prefix(" from you")
                    .is_some_and(|end| !end.starts_with(char::is_alphanumeric))
            });
    }
    [
        "before you can have ",
        "before you can get ",
        "before i'll give you ",
    ]
    .iter()
    .filter_map(|lead| statement.split_once(lead))
    .filter_map(|(_, object)| object_tail(object, &objects))
    .any(|tail| tail.chars().all(|c| !c.is_alphanumeric()))
}

fn claims_in_hand(clause: &str, label: &str) -> bool {
    let clause = clause.trim();
    let holding = ["i hold ", "i'm holding ", "i am holding "];
    let lead = holding
        .iter()
        .chain(["i have ", "i've got ", "i carry ", "i keep "].iter())
        .find(|&&s| clause.starts_with(s))
        .copied()
        .unwrap_or("");
    let subject = clause[lead.len()..]
        .trim_start_matches("the ")
        .trim_start_matches("my ");
    let Some(tail) = subject.strip_prefix(label) else {
        return false;
    };
    if holding.contains(&lead) && tail.chars().all(|c| !c.is_alphanumeric()) {
        return true;
    }
    in_hand_of(tail, " in my hand")
}

fn in_hand_of(tail: &str, phrase: &str) -> bool {
    let place = tail
        .strip_prefix(" is")
        .or_else(|| tail.strip_prefix("'s"))
        .unwrap_or(tail);
    place.strip_prefix(phrase).is_some_and(|end| {
        !end.strip_prefix('s')
            .unwrap_or(end)
            .starts_with(char::is_alphanumeric)
    })
}

// Check explicit present custody statements against the resolved world.
// Historical accounts and questions keep their separate meanings.
pub(super) fn consistent(text: &str, context: &Context, speaker: &str) -> bool {
    let Some(outcome) = &context.outcome else {
        return true;
    };
    let addressed = listener(context, speaker);
    let missing = transfers(context).into_iter().find_map(|(item, _, to)| {
        (outcome.card.accepted == Some(false)
            && speaker == to
            && holder(outcome, item).is_some_and(|owner| owner != speaker))
        .then_some(item)
    });
    if refused_transfer::claimed(text, context, speaker, outcome) {
        return false;
    }
    let stowed = packed(context, speaker);
    let mut previous = None;
    for sentence in text.split_inclusive(['.', '!', '?', ';', '\n']) {
        if sentence.trim_end().ends_with('?') {
            previous = None;
            continue;
        }
        let statement = sentence.trim().to_lowercase().replace('\u{2019}', "'");
        let statement = statement
            .trim_start_matches("now, ")
            .trim_start_matches("well, ");
        if missing.is_some_and(|item| undertaking(statement, item, outcome.card.kind != "trade")) {
            return false;
        }
        let direct: Vec<_> = if outcome.card.kind == "talk"
            && ![
                "if", "when", "once", "unless", "suppose", "imagine", "plan", "said", "told",
            ]
            .iter()
            .any(|word| super::mentions(statement, word))
        {
            let clauses = statement
                .split([',', '—'])
                .flat_map(|clause| clause.split(" and "))
                .flat_map(|clause| clause.split(" but "));
            if statement.contains(" in your hand")
                && ![
                    "was", "were", "would", "could", "might", "will", "before", "after",
                ]
                .iter()
                .any(|w| super::mentions(statement, w))
                && addressed.as_deref().is_some_and(|to| {
                    let held = hand_item(context, to);
                    outcome.items.iter().any(|item| {
                        if held == Some(item.id.as_str())
                            || !visible_item(context, speaker, &item.id)
                        {
                            return false;
                        }
                        let label = name(&item.id).to_lowercase().replace('’', "'");
                        clauses.clone().any(|clause| {
                            let object = clause.trim().trim_start_matches("the ");
                            object
                                .strip_prefix(label.strip_prefix("the ").unwrap_or(&label))
                                .is_some_and(|tail| in_hand_of(tail, " in your hand"))
                        })
                    })
                })
            {
                return false;
            }
            if !stowed.is_empty()
                && !["was", "were", "would", "could", "might"]
                    .iter()
                    .any(|w| super::mentions(statement, w))
                && stowed.iter().any(|id| {
                    let label = name(id).to_lowercase().replace('’', "'");
                    claims_in_hand(statement, label.strip_prefix("the ").unwrap_or(&label))
                })
            {
                return false;
            }
            clauses.filter_map(claimed_item).collect()
        } else {
            Vec::new()
        };
        for &(mine, verb, thing) in &direct {
            if !matches!(verb, "have " | "got " | "carry " | "hold ")
                || thing.trim_end_matches(['.', '!', ';']) != "oil"
                || !visible_item(context, speaker, "oil")
            {
                continue;
            }
            let Some(who) = (if mine {
                Some(speaker)
            } else {
                addressed.as_deref()
            }) else {
                continue;
            };
            if holder(outcome, "oil").is_some_and(|owner| owner != who)
                && !(holder(outcome, "lamp") == Some(who)
                    && matches!(
                        super::observations::lamp_oil(context, who),
                        Some(super::observations::Oil::Present | super::observations::Oil::Low)
                    ))
            {
                return false;
            }
        }
        let mut named = Vec::new();
        for item in &outcome.items {
            if transfer_claim(statement, &item.id, context, speaker).is_some_and(|claimed| {
                holder(outcome, &item.id).is_some_and(|actual| actual != claimed)
            }) {
                return false;
            }
            let label = name(&item.id).to_lowercase().replace('\u{2019}', "'");
            let label = label.strip_prefix("the ").unwrap_or(&label);
            if outcome.card.kind == "talk" {
                let mentioned = super::mentions(statement, label);
                if mentioned {
                    named.push(item.id.as_str());
                }
                let it = previous == Some(item.id.as_str());
                if (mentioned || it)
                    && holder(outcome, &item.id).is_some_and(|owner| {
                        (owner == speaker || Some(owner) == addressed.as_deref())
                            && already_received(statement, label, it, owner == speaker)
                    })
                {
                    return false;
                }
            }
            let item_subjects = [
                format!("{label} is "),
                format!("the {label} is "),
                format!("{label}'s "),
                format!("the {label}'s "),
            ];
            let possession = item_subjects
                .iter()
                .find_map(|prefix| statement.strip_prefix(prefix))
                .map(|tail| tail.strip_prefix("now ").unwrap_or(tail));
            let starts_word = |tail: &str, word: &str| {
                tail.strip_prefix(word)
                    .is_some_and(|rest| rest.chars().next().is_none_or(|c| !c.is_alphanumeric()))
            };
            if outcome.card.kind == "talk" && statement.contains(" in ") {
                let subject = statement.strip_prefix("the ").unwrap_or(statement);
                let at_hand = [label, item.id.as_str()]
                    .into_iter()
                    .filter(|word| starts_word(label, word))
                    .find_map(|word| {
                        subject.strip_prefix(word).and_then(|tail| {
                            tail.strip_prefix(" is ")
                                .or_else(|| tail.strip_prefix("'s "))
                        })
                    });
                if let Some(place) = at_hand {
                    let place = place.split_once(", ").map_or(place, |(_, tail)| tail);
                    for avatar in &outcome.avatars {
                        let who = name(&avatar.id).to_lowercase().replace('’', "'");
                        if starts_word(place, &format!("in {who}'s hands"))
                            && holder(outcome, &item.id).is_some_and(|id| id != avatar.id)
                        {
                            return false;
                        }
                    }
                }
            }
            let claims = |own| {
                direct.iter().any(|&(mine, _, thing)| {
                    mine == own
                        && thing.strip_prefix(label).is_some_and(|tail| {
                            tail.chars().all(|c| !c.is_alphanumeric())
                                || tail.starts_with([',', '—'])
                                || matches!(
                                    tail.split_whitespace().next(),
                                    Some("for" | "in" | "with" | "now" | "and")
                                )
                        })
                })
            };
            let claimed = if claims(true)
                || possession.is_some_and(|tail| starts_word(tail, "mine"))
                || [
                    format!("i am holding the {label}"),
                    format!("i'm holding the {label}"),
                    format!("i am carrying the {label}"),
                    format!("i'm carrying the {label}"),
                ]
                .iter()
                .any(|prefix| starts_word(statement, prefix))
            {
                Some(speaker)
            } else if claims(false)
                || possession.is_some_and(|tail| starts_word(tail, "yours"))
                || [
                    format!("you are holding the {label}"),
                    format!("you're holding the {label}"),
                    format!("you are carrying the {label}"),
                    format!("you're carrying the {label}"),
                ]
                .iter()
                .any(|prefix| starts_word(statement, prefix))
            {
                addressed.as_deref()
            } else {
                None
            };
            if claimed.is_some_and(|claimed| {
                holder(outcome, &item.id).is_some_and(|actual| actual != claimed)
            }) {
                return false;
            }
        }
        previous = match named.as_slice() {
            [id] => Some(*id),
            _ => None,
        };
    }
    true
}

#[cfg(test)]
mod tests {
    use super::super::{
        conversation, entity, known, messages, profiles, tests, Check, Context, ItemOutcome, Part,
    };
    use super::*;

    fn exchange_context(kind: &str, accepted: bool) -> Context {
        let mut c = tests::context();
        c.location = "greek-sanctuary".into();
        c.focus = Some("greek-household-token".into());
        c.speakers = vec!["vale".into(), "greek-ismene".into()];
        c.action = None;
        for e in &mut c.entities {
            e.id = match e.id.as_str() {
                "station" => "greek-sanctuary",
                "lamp" => "greek-household-token",
                "moth" => "greek-ismene",
                _ => "vale",
            }
            .into();
            e.facts.clear();
            e.memories.clear();
            if super::kind(&e.id, "avatar") {
                e.perception = Some(Default::default());
            }
        }
        let token = if accepted && kind != "give" {
            "vale"
        } else {
            "greek-ismene"
        };
        let lamp = if accepted && kind != "ask" {
            "greek-ismene"
        } else {
            "vale"
        };
        c.outcome = Some(
            serde_json::from_value(serde_json::json!({
                "card":{"kind":kind,"target":"greek-ismene",
                    "item":if kind == "ask" { "greek-household-token" } else { "lamp" },
                    "receive":(kind == "trade").then_some("greek-household-token"),
                    "accepted":(kind != "talk").then_some(accepted)},
                "avatars":[
                    {"id":"vale","location":c.location,"holding":[]},
                    {"id":"greek-ismene","location":c.location,"holding":[]}
                ],
                "items":[
                    {"id":"greek-household-token","holder":token,"location":c.location},
                    {"id":"lamp","holder":lamp,"location":c.location}
                ]
            }))
            .unwrap(),
        );
        let outcome = c.outcome.as_mut().unwrap();
        for avatar in &mut outcome.avatars {
            avatar.holding = outcome
                .items
                .iter()
                .filter(|i| i.holder == avatar.id)
                .map(|i| i.id.clone())
                .collect();
        }
        assert!(super::super::valid(&c));
        c
    }

    #[test]
    fn refused_handoffs_are_not_published_on_either_voice_or_the_next_wait() {
        let json = serde_json::to_string(&exchange_context("ask", false))
            .unwrap()
            .replace("greek-ismene", "keeper")
            .replace("greek-household-token", "oil");
        let mut c: Context = serde_json::from_str(&json).unwrap();
        c.focus = None;
        for speaker in ["keeper", "vale"] {
            c.speakers = vec![speaker.into()];
            if speaker == "vale" {
                c.outcome.as_mut().unwrap().card =
                    serde_json::from_value(serde_json::json!({"kind":"wait"})).unwrap();
                c.outcome.as_mut().unwrap().refused_ask = Some(
                    serde_json::from_value(
                        serde_json::json!({"item":"oil","holder":"keeper","requester":"vale"}),
                    )
                    .unwrap(),
                );
            }
            let check = Check::new(&c, entity(&c, speaker), Part::Line);
            for line in [
                "I hand over the flask. The keeper tucks it away.",
                "I hold the Oil flask and ask Vale for it back. They hand it to me. I put it away.",
                "I handed you the Oil flask.",
                "The keeper gave it to me.",
                "Vale passes the flask back.",
                "I received it from Vale.",
            ] {
                assert!(!consistent(line, &c, speaker), "{speaker}: {line}");
                for finished in [true, false] {
                    assert!(
                        check.for_publication(line, finished).is_err(),
                        "{speaker}: {line}"
                    );
                }
            }
            for line in [
                "I didn't give you the flask.",
                "You never handed it to me.",
                "If I hand over the flask, what happens?",
                "Would you pass me the flask?",
                "Hand it over, please.",
                "I give it some thought.",
                "I gave it to you yesterday.",
                "I hand over the Lamp.",
            ] {
                assert!(consistent(line, &c, speaker), "{speaker}: {line}");
            }
            assert_ne!(
                check.system_for_attempt("Scene.", Some("custody")),
                "Scene."
            );
        }
        let original = exchange_context("ask", false);
        assert!(!consistent("I handed over the token.", &original, "vale"));
        let accepted = exchange_context("ask", true);
        assert!(consistent(
            "I handed over the token.",
            &accepted,
            "greek-ismene"
        ));
    }

    #[test]
    fn exchange_results_survive_perception_and_empty_optional_facts() {
        for kind in ["ask", "give", "trade"] {
            for accepted in [false, true] {
                let mut c = exchange_context(kind, accepted);
                for perceived in [false, true] {
                    for e in &mut c.entities {
                        e.perception =
                            (perceived && super::kind(&e.id, "avatar")).then(Default::default);
                    }
                    for speaker in ["vale", "greek-ismene"] {
                        let prompt = messages(&c, entity(&c, speaker), Part::Line).assistant;
                        for (item, from, to) in transfers(&c) {
                            let (verb, direction, other) = match (speaker == to, accepted) {
                                (true, true) => ("received", "from", from),
                                (true, false) => ("did not receive", "from", from),
                                (false, true) => ("gave", "to", to),
                                (false, false) => ("did not give", "to", to),
                            };
                            let fact = format!(
                                "I {verb} {} {direction} {}.",
                                person::the(&name(item)),
                                name(other)
                            );
                            assert!(prompt.contains(&fact), "{kind} {speaker}: {prompt}");
                        }
                    }
                }
                assert!(facts(&c, "greek-sanctuary").is_empty());
                c.concealed = vec!["lamp".into(), "greek-household-token".into()];
                assert!(!facts(&c, "vale").join(" ").contains("Household Token"));
            }
        }
    }

    #[test]
    fn dione_cannot_place_wheat_in_vales_hands_during_talk() {
        let json = serde_json::to_string(&exchange_context("talk", false))
            .unwrap()
            .replace("greek-ismene", "greek-baker")
            .replace("greek-household-token", "greek-wheat");
        let c: Context = serde_json::from_str(&json).unwrap();
        let check = Check::new(&c, entity(&c, "greek-baker"), Part::Line);
        assert_eq!(
            check.verdict("I place the Grain in Vale’s hands.", true),
            Err("custody")
        );
        assert!(consistent(
            "I'd give you the Grain if you asked.",
            &c,
            "greek-baker"
        ));
    }

    #[test]
    fn talk_tracks_the_recipient_across_clauses() {
        let mut c = tests::context();
        let mut outcome = tests::solo_departure();
        outcome.card.kind = "talk".into();
        outcome.card.target = Some("moth".into());
        outcome
            .items
            .iter_mut()
            .find(|i| i.id == "cloth")
            .unwrap()
            .holder = "vale".into();
        c.outcome = Some(outcome);
        assert!(consistent("I keep the lamp.", &c, "moth"));
        assert!(!consistent("I keep the lamp.", &c, "vale"));
        for line in [
            "I keep the Black cloth, I keep the Lamp, and I keep the road.",
            "I have the Black cloth and I still keep the Lamp.",
            "I'm keeping the Lamp for now.",
            "I keep this Lamp.",
        ] {
            assert!(!consistent(line, &c, "vale"), "{line}");
        }
        for line in [
            "I keep the Black cloth, and you have the Lamp.",
            "If you pass it back, I keep the lamp.",
            "I'll keep the lamp.",
            "Here's the plan, I keep the lamp and you lead.",
            "I keep the Lamp in sight.",
            "You keep the lamp.",
            "Do I keep the lamp?",
        ] {
            assert!(consistent(line, &c, "vale"), "{line}");
        }
        for line in [
            "You gave me this Lamp; I’ll take it from you and try to light it.",
            "I will take the Lamp from you.",
            "You got that Lamp in your hand.",
            "You need a lit route before you can have the Black cloth.",
        ] {
            assert!(!consistent(line, &c, "moth"), "{line}");
            assert!(consistent(line, &c, "vale"), "{line}");
        }
        for line in [
            "I took the lamp from you.",
            "I'll take the lamp from you if you get it back.",
            "You gave me the lamp and the black cloth. I'll take it from you.",
            "I’ll take the Lamp from your shelf.",
            "You need time before you can have the Black cloth ready.",
        ] {
            assert!(consistent(line, &c, "moth"), "{line}");
        }
    }

    #[test]
    fn prospective_offers_cannot_become_present_transfers() {
        for kind in ["talk", "ask", "give", "trade"] {
            let c = exchange_context(kind, false);
            let check = Check::new(&c, entity(&c, "greek-ismene"), Part::Line);
            for line in [
                "I place the Household Token in Vale's hands.",
                "I put the Household Token into your hands.",
                "I hand the Household Token to Vale.",
                "I give the Household Token to you.",
                "I pass the Household Token to Vale.",
            ] {
                if kind == "talk" {
                    assert_eq!(check.verdict(line, true), Err("custody"), "{line}");
                } else {
                    assert!(check.flags(line).contains(&"custody"), "{kind}: {line}");
                }
            }
            for line in [
                "I'd give you the Household Token if you asked.",
                "If you asked, I would give the Household Token to you.",
                "I would accept your Lamp in trade for my Household Token.",
                "I won't give you the Household Token.",
                "I gave the Household Token to you once.",
                "May I place the Household Token in your hands?",
            ] {
                assert!(consistent(line, &c, "greek-ismene"), "{kind}: {line}");
            }
        }
        for kind in ["ask", "trade"] {
            let c = exchange_context(kind, true);
            assert!(consistent(
                "I gave the Household Token to Vale.",
                &c,
                "greek-ismene"
            ));
            assert!(consistent(
                "I place the Household Token in Vale's hands.",
                &c,
                "greek-ismene"
            ));
        }
    }

    #[test]
    fn failed_receipt_blocks_custodial_promises_not_politeness_or_hypotheticals() {
        let c = exchange_context("ask", false);
        let check = Check::new(&c, entity(&c, "vale"), Part::Line);
        let screenshot =
            "Thank you, Ismene. I’ll take good care of it—and return it when you need it.";
        for line in [
            screenshot,
            "I'll look after the Household Token.",
            "I will keep it safe.",
            "I'll return it tomorrow.",
            "I'll bring it back.",
            "I'll give it back when you ask.",
            "I'll keep it safe when I have time.",
            "I'll return it if you give me a moment.",
            "I'll return it if you let me know.",
        ] {
            assert!(check.flags(line).contains(&"custody"), "{line}");
        }
        for line in [
            "Thank you for explaining.",
            "If you lend it to me, I'll return it when you need it.",
            "I'll keep it safe if you give it to me.",
            "Once you hand me the Household Token, I'll keep it safe.",
            "I'll return it when I receive it.",
            "I could look after it if you wished.",
            "May I borrow it?",
            "I won't take it.",
            "I'll wait here.",
            "I remember holding it.",
            "I'll keep it in mind.",
            "I'll give it some thought.",
            "I'll bring it up later.",
        ] {
            assert!(check.clean(line, true).is_ok(), "{line}");
        }
        let owner = Check::new(&c, entity(&c, "greek-ismene"), Part::Line);
        assert!(owner.clean("I'll keep it safe.", true).is_ok());
        let mut accepted = exchange_context("ask", true);
        assert!(Check::new(&accepted, entity(&accepted, "vale"), Part::Line)
            .clean(screenshot, true)
            .is_ok());
        // A later transfer may give the item to the failed requester after all.
        accepted.outcome.as_mut().unwrap().card.accepted = Some(false);
        assert!(consistent("I'll keep it safe.", &accepted, "vale"));
        let give = exchange_context("give", false);
        assert!(!consistent("I'll keep it safe.", &give, "greek-ismene"));
        let trade = exchange_context("trade", false);
        for (speaker, retained, incoming) in [
            ("vale", "Lamp", "Household Token"),
            ("greek-ismene", "Household Token", "Lamp"),
        ] {
            let check = Check::new(&trade, entity(&trade, speaker), Part::Line);
            assert!(check.clean("I'll keep it safe.", true).is_ok());
            assert!(check
                .clean(&format!("I'll keep the {retained} safe."), true)
                .is_ok());
            assert!(check
                .flags(&format!("I'll keep the {incoming} safe."))
                .contains(&"custody"));
            assert!(check
                .clean(
                    &format!("I'll keep the {incoming} safe if you lend it to me."),
                    true
                )
                .is_ok());
        }
    }

    #[test]
    fn oil_in_pips_lamp_is_not_vales_flask() {
        let mut c = tests::context();
        let mut scene = tests::solo_departure();
        scene.card.kind = "talk".into();
        scene.card.target = Some("keeper".into());
        for avatar in &mut scene.avatars {
            avatar.location = "station".into();
            avatar.travel = None;
        }
        for item in &mut scene.items {
            item.location = "station".into();
        }
        scene.avatars[1].held_item = Some("lamp".into());
        scene.avatars[2].held_item = Some("oil".into());
        scene.observations =
            serde_json::from_value(serde_json::json!([{"id":"lamp-flame","value":false}])).unwrap();
        c.outcome = Some(scene);
        c.speakers = vec!["vale".into(), "keeper".into()];
        let mut keeper = c.entities[3].clone();
        keeper.id = "keeper".into();
        keeper.facts = vec!["Holding: Oil flask.".into()];
        keeper.memories.clear();
        c.entities.push(keeper);
        c.entities[0].facts = vec![
            "Holding: empty hands.".into(),
            "If The keeper offered me Oil flask, I would take it.".into(),
        ];
        c.entities[0].desire.as_mut().unwrap().items.clear();
        c.entities[0].perception = Some(Default::default());
        c.entities[2].facts = vec!["Has oil; unlit.".into()];
        let visible = "The keeper is holding the Oil flask.";
        let prompt = |c: &Context| messages(c, entity(c, "vale"), Part::Line).assistant;
        assert!(prompt(&c).contains(visible));
        assert!(!prompt(&c).contains("offered me Oil flask"));
        assert!(!consistent(
            "The lamp's unlit, but I've got oil.",
            &c,
            "vale"
        ));
        assert!(!consistent(
            "Then you’ve got the oil, Vale. I’d ask Pip for the lamp.",
            &c,
            "keeper"
        ));
        let line = "Oil's in the flask, lamp's in your hand. Curious?";
        let check = Check::new(&c, entity(&c, "vale"), Part::Line);
        assert_eq!(check.for_publication(line, true), Err("custody"));
        assert!(!consistent("The lamp is in your hands.", &c, "vale"));
        for ok in [
            "If the lamp's in your hand, wave it.",
            "Is the lamp in your hand?",
            "The lamp’s in your handbag.",
            "The oil flask’s in your hand.",
        ] {
            assert!(consistent(ok, &c, "vale"), "{ok}");
        }
        assert!(consistent("I've got oil.", &c, "keeper"));
        assert!(consistent("You've got the oil.", &c, "vale"));
        assert!(consistent("I've got oil.", &c, "moth"));
        c.speakers[1] = "moth".into();
        assert!(consistent(line, &c, "vale"));
        assert!(consistent("You’ve got oil.", &c, "vale"));
        c.speakers[1] = "keeper".into();
        assert!(!consistent("I have the Oil flask.", &c, "moth"));
        for line in [
            "The lamp's got oil.",
            "I have oil in the lamp.",
            "Have you got oil?",
            "If I have oil, I'll share.",
            "I had oil.",
            "I haven't got oil.",
            "I've got olive oil.",
        ] {
            assert!(consistent(line, &c, "vale"), "{line}");
        }
        c.entities[2].facts = vec!["Empty; unlit.".into()];
        assert!(!consistent("I've got oil.", &c, "moth"));
        c.concealed.push("oil".into());
        assert!(!prompt(&c).contains(visible));
        assert!(consistent("I've got oil.", &c, "vale"));
        c.concealed.clear();
        c.outcome.as_mut().unwrap().items.retain(|i| i.id != "oil");
        assert!(consistent("I've got oil.", &c, "vale"));
    }

    #[test]
    fn talk_distinguishes_packed_items_from_whats_in_hand() {
        let mut c = tests::context();
        let mut scene = tests::solo_departure();
        scene.card.kind = "talk".into();
        scene.card.target = Some("moth".into());
        scene.avatars[0].holding.push("bell".into());
        scene.avatars[2].holding.retain(|id| id != "bell");
        scene.items[3].holder = "vale".into();
        scene.items[3].location = "station".into();
        scene.avatars[1].held_item = Some("lamp".into());
        c.outcome = Some(scene);
        let line = "The Bell in my hand is cold. I haven’t touched it in hours.";
        let vale = entity(&c, "vale");
        let prompt = messages(&c, vale, Part::Line).assistant;
        assert!(prompt.contains("I have the Bell packed away."), "{prompt}");
        assert!(Check::new(&c, vale, Part::Line)
            .for_publication(line, true)
            .is_err());
        for claim in [
            line,
            "The Bell’s in my hand.",
            "I have the Bell in my hands.",
            "I'm holding the Bell.",
        ] {
            assert!(!consistent(claim, &c, "vale"), "{claim}");
        }
        for claim in [
            "I have the Bell.",
            "Is the Bell in my hand?",
            "I’ll put the Bell in my hand.",
            "If I have the Bell in my hand, I'll ring it.",
            "The Bell in my hand was cold yesterday.",
            "I have the Bell in my handbag.",
        ] {
            assert!(consistent(claim, &c, "vale"), "{claim}");
        }
        assert!(consistent("I have the Lamp in my hand.", &c, "moth"));
        assert!(!consistent("The Black cloth is in my hand.", &c, "moth"));
        c.concealed.push("cloth".into());
        assert_eq!(hand(&c, "moth").as_deref(), Some("I'm holding the Lamp."));
        c.outcome.as_mut().unwrap().avatars[0].held_item = Some("bell".into());
        assert_eq!(hand(&c, "vale").as_deref(), Some("I'm holding the Bell."));
        assert!(consistent("The Bell is in my hand.", &c, "vale"));
    }

    #[test]
    fn visible_listener_custody_survives_later_talk_and_hides_the_rest() {
        let mut c = tests::context();
        let mut outcome = tests::solo_departure();
        outcome.card.kind = "talk".into();
        outcome.card.target = Some("moth".into());
        outcome.avatars[1].location = "station".into();
        outcome.avatars[1].travel = None;
        outcome.avatars[1].held_item = Some("lamp".into());
        outcome.items[0].location = "station".into();
        c.outcome = Some(outcome);
        let visible = "Pip is holding the Lamp.";
        let mut c: Context = serde_json::from_value(serde_json::to_value(c).unwrap()).unwrap();
        for perceived in [false, true] {
            c.entities[0].perception = perceived.then(Default::default);
            let prompt = messages(&c, entity(&c, "vale"), Part::Line).assistant;
            assert!(prompt.contains(visible), "{prompt}");
            assert!(!prompt.contains("Pip is holding the Black cloth"));
        }
        let npc = messages(&c, entity(&c, "moth"), Part::Line).assistant;
        assert!(npc.contains("I'm carrying the Lamp and the Black cloth."));
        assert!(npc.contains("I'm holding the Lamp."));
        let mut crowd: Context = serde_json::from_value(serde_json::to_value(&c).unwrap()).unwrap();
        // The item details have their own bound; a visible hand needs no full entity row.
        let outcome = crowd.outcome.as_mut().unwrap();
        outcome.avatars[2].location = "station".into();
        outcome.avatars[2].held_item = Some("bell".into());
        for item in outcome.items.iter_mut().skip(2) {
            item.location = "station".into();
        }
        crowd.outcome.as_mut().unwrap().avatars[1].held_item = None;
        crowd.outcome.as_mut().unwrap().observations =
            serde_json::from_value(serde_json::json!([{"id":"lamp-flame", "value":true}])).unwrap();
        for perceived in [false, true] {
            crowd.entities[0].perception = perceived.then(Default::default);
            let prompt = messages(&crowd, entity(&crowd, "vale"), Part::Line).assistant;
            assert!(prompt.contains("The keeper is holding the Bell."));
            assert!(!prompt.contains("The keeper is holding the Oil flask."));
            assert!(!prompt.to_lowercase().contains("lamp is burning"));
        }
        c.outcome.as_mut().unwrap().card.target = None;
        c.speakers = vec!["vale".into()];
        assert_eq!(visible_holding(&c, "vale"), [visible]);
        let held = std::mem::take(&mut c.outcome.as_mut().unwrap().avatars[1].holding);
        assert!(!super::super::valid_outcome(c.outcome.as_ref().unwrap()));
        c.outcome.as_mut().unwrap().avatars[1].holding = held;
        c.concealed.push("lamp".into());
        assert!(visible_holding(&c, "vale").is_empty());
        c.concealed.clear();
        c.outcome.as_mut().unwrap().avatars[1].location = "pond".into();
        assert!(visible_holding(&c, "vale").is_empty());
        c.outcome.as_mut().unwrap().avatars[1].location = "station".into();
        c.outcome.as_mut().unwrap().items[0].holder = "vale".into();
        assert!(visible_holding(&c, "vale").is_empty());
        assert!(!super::super::valid_outcome(c.outcome.as_ref().unwrap()));
        c.outcome.as_mut().unwrap().avatars[1].held_item = None;
        assert!(visible_holding(&c, "vale").is_empty());
        assert!(super::super::valid_outcome(c.outcome.as_ref().unwrap()));
        c.outcome.as_mut().unwrap().items[0].holder = "station".into();
        c.entities[0].perception = None;
        let ground = "The Lamp is on the ground here.";
        let shown = |c: &Context| {
            messages(c, entity(c, "vale"), Part::Line)
                .assistant
                .contains(ground)
        };
        assert!(shown(&c));
        c.concealed.push("lamp".into());
        assert!(!shown(&c));
    }

    #[test]
    fn a_read_is_a_valid_turn_that_moves_nothing() {
        let mut c = tests::context();
        let mut outcome = tests::solo_departure();
        outcome.card.kind = "read".into();
        outcome.card.item = Some("cloth".into());
        outcome.avatars[0].holding.push("cloth".into());
        outcome.avatars[1].holding.retain(|id| id != "cloth");
        outcome.items[1].holder = "vale".into();
        outcome.items[1].location = "station".into();
        c.outcome = Some(outcome);
        assert!(super::super::valid(&c));
        assert!(transfers(&c).is_empty());
        assert!(!facts(&c, "vale")
            .iter()
            .any(|f| f.starts_with("I received")));
        c.outcome.as_mut().unwrap().card.destination = Some("pond".into());
        assert!(!super::super::valid(&c));
    }

    #[test]
    fn committed_inventory_survives_full_facts_and_later_transfer() {
        let mut c = tests::context();
        c.outcome = Some(tests::solo_departure());
        let outcome = c.outcome.as_mut().unwrap();
        outcome.card.kind = "give".into();
        outcome.card.item = Some("lamp".into());
        outcome.card.target = Some("moth".into());
        outcome.card.accepted = Some(true);
        c.speakers = vec!["vale".into(), "moth".into()];
        let moth = c.entities.iter_mut().find(|e| e.id == "moth").unwrap();
        moth.facts = vec!["Location now: Black pond. Company now: alone.".into(); 16];
        moth.facts.push("Holding: Lamp, Black cloth.".into());
        moth.facts.truncate(16);
        for perceived in [false, true] {
            c.entities
                .iter_mut()
                .find(|e| e.id == "moth")
                .unwrap()
                .perception = perceived.then(Default::default);
            for part in [Part::Line, Part::Thought] {
                let prompt = messages(&c, entity(&c, "moth"), part).assistant;
                assert!(
                    prompt.contains("I'm carrying the Lamp and the Black cloth."),
                    "{prompt}"
                );
                assert!(
                    prompt.contains("I received the Lamp from Vale."),
                    "{prompt}"
                );
            }
        }
        let outcome = c.outcome.as_mut().unwrap();
        outcome.items[0].holder = "vale".into();
        outcome.items[0].location = "station".into();
        outcome.avatars[0].holding.push("lamp".into());
        outcome.avatars[1].holding.retain(|id| id != "lamp");
        // Even an older optional fact yields to the current outcome.
        c.entities
            .iter_mut()
            .find(|e| e.id == "moth")
            .unwrap()
            .facts = vec!["Holding: Lamp, Black cloth.".into()];
        let c: Context = serde_json::from_value(serde_json::to_value(c).unwrap()).unwrap();
        assert_eq!(
            carrying(&c, entity(&c, "moth")).as_deref(),
            Some("I'm carrying the Black cloth.")
        );
        assert_eq!(
            carrying(&c, entity(&c, "vale")).as_deref(),
            Some("I'm carrying the Lamp.")
        );
        let prompt = messages(&c, entity(&c, "moth"), Part::Line).assistant;
        assert!(!prompt.contains("I'm carrying the Lamp"), "{prompt}");
        assert!(
            prompt.contains("I received the Lamp from Vale."),
            "{prompt}"
        );
    }

    #[test]
    fn hidden_inventory_keeps_its_unnamed_sense_and_legacy_context() {
        let mut c = tests::context();
        c.outcome = Some(tests::solo_departure());
        c.concealed = vec!["lamp".into(), "cloth".into()];
        c.entities
            .iter_mut()
            .find(|e| e.id == "moth")
            .unwrap()
            .facts = vec!["Holding: something shining I can't make out.".into()];
        let phrase = "I'm carrying something shining I can't make out.";
        assert_eq!(carrying(&c, entity(&c, "moth")).as_deref(), Some(phrase));
        c.entities
            .iter_mut()
            .find(|e| e.id == "moth")
            .unwrap()
            .facts
            .clear();
        assert_eq!(carrying(&c, entity(&c, "moth")), None);
        c.concealed.clear();
        assert_eq!(
            carrying(&c, entity(&c, "vale")).as_deref(),
            Some("I'm carrying nothing.")
        );
        // The item table has its own size cap; the avatar's inventory stays.
        c.outcome.as_mut().unwrap().items.clear();
        assert_eq!(
            carrying(&c, entity(&c, "moth")).as_deref(),
            Some("I'm carrying the Lamp and the Black cloth.")
        );
        c.outcome = None;
        c.entities
            .iter_mut()
            .find(|e| e.id == "moth")
            .unwrap()
            .facts = vec!["Holding: Lamp.".into()];
        assert_eq!(
            carrying(&c, entity(&c, "moth")).as_deref(),
            Some("I'm carrying the Lamp.")
        );
    }

    #[test]
    fn a_holder_knows_the_name_of_what_it_carries_but_not_its_card_text() {
        let mut context = tests::context();
        let mut outcome = tests::solo_departure();
        let id = "willows-pipe";
        outcome.card.kind = "talk".into();
        outcome.card.target = Some("moth".into());
        outcome.avatars[0].holding.push(id.into());
        outcome.avatars[1].location = "station".into();
        outcome.avatars[1].travel = None;
        outcome.items.push(ItemOutcome {
            id: id.into(),
            holder: "vale".into(),
            location: "station".into(),
        });
        context.outcome = Some(outcome);
        let text = profiles()[id]["text"].as_str().unwrap();
        let vale = entity(&context, "vale");
        for part in [Part::Line, Part::Thought, Part::Dream] {
            let prompt = messages(&context, vale, part);
            let all = format!("{}{}{}", prompt.system, prompt.assistant, prompt.user);
            assert!(!all.contains(text) && !all.contains("their sound"), "{all}");
        }
        assert!(carrying(&context, vale).unwrap().contains("Swede"));
        let swede = "willows-swede";
        assert!(!known(&context, vale).contains(swede));
        let heard = conversation::with_line(&context, "vale", "The Swede heard it too.").unwrap();
        assert!(known(&heard, entity(&heard, "moth")).contains(swede));
    }
}
