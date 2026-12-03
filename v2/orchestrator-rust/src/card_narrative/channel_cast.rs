use super::{forest_data, pack, packs, shared_cast, Resident, DEFAULT_PACK};
use cosyworld_orchestrator::card_assets;
use serde_json::Value;
use std::sync::OnceLock;

pub(super) const TALKED: usize = 8;
const FLOOR: usize = 3;
pub(super) const LISTENER: &str = "listener";

pub(super) fn face_avatar(portrait: &str) -> Option<String> {
    static FACES: OnceLock<Value> = OnceLock::new();
    let faces = FACES.get_or_init(|| {
        serde_json::from_str(card_assets::text("card-game/assets/discord-faces.json"))
            .expect("embedded discord face boxes")
    });
    faces.get(portrait)?;
    let (dir, file) = portrait.rsplit_once('/')?;
    let pack_dir = dir.rsplit('/').next()?;
    let stem = file.rsplit_once('.').map_or(file, |(stem, _)| stem);
    Some(format!("/card-game/assets/faces/{pack_dir}-{stem}.webp"))
}

pub(super) const CORE: [(&str, &str); 5] = [
    ("vale", "Vale"),
    ("moth", "Pip"),
    ("keeper", "Keeper"),
    ("wittgenstein", "Wittgenstein"),
    ("baudrillard", "Baudrillard"),
];

fn core() -> Vec<Resident> {
    let forest = forest_data();
    CORE.iter()
        .filter_map(|(id, name)| {
            let portrait = forest["people"][*id]["portrait"]
                .as_str()
                .map_or_else(|| format!("assets/{id}.png"), str::to_string);
            Some(Resident {
                id: (*id).to_string(),
                name: (*name).to_string(),
                place: forest["people"][*id]["home"].as_str()?.to_string(),
                avatar: face_avatar(&portrait),
                portrait: format!("/card-game/{portrait}"),
                look: None,
            })
        })
        .collect()
}

fn member(id: &str, avatar: &Value) -> Option<Resident> {
    let portrait = avatar["portrait"]
        .as_str()
        .or_else(|| avatar["variants"]["awake"]["portrait"].as_str())
        .map_or_else(|| format!("assets/{id}.png"), str::to_string);
    Some(Resident {
        id: id.to_string(),
        name: avatar["name"].as_str().unwrap_or(id).to_string(),
        place: avatar["place"].as_str()?.to_string(),
        avatar: face_avatar(&portrait),
        portrait: format!("/card-game/{portrait}"),
        look: None,
    })
}

pub(super) fn cast(pack_id: &str) -> Option<Vec<Resident>> {
    let mut residents: Vec<Resident> = pack(pack_id)?["avatars"]
        .as_object()?
        .iter()
        .filter_map(|(id, avatar)| member(id, avatar))
        .collect();
    if pack_id == DEFAULT_PACK {
        residents.extend(core());
    }
    (!residents.is_empty()).then_some(residents)
}

pub(super) async fn chosen_names(app: Option<&crate::AppState>, residents: &mut [Resident]) {
    let Some(state) = app else { return };
    for resident in residents.iter_mut() {
        if let Some(name) =
            crate::card_shared::elysium_name(state, &resident.id, &resident.place, false).await
        {
            resident.name = name;
        }
        if let Some(face) = crate::card_shared::elysium_face_path(state, &resident.id).await {
            resident.avatar = Some(face);
        }
        resident.look = crate::card_shared::elysium_look(state, &resident.id).await;
    }
}

pub(super) fn called(who: &str, cast: &[Resident]) -> String {
    cast.iter()
        .find(|r| r.id == who || super::super::name(&r.id) == who)
        .filter(|r| r.name != super::super::name(&r.id))
        .map_or_else(|| who.to_string(), |r| r.name.clone())
}

pub(super) fn heard_as(id: &str, me: &Resident, cast: &[Resident]) -> String {
    match cast.iter().any(|r| r.id == id) {
        true if id != me.id => called(id, cast),
        true => id.to_string(),
        false => super::label(id),
    }
}

pub(super) fn chosen_fact(resident: &Resident) -> Vec<String> {
    let name = (resident.name != super::super::name(&resident.id))
        .then(|| format!("Privately chosen name: {}.", resident.name));
    let look = resident
        .look
        .as_ref()
        .map(|look| format!("How you look now: {look}"));
    name.into_iter().chain(look).collect()
}

fn avatar_card(id: &str) -> Option<&'static Value> {
    let all = packs()["packs"].as_array()?;
    all.iter().find_map(|p| p["avatars"].get(id))
}

fn traveler(id: &str) -> Option<&'static Value> {
    let all = shared_cast()["avatars"].as_array()?;
    all.iter().find(|human| human["id"] == id)
}

