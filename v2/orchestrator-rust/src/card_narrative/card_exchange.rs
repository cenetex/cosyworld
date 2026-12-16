use super::{bounded, kind, name, profiles, Context};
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
    kind(&card.from, "avatar")
        && kind(&card.to, "avatar")
        && card.ids().all(|id| profiles().get(id).is_some())
}

pub(super) fn reserved_names(context: &Context, speaker: &str) -> Vec<&'static String> {
    let map = profiles().as_object().expect("profiles");
    context
        .card_exchange
        .iter()
        .filter(|card| card.from == speaker || card.to == speaker)
        .flat_map(CardExchangeItem::ids)
        .filter_map(|id| map.get_key_value(id).map(|(key, _)| key))
        .collect()
}

fn target_phrase(card: &CardExchangeItem) -> String {
    let target = name(&card.id);
    match card.target_kind.as_deref() {
        Some("location") => format!("to reach {target}"),
        Some("avatar") => format!("to see {target}"),
        _ => target,
    }
}

pub(super) fn lines_for(context: &Context, speaker: &str) -> Vec<String> {
    context
        .card_exchange
        .iter()
        .filter_map(|card| {
            let (id, to) = (name(&card.id), name(&card.to));
            if card.to == speaker {
                return Some(format!(
                    "Right now {} just shared a card about {id} with me.",
                    name(&card.from)
                ));
            }
            if card.from != speaker {
                return None;
            }
            Some(match card.kind.as_str() {
                "want" => match card.owner.as_deref() {
                    Some(owner) if owner != speaker => format!(
                        "I am passing word to {to} that {} wants {}.",
                        name(owner),
                        target_phrase(card)
                    ),
                    _ => format!("I am letting {to} know I want {}.", target_phrase(card)),
                },
                "lane" | "place" => format!("I am showing {to} the way to {id}."),
                "rumour" => {
                    let place = card.at.as_deref().map(|at| format!("at {}", name(at)));
                    let held = card.holder.as_deref().map(|h| format!("with {}", name(h)));
                    let seen = place.or(held).unwrap_or_else(|| "nearby".into());
                    format!("I am telling {to} that {id} was seen {seen}.")
                }
                "boundary" => format!("I am reminding {to} why I am guarded about {id}."),
                _ => format!("I am sharing a lead about {id} with {to}."),
            })
        })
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
    fn validates_unblurs_and_words_shared_cards_in_first_person() {
        let mut c = context(json!([
            {"from":"vale","to":"moth","kind":"want","id":"station","owner":"vale","targetKind":"location"},
            {"from":"vale","to":"moth","kind":"rumour","id":"moth","at":"station"},
            {"from":"moth","to":"vale","kind":"lane","id":"station"}
        ]));
        assert!(validate(&c));
        let station = name("station");
        assert_eq!(
            lines_for(&c, "vale"),
            [
                format!(
                    "I am letting {} know I want to reach {station}.",
                    name("moth")
                ),
                format!(
                    "I am telling {} that {} was seen at {station}.",
                    name("moth"),
                    name("moth")
                ),
                format!(
                    "Right now {} just shared a card about {station} with me.",
                    name("moth")
                ),
            ]
        );
        assert_eq!(
            lines_for(&c, "moth")[2],
            format!("I am showing {} the way to {station}.", name("vale"))
        );
        assert!(reserved_names(&c, "vale").iter().any(|id| *id == "station"));
        assert!(reserved_names(&c, "keeper").is_empty());
        c.card_exchange.retain(known);
        assert_eq!(c.card_exchange.len(), 3);
        c.card_exchange[0].id = "no-such-card".into();
        c.card_exchange.retain(known);
        assert_eq!(c.card_exchange.len(), 2);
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
}
