//! Many players and the narration worker write one shared world at once.
use super::{
    full, full_store,
    full_world::{actor_id, World},
    store, *,
};
use std::{
    sync::{
        atomic::{AtomicBool, Ordering},
        Arc, Barrier, Mutex,
    },
    time::Duration,
};

const PLAYERS: usize = 4;
const ROUNDS: usize = 6;

#[test]
fn only_a_locked_database_reads_as_a_wait() {
    for busy in ["database is locked", "The database file is locked"] {
        assert_eq!(store::sql_error(busy), store::STORAGE_BUSY);
    }
    for fault in ["no such table: card_tables", "disk I/O error"] {
        assert_eq!(store::sql_error(fault), store::STORAGE_FAULT);
    }
}

fn play(a: usize, view: &Value, round: usize) -> Option<full::Command> {
    let action = view["actions"]
        .as_array()?
        .iter()
        .find(|action| action["kind"] == "wait")?
        .clone();
    Some(full::Command {
        op: "play".into(),
        avatar: None,
        action,
        target: None,
        key: format!("concurrent-play-{a}-{round:02}"),
        moving: false,
        surface: "browser".to_string(),
        revealed: None,
    })
}

#[test]
fn concurrent_writes_to_one_world_never_hit_the_lock_and_keep_each_play_once() {
    let path = std::env::temp_dir().join(format!(
        "shared-world-concurrency-{}.sqlite",
        crate::random_hex(12)
    ));
    let mut c = store::open(&path).unwrap();
    // The event store runs in WAL mode in production.
    c.pragma_update(None, "journal_mode", "WAL").unwrap();
    full_store::schema(&c).unwrap();
    let id = "c".repeat(48);
    store::create(&c, &id, "owner", now()).unwrap();
    full_store::seed(&c, &id, &World::create(None).unwrap(), "test-create", now()).unwrap();
    for a in 0..PLAYERS {
        let tx = c
            .transaction_with_behavior(TransactionBehavior::Immediate)
            .unwrap();
        let claim = full::Command {
            op: "claim".into(),
            avatar: Some(actor_id(a).into()),
            action: Value::Null,
            target: None,
            key: String::new(),
            moving: false,
            surface: "browser".to_string(),
            revealed: None,
        };
        full::run(&tx, &id, &format!("user{a}"), &claim, now()).unwrap();
        tx.commit().unwrap();
    }
    let app = crate::test_app_state(Some(path.clone()));
    let errors = Arc::new(Mutex::new(Vec::<String>::new()));
    let accepted = Arc::new(Mutex::new(Vec::<String>::new()));
    let start = Arc::new(Barrier::new(PLAYERS + 1));
    let playing = Arc::new(AtomicBool::new(true));

    let players: Vec<_> = (0..PLAYERS)
        .map(|a| {
            let (app, id, errors, accepted, start) = (
                app.clone(),
                id.clone(),
                errors.clone(),
                accepted.clone(),
                start.clone(),
            );
            std::thread::spawn(move || {
                // Fail at once on any SQLite writer contention.
                store::TEST_BUSY_TIMEOUT.set(Duration::from_millis(1));
                let u = format!("user{a}");
                start.wait();
                for round in 0..ROUNDS {
                    let view = match full::view_as(&app, &id, &u, None) {
                        Ok(view) => view,
                        Err(e) => {
                            errors.lock().unwrap().push(format!("view {a}: {e}"));
                            continue;
                        }
                    };
                    if let Some(command) = play(a, &view, round) {
                        match full::command_as(&app, &id, &u, &command, None) {
                            Ok(_) => accepted.lock().unwrap().push(command.key),
                            // Queue limits and moved scenes are ordinary refusals.
                            Err(e) if e != store::STORAGE_BUSY && e != store::STORAGE_FAULT => {}
                            Err(e) => errors.lock().unwrap().push(format!("play {a}: {e}")),
                        }
                    }
                    let heartbeat = full::Command {
                        op: "heartbeat".into(),
                        avatar: None,
                        action: Value::Null,
                        target: None,
                        key: String::new(),
                        moving: false,
                        surface: "browser".to_string(),
                        revealed: None,
                    };
                    if let Err(e) = full::command_as(&app, &id, &u, &heartbeat, None) {
                        errors.lock().unwrap().push(format!("heartbeat {a}: {e}"));
                    }
                }
            })
        })
        .collect();

    let worker = {
        let (app, id, path, errors, playing) = (
            app.clone(),
            id.clone(),
            path.clone(),
            errors.clone(),
            playing.clone(),
        );
        std::thread::spawn(move || {
            store::TEST_BUSY_TIMEOUT.set(Duration::from_millis(1));
            start.wait();
            // An ordinary connection ends each scene early so the next play can
            // start. It takes the world's write turn like any other writer.
            let clock = store::open_sqlite(&path, Duration::from_secs(5)).unwrap();
            let mut idle = 0;
            while playing.load(Ordering::SeqCst) || idle < 3 {
                match full::take_work(&app, &id) {
                    Ok(Some(work)) => {
                        idle = 0;
                        let a = work.actor;
                        let key = work.id.clone();
                        let allowed = work.context["context"]["speakers"]
                            .as_array()
                            .unwrap()
                            .contains(&json!(actor_id(a)));
                        let lines = if allowed {
                            json!([{"speaker":cast()["avatars"][a]["name"],
                            "actorId":actor_id(a),"entityId":actor_id(a),
                            "text":format!("I wait for play {key}.")}])
                        } else {
                            json!([])
                        };
                        if let Err(e) = full::finish_work(&app, &id, work, Ok(lines)) {
                            errors.lock().unwrap().push(format!("finish {key}: {e}"));
                        }
                        // The clock is a writer too: outside the turn it
                        // starves behind back-to-back gated writes (#1756).
                        full::in_write_turn(&app, || {
                            clock
                                .execute("UPDATE card_full_plays SET until_at=0 WHERE id=?", [&key])
                        })
                        .unwrap();
                    }
                    Ok(None) => {
                        if !playing.load(Ordering::SeqCst) {
                            idle += 1;
                        }
                        // A view expires the finished scene; mimic a poll.
                        if let Err(e) = full::view_as(&app, &id, "user0", None) {
                            errors.lock().unwrap().push(format!("worker view: {e}"));
                        }
                    }
                    Err(e) => errors.lock().unwrap().push(format!("take: {e}")),
                }
            }
        })
    };
    for player in players {
        player.join().unwrap();
    }
    playing.store(false, Ordering::SeqCst);
    worker.join().unwrap();

    let errors = errors.lock().unwrap().clone();
    assert!(
        errors.is_empty(),
        "storage errors under concurrency: {errors:#?}"
    );
    let accepted = accepted.lock().unwrap().clone();
    assert!(
        accepted.len() >= PLAYERS,
        "each player gets at least one play accepted: {accepted:?}"
    );

    // Every accepted play was taken exactly once, in queue order, and each
    // committed play has one journal record; voiced scenes have one speech.
    let rows: Vec<(String, usize, String)> = c
        .prepare("SELECT id,actor,status FROM card_full_plays WHERE world=? ORDER BY created,id")
        .unwrap()
        .query_map([&id], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)))
        .unwrap()
        .collect::<rusqlite::Result<_>>()
        .unwrap();
    let mut keys: Vec<_> = rows.iter().map(|(key, _, _)| key.clone()).collect();
    keys.sort();
    let mut expected = accepted.clone();
    expected.sort();
    assert_eq!(keys, expected, "no accepted play is lost or duplicated");
    assert!(
        rows.iter()
            .all(|(_, _, status)| status == "done" || status == "playing" || status == "failed"),
        "every play left the queue: {rows:?}"
    );
    let committed: Vec<&str> = rows
        .iter()
        .filter(|(_, _, status)| status != "failed")
        .map(|(_, a, _)| actor_id(*a))
        .collect();
    let log: Vec<Value> = c
        .prepare("SELECT command FROM card_full_log WHERE world=? ORDER BY seq")
        .unwrap()
        .query_map([&id], |r| r.get::<_, String>(0))
        .unwrap()
        .map(|text| serde_json::from_str(&text.unwrap()).unwrap())
        .collect();
    let played: Vec<&str> = log
        .iter()
        .filter(|command| command["op"] == "play")
        .map(|command| command["actor"].as_str().unwrap())
        .collect();
    let spoken: Vec<&str> = log
        .iter()
        .filter(|command| command["op"] == "speech")
        .map(|command| command["actor"].as_str().unwrap())
        .collect();
    assert_eq!(
        played, committed,
        "one journal play per accepted play, in queue order"
    );
    let voiced: Vec<_> = c
        .prepare("SELECT actor FROM card_full_plays WHERE world=? AND status!='failed' AND json_extract(result,'$.failed') IS NOT 1 AND json_extract(narrative,'$.actor') IN (SELECT value FROM json_each(narrative,'$.context.speakers')) ORDER BY created,id")
        .unwrap().query_map([&id], |r| r.get::<_, usize>(0)).unwrap()
        .map(|a| actor_id(a.unwrap())).collect();
    assert_eq!(spoken, voiced, "one speech per voiced play, in queue order");

    // The journal still replays to the cached checkpoint.
    let cached = full_store::world(&c, &id, now()).unwrap();
    c.execute("DELETE FROM card_full_checkpoints", []).unwrap();
    assert_eq!(full_store::world(&c, &id, now()).unwrap(), cached);
    drop(c);
    let _ = std::fs::remove_file(path);
}

