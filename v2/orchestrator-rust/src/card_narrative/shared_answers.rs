use super::{custody, grounding, mentions, name, witnessed, Context, Entity};

fn holds(phrase: &str, item: &str, answering: bool) -> bool {
    let phrase = phrase.strip_prefix("still ").unwrap_or(phrase);
    let Some((verb, rest)) = phrase.split_once(' ') else {
        return false;
    };
    if !matches!(
        verb,
        "got"
            | "hold"
            | "holding"
            | "keep"
            | "keeping"
            | "guarding"
            | "carrying"
            | "carry"
            | "have"
            | "has"
    ) {
        return false;
    }
    let object = rest
        .split_once(' ')
        .filter(|(d, _)| matches!(*d, "the" | "that" | "your" | "my" | "any"))
        .map_or(rest, |(_, n)| n);
    let noun = object
        .strip_suffix(" with you")
        .or_else(|| object.strip_suffix(" in hand"))
        .unwrap_or(object);
    noun == name(item).to_lowercase()
        || (answering && noun == "it")
        || (item == "oil" && matches!(noun, "oil" | "flask"))
}

fn confirms(text: &str, item: &str) -> bool {
    let lower = text.to_lowercase().replace('’', "'");
    let answer = lower
        .split(['.', ';', '!', '—'])
        .next()
        .unwrap_or("")
        .trim();
    if answer.contains('?')
        || ["no", "not", "don't", "maybe", "if", "unless", "but"]
            .iter()
            .any(|s| mentions(answer, s))
    {
        return false;
    }
    let start = answer.split(',').next().unwrap_or("");
    matches!(start, "yes" | "aye" | "i do" | "i am" | "i have")
        || ["i'm ", "i am ", "i ", "i've "].iter().any(|prefix| {
            start
                .strip_prefix(prefix)
                .is_some_and(|act| holds(act, item, true))
        })
}

fn possession(text: &str, item: &str, listener: &str) -> bool {
    let lower = text.to_lowercase().replace('’', "'");
    let who = name(listener).to_lowercase();
    let who = who.strip_prefix("the ").unwrap_or(&who);
    lower
        .split_inclusive(['?', '.', '!', ';', '—', '–'])
        .any(|part| {
            let Some(question) = part.trim().strip_suffix('?') else {
                return false;
            };
            let q = question
                .strip_prefix(&format!("{who}, "))
                .unwrap_or(question);
            let q = q.strip_suffix(&format!(", {who}")).unwrap_or(q);
            let mut phrase = q;
            for prefix in ["so, ", "do you ", "are you ", "have you ", "you ", "still "] {
                phrase = phrase.strip_prefix(prefix).unwrap_or(phrase);
            }
            holds(phrase.strip_prefix("who ").unwrap_or(phrase), item, false)
        })
}

pub(super) fn answered<'a>(context: &'a Context, entity: &Entity, other: &str) -> Option<&'a str> {
    if context.channel || !entity.senses.is_empty() {
        return None;
    }
    let scene = context.outcome.as_ref().filter(|o| o.card.kind == "talk")?;
    let actor = grounding::acting_avatar(context);
    let target = scene.card.target.as_deref()?;
    if !(actor == entity.id && target == other || target == entity.id && actor == other) {
        return None;
    }
    let holder = scene.avatars.iter().find(|a| a.id == target)?;
    let item = holder.held_item.as_deref()?;
    if custody::visible_holder(context, actor, item) != Some(target) {
        return None;
    }
    let shared = |line: &super::conversation::SpokenLine| {
        witnessed(entity, line)
            && line
                .witnesses
                .as_ref()
                .is_some_and(|ids| ids.iter().any(|id| id == other))
    };
    context
        .conversation
        .windows(2)
        .rev()
        .any(|pair| {
            let [ask, reply] = pair else { return false };
            if ask.actor_id != actor
                || reply.actor_id != target
                || !shared(ask)
                || !shared(reply)
                || !possession(&ask.text, item, target)
            {
                return false;
            }
            confirms(&reply.text, item)
        })
        .then_some(item)
}

