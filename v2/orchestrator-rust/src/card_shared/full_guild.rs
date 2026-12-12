use super::{
    super::store::{create, sql_error, Result},
    actor_id, admit, bindings, blocking, db, floor, now, reply, store, turn, writer, World,
};
use crate::AppState;
use axum::{
    extract::{Query, State},
    http::HeaderMap,
    response::Response,
    Json,
};
use rusqlite::{params, Connection, TransactionBehavior};
use serde::Deserialize;
use serde_json::{json, Value};

const OWNER: &str = "discord-guild:";

pub(super) fn owner(guild: &str) -> Result<String> {
    if (15..=20).contains(&guild.len()) && guild.bytes().all(|b| b.is_ascii_digit()) {
        Ok(format!("{OWNER}{guild}"))
    } else {
        Err("Name a Discord server.".into())
    }
}

pub(super) fn owned(c: &Connection, id: &str) -> Result<bool> {
    c.query_row(
        "SELECT EXISTS(SELECT 1 FROM card_tables WHERE id=? AND owner LIKE 'discord-guild:%')",
        [id],
        |r| r.get(0),
    )
    .map_err(sql_error)
}

pub(super) fn unbind(c: &Connection, id: &str, w: &World, a: usize) -> Result<()> {
    if let Some(holder) = bindings::holder(c, id, a)? {
        let progress = bindings::progress_of(&w.game, actor_id(a));
        bindings::save_progress(c, &holder, a, &progress)?;
    }
    bindings::free(c, id, a)
}

fn register(c: &Connection, id: &str, level: i64) -> Result<()> {
    c.execute(
        "INSERT INTO card_rooms(world,mode) VALUES(?,'worlds')",
        [id],
    )
    .map_err(sql_error)?;
    c.execute(
        "INSERT INTO card_world_scores(world,level) VALUES(?,?)",
        params![id, level],
    )
    .map_err(sql_error)?;
    Ok(())
}

fn migrate_seats(c: &Connection, id: &str, w: &mut World, t: i64) -> Result<()> {
    // An account may already have claimed the same character through another server's link.
    // Honor that claim and release only the duplicate seat, keeping the character in place.
    for a in 0..w.claimed.len() {
        if w.claimed[a] != 1 {
            continue;
        }
        let inserted = c
            .execute(
                "INSERT INTO card_room_claims(world,actor,user,expires)
             SELECT world,actor,user,? FROM card_members WHERE world=? AND actor=?
             ON CONFLICT(user,actor) DO NOTHING",
                params![t + super::lobby::DAY, id, a],
            )
            .map_err(sql_error)?;
        if inserted == 0 {
            store::silence_working(c, id, Some(a), t)?;
            super::leave(c, id, w, a, "release", t)?;
            unbind(c, id, w, a)?;
        }
    }
    Ok(())
}

