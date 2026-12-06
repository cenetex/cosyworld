use super::Entity;
use cosyworld_orchestrator::card_assets;
use serde_json::{json, Value};
use std::sync::OnceLock;

pub(super) fn base_profiles() -> &'static Value {
    static PROFILES: OnceLock<Value> = OnceLock::new();
    PROFILES.get_or_init(|| {
        let mut profiles: Value =
            serde_json::from_str(card_assets::text("card-game/entity-profiles.json"))
                .expect("embedded entity profiles");
        // World packs mounted on the table add their places and residents. The
        // browser reads the same compiled file, so ids and personas agree.
        let packs: Value = serde_json::from_str(card_assets::text("card-game/packs.json"))
            .expect("embedded card world packs");
        let map = profiles.as_object_mut().expect("profiles");
        let boardy: Value = serde_json::from_str(card_assets::text("card-game/boardyai.json"))
            .expect("BoardyAI guest");
        for pack in packs["packs"]
            .as_array()
            .expect("pack list")
            .iter()
            .chain(std::iter::once(&boardy))
        {
            for (collection, kind) in [
                ("places", "location"),
                ("avatars", "avatar"),
                ("items", "item"),
            ] {
                let Some(entities) = pack[collection].as_object() else {
                    continue;
                };
                for (id, entity) in entities {
                    let mut profile =
                        json!({"kind": kind, "name": entity["name"], "pack": pack["id"]});
                    // An avatar is only its seed sentence; card text is for the table.
                    if kind != "avatar" {
                        profile["persona"] = entity
                            .get("persona")
                            .or_else(|| entity.get("seed"))
                            .unwrap_or(&entity["text"])
                            .clone();
                    }
                    if kind == "item" {
                        profile["text"] = entity["text"].clone();
                    }
                    for field in PROFILE_FIELDS {
                        if let Some(value) = entity.get(field) {
                            profile[field] = value.clone();
                        }
                    }
                    assert!(
                        map.insert(id.clone(), profile).is_none(),
                        "duplicate card profile {id}"
                    );
                }
            }
        }
        let cast: Value = serde_json::from_str(card_assets::text("card-game/shared-cast.json"))
            .expect("shared cast");
        for human in cast["avatars"].as_array().expect("human avatars") {
            if human["id"] == "vale" {
                continue;
            }
            for (entry, kind) in [
                (human, "avatar"),
                (&human["home"], "location"),
                (&human["item"], "item"),
            ] {
                if let Some(id) = entry["id"].as_str() {
                    let mut profile =
                        json!({"kind":kind,"name":entry["name"],"pack":"shared-homes"});
                    if kind == "avatar" {
                        profile["seed"] = entry["seed"].clone();
                    } else {
                        profile["persona"] =
                            json!(entry.get("text").or_else(|| entry.get("effect")));
                    }
                    map.insert(id.into(), profile);
                }
            }
        }
        for fate in cast["fates"].as_array().expect("Fate avatars") {
            let id = fate["id"].as_str().expect("Fate id");
            let profile = json!({"kind":"avatar","name":fate["name"],"pack":"shared-homes","seed":fate["seed"]});
            assert!(map.insert(id.into(), profile).is_none(), "duplicate card profile {id}");
        }
        // Sense lines and pronouns for the speaker's own view (P3); rules never read them.
        let senses: Value = serde_json::from_str(card_assets::text("card-game/senses.json"))
            .expect("embedded senses");
        for (key, field) in [("places", "sense"), ("pronouns", "pronouns")] {
            for (id, value) in senses[key].as_object().expect("sense entries") {
                let profile = map
                    .get_mut(id)
                    .unwrap_or_else(|| panic!("senses.json names unknown {id}"));
                profile[field] = value.clone();
            }
        }
        profiles
    })
}
/// Pack fields the voices read; `sense` and `pronouns` are perception's.
const PROFILE_FIELDS: [&str; 6] = [
    "seed",
    "voice",
    "idiolect",
    "expression",
    "sense",
    "pronouns",
];

pub(crate) fn profiles() -> &'static Value {
    base_profiles()
}

pub(crate) fn known_card(id: &str) -> bool {
    profiles().get(id).is_some()
}

pub(super) fn kind(id: &str, expected: &str) -> bool {
    profiles()[id]["kind"].as_str() == Some(expected)
}

pub(super) fn name(id: &str) -> String {
    profiles()[id]["name"].as_str().unwrap_or(id).to_string()
}

pub(super) fn names(ids: &[String]) -> String {
    ids.iter()
        .map(|id| name(id))
        .collect::<Vec<_>>()
        .join(" and ")
}

/// An avatar's one seed sentence ("Vale, the Lamplighter."); the rest is events (#1673).
pub(super) fn seed_sentence(id: &str) -> String {
    profiles()[id]["seed"]
        .as_str()
        .map(str::to_owned)
        .unwrap_or_else(|| format!("{}.", name(id)))
}

fn seed_of(entity: &Entity) -> String {
    entity
        .seed
        .clone()
        .unwrap_or_else(|| seed_sentence(&entity.id))
}

/// An avatar's first line: "I am" and its seed sentence.
#[cfg(test)]
pub(super) fn i_am(id: &str) -> String {
    i_am_seed(seed_sentence(id))
}

pub(super) fn own_i_am(entity: &Entity) -> String {
    i_am_seed(seed_of(entity))
}

fn i_am_seed(seed: String) -> String {
    // "The Swede, ..." reads as "I am the Swede, ...".
    match ["The ", "A ", "An "].iter().find(|a| seed.starts_with(**a)) {
        Some(article) => format!("I am {}{}", article.to_lowercase(), &seed[article.len()..]),
        None => format!("I am {seed}"),
    }
}