pub(super) fn resident(id: &str) -> Option<Resident> {
    if id == LISTENER {
        return member(id, &forest_data()["people"][id]);
    }
    if let Some(found) = avatar_card(id).and_then(|avatar| member(id, avatar)) {
        return Some(found);
    }
    if let Some(found) = core().into_iter().find(|r| r.id == id) {
        return Some(found);
    }
    let human = traveler(id)?;
    let portrait = format!("assets/shared/characters/{id}.png");
    Some(Resident {
        id: id.to_string(),
        name: human["name"].as_str()?.to_string(),
        place: human["home"]["id"].as_str()?.to_string(),
        avatar: face_avatar(&portrait),
        portrait: format!("/card-game/{portrait}"),
        look: None,
    })
}

pub(crate) async fn published(app: &crate::AppState, mut lines: Vec<Value>) -> Vec<Value> {
    for line in &mut lines {
        line["placeName"] = line["place"].as_str().map(super::super::name).into();
        let Some(mut who) = line["id"].as_str().and_then(resident) else {
            continue;
        };
        chosen_names(Some(app), std::slice::from_mut(&mut who)).await;
        line["name"] = who.name.into();
        line["portrait"] = who.portrait.into();
        line["avatar"] = who.avatar.into();
    }
    lines
}

pub(super) fn recent(fixed: Vec<Resident>, talked: &[String]) -> Vec<Resident> {
    let mut residents: Vec<Resident> = talked
        .iter()
        .filter_map(|id| resident(id))
        .take(TALKED)
        .collect();
    if residents.len() < FLOOR {
        for found in fixed {
            if residents.len() < TALKED && !residents.iter().any(|r| r.id == found.id) {
                residents.push(found);
            }
        }
    }
    residents
}

pub(super) async fn guild_talked(guild: Option<String>) -> Option<Vec<String>> {
    let guild = guild?;
    let read = move || crate::card_shared::guild_talked(&guild);
    match tokio::task::spawn_blocking(read).await {
        Ok(talked) => talked,
        Err(stopped) => {
            let panicked = stopped.is_panic();
            tracing::warn!(
                feature = "discord",
                panicked,
                "discord guild roster stopped"
            );
            None
        }
    }
}

pub(super) fn knows_listener(talked: &[String]) -> bool {
    talked.iter().any(|id| id == LISTENER)
}

pub(super) async fn room_cast(
    pack_id: &str,
    guild: Option<String>,
) -> Option<(Vec<Resident>, bool)> {
    let fixed = cast(pack_id)?;
    Some(match guild_talked(guild).await {
        Some(talked) => (recent(fixed, &talked), knows_listener(&talked)),
        None => (fixed, false),
    })
}

