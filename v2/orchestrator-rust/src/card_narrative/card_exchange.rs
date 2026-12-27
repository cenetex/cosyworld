use super::{
    bounded, grounding::acting_avatar, kind, mentions, name, profiles, Context, Entity, Section,
};
use serde::{Deserialize, Serialize};

const KINDS: [&str; 8] = [
    "want", "person", "place", "item", "rumour", "lane", "topic", "boundary",
];

#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub(super) struct CardExchangeItem {
    from: String,
    to: String,
    kind: String,
    id: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    owner: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    target_kind: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    at: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    holder: Option<String>,
}

impl CardExchangeItem {
    fn ids(&self) -> impl Iterator<Item = &String> {
        [&self.from, &self.to, &self.id]
            .into_iter()
            .chain([&self.owner, &self.at, &self.holder].into_iter().flatten())
    }
}

pub(super) fn validate(context: &Context) -> bool {
    let cards = &context.card_exchange;
    cards.len() <= 6
        && cards.iter().all(|card| {
            cards.iter().filter(|other| other.from == card.from).count() <= 3
                && KINDS.contains(&card.kind.as_str())
                && card.from != card.to
                && card.ids().all(|id| bounded(id, 160))
                && card.target_kind.as_deref().is_none_or(|k| bounded(k, 40))
        })
}

pub(super) fn known(card: &CardExchangeItem) -> bool {
    (kind(&card.from, "avatar")
        || (kind(&card.from, "location")
            && card.kind == "want"
            && card.owner.as_ref() == Some(&card.from)
            && card.holder.is_none()
            && card.at.is_none()
            && kind(&card.id, "item")))
        && kind(&card.to, "avatar")
        && card.ids().all(|id| profiles().get(id).is_some())
}

fn request<'a>(context: &'a Context, speaker: &str) -> Option<&'a CardExchangeItem> {
    let play = &context.outcome.as_ref()?.card;
    if context.channel || play.accepted == Some(false) || context.elysium_introducer.is_some() {
        return None;
    }
    let owner = match play.kind.as_str() {
        "talk" => play.target.as_deref()?,
        "wait" if context.scenery => &context.location,
        _ => return None,
    };
    let actor = acting_avatar(context);
    if speaker != actor && speaker != owner {
        return None;
    }
    context.card_exchange.iter().find(|card| {
        card.kind == "want"
            && card.from == owner
            && card.to == actor
            && card.owner.as_deref() == Some(owner)
            && known(card)
    })
}

pub(super) fn subject<'a>(context: &'a Context, speaker: &str) -> Option<&'a str> {
    let card = request(context, speaker)?;
    let entity = context.entities.iter().find(|e| e.id == speaker)?;
    (!context.concealed.contains(&card.id)
        && !context.covered.contains(&card.id)
        && !super::senses::hidden(context, entity, &card.id))
    .then_some(&card.id)
}

pub(super) fn revealing(context: &Context, speaker: &str) -> bool {
    request(context, speaker).is_some()
}

pub(super) fn opener(context: &Context, id: &str) -> bool {
    id == acting_avatar(context) && request(context, id).is_some()
}

pub(super) fn question(context: &Context, entity: &Entity) -> String {
    let Some(item) = subject(context, &entity.id) else {
        return "Their request is unnamed. What do you ask?".into();
    };
    if kind(item, "item") {
        return format!(
            "They want {}. Check that you heard the request right.",
            name(item)
        );
    }
    format!("They seek {}. What do you ask about it?", name(item))
}

pub(super) fn direct(context: &Context, entity: &Entity, voice: &str) -> Option<String> {
    let id = &entity.id;
    let card = request(context, id)?;
    let topic = subject(context, id).map(name);
    let lead = match topic {
        None if card.to == *id => "Ask what they need. Leave the missing object unnamed.".into(),
        None => "Ask for help finding something missing. Keep its identity secret.".into(),
        Some(item) if card.from == context.location => format!("Notice the absence of {item}."),
        Some(item) if kind(&card.id, "item") && card.to == *id => format!(
            "Ask if {item} is the object they want. Name it once. No promises."
        ),
        Some(item) if kind(&card.id, "item") && super::conversation::heard(context, entity).is_some() => format!(
            "You want {item}. Answer in five to eight words. Give it a personal touch. You can call it ‘it’."
        ),
        Some(item) if card.to == *id => format!(
            "Ask one short question about {item}. Use its name. You haven't agreed to help."
        ),
        Some(item) if super::conversation::heard(context, entity).is_some() => format!(
            "Your request concerns {item}. Stay in this moment. {}",
            super::conversation::ANSWER_TALK
        ),
        Some(item) => format!("Briefly ask for {item} by name."),
    };
    let other = if card.from == *id {
        &card.to
    } else {
        &card.from
    };
    Some(format!(
        "{voice}\nSpeak directly to {}. Dialogue only. One sentence, at most ten words. No invented events or directions. {lead}",
        name(other)
    ))
}

