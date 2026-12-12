use super::{distinct, load, schema::Pack, valid_id};
use serde::Deserialize;
use serde_json::Value;
use std::collections::BTreeMap;
use std::fs;
use std::path::Path;

#[derive(Deserialize)]
struct Situation {
    #[serde(default, rename = "stemPrefix")]
    stem_prefix: String,
    #[serde(default)]
    encounters: BTreeMap<String, Encounter>,
    #[serde(default)]
    choices: Vec<BTreeMap<String, Value>>,
    #[serde(default)]
    items: BTreeMap<String, BTreeMap<String, Value>>,
    #[serde(default, rename = "outcomeItems")]
    outcome_items: BTreeMap<String, BTreeMap<String, Value>>,
    #[serde(default)]
    supplies: BTreeMap<String, Supply>,
}

#[derive(Deserialize)]
struct Supply {
    at: String,
    item: String,
}

#[derive(Deserialize)]
struct Encounter {
    stem: Option<String>,
    at: String,
    first: Option<String>,
    second: Option<String>,
    intro: Option<Value>,
}

pub(super) fn add_situation_choices(pack: &mut Pack, directory: &Path) -> Result<(), String> {
    let entries = match fs::read_dir(directory) {
        Ok(entries) => entries,
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => return Ok(()),
        Err(error) => return Err(format!("{}: {error}", directory.display())),
    };
    let mut paths = Vec::new();
    for entry in entries {
        let entry = entry.map_err(|error| format!("{}: {error}", directory.display()))?;
        let path = entry.path();
        if path.extension().is_some_and(|ext| ext == "json") && path.is_file() {
            paths.push(path);
        }
    }
    paths.sort();
    let mut added_choices = Vec::new();
    let mut added_items = Vec::new();
    for path in paths {
        let Situation {
            stem_prefix,
            encounters,
            choices,
            items,
            outcome_items,
            supplies,
        } = load(&path)?;
        for choice in &choices {
            added_choices.extend(choice.get("id").and_then(Value::as_str).map(String::from));
        }
        pack.choices.extend(choices);
        for (id, item) in items {
            added_items.push(id.clone());
            pack.items.insert(id, item);
        }
        for mut item in outcome_items.into_values() {
            if let Some(id) = item
                .remove("id")
                .and_then(|id| id.as_str().map(String::from))
            {
                added_items.push(id.clone());
                pack.items.insert(id, item);
            }
        }
        for (id, Supply { at, item }) in supplies {
            if !pack.items.contains_key(&item) || !pack.places.contains_key(&at) {
                return Err(format!(
                    "{}: supply {id} needs a local item and place",
                    pack.id
                ));
            }
            added_choices.push(id.clone());
            pack.choices.push(BTreeMap::from([
                ("id".into(), Value::String(id)),
                ("at".into(), Value::String(at.clone())),
                ("subject".into(), Value::String(at)),
            ]));
        }
        for (work, encounter) in encounters {
            let stem = format!(
                "{stem_prefix}{}",
                encounter.stem.as_deref().unwrap_or(&work)
            );
            let mut beats = vec![
                ("hear", "first"),
                ("first-answer", "first"),
                ("second-answer", "second"),
            ];
            if let Some(intro) = &encounter.intro {
                beats.extend([("offer", "first"), ("introduction", "first")]);
                if intro.get("credit").is_some() {
                    beats.push(("thank", "first"));
                }
            }
            for (suffix, subject) in beats {
                let id = format!("{stem}-{suffix}");
                added_choices.push(id.clone());
                pack.choices.push(BTreeMap::from([
                    ("id".into(), Value::String(id)),
                    ("at".into(), Value::String(encounter.at.clone())),
                    (
                        "subject".into(),
                        Value::String(match (subject, &encounter.first, &encounter.second) {
                            ("first", Some(first), _) => first.clone(),
                            ("second", _, Some(second)) => second.clone(),
                            _ => format!("{stem}-{subject}"),
                        }),
                    ),
                ]));
            }
        }
    }
    // Like the JS compiler, release what the situations add.
    if let Some(release) = &mut pack.release {
        for (ids, added) in [
            (&mut release.choices, added_choices),
            (&mut release.items, added_items),
        ] {
            for id in added {
                if !ids.contains(&id) {
                    ids.push(id);
                }
            }
        }
    }
    Ok(())
}