pub(super) fn asks_again(context: &Context, entity: &Entity, target: &str, sentence: &str) -> bool {
    sentence.contains('?')
        && entity.id == grounding::acting_avatar(context)
        && answered(context, entity, target).is_some_and(|item| possession(sentence, item, target))
}

#[cfg(test)]
mod tests {
    use super::super::{
        conversation::{messages, with_line},
        tests, Check, Part,
    };
    use super::*;
    fn guide() -> Context {
        let mut c = tests::context();
        let mut s = tests::solo_departure();
        s.card.kind = "talk".into();
        s.card.target = Some("keeper".into());
        for a in &mut s.avatars {
            a.location = "station".into();
            a.travel = None;
        }
        for i in &mut s.items {
            i.location = "station".into();
        }
        s.avatars[2].held_item = Some("oil".into());
        c.outcome = Some(s);
        c.speakers = vec!["vale".into(), "keeper".into()];
        let mut keeper = c.entities[3].clone();
        keeper.id = "keeper".into();
        c.entities.push(keeper);
        c.entities[0].perception = Some(Default::default());
        c
    }

    #[test]
    fn ownership_is_not_a_request_or_trade() {
        assert!(possession("Pip, still carrying the lamp?", "lamp", "moth"));
        assert!(confirms("I've got it, Vale.", "lamp"));
        assert!(confirms("I'm holding the bell.", "bell"));
        assert!(!confirms("I'm holding the bell.", "lamp"));
        assert!(!confirms("I've got it if you want it.", "lamp"));
        assert!(!possession("Will you carry the lamp?", "lamp", "moth"));
    }

    #[test]
    fn item_questions_depend_on_the_shared_answer_and_current_holder() {
        let c = guide();
        let q = with_line(
            &c,
            "vale",
            "Still holding the oil, keeper? Pip’s lamp seems to manage without it.",
        )
        .unwrap();
        let mut c = with_line(
            &q,
            "keeper",
            "I’m keeping the oil, Vale; the lamp can manage on its own.",
        )
        .unwrap();
        let repeated = "Still guarding that oil, keeper?";
        assert!(!asks_again(&q, &q.entities[0], "keeper", repeated));
        let uncertain = with_line(&q, "keeper", "I don't know.").unwrap();
        assert!(!asks_again(
            &uncertain,
            &uncertain.entities[0],
            "keeper",
            repeated
        ));
        for _ in 0..7 {
            c = with_line(&c, "moth", "It's quiet.").unwrap();
        }
        let vale = &c.entities[0];
        assert!(messages(&c, vale).system.contains("already answered"));
        let check = Check::new(&c, vale, Part::Line);
        for line in [
            repeated,
            "Keeper, do you still have the flask?",
            "Are you carrying the oil flask?",
            "Who has the oil?",
        ] {
            assert_eq!(check.for_publication(line, true), Err("repeat"), "{line}");
        }
        assert_eq!(
            check
                .verdict(
                    "Still guarding that oil, keeper? The tide sounds close.",
                    true
                )
                .unwrap()
                .0,
            "The tide sounds close."
        );
        let looped = "I'll let Pip walk beside me. I'll let Pip walk beside me, then. I'll let Pip walk beside me, and I'll keep the lamp.";
        assert_eq!(
            check.verdict(looped, true).unwrap().0,
            "I'll let Pip walk beside me."
        );
        let looped = "I will ask Pip about the lamp tomorrow. I can ask Pip about the lamp tomorrow, then I can ask you.";
        assert_eq!(
            check.verdict(looped, true).unwrap().0,
            "I will ask Pip about the lamp tomorrow."
        );
        for fresh in [
            "Why are you guarding that oil?",
            "Do you have the bell?",
            "Can I have the flask?",
            "Is there oil in the lamp?",
            "Have you got oil for sale?",
            "Still holding the oil, Pip?",
        ] {
            assert!(!asks_again(&c, vale, "keeper", fresh), "{fresh}");
        }
        let mut private = c.clone();
        private.conversation[1].witnesses = Some(vec!["keeper".into()]);
        assert!(!asks_again(
            &private,
            &private.entities[0],
            "keeper",
            repeated
        ));
        c.outcome.as_mut().unwrap().avatars[2].held_item = None;
        assert!(!asks_again(&c, &c.entities[0], "keeper", repeated));
    }
}
