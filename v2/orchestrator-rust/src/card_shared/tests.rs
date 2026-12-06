use super::*;
use std::path::PathBuf;

fn path() -> PathBuf {
    std::env::temp_dir().join(format!("card-table-{}.sqlite", crate::random_hex(12)))
}
fn fixture() -> (PathBuf, rusqlite::Connection, String) {
    let path = path();
    let c = store::open(&path).unwrap();
    let id = "a".repeat(48);
    store::create(&c, &id, "owner", 100_000).unwrap();
    (path, c, id)
}
// The world list marks the person's own slots and which seats are held,
// and a passkey owns at most eight worlds (#1877).
#[test]
fn the_world_list_marks_owned_slots_and_held_seats() {
    let (_path, c, id) = fixture();
    c.execute(
        "INSERT INTO card_members(world,actor,user,seen) VALUES(?,2,'friend',100000)",
        [&id],
    )
    .unwrap();
    let owner = store::list(&c, "owner").unwrap();
    assert_eq!(owner["worlds"][0]["owner"], true);
    assert_eq!(owner["worlds"][0]["held"], json!([0, 0, 1, 0, 0, 0, 0, 0]));
    let friend = store::list(&c, "friend").unwrap();
    assert_eq!(friend["worlds"][0]["owner"], false);
    assert_eq!(friend["worlds"][0]["actor"], 2);
    for n in 1..8 {
        store::create(&c, &format!("{n:0>48}"), "owner", 100_000).unwrap();
    }
    let ninth = store::create(&c, &"9".repeat(48), "owner", 100_000);
    assert_eq!(
        ninth.unwrap_err().to_string(),
        "You have 8 worlds. Continue one of them."
    );
}
#[tokio::test]
async fn shared_routes_require_an_account_cookie() {
    use axum::{body::Body, http::Request};
    use tower::ServiceExt;
    let state = crate::test_app_state(None);
    let response = router()
        .with_state(state)
        .oneshot(
            Request::builder()
                .uri("/card-game/shared/worlds")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::UNAUTHORIZED);
}
#[test]
fn a_world_on_newer_rules_is_updating_not_a_conflict() {
    let updating = reply(Err(engine::UPDATING.into()));
    assert_eq!(updating.status(), StatusCode::SERVICE_UNAVAILABLE);
    let migration = reply(Err("This world's rules need a saved migration.".into()));
    assert_eq!(migration.status(), StatusCode::CONFLICT);
}

#[test]
fn memory_summaries_require_the_signed_in_members_own_shared_avatar() {
    let path = std::env::temp_dir().join(format!("shared-memory-{}.sqlite", crate::random_hex(8)));
    let state = crate::test_app_state(Some(path.clone()));
    let c = super::db(&state).unwrap();
    super::full_store::schema(&c).unwrap();
    c.execute("INSERT INTO auth_users(id,username,display_name,status,created_at_unix,updated_at_unix) VALUES('reader','reader','reader','active',0,0)", []).unwrap();
    let mut headers = axum::http::HeaderMap::new();
    headers.insert(
        axum::http::header::COOKIE,
        state.account_auth.test_session("reader").parse().unwrap(),
    );
    let world = "a".repeat(48);
    let other = "b".repeat(48);
    let records = serde_json::json!({"pond":[{"actorId":"moth","turn":2,"text":"A word.","witnesses":["vale"]}]});
    let checkpoint = serde_json::json!({"game":{"placeDialogue":records}});
    for id in [&world, &other] {
        c.execute(
            "INSERT INTO card_full_checkpoints(world,seq,state) VALUES(?,1,?)",
            rusqlite::params![id, checkpoint.to_string()],
        )
        .unwrap();
    }
    c.execute(
        "INSERT INTO card_members(world,actor,user) VALUES(?,?,'reader')",
        rusqlite::params![world, super::full_world::actor_index("vale").unwrap()],
    )
    .unwrap();
    assert_eq!(
        super::memory_evidence(&state, &headers, &world, "vale").unwrap()["placeDialogue"],
        records
    );
    assert!(super::memory_evidence(&state, &headers, &world, "moth").is_err());
    assert!(super::memory_evidence(&state, &headers, &other, "vale").is_err());
    assert!(super::memory_evidence(&state, &axum::http::HeaderMap::new(), &world, "vale").is_err());
    let mut old = super::full_world::World::create(None).unwrap();
    old.version = "full-card-world/341".into();
    old.claimed[0] = 1;
    old.present[0] = 1;
    old.game.as_object_mut().unwrap().remove("placeDialogue");
    old.game["turn"] = serde_json::json!(4);
    old.game["revision"] = serde_json::json!(4);
    old.game["eventSeq"] = serde_json::json!(4);
    old.game["placeMemory"] = serde_json::json!({"pond":[{"seq":2,"turn":4,"verb":"talk",
        "text":"World: Vale talks with Pip.","mentions":["vale","moth"],"witnesses":["vale","moth"],"landmark":false,"private":false}]});
    old.game["log"] = serde_json::json!([
        {"seq":3,"turn":4,"kind":"dialogue","generated":true,"speaker":"Pip","actorId":"moth",
         "text":"Bring the lamp before morning.","locationId":"pond","cast":["vale","moth"]},
        {"seq":4,"turn":4,"kind":"dialogue","generated":true,"speaker":"Mara","actorId":"mara",
         "text":"A private word.","locationId":"pond","cast":["vale","mara"],"witnesses":["mara"]}
    ]);
    c.execute(
        "UPDATE card_full_checkpoints SET state=? WHERE world=?",
        rusqlite::params![serde_json::to_string(&old).unwrap(), world],
    )
    .unwrap();
    let recovered = super::memory_evidence(&state, &headers, &world, "vale").unwrap();
    let lines = recovered["placeDialogue"]["pond"].as_array().unwrap();
    assert_eq!(recovered["placeMemory"]["pond"][0]["verb"], "talk");
    assert_eq!(lines.len(), 1);
    assert_eq!(lines[0]["text"], "Bring the lamp before morning.");
    drop(c);
    std::fs::remove_file(path).unwrap();
}