#[test]
fn unchanged_view_reads_without_waiting_for_the_world_writer() {
    let name = format!("shared-view-ro-{}.sqlite", crate::random_hex(12));
    let path = std::env::temp_dir().join(name);
    let c = store::open(&path).unwrap();
    c.pragma_update(None, "journal_mode", "WAL").unwrap();
    full_store::schema(&c).unwrap();
    let id = "d".repeat(48);
    store::create(&c, &id, "owner", now()).unwrap();
    full_store::seed(&c, &id, &World::create(None).unwrap(), "test-create", now()).unwrap();
    let claim: full::Command =
        serde_json::from_value(json!({"op":"claim","avatar":"vale"})).unwrap();
    full::run(&c, &id, "user0", &claim, now()).unwrap();
    let app = crate::test_app_state(Some(path.clone()));
    let first = full::view_as(&app, &id, "user0", Some("snapshot")).unwrap();
    let h = &first["sync"]["head"];
    let cursor = format!(
        "{}:{}:{}",
        h["stream"].as_str().unwrap(),
        h["sequence"],
        h["hash"].as_str().unwrap()
    );
    // Finish schema setup before holding the write turn. This check is for
    // the snapshot path after setup, even if tests evict the schema cache.
    let mut ready = store::open(&path).unwrap();
    full_store::schema(&ready).unwrap();
    let res = full::in_write_turn(&app, || {
        full::view_prepared(&app, &mut ready, &id, "user0", Some(&cursor))
    })
    .unwrap();
    assert_eq!(res["sync"]["kind"], "events");
    assert_eq!(res["events"], json!([]));
    drop((ready, c, app));
    let _ = std::fs::remove_file(path);
}