pub(super) fn focus(context: &Context, entity: &Entity, view: &mut Vec<(Section, String)>) {
    let Some(card) = request(context, &entity.id) else {
        return;
    };
    let topic = subject(context, &entity.id).map(name);
    let label = topic.as_deref().unwrap_or("something still unknown");
    let detail = if card.from == context.location {
        format!("{label} is missing from here.")
    } else if card.from == entity.id {
        format!("My request to {} concerns {label}.", name(&card.to))
    } else {
        format!("{} has just asked me about {label}.", name(&card.from))
    };
    let others = other_items(context, card);
    view.retain(|(section, line)| {
        if !matches!(section, Section::Directions | Section::Now) {
            return true;
        }
        let text = line.to_lowercase().replace('’', "'");
        !others.iter().any(|item| mentions(&text, item))
    });
    if topic.is_some() && kind(&card.id, "item") {
        if let Some(description) = profiles()[&card.id]["text"]
            .as_str()
            .and_then(|text| text.split([',', '.']).next())
            .map(|line| {
                line.rsplit_once("'s ")
                    .or_else(|| line.rsplit_once("’s "))
                    .map_or(line, |(_, noun)| noun)
            })
            .filter(|line| bounded(line, 100) && super::named_spans(line).is_empty())
        {
            view.push((Section::Now, format!("Object description: {description}.")));
        }
    }
    view.push((Section::Now, detail));
}

fn other_items(context: &Context, card: &CardExchangeItem) -> Vec<String> {
    context
        .outcome
        .iter()
        .flat_map(|o| &o.items)
        .filter(|item| item.id != card.id && item.location == context.location)
        .map(|item| name(&item.id).to_lowercase().replace('’', "'"))
        .collect()
}

fn names(text: &str, label: &str) -> bool {
    let word = label.split_whitespace().next_back().unwrap_or(label);
    mentions(text, label) || (word.len() >= 3 && mentions(text, word))
}

pub(super) fn on_topic(context: &Context, entity: &Entity, text: &str) -> bool {
    let Some(card) = request(context, &entity.id) else {
        return true;
    };
    if text.split_whitespace().nth(12).is_some() {
        return false;
    }
    let line = text.to_lowercase().replace('’', "'");
    let item = name(&card.id).to_lowercase().replace('’', "'");
    let named = names(&line, &item);
    let visible = subject(context, &entity.id).is_some();
    if visible && card.from == context.location {
        return super::atmosphere::on_subject(&line, &item);
    }
    if other_items(context, card)
        .iter()
        .any(|other| !names(&item, other) && names(&line, other))
    {
        return false;
    }
    if named {
        return visible;
    }
    !kind(&card.id, "item")
        || !visible
        || (card.from != context.location
            && card.from == entity.id
            && super::conversation::heard(context, entity)
                .is_some_and(|heard| names(&heard.text.to_lowercase().replace('’', "'"), &item)))
}

pub(super) fn recover(
    context: &Context,
    id: &str,
    limit: usize,
) -> Option<super::conversation::Entry> {
    use super::{conversation, elysium, entity, expression, person, Check, Part};
    let card = request(context, id)?;
    let subject = subject(context, id)?;
    let speaker = entity(context, id);
    if !kind(subject, "item")
        || context.waking
        || speaker.poem.is_some()
        || elysium::bound_model(context, id).is_some()
        || expression::of(speaker) != expression::Mode::Speech
    {
        return None;
    }
    let object = person::the(&name(subject));
    let choices = if card.from == context.location {
        if id != context.location {
            return None;
        }
        [
            format!("{} waits for {object}.", name(id)),
            format!("{} is missing.", name(subject)),
        ]
    } else if card.to == id {
        [
            format!("You want {object}?"),
            format!("Is it {object} you're after?"),
        ]
    } else if conversation::heard(context, speaker).is_some() {
        [
            "Will you bring it to me?".into(),
            format!("Keep an eye out for {object}?"),
        ]
    } else {
        [
            format!("Will you bring me {object}?"),
            format!("Have you seen {object}?"),
        ]
    };
    let mut check = Check::new(context, speaker, Part::Line);
    check.limit = check.limit.min(limit);
    let (text, _, _) = choices
        .iter()
        .find_map(|line| check.for_publication(line, true).ok())?;
    Some(conversation::Entry::spoken(id, text, "card-request".into()))
}

