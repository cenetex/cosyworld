use super::{kind, observations, profiles};
use serde::{Deserialize, Serialize};
use std::collections::BTreeSet;

#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub(super) struct CardOutcome {
    pub(super) kind: String,
    pub(super) target: Option<String>,
    pub(super) item: Option<String>,
    pub(super) receive: Option<String>,
    pub(super) destination: Option<String>,
    pub(super) accepted: Option<bool>,
    /// The player's want met by this play: an item, a place or a person.
    #[serde(default, rename = "wantMet", skip_serializing_if = "Option::is_none")]
    pub(super) want_met: Option<WantMet>,
}
#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub(super) struct WantMet {
    pub(super) kind: String,
    pub(super) target: String,
}
#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub(super) struct Travel {
    pub(super) from: String,
    pub(super) to: String,
    pub(super) companions: Vec<String>,
}
#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub(super) struct AvatarOutcome {
    pub(super) id: String,
    pub(super) location: String,
    pub(super) holding: Vec<String>,
    #[serde(default, rename = "heldItem", skip_serializing_if = "Option::is_none")]
    pub(super) held_item: Option<String>,
    pub(super) travel: Option<Travel>,
}
#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub(super) struct ItemOutcome {
    pub(super) id: String,
    pub(super) holder: String,
    pub(super) location: String,
}
#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub(super) struct RefusedAsk {
    pub(super) requester: String,
    pub(super) holder: String,
    pub(super) item: String,
}
#[derive(Clone, Copy, Debug, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub(super) struct LampFuel {
    pub(super) charges: u8,
    pub(super) capacity: u8,
}
#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub(super) struct TurnOutcome {
    #[serde(default, rename = "lampFuel", skip_serializing_if = "Option::is_none")]
    pub(super) lamp_fuel: Option<LampFuel>,
    pub(super) card: CardOutcome,
    #[serde(
        default,
        rename = "refusedAsk",
        skip_serializing_if = "Option::is_none"
    )]
    pub(super) refused_ask: Option<RefusedAsk>,
    #[serde(default, rename = "talkFrom", skip_serializing_if = "Option::is_none")]
    pub(super) talk_from: Option<String>,
    pub(super) avatars: Vec<AvatarOutcome>,
    pub(super) items: Vec<ItemOutcome>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub(super) observations: Vec<observations::Observation>,
}

fn play_word(kind: &str) -> bool {
    (1..=24).contains(&kind.len()) && kind.bytes().all(|b| b.is_ascii_lowercase() || b == b'_')
}

#[cfg(test)]
pub(super) fn valid_outcome(outcome: &TurnOutcome) -> bool {
    outcome_fault(outcome).is_none()
}