#[test]
fn distinct_telemetry_counters_separate_deadline_storage_and_narrator() {
    let before = shared_metrics();
    let count = |k: &str| shared_metrics()[k].as_u64().unwrap();
    let b_busy = before["storage_busy"].as_u64().unwrap();
    let b_fault = before["storage_faults"].as_u64().unwrap();
    let b_deadline = before["deadline_errors"].as_u64().unwrap();
    let b_narrator = before["narrator_timeouts"].as_u64().unwrap();

    assert_eq!(store::sql_error("database is locked"), store::STORAGE_BUSY);
    assert!(count("storage_busy") > b_busy);
    assert_eq!(store::sql_error("disk I/O error"), store::STORAGE_FAULT);
    assert!(count("storage_faults") > b_fault);

    sandbox::TEST_TIMEOUT.set(Some(Duration::from_nanos(1)));
    let rules_err = engine::reduce(json!({"op": "create", "seed": 7})).unwrap_err();
    let narrator_err = narrator::own(&json!({}), &[]);
    sandbox::TEST_TIMEOUT.set(None);

    assert_eq!(rules_err, engine::DEADLINE_ERROR);
    assert!(narrator_err.is_err());
    assert!(count("deadline_errors") > b_deadline);
    assert!(count("narrator_timeouts") > b_narrator);
}

