use super::{bounded, kind, profiles, Context};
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
}