pub(super) fn joined(
    mut cast: Vec<Resident>,
    ids: impl IntoIterator<Item = String>,
    listener_known: bool,
) -> Vec<Resident> {
    for id in ids {
        if (listener_known || id != LISTENER) && !cast.iter().any(|r| r.id == id) {
            cast.extend(resident(&id));
        }
    }
    cast
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn wittgenstein_resolves_in_the_default_cast_and_guild_encounters() {
        let fixed = cast(DEFAULT_PACK).unwrap();
        let philosopher = resident("wittgenstein").unwrap();
        assert!(fixed.contains(&philosopher));
        assert_eq!(philosopher.name, "Wittgenstein");
        assert_eq!(philosopher.place, "greek-academy-workshop");
        assert_eq!(
            philosopher.portrait,
            "/card-game/assets/wittgenstein/wittgenstein.webp"
        );
        assert_eq!(
            philosopher.avatar.as_deref(),
            Some("/card-game/assets/faces/wittgenstein-wittgenstein.webp")
        );
        let path = philosopher.portrait.strip_prefix("/card-game/").unwrap();
        assert_eq!(card_assets::get(path).unwrap().0, "image/webp");

        let spoken = ["vale".into(), "wittgenstein".into(), "keeper".into()];
        let roster = recent(fixed, &spoken);
        let ids: Vec<_> = roster.iter().map(|r| r.id.as_str()).collect();
        assert_eq!(ids, ["vale", "wittgenstein", "keeper"]);

        let request: super::super::LinesRequest = serde_json::from_value(serde_json::json!({
            "pack": DEFAULT_PACK,
            "addressed": "wittgenstein",
            "messages": [{"author": "Traveler", "text": "What do you mean by home?"}]
        }))
        .unwrap();
        assert_eq!(super::super::validate(&request, &roster), Ok(()));
        let context = super::super::scene(&philosopher, &roster, &request).unwrap();
        assert_eq!(context.speakers, ["wittgenstein"]);
        assert_eq!(context.location, "greek-academy-workshop");
        assert!(context.channel);
        assert_eq!(
            super::super::profile(&philosopher)["seed"],
            "Ludwig Wittgenstein, a vagabond philosopher."
        );
    }

    #[test]
    fn baudrillard_resolves_in_the_default_cast_and_guild_encounters() {
        let fixed = cast(DEFAULT_PACK).unwrap();
        let philosopher = resident("baudrillard").unwrap();
        assert!(fixed.contains(&philosopher));
        assert_eq!(philosopher.name, "Baudrillard");
        assert_eq!(philosopher.place, "greek-academy-gallery");
        assert_eq!(
            philosopher.portrait,
            "/card-game/assets/baudrillard/baudrillard.webp"
        );
        assert_eq!(
            philosopher.avatar.as_deref(),
            Some("/card-game/assets/faces/baudrillard-baudrillard.webp")
        );
        let path = philosopher.portrait.strip_prefix("/card-game/").unwrap();
        assert_eq!(card_assets::get(path).unwrap().0, "image/webp");

        let spoken = ["vale".into(), "baudrillard".into(), "keeper".into()];
        let roster = recent(fixed, &spoken);
        let ids: Vec<_> = roster.iter().map(|r| r.id.as_str()).collect();
        assert_eq!(ids, ["vale", "baudrillard", "keeper"]);

        let request: super::super::LinesRequest = serde_json::from_value(serde_json::json!({
            "pack": DEFAULT_PACK,
            "addressed": "baudrillard",
            "messages": [{"author": "Traveler", "text": "What do you mean by home?"}]
        }))
        .unwrap();
        assert_eq!(super::super::validate(&request, &roster), Ok(()));
        let context = super::super::scene(&philosopher, &roster, &request).unwrap();
        assert_eq!(context.speakers, ["baudrillard"]);
        assert_eq!(context.location, "greek-academy-gallery");
        assert!(context.channel);
        assert_eq!(
            super::super::profile(&philosopher)["seed"],
            "Jean Baudrillard, a wandering French philosopher of signs, simulation and symbolic exchange. Dry, playful, paradoxical."
        );
    }

    #[test]
    fn a_resident_hears_the_others_by_their_chosen_names() {
        let mut cast = cast("elysium").unwrap();
        cast.retain(|r| ["elysium-claude", "elysium-gemini"].contains(&r.id.as_str()));
        cast[0].name = "Quill Ashby".into();
        cast[1].name = "Indigo Echo".into();
        cast[0].look = Some("A teal coat over braided hair.".into());
        let gemini_default = super::super::super::name("elysium-gemini");
        let request: super::super::LinesRequest = serde_json::from_value(serde_json::json!({
            "pack": "elysium",
            "messages": [
                {"resident": "elysium-gemini", "text": "Where did they come from?"},
                {"author": "ratimics", "text": "And Quill Ashby"}
            ],
            "channel": {"active": ["elysium-gemini", "ratimics"]}
        }))
        .unwrap();
        let context = super::super::scene(&cast[0], &cast, &request).unwrap();
        let actors: Vec<_> = context
            .conversation
            .iter()
            .map(|l| l.actor_id.as_str())
            .collect();
        assert_eq!(actors, ["Indigo Echo", "ratimics"]);
        assert_eq!(context.present, ["ratimics", "Indigo Echo"]);
        let own = &context.entities[0].facts;
        assert!(own.contains(&"Privately chosen name: Quill Ashby.".to_string()));
        assert!(own.contains(&"How you look now: A teal coat over braided hair.".to_string()));
        assert_eq!(called(&gemini_default, &cast), "Indigo Echo");
        assert_eq!(
            heard_as("elysium-claude", &cast[0], &cast),
            "elysium-claude"
        );
    }

    #[test]
    fn a_guild_encounter_resolves_the_listener_without_changing_the_roster_limit() {
        let fixed = cast("lonely-forest").unwrap();
        let has_listener = |cast: &[Resident]| cast.iter().any(|r| r.id == LISTENER);
        assert!(!has_listener(&recent(fixed.clone(), &[])));
        assert!(!has_listener(&joined(
            fixed.clone(),
            [LISTENER.into()],
            false
        )));
        let spoken = ["vale".into(), LISTENER.into()];
        let roster = recent(fixed.clone(), &spoken);
        let listener = &roster[1];
        assert_eq!(listener.id, LISTENER);
        assert_eq!(listener.name, "The Listener");
        assert_eq!(
            listener.portrait,
            "/card-game/assets/listener/listener.webp"
        );
        assert!(has_listener(&joined(
            fixed.clone(),
            [LISTENER.into()],
            true
        )));

        let mut talks: Vec<String> = pack("greek-drama").unwrap()["avatars"]
            .as_object()
            .unwrap()
            .keys()
            .take(TALKED)
            .cloned()
            .collect();
        talks.insert(1, LISTENER.into());
        let ids = |roster: Vec<Resident>| roster.into_iter().map(|r| r.id).collect::<Vec<_>>();
        assert_eq!(ids(recent(fixed.clone(), &talks)), talks[..TALKED]);
        talks.rotate_left(2);
        let capped = recent(fixed, &talks);
        assert!(!has_listener(&capped));
        assert_eq!(ids(capped), talks[..TALKED]);
    }
}