pub(super) fn ensure(c: &Connection, guild: &str, time: i64) -> Result<String> {
    let owner = owner(guild)?;
    let installed: bool = c
        .query_row(
            "SELECT EXISTS(SELECT 1 FROM card_discord_installs WHERE owner=?)",
            [&owner],
            |r| r.get(0),
        )
        .map_err(sql_error)?;
    if !installed {
        return Err("Install the app on this Discord server first.".into());
    }
    let live = {
        let mut q = c
            .prepare(
                "SELECT id FROM card_tables WHERE owner=? AND retired_at IS NULL \
                 ORDER BY created DESC, id",
            )
            .map_err(sql_error)?;
        let ids = q
            .query_map([&owner], |r| r.get::<_, String>(0))
            .map_err(sql_error)?
            .collect::<std::result::Result<Vec<_>, _>>()
            .map_err(sql_error)?;
        ids
    };
    for id in live {
        if !floor::retire(c, &id, time)? {
            if !super::installs::active(c, &id)? {
                let mut w = store::world(c, &id, time)?;
                let level = super::super::engine::reduce(w.request("level", 0))?["level"]
                    .as_i64()
                    .ok_or("Missing Discord world level.")?;
                register(c, &id, level)?;
                migrate_seats(c, &id, &mut w, time)?;
            }
            return Ok(id);
        }
    }
    let id = crate::random_hex(24);
    let seed = super::super::full_world::run_seed(&id);
    let (w, level) = super::with_history(seed, &Value::Null)?;
    create(c, &id, &owner, time)?;
    store::seed(c, &id, &w, "discord-guild-world", time)?;
    register(c, &id, level)?;
    Ok(id)
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub(super) struct Ensure {
    guild: String,
}

pub(super) fn authorized(h: &HeaderMap) -> bool {
    let token = std::env::var("COSYWORLD_BOT_TOKEN").ok();
    let expected = token.as_deref().filter(|token| token.len() >= 32);
    crate::moderation::moderation_authorized_token(expected, h)
}

pub(super) async fn route(
    State(state): State<AppState>,
    h: HeaderMap,
    Json(body): Json<Ensure>,
) -> Response {
    reply(
        blocking(move || {
            if !authorized(&h) {
                return Err("Sign in with your passkey.".into());
            }
            admit("discord-guild")?;
            let mut c = db(&state)?;
            store::schema(&c)?;
            let gate = writer(&state);
            let _turn = turn(&gate);
            let tx = c
                .transaction_with_behavior(TransactionBehavior::Immediate)
                .map_err(sql_error)?;
            let id = ensure(&tx, &body.guild, now())?;
            tx.commit().map_err(sql_error)?;
            Ok(json!({"id": id, "path": format!("/?world={id}")}))
        })
        .await,
    )
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub(super) struct Scenes {
    guild: String,
    #[serde(default)]
    after: Option<i64>,
}

pub(super) fn scenes(c: &Connection, guild: &str, after: Option<i64>) -> Result<Value> {
    let owner = owner(guild)?;
    let latest = "SELECT coalesce(max(seq),0) FROM card_full_scenes";
    let Some(after) = after else {
        let cursor: i64 = c.query_row(latest, [], |r| r.get(0)).map_err(sql_error)?;
        return Ok(json!({"cursor": cursor, "lines": []}));
    };
    let mut q = c
        .prepare(
            "SELECT seq,room,content FROM card_full_scenes WHERE seq>?1 AND world=(SELECT id \
             FROM card_tables WHERE owner=?2 AND retired_at IS NULL ORDER BY created DESC,id \
             LIMIT 1) ORDER BY seq LIMIT 20",
        )
        .map_err(sql_error)?;
    let saved = q
        .query_map(params![after, &owner], |r| {
            Ok((r.get(0)?, r.get::<_, String>(1)?, r.get::<_, String>(2)?))
        })
        .map_err(sql_error)?
        .collect::<std::result::Result<Vec<(i64, String, String)>, _>>()
        .map_err(sql_error)?;
    let (mut cursor, mut lines) = (after, Vec::new());
    for (seq, room, content) in saved {
        cursor = seq;
        let scene: Value = serde_json::from_str(&content).unwrap_or_default();
        for line in scene["lines"].as_array().into_iter().flatten() {
            let location = line["actorId"].is_null() && line["entityId"] == room.as_str();
            let id = line["actorId"]
                .as_str()
                .or(location.then_some(room.as_str()));
            if let (Some(id), Some(text)) = (id, line["text"].as_str()) {
                let mut found = json!({"seq": seq, "place": room, "id": id, "name": line["speaker"],
                    "text": text, "at": scene["starts_at"]});
                if location {
                    found["location"] = json!(true);
                }
                lines.push(found);
            }
        }
    }
    let standing = whereabouts(c, &owner, "actors", "place")?;
    let lying = whereabouts(c, &owner, "items", "holder")?;
    Ok(json!({"cursor": cursor, "lines": lines, "standing": standing, "lying": lying}))
}

fn whereabouts(c: &Connection, owner: &str, kind: &str, key: &str) -> Result<Value> {
    let found: Option<String> = c
        .query_row(
            &format!(
                "SELECT json_group_object(a.key,json_extract(a.value,'$.{key}')) \
                 FROM card_full_checkpoints k, json_each(k.state,'$.game.{kind}') a \
                 WHERE k.world=(SELECT id FROM card_tables WHERE owner=? AND retired_at IS NULL \
                 ORDER BY created DESC,id LIMIT 1)"
            ),
            [owner],
            |r| r.get(0),
        )
        .map_err(sql_error)?;
    Ok(serde_json::from_str(&found.unwrap_or_default()).unwrap_or_default())
}

pub(super) async fn scenes_route(
    State(state): State<AppState>,
    h: HeaderMap,
    Query(query): Query<Scenes>,
) -> Response {
    let app = state.clone();
    let read = blocking(move || {
        if !authorized(&h) {
            return Err("Sign in with your passkey.".into());
        }
        admit(&format!("discord-scenes:{}", owner(&query.guild)?))?;
        let c = db(&state)?;
        store::schema(&c)?;
        scenes(&c, &query.guild, query.after)
    });
    let mut body = match read.await {
        Ok(body) => body,
        Err(error) => return reply(Err(error)),
    };
    let lines = serde_json::from_value(body["lines"].take()).unwrap_or_default();
    body["lines"] = json!(
        crate::routes::card_game::narrative::channel::cast_scope::published(&app, lines).await
    );
    reply(Ok(body))
}

#[cfg(test)]
mod tests {
    use super::super::{super::store as tables, retire, run as play, Command};
    use super::*;

    const T: i64 = 1_000_000;
    const GUILD: &str = "100000000000000001";

    fn open() -> (std::path::PathBuf, Connection) {
        let path =
            std::env::temp_dir().join(format!("card-guild-{}.sqlite", crate::random_hex(12)));
        let mut c = tables::open(&path).unwrap();
        store::schema(&c).unwrap();
        super::super::installs::fixture(&mut c, &[GUILD, "100000000000000002"]).unwrap();
        (path, c)
    }
    fn op(op: &str, avatar: Option<&str>) -> Command {
        Command {
            op: op.into(),
            avatar: avatar.map(str::to_string),
            action: Value::Null,
            target: None,
            key: String::new(),
            moving: false,
            surface: "browser".to_string(),
            revealed: None,
        }
    }

    #[test]
    fn each_server_gets_one_world_and_keeps_it() {
        let (_, c) = open();
        let id = ensure(&c, GUILD, T).unwrap();
        assert_eq!(ensure(&c, GUILD, T + 1).unwrap(), id);
        assert_ne!(ensure(&c, "100000000000000002", T).unwrap(), id);
        assert!(owned(&c, &id).unwrap());
        assert!(store::world(&c, &id, T).is_ok());
        for bad in [
            "",
            "12345",
            "not-a-server-id-0001",
            "1000000000000000019999",
        ] {
            assert!(ensure(&c, bad, T).is_err(), "{bad}");
        }
    }

    #[test]
    fn a_guild_waits_for_installation_and_ignores_direct_claims() {
        let (_, c) = open();
        assert!(ensure(&c, "100000000000000099", T).is_err());
        let id = ensure(&c, GUILD, T).unwrap();
        assert!(play(&c, &id, "ann", &op("claim", Some("mara")), T).is_err());
        assert!(retire::pending(&c, &owner(GUILD).unwrap())
            .unwrap()
            .is_empty());
        assert!(!retire::if_empty(&c, &id, &owner(GUILD).unwrap(), T + 2).unwrap());
        assert_eq!(ensure(&c, GUILD, T + 4).unwrap(), id);
    }

    fn seat(c: &Connection, id: &str, user: &str) -> Option<usize> {
        bindings::mine(c, id, user).unwrap()
    }
    #[test]
    fn a_guild_world_begins_with_history() {
        let (_, c) = open();
        let id = ensure(&c, GUILD, T).unwrap();
        let game = store::world(&c, &id, T).unwrap().game;
        assert!(game["began"].as_u64().is_some_and(|turn| turn > 0));
        assert_eq!(game["turn"], game["began"]);
    }

    #[test]
    fn existing_guild_and_its_player_survive_the_upgrade_once() {
        let (_, c) = open();
        let id = "a".repeat(48);
        create(&c, &id, "old", T).unwrap();
        store::seed(&c, &id, &World::create(None).unwrap(), "old-save", T).unwrap();
        play(&c, &id, "ann", &op("claim", Some("mara")), T).unwrap();
        c.execute(
            "UPDATE card_tables SET owner=? WHERE id=?",
            params![owner(GUILD).unwrap(), id],
        )
        .unwrap();
        assert_eq!(ensure(&c, GUILD, T + 1).unwrap(), id);
        assert_eq!(ensure(&c, GUILD, T + 2).unwrap(), id);
        assert_eq!(
            super::super::lobby::deadline(&c, &id, "ann").unwrap(),
            Some(T + 1 + super::super::lobby::DAY)
        );
        assert_eq!(
            play(&c, &id, "ann", &op("heartbeat", None), T + 3_600_000).unwrap()["actor"],
            "mara"
        );
    }

    #[test]
    fn a_duplicate_legacy_seat_cannot_block_the_rest_of_its_guild() {
        let (_, c) = open();
        let mut ids = vec![];
        for (i, guild) in [GUILD, "100000000000000002"].into_iter().enumerate() {
            let id = format!("{i:048}");
            create(&c, &id, "old", T).unwrap();
            store::seed(&c, &id, &World::create(None).unwrap(), "old-save", T).unwrap();
            play(&c, &id, "ann", &op("claim", Some("vale")), T).unwrap();
            if i == 1 {
                play(&c, &id, "bob", &op("claim", Some("mara")), T).unwrap();
            }
            c.execute(
                "UPDATE card_tables SET owner=? WHERE id=?",
                params![owner(guild).unwrap(), id],
            )
            .unwrap();
            assert_eq!(ensure(&c, guild, T + 1).unwrap(), id);
            ids.push(id);
        }
        assert!(seat(&c, &ids[0], "ann").is_some());
        assert!(seat(&c, &ids[1], "ann").is_none());
        assert!(seat(&c, &ids[1], "bob").is_some());
        let w = store::world(&c, &ids[1], T + 2).unwrap();
        assert_eq!(w.claimed[super::super::actor_index("vale").unwrap()], 0);
        assert_eq!(w.game["actors"]["vale"]["place"], "attic");
    }

    #[test]
    fn an_idle_seat_in_a_persons_own_world_stays() {
        let (_, c) = open();
        let id = "a".repeat(48);
        create(&c, &id, "ann", T).unwrap();
        store::seed(&c, &id, &World::create(None).unwrap(), "test-create", T).unwrap();
        play(&c, &id, "bob", &op("claim", Some("ash")), T).unwrap();
        play(&c, &id, "ann", &op("claim", Some("mara")), T + 5_400_000).unwrap();
        assert!(seat(&c, &id, "bob").is_some());
        assert!(tables::member(&c, &id, "bob").unwrap().is_some());
    }

    #[test]
    fn a_world_below_the_rules_floor_is_replaced_by_a_fresh_one() {
        let (_, c) = open();
        let mut w = World::create(None).unwrap();
        w.version = "full-card-world/132".into();
        create(&c, "old", &owner(GUILD).unwrap(), T).unwrap();
        store::seed(&c, "old", &w, "test-old-world", T).unwrap();
        let id = ensure(&c, GUILD, T + 1).unwrap();
        assert_ne!(id, "old");
        assert!(retire::open(&c, "old").is_err());
        assert!(store::world(&c, &id, T + 1).is_ok());
        assert_eq!(ensure(&c, GUILD, T + 2).unwrap(), id);
    }

    #[test]
    fn a_servers_scenes_come_in_order_after_the_cursor_and_only_avatars_and_the_place_speak() {
        let (_, c) = open();
        let id = ensure(&c, GUILD, T).unwrap();
        let other = ensure(&c, "100000000000000002", T).unwrap();
        let save = |world: &str, play: &str, lines: Value| {
            c.execute(
                "INSERT INTO card_full_scenes(world,room,play,content) VALUES(?,'pond',?,?)",
                params![
                    world,
                    play,
                    json!({"lines": lines, "starts_at": 7}).to_string()
                ],
            )
            .unwrap();
        };
        let said = |id: Value, text: &str| json!({"actorId": id, "speaker": "Pip", "text": text, "reflection": {"thought": "hidden"}});
        save(&id, "one", json!([said(json!("moth"), "first")]));
        assert_eq!(
            scenes(&c, GUILD, None).unwrap(),
            json!({"cursor": 1, "lines": []})
        );
        save(&other, "theirs", json!([said(json!("moth"), "elsewhere")]));
        save(
            &id,
            "two",
            json!([
                said(Value::Null, "the pond ripples"),
                json!({"actorId": null, "entityId": "pond", "speaker": "The pond", "text": "reeds bend"}),
                said(json!("moth"), "second")
            ]),
        );
        save(&id, "three", json!([]));
        let place = json!({"seq": 3, "place": "pond", "id": "pond", "name": "The pond", "text": "reeds bend", "at": 7, "location": true});
        let line = json!({"seq": 3, "place": "pond", "id": "moth", "name": "Pip", "text": "second", "at": 7});
        let mut found = scenes(&c, GUILD, Some(1)).unwrap();
        let home = store::world(&c, &id, T).unwrap().game["actors"]["moth"]["place"].take();
        assert!(
            home.is_string() && found["standing"]["moth"] == home,
            "{found}"
        );
        let lamp = store::world(&c, &id, T).unwrap().game["items"]["lamp"]["holder"].take();
        assert!(
            lamp.is_string() && found["lying"]["lamp"] == lamp,
            "{found}"
        );
        found["standing"].take();
        found["lying"].take();
        assert_eq!(
            found,
            json!({"cursor": 4, "lines": [place, line], "standing": null, "lying": null})
        );
        assert_eq!(scenes(&c, GUILD, Some(4)).unwrap()["lines"], json!([]));
        assert!(scenes(&c, "1 OR 1", Some(0)).is_err());
    }

    #[tokio::test]
    async fn the_scenes_route_gives_each_line_its_place_name_and_face() {
        let token = "discord-bot-token-for-tests-000000000000";
        std::env::set_var("COSYWORLD_BOT_TOKEN", token);
        let (path, c) = open();
        let id = ensure(&c, GUILD, T).unwrap();
        let scene = json!({"lines": [{"actorId": "moth", "speaker": "Moth", "text": "Hi."}]});
        c.execute(
            "INSERT INTO card_full_scenes(world,room,play,content) VALUES(?,'pond','p',?)",
            params![id, scene.to_string()],
        )
        .unwrap();
        let mut h = HeaderMap::new();
        h.insert("authorization", format!("Bearer {token}").parse().unwrap());
        let query = Query(Scenes {
            guild: GUILD.into(),
            after: Some(0),
        });
        let found = scenes_route(State(crate::test_app_state(Some(path))), h, query).await;
        let body = axum::body::to_bytes(found.into_body(), 65536)
            .await
            .unwrap();
        let line = serde_json::from_slice::<Value>(&body).unwrap()["lines"][0].take();
        let text = |key: &str| line[key].as_str().unwrap_or_default().to_string();
        assert_eq!(text("name"), "Pip");
        assert!(text("placeName") != "pond" && text("portrait").starts_with("/card-game/"));
    }

    #[tokio::test]
    async fn a_request_without_the_bot_token_is_refused() {
        let (path, _c) = open();
        let state = crate::test_app_state(Some(path));
        let body = Ensure {
            guild: GUILD.into(),
        };
        let response = route(State(state), HeaderMap::new(), Json(body)).await;
        assert_eq!(response.status(), axum::http::StatusCode::UNAUTHORIZED);
    }
}
