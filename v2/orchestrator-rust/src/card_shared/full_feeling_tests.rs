use super::super::{now, store, World};
use super::*;
use serde_json::json;

#[test]
fn a_shared_pick_joins_its_line_for_everyone_and_leaves_the_world_alone() {
    let path =
        std::env::temp_dir().join(format!("shared-feeling-{}.sqlite", crate::random_hex(12)));
    let state = crate::test_app_state(Some(path.clone()));
    let c = db(&state).unwrap();
    store::schema(&c).unwrap();
    let id = "f".repeat(48);
    super::super::super::store::create(&c, &id, "ann", now()).unwrap();
    store::seed(&c, &id, &World::create(None).unwrap(), "test-create", now()).unwrap();
    let scene = json!({"actor": "vale", "lines": [
        {"seq": 4, "actorId": "vale", "text": "Is it yours?"},
        {"seq": 5, "actorId": "moth", "text": "Mine."}]});
    c.execute(
        "INSERT INTO card_full_scenes(world,room,play,content) VALUES(?,'station','p',?)",
        params![id, scene.to_string()],
    )
    .unwrap();
    let logged = || {
        c.query_row("SELECT count(*),max(seq) FROM card_full_log", [], |r| {
            Ok((r.get::<_, i64>(0)?, r.get::<_, i64>(1)?))
        })
        .unwrap()
    };
    let (before, world) = (logged(), store::world(&c, &id, now()).unwrap());
    let pick = json!({"feeling": "sad", "strength": "strong"});
    let picks = vec![
        ("moth".to_string(), "Mine.".to_string(), pick.clone()),
        ("vale".to_string(), "Other words.".to_string(), pick.clone()),
    ];
    keep(&state, &id, "p", &picks).unwrap();
    assert_eq!(logged(), before);
    assert_eq!(store::world(&c, &id, now()).unwrap(), world);
    let content: String = c
        .query_row(
            "SELECT content FROM card_full_scenes WHERE play='p'",
            [],
            |r| r.get(0),
        )
        .unwrap();
    let mut expected = scene;
    expected["lines"][1]["feeling"] = pick;
    assert_eq!(serde_json::from_str::<Value>(&content).unwrap(), expected);
    assert!(keep(&state, &id, "gone", &picks).is_err());
    drop(c);
    drop(state);
    let _ = std::fs::remove_file(path);
}