pub(super) fn reserved_names(context: &Context, speaker: &str) -> Vec<&'static String> {
    let map = profiles().as_object().expect("profiles");
    context
        .card_exchange
        .iter()
        .filter(|card| card.from == speaker || card.to == speaker)
        .filter(|card| kind(&card.from, "avatar") || subject(context, speaker) == Some(&card.id))
        .flat_map(CardExchangeItem::ids)
        .filter(|id| !context.covered.contains(id) && !context.concealed.contains(id))
        .filter_map(|id| map.get_key_value(id).map(|(key, _)| key))
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn context(cards: serde_json::Value) -> Context {
        serde_json::from_value(json!({
            "revision":4,"turn":4,"location":"station","focus":null,
            "speakers":["vale","moth"],"action":"Vale talks with Moth.",
            "entities":[
                {"id":"vale","facts":[],"memories":[],"previous":null},
                {"id":"moth","facts":[],"memories":[],"previous":null},
                {"id":"station","facts":[],"memories":[],"previous":null}
            ],
            "cardExchange": cards
        }))
        .unwrap()
    }

    #[test]
    fn exchanged_cards_ground_names_without_scripting_either_voice() {
        use super::super::{entity, messages, Part};
        let mut c = context(json!([
            {"from":"vale","to":"moth","kind":"want","id":"station","owner":"vale","targetKind":"location"},
            {"from":"vale","to":"moth","kind":"want","id":"greek-guards-spear","owner":"greek-shieldless-guard","targetKind":"item"},
            {"from":"vale","to":"moth","kind":"rumour","id":"moth","at":"station"},
            {"from":"moth","to":"vale","kind":"lane","id":"station"}
        ]));
        assert!(validate(&c));
        let plain = context(json!([]));
        for id in ["vale", "moth"] {
            assert_eq!(
                messages(&c, entity(&c, id), Part::Line),
                messages(&plain, entity(&plain, id), Part::Line)
            );
            let grounded = reserved_names(&c, id);
            for key in ["station", "greek-guards-spear", "greek-shieldless-guard"] {
                assert!(grounded.iter().any(|id| *id == key));
            }
        }
        assert!(reserved_names(&c, "keeper").is_empty());
        c.card_exchange.retain(known);
        assert_eq!(c.card_exchange.len(), 4);
        c.card_exchange[0].id = "no-such-card".into();
        c.card_exchange.retain(known);
        assert_eq!(c.card_exchange.len(), 3);
        c.card_exchange[0].kind = "spell".into();
        assert!(!validate(&c));
        let crowded = context(json!([
            {"from":"vale","to":"moth","kind":"topic","id":"station"},
            {"from":"vale","to":"moth","kind":"topic","id":"station"},
            {"from":"vale","to":"moth","kind":"topic","id":"station"},
            {"from":"vale","to":"moth","kind":"topic","id":"station"}
        ]));
        assert!(!validate(&crowded));
    }

    fn pipe_request() -> Context {
        serde_json::from_value(json!({
            "revision":26,"turn":26,"location":"willows-thicket","focus":null,"scenery":false,
            "speakers":["vale","willows-vodnik"],"action":"Vale has a conversation with The Vodník.",
            "entities":[
                {"id":"vale","facts":[],"memories":[],"perception":{"changes":[]}},
                {"id":"willows-vodnik","facts":["Holding: The Swede's Map."],"memories":[],"perception":{"changes":[]}},
                {"id":"willows-thicket","facts":[],"memories":[]}
            ],
            "outcome":{"card":{"kind":"talk","target":"willows-vodnik"},
                "avatars":[{"id":"vale","location":"willows-thicket","holding":[]},
                {"id":"willows-vodnik","location":"willows-thicket","holding":["willows-map"],"heldItem":"willows-map"}],
                "items":[{"id":"willows-map","holder":"willows-vodnik","location":"willows-thicket"}]},
            "cardExchange":[
                {"from":"willows-vodnik","to":"vale","kind":"rumour","id":"willows-map"},
                {"from":"willows-vodnik","to":"vale","kind":"want","owner":"willows-vodnik","id":"willows-pipe","targetKind":"item"}
            ]
        })).unwrap()
    }

    #[test]
    fn both_voices_follow_the_revealed_request_instead_of_a_held_item() {
        use super::super::{conversation, entity, messages, Check, Part};
        let mut c = pipe_request();
        for id in ["vale", "willows-vodnik"] {
            let prompt = messages(&c, entity(&c, id), Part::Line);
            assert!(prompt.assistant.contains("The Swede's Pipe"), "{prompt:?}");
            assert!(
                prompt
                    .assistant
                    .contains("Object description: worn briar pipe."),
                "{prompt:?}"
            );
            assert!(!prompt.assistant.contains("Map"), "{prompt:?}");
        }
        let vale = entity(&c, "vale");
        let check = Check::new(&c, vale, Part::Line);
        let question = "What do you need the pipe for?";
        assert!(check.for_publication(question, true).is_ok());
        for line in ["You want The Swede’s Pipe?", "You want The Swede's Pipe?"] {
            assert!(check.for_publication(line, true).is_ok(), "{line}");
        }
        for line in [
            "Does the Map lead to the Pipe?",
            "That map won’t open the willow-choked road, Vodník.",
            "Rivers keep talking, but the news is poor.",
        ] {
            assert_eq!(check.for_publication(line, true), Err("card subject"));
        }
        let next = conversation::with_line(&c, "vale", question).unwrap();
        let reply = Check::new(&next, entity(&next, "willows-vodnik"), Part::Line);
        assert!(reply
            .for_publication("It reminds me of home.", true)
            .is_ok());
        assert_eq!(
            reply.for_publication("The Swede's Map won't speak for itself.", true),
            Err("card subject")
        );
        assert!(!on_topic(
            &next,
            entity(&next, "willows-vodnik"),
            "The Pipe is far away, but I remember the stone on the riverbank where I last saw it."
        ));
        c.concealed.push("willows-pipe".into());
        assert!(recover(&c, "vale", 240).is_none());
        let vale = entity(&c, "vale");
        assert!(!format!("{:?}", messages(&c, vale, Part::Line)).contains("Pipe"));
        assert!(!on_topic(&c, vale, question));
        c.concealed.clear();
        c.card_exchange[1].owner = Some("keeper".into());
        assert_eq!(subject(&c, "vale"), None);
    }

    #[tokio::test]
    async fn a_rejected_opener_still_reaches_the_partner_and_the_stream() {
        use super::super::{complete, tests::*, VoiceSettings};
        use std::sync::{Arc, Mutex};
        let requests = Arc::new(Mutex::new(Vec::new()));
        let provider = plain_provider(requests.clone(), |_, _| {
            "The map won't speak for itself.".into()
        });
        let (address, server) = serve(provider).await;
        let streamed = Mutex::new(Vec::new());
        let emit = |text: &str| {
            streamed
                .lock()
                .unwrap()
                .push(serde_json::from_str::<serde_json::Value>(text).unwrap());
            true
        };
        let result = complete(
            &test_config(address),
            &pipe_request(),
            &Default::default(),
            &VoiceSettings::hosted(),
            Some(&emit),
        )
        .await
        .unwrap();
        server.abort();
        let entries = result["entries"].as_array().unwrap();
        assert_eq!(entries.len(), 2, "{result}");
        assert_eq!(entries, &*streamed.lock().unwrap());
        assert_eq!(entries[0]["id"], "vale");
        assert_eq!(entries[1]["id"], "willows-vodnik");
        assert!(entries.iter().all(|e| e["model"] == "card-request"));
        let opener = entries[0]["text"].as_str().unwrap();
        assert!(opener.contains("Pipe"));
        assert!(requests
            .lock()
            .unwrap()
            .iter()
            .any(|req| turn_of(req, "user").contains(opener)));
    }
}