pub(super) fn check(pack: &Pack, mounted_avatars: &[String]) -> Result<(), String> {
    let problem = |message: &str| format!("{}: {message}", pack.id);
    let mut choices = BTreeMap::new();
    for choice in &pack.choices {
        let id = choice
            .get("id")
            .and_then(Value::as_str)
            .filter(|id| valid_id(id))
            .ok_or_else(|| problem("choice needs a valid id"))?;
        if choices.insert(id, choice).is_some() {
            return Err(problem(&format!("duplicate choice {id}")));
        }
    }
    let Some(release) = &pack.release else {
        return Ok(());
    };
    for (name, ids, known) in [
        (
            "places",
            &release.places,
            release.places.iter().all(|id| pack.places.contains_key(id)),
        ),
        (
            "avatars",
            &release.avatars,
            release
                .avatars
                .iter()
                .all(|id| pack.avatars.contains_key(id)),
        ),
        (
            "items",
            &release.items,
            release.items.iter().all(|id| pack.items.contains_key(id)),
        ),
        (
            "choices",
            &release.choices,
            release
                .choices
                .iter()
                .all(|id| choices.contains_key(id.as_str())),
        ),
    ] {
        if !distinct(ids) || !known {
            return Err(problem(&format!(
                "release {name} has duplicate or unknown ids"
            )));
        }
    }
    let recital_actor = pack
        .recital
        .as_ref()
        .and_then(|recital| recital.get("actor"))
        .and_then(Value::as_str);
    let includes = |ids: &[String], value: Option<&Value>| {
        value
            .and_then(Value::as_str)
            .is_some_and(|value| ids.iter().any(|id| id == value))
    };
    for id in &release.avatars {
        if !includes(&release.places, pack.avatars[id].get("place"))
            && recital_actor != Some(id.as_str())
        {
            return Err(problem(&format!(
                "released avatar {id} is outside its places"
            )));
        }
    }
    for id in &release.items {
        let holder = pack.items[id].get("holder");
        if !includes(&release.places, holder) && !includes(&release.avatars, holder) {
            return Err(problem(&format!(
                "released item {id} has an unavailable holder"
            )));
        }
    }
    for id in &release.choices {
        let choice = choices[id.as_str()];
        if !includes(&release.places, choice.get("at"))
            || (![&release.places, &release.avatars, &release.items]
                .into_iter()
                .any(|ids| includes(ids, choice.get("subject")))
                && !includes(mounted_avatars, choice.get("subject")))
        {
            return Err(problem(&format!("released choice {id} is unavailable")));
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn fixture() -> Value {
        json!({
            "schemaVersion": 1,
            "id": "forest",
            "packId": "cosyworld.forest",
            "revision": 1,
            "name": "Forest",
            "description": "A forest",
            "entry": "glade",
            "places": {"glade": {"name": "Glade", "exits": [], "backdrop": "glade.png"}},
            "avatars": {"hare": {"place": "glade"}},
            "items": {"ring": {"holder": "hare"}},
            "choices": [{"id": "ask", "at": "glade", "subject": "hare"}],
            "release": {"places": ["glade"], "avatars": ["hare"], "items": ["ring"], "choices": ["ask"]}
        })
    }

    fn validate(value: Value) -> Result<(), String> {
        check(&serde_json::from_value(value).unwrap(), &[])
    }

    #[test]
    fn checks_released_references_and_destinations() {
        assert!(validate(fixture()).is_ok());
        for (pointer, value, error) in [
            ("/release/items", json!(["ring", "ring"]), "release items"),
            ("/release/choices", json!(["absent"]), "release choices"),
            ("/avatars/hare/place", json!("pond"), "released avatar hare"),
            ("/items/ring/holder", json!("fox"), "released item ring"),
            ("/choices/0/subject", json!("fox"), "released choice ask"),
        ] {
            let mut input = fixture();
            *input.pointer_mut(pointer).unwrap() = value;
            assert!(validate(input).unwrap_err().contains(error));
        }
    }

    #[test]
    fn accepts_released_recital_actor_without_a_local_place() {
        let mut input = fixture();
        input["avatars"]["hare"]["place"] = json!("hall");
        input["recital"] = json!({"actor": "hare"});
        assert!(validate(input).is_ok());
    }

    #[test]
    fn checks_released_choices_defined_in_situations() {
        let v2 = Path::new(env!("CARGO_MANIFEST_DIR")).join("..");
        for stem in ["aeschylus-persians", "aeschylus-suppliant-women"] {
            let (mut pack, _) = crate::pack_sources(&v2, "greek-drama").unwrap();
            let subject = format!("greek-story-{stem}-first");
            let id = format!("{subject}-answer");
            let choice = pack
                .choices
                .iter_mut()
                .find(|choice| choice["id"] == id)
                .unwrap();
            assert_eq!(choice["subject"], subject);
            choice.insert("at".into(), json!("unknown-place"));
            assert!(check(&pack, &["solar-flit".to_string()])
                .unwrap_err()
                .contains(&id));
        }
    }
}