pub(super) fn outcome_fault(outcome: &TurnOutcome) -> Option<&'static str> {
    let card = &outcome.card;
    let avatars: BTreeSet<_> = outcome.avatars.iter().map(|a| a.id.as_str()).collect();
    let items: BTreeSet<_> = outcome.items.iter().map(|i| i.id.as_str()).collect();
    super::scene_check::first_fault(&[
        ("outcome_card", &|| {
            play_word(&card.kind)
                && card
                    .target
                    .as_ref()
                    .is_none_or(|id| profiles().get(id).is_some())
                && card.item.as_ref().is_none_or(|id| kind(id, "item"))
                && card.receive.as_ref().is_none_or(|id| kind(id, "item"))
                && card
                    .destination
                    .as_ref()
                    .is_none_or(|id| kind(id, "location"))
                && if card.kind == "accompany" {
                    card.accepted.is_some()
                        && card.destination.is_some()
                        && card
                            .target
                            .as_ref()
                            .is_some_and(|id| kind(id, "avatar") && id != "vale")
                } else if card.kind == "ask" {
                    card.destination.is_none()
                        && card
                            .target
                            .as_ref()
                            .is_some_and(|id| kind(id, "avatar") && id != "vale")
                        && card.item.is_some()
                } else if matches!(card.kind.as_str(), "give" | "trade" | "eat") {
                    // Every offer carries its recorded answer. A refusal moves
                    // nothing, and the cast says why.
                    card.destination.is_none()
                } else {
                    card.accepted.is_none() && card.destination.is_none()
                }
                && card
                    .want_met
                    .as_ref()
                    .is_none_or(|want| match want.kind.as_str() {
                        "item" => kind(&want.target, "item"),
                        "place" => kind(&want.target, "location"),
                        "person" => kind(&want.target, "avatar"),
                        _ => false,
                    })
        }),
        // Any player avatar can act: a non-Vale local world opens at that
        // avatar's home with Vale nowhere in the scene (#1763).
        ("outcome_cast", &|| {
            (1..=8).contains(&outcome.avatars.len())
                && outcome.talk_from.as_ref().is_none_or(|speaker| {
                    outcome.avatars.first().is_some_and(|listener| {
                        &listener.id != speaker && avatars.contains(speaker.as_str())
                    })
                })
                && avatars.len() == outcome.avatars.len()
                && avatars.iter().all(|id| kind(id, "avatar"))
        }),
        ("outcome_refused_ask", &|| {
            outcome.refused_ask.as_ref().is_none_or(|ask| {
                card.kind == "wait"
                    && ask.holder != ask.requester
                    && outcome.avatars.first().is_some_and(|actor| {
                        actor.id == ask.requester
                            && outcome
                                .avatars
                                .iter()
                                .any(|a| a.id == ask.holder && a.location == actor.location)
                            && outcome.items.iter().any(|i| {
                                i.id == ask.item
                                    && i.holder == ask.holder
                                    && i.location == actor.location
                            })
                    })
            })
        }),
        ("lamp_fuel", &|| {
            outcome.lamp_fuel.is_none_or(|fuel| {
                fuel.capacity == 3
                    && fuel.charges <= fuel.capacity
                    && items.contains("lamp")
                    && outcome
                        .observations
                        .iter()
                        .any(|o| o.id == "lamp-flame" && (!o.value || fuel.charges > 0))
            })
        }),
        ("outcome_items", &|| {
            outcome.items.len() <= 24
                && items.len() == outcome.items.len()
                && items.iter().all(|id| kind(id, "item"))
                && outcome.items.iter().all(|item| {
                    profiles().get(&item.holder).is_some()
                        && item.holder != item.id
                        && kind(&item.location, "location")
                })
        }),
        ("outcome_avatars", &|| {
            outcome.avatars.iter().all(|avatar| {
                kind(&avatar.location, "location")
                    && avatar.holding.len() <= 4
                    && avatar.holding.iter().collect::<BTreeSet<_>>().len() == avatar.holding.len()
                    && avatar.holding.iter().all(|id| kind(id, "item"))
                    && avatar.held_item.as_ref().is_none_or(|id| {
                        avatar.holding.contains(id)
                            && outcome.items.iter().any(|item| {
                                &item.id == id
                                    && item.holder == avatar.id
                                    && item.location == avatar.location
                            })
                    })
                    && avatar.travel.as_ref().is_none_or(|travel| {
                        kind(&travel.from, "location")
                            && travel.to == avatar.location
                            && travel.from != travel.to
                            && travel.companions.len() <= 2
                            && travel.companions.iter().collect::<BTreeSet<_>>().len()
                                == travel.companions.len()
                            && travel.companions.iter().all(|id| {
                                id != &avatar.id
                                    && outcome.avatars.iter().any(|other| {
                                        &other.id == id
                                            && other.travel.as_ref().is_some_and(|trip| {
                                                trip.from == travel.from
                                                    && trip.to == travel.to
                                                    && trip.companions.contains(&avatar.id)
                                            })
                                    })
                            })
                    })
            })
        }),
    ])
}