#[test]
fn speech_deadline_settles_play_cleanly_instead_of_sticking_working() {
    let path = std::env::temp_dir().join(format!(
        "shared-speech-deadline-{}.sqlite",
        crate::random_hex(12)
    ));
    let mut c = store::open(&path).unwrap();
    c.pragma_update(None, "journal_mode", "WAL").unwrap();
    full_store::schema(&c).unwrap();
    let tx = c
        .transaction_with_behavior(TransactionBehavior::Immediate)
        .unwrap();
    let id = full::found(&tx, "owner", 0, None, now()).unwrap();
    tx.commit().unwrap();
    let app = crate::test_app_state(Some(path.clone()));
    let work = full::take_work(&app, &id).unwrap().unwrap();
    let (_, ids) = full_speech::prepared(work.actor, &work.context).unwrap();
    assert_eq!(ids, vec!["vale"]);
    let lines = json!([{"speaker":"Vale","actorId":"vale","entityId":"vale","text":"Here."}]);
    let before_settled = shared_metrics()["speech_settled_on_transient"]
        .as_u64()
        .unwrap();
    let before_deadline = shared_metrics()["deadline_errors"].as_u64().unwrap();

    sandbox::TEST_TIMEOUT.set(Some(Duration::from_nanos(1)));
    let published = full::publish(&app, &id, work.clone(), Ok(lines));
    sandbox::TEST_TIMEOUT.set(None);

    assert!(!published.unwrap());
    assert!(
        shared_metrics()["speech_settled_on_transient"]
            .as_u64()
            .unwrap()
            > before_settled
    );
    assert!(shared_metrics()["deadline_errors"].as_u64().unwrap() > before_deadline);
    let (status, result): (String, String) = c
        .query_row(
            "SELECT status,result FROM card_full_plays WHERE id=?",
            [&work.id],
            |r| Ok((r.get(0)?, r.get(1)?)),
        )
        .unwrap();
    let scene: Value = serde_json::from_str(&result).unwrap();
    assert_eq!(status, "done");
    assert_eq!(scene["failed"], true);
    assert_eq!(scene["silent"], json!(["vale"]));
    drop((c, app));
    let _ = std::fs::remove_file(path);
}

#[test]
fn take_work_transient_errors_retry_instead_of_exiting_idle() {
    let path =
        std::env::temp_dir().join(format!("shared-take-busy-{}.sqlite", crate::random_hex(12)));
    let c = store::open(&path).unwrap();
    c.pragma_update(None, "journal_mode", "WAL").unwrap();
    full_store::schema(&c).unwrap();
    let id = full::found(&c, "owner", 0, None, now()).unwrap();
    let app = crate::test_app_state(Some(path.clone()));
    let mut locker = store::open(&path).unwrap();
    let held = locker
        .transaction_with_behavior(TransactionBehavior::Immediate)
        .unwrap();
    store::TEST_BUSY_TIMEOUT.set(Duration::from_millis(1));
    let err = full::take_work(&app, &id).err().unwrap();
    store::TEST_BUSY_TIMEOUT.set(Duration::from_secs(5));
    held.commit().unwrap();

    assert_eq!(err, store::STORAGE_BUSY);
    let before = shared_metrics()["worker_retries"].as_u64().unwrap();
    assert_eq!(full::classify_take_error(&id, &err), full::VoiceStep::Retry);
    assert_eq!(
        full::classify_take_error(&id, engine::DEADLINE_ERROR),
        full::VoiceStep::Retry
    );
    assert_eq!(
        full::classify_take_error(&id, store::STORAGE_FAULT),
        full::VoiceStep::Idle
    );
    assert!(shared_metrics()["worker_retries"].as_u64().unwrap() >= before + 2);
    drop((locker, c, app));
    let _ = std::fs::remove_file(path);
}
