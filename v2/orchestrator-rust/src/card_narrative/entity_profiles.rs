use super::Entity;
use cosyworld_orchestrator::card_assets;
use serde_json::{json, Value};
use std::sync::OnceLock;

static PROFILES: OnceLock<Value> = OnceLock::new();

fn read_json(key: &str) -> Result<Value, String> {
    let bytes = card_assets::read(key).ok_or_else(|| format!("missing card asset {key}"))?;
    serde_json::from_slice(&bytes).map_err(|err| format!("invalid JSON in {key}: {err}"))
}

fn build_profiles(
    mut profiles: Value,
    packs: Value,
    boardy: Value,
    cast: Value,
    senses: Value,
) -> Result<Value, String> {
    let map = profiles
        .as_object_mut()
        .ok_or_else(|| "entity-profiles.json must be a JSON object".to_string())?;
    let pack_list = packs["packs"]
        .as_array()
        .ok_or_else(|| "packs.json missing packs array".to_string())?;
    for pack in pack_list.iter().chain(std::iter::once(&boardy)) {
        for (collection, kind) in [
            ("places", "location"),
            ("avatars", "avatar"),
            ("items", "item"),
        ] {
            let Some(entities) = pack[collection].as_object() else {
                continue;
            };
            for (id, entity) in entities {
                let mut profile = json!({"kind": kind, "name": entity["name"], "pack": pack["id"]});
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
                if let Some(likes) = entity["tastes"]["likes"].as_str() {
                    profile["likes"] = likes.into();
                }
                for field in PROFILE_FIELDS {
                    if let Some(value) = entity.get(field) {
                        profile[field] = value.clone();
                    }
                }
                if map.insert(id.clone(), profile).is_some() {
                    return Err(format!("duplicate card profile {id}"));
                }
            }
        }
    }
    let humans = cast["avatars"]
        .as_array()
        .ok_or_else(|| "shared-cast.json missing avatars array".to_string())?;
    for human in humans {
        if human["id"] == "vale" {
            continue;
        }
        for (entry, kind) in [
            (human, "avatar"),
            (&human["home"], "location"),
            (&human["item"], "item"),
        ] {
            if let Some(id) = entry["id"].as_str() {
                let mut profile = json!({"kind":kind,"name":entry["name"],"pack":"shared-homes"});
                if kind == "avatar" {
                    profile["seed"] = entry["seed"].clone();
                } else {
                    profile["persona"] = json!(entry.get("text").or_else(|| entry.get("effect")));
                }
                map.insert(id.into(), profile);
            }
        }
    }
    let fates = cast["fates"]
        .as_array()
        .ok_or_else(|| "shared-cast.json missing fates array".to_string())?;
    for fate in fates {
        let id = fate["id"]
            .as_str()
            .ok_or_else(|| "shared-cast.json Fate entry missing id".to_string())?;
        let mut profile =
            json!({"kind":"avatar","name":fate["name"],"pack":"shared-homes","seed":fate["seed"]});
        if let Some(expression) = fate.get("expression") {
            profile["expression"] = expression.clone();
        }
        if map.insert(id.into(), profile).is_some() {
            return Err(format!("duplicate card profile {id}"));
        }
    }
    // Sense lines and pronouns for the speaker's own view (P3); rules never read them.
    for (key, field) in [("places", "sense"), ("pronouns", "pronouns")] {
        let entries = senses[key]
            .as_object()
            .ok_or_else(|| format!("senses.json missing {key} object"))?;
        for (id, value) in entries {
            let profile = map
                .get_mut(id)
                .ok_or_else(|| format!("senses.json names unknown {id}"))?;
            profile[field] = value.clone();
        }
    }
    Ok(profiles)
}

fn build_base_profiles() -> Result<Value, String> {
    // World packs mounted on the table add their places and residents. The
    // browser reads the same compiled file, so ids and personas agree.
    build_profiles(
        read_json("card-game/entity-profiles.json")?,
        read_json("card-game/packs.json")?,
        read_json("card-game/boardyai.json")?,
        read_json("card-game/shared-cast.json")?,
        read_json("card-game/senses.json")?,
    )
}

pub(crate) fn check_profiles() -> Result<(), String> {
    if PROFILES.get().is_some() {
        return Ok(());
    }
    let built = build_base_profiles()?;
    let _ = PROFILES.set(built);
    Ok(())
}

pub(super) fn base_profiles() -> &'static Value {
    PROFILES.get_or_init(|| build_base_profiles().unwrap_or_else(|err| panic!("{err}")))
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

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn build_profiles_reports_unknown_senses_entry_without_panicking() {
        let error = build_profiles(
            json!({"vale": {"kind": "avatar", "name": "Vale"}}),
            json!({"packs": []}),
            json!({"id": "boardy"}),
            json!({"avatars": [], "fates": []}),
            json!({"places": {}, "pronouns": {"ghost-avatar": "she/her"}}),
        )
        .expect_err("unknown senses entry must fail validation");
        assert_eq!(error, "senses.json names unknown ghost-avatar");
    }

    #[test]
    fn check_profiles_accepts_current_assets() {
        check_profiles().expect("current card assets build valid entity profiles");
    }
}
