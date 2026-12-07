use super::{
    full, full_store,
    full_tests::{body, claim, fixture, home_action},
    full_world::World,
    store, *,
};
use serde_json::json;

fn play(c: &rusqlite::Connection, id: &str, a: usize, key: &str) -> Result<Value> {
    let w = full_store::world(c, id, now()).unwrap();
    let mut b = body("play", None);
    b.key = key.into();
    b.action = home_action(&w, a, "wait");
    full::run(c, id, &format!("user{a}"), &b, now())
}

fn status(c: &rusqlite::Connection, key: &str) -> (String, Value) {
    let (status, result): (String, String) = c
        .query_row(
            "SELECT status,result FROM card_full_plays WHERE id=?",
            [key],
            |r| Ok((r.get(0)?, r.get(1)?)),
        )
        .unwrap();
    (status, serde_json::from_str(&result).unwrap())
}

#[test]
fn plays_commit_in_order_while_earlier_words_are_still_coming() {
    let (path, mut c, id) = fixture();
    claim(&mut c, &id, 0);
    claim(&mut c, &id, 1);
    let app = crate::test_app_state(Some(path));
    let journaled = |c: &rusqlite::Connection| -> Vec<(String, Option<String>)> {
        let mut q = c
            .prepare("SELECT json_extract(command,'$.op'),json_extract(command,'$.actor') FROM card_full_log WHERE world=? ORDER BY seq")
            .unwrap();
        q.query_map([&id], |r| Ok((r.get(0)?, r.get(1)?)))
            .unwrap()
            .collect::<std::result::Result<Vec<_>, _>>()
            .unwrap()
    };
    let before = journaled(&c).len();

    play(&c, &id, 0, "move-first-vale-000001").unwrap();
    let first = full::take_work(&app, &id).unwrap().unwrap();
    play(&c, &id, 1, "move-first-other-00001").unwrap();
    let second = full::take_work(&app, &id).unwrap().unwrap();
    assert_eq!(second.id, "move-first-other-00001");
    assert_eq!(status(&c, &first.id).0, "working");

    play(&c, &id, 0, "move-first-vale-000002").unwrap();
    let (old, scene) = status(&c, &first.id);
    assert_eq!(old, "done");
    assert_eq!(scene["failed"], true);
    assert_eq!(scene["lines"], json!([]));
    let third = full::take_work(&app, &id).unwrap().unwrap();
    assert_eq!(third.id, "move-first-vale-000002");
    assert!(full::take_work(&app, &id).unwrap().is_none());

    assert!(!full::publish(&app, &id, first, Ok(json!([]))).unwrap());
    let ops = journaled(&c);
    let plays: Vec<_> = ops[before..]
        .iter()
        .filter(|(op, _)| op == "play")
        .filter_map(|(_, actor)| actor.as_deref())
        .collect();
    assert_eq!(
        plays,
        [
            full_world::actor_id(0),
            full_world::actor_id(1),
            full_world::actor_id(0)
        ]
    );
    assert!(ops[before..].iter().all(|(op, _)| op != "speech"));

    assert!(full::publish(&app, &id, second, Ok(json!([]))).unwrap());
    assert_eq!(status(&c, "move-first-other-00001").0, "playing");
    play(&c, &id, 1, "move-first-other-00002").unwrap();
    assert_eq!(status(&c, "move-first-other-00001").0, "done");
}

#[test]
fn storage_fault_while_committing_leaves_the_play_waiting() {
    let (path, mut c, id) = fixture();
    claim(&mut c, &id, 0);
    let app = crate::test_app_state(Some(path));
    play(&c, &id, 0, "fault-play-vale-0000001").unwrap();
    let logged = |c: &rusqlite::Connection| -> i64 {
        c.query_row(
            "SELECT COUNT(*) FROM card_full_log WHERE world=?",
            [&id],
            |r| r.get(0),
        )
        .unwrap()
    };
    let before = logged(&c);
    c.execute_batch("CREATE TRIGGER fault_log BEFORE INSERT ON card_full_log BEGIN SELECT RAISE(ABORT,'disk I/O error'); END;").unwrap();
    let err = full::take_work(&app, &id).err().unwrap();
    assert_eq!(err, super::store::STORAGE_FAULT);
    assert_eq!(status(&c, "fault-play-vale-0000001").0, "waiting");
    assert_eq!(logged(&c), before);
    c.execute_batch("DROP TRIGGER fault_log").unwrap();
    let work = full::take_work(&app, &id).unwrap().unwrap();
    assert_eq!(work.id, "fault-play-vale-0000001");
}
#[test]
fn a_client_cannot_take_an_opening_key() {
    let (_path, mut c, id) = fixture();
    claim(&mut c, &id, 0);
    let mut b = body("play", None);
    b.key = format!("opening-{id}-mara");
    let w = full_store::world(&c, &id, now()).unwrap();
    b.action = home_action(&w, 0, "wait");
    let err = full::run(&c, &id, "user0", &b, now()).unwrap_err();
    assert_eq!(err, "Use a fresh play request.");
}
#[test]
fn a_broken_other_world_does_not_block_a_claim() {
    let (_path, mut c, first) = fixture();
    let second = "c".repeat(48);
    store::create(&c, &second, "owner", now()).unwrap();
    full_store::seed(
        &c,
        &second,
        &World::create(None).unwrap(),
        "test-create",
        now(),
    )
    .unwrap();
    claim(&mut c, &first, 0);
    let seed = json!({"op":"seed","state":World::create(None).unwrap()}).to_string();
    c.execute(
        "INSERT INTO card_full_log(world,command,at) VALUES(?,?,?)",
        rusqlite::params![first, seed, now()],
    )
    .unwrap();
    assert!(full_store::world(&c, &first, now()).is_err());
    let tx = c.transaction().unwrap();
    full::run(&tx, &second, "user0", &body("claim", Some("mara")), now()).unwrap();
    tx.commit().unwrap();
}
