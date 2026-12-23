use super::{engine, full_store, full_world::World, now, store};
use serde_json::{json, Value};

fn action(world: &World, actor: usize, fields: &[(&str, &str)]) -> Option<Value> {
    world.project(actor).unwrap()["actions"]
        .as_array()
        .unwrap()
        .iter()
        .find(|a| fields.iter().all(|(key, value)| a[key] == *value))
        .cloned()
}

fn play(
    c: &rusqlite::Connection,
    id: &str,
    world: &mut World,
    actor: usize,
    fields: &[(&str, &str)],
) -> Value {
    let who = if actor == 0 { "vale" } else { "mara" };
    for _ in 0..60 {
        if action(world, actor, fields).is_some() || fields == [("kind", "wait")] {
            break;
        }
        let wait = action(world, actor, &[("kind", "wait")]).expect("a wait");
        full_store::commit(
            c,
            id,
            world,
            json!({"op":"play", "actor":who, "action":wait}),
            now(),
        )
        .unwrap();
    }
    let selected = action(world, actor, fields).unwrap_or_else(|| {
        panic!(
            "Missing Ajax play at {}: {fields:?}",
            world.room(actor).unwrap()
        )
    });
    full_store::commit(
        c,
        id,
        world,
        json!({"op":"play", "actor":if actor == 0 {"vale"} else {"mara"}, "action":selected}),
        now(),
    )
    .unwrap_or_else(|error| panic!("Ajax play {fields:?} for {who} failed: {error}"))
}

fn talk(c: &rusqlite::Connection, id: &str, world: &mut World, actor: usize, topic: &str) {
    let result = play(
        c,
        id,
        world,
        actor,
        &[("kind", "talk"), ("target", "greek-ajax-teucer")],
    );
    let actor = if actor == 0 { "vale" } else { "mara" };
    assert!(result["context"]["disclosures"]
        .as_array()
        .is_none_or(|disclosures| disclosures.iter().all(|fact| fact["factId"] != topic)));
    let talk = world.game["log"]
        .as_array()
        .unwrap()
        .iter()
        .find(|line| {
            line["turn"] == world.game["turn"]
                && line["verb"] == "talk"
                && line["actorId"] == actor
                && line["targetId"] == "greek-ajax-teucer"
        })
        .expect("Talk with Teucer");
    assert!(talk["exchanged"]
        .as_array()
        .unwrap()
        .iter()
        .any(|exchange| {
            exchange["from"] == "greek-ajax-teucer"
                && exchange["to"] == actor
                && exchange["cards"].as_array().unwrap().iter().any(|card| {
                    card["kind"] == "topic" && card["factId"] == topic && card["fresh"] == true
                })
        }));
    let heard = &world.game["knowledge"]["known"][actor][topic];
    assert_eq!(heard["kind"], "heard");
    assert_eq!(heard["teller"], "greek-ajax-teucer");
    assert_eq!(heard["eventSeq"], talk["seq"]);
}

// The source-model fixture reaches this saved vigil through every earlier
// journey. The native host validates it before journaling the remaining rite.
// Start the journal after the light changes so the first witness is at the camp.
fn fixture() -> (std::path::PathBuf, rusqlite::Connection, String, World) {
    let root = std::path::Path::new(env!("CARGO_MANIFEST_DIR"))
        .parent()
        .unwrap()
        .parent()
        .unwrap();
    let output = std::process::Command::new("node")
        .current_dir(root)
        .args([
            "--input-type=module",
            "-e",
            "import { ajaxGrave } from './test/helpers/greek-ajax.mjs';\
             import { playGreek } from './test/helpers/open-door.mjs';\
             import { DAYLIGHT_TURNS } from './v2/card-game/daylight.mjs';\
             import { learnLane } from './v2/card-game/pack-transport.mjs';\
             import { startDwell } from './v2/card-game/world/dwell.mjs';\
             let world = ajaxGrave('appeal', false);\
             while (world.turn % DAYLIGHT_TURNS) world = playGreek(world, 'wait');\
             world.actors['greek-odysseus'].place = 'greek-greek-camp';\
             startDwell(world, 'greek-odysseus');\
             startDwell(world, 'greek-ajax-teucer');\
             const dione = world.actors['greek-baker'];\
             dione.place = 'greek-courtyard';\
             delete dione.sleeping;\
             dione.want = {kind:'place',target:dione.place,step:{verb:'lay',items:['greek-water-jar']},since:world.turn,refusals:0};\
             startDwell(world, 'greek-baker');\
             learnLane(world, 'mara', 'greek-pagasae', 'greek-lemnos');\
             console.log(JSON.stringify(world));",
        ])
        .output()
        .expect("Node 24 creates the Ajax source fixture");
    assert!(
        output.status.success(),
        "{}",
        String::from_utf8_lossy(&output.stderr)
    );
    let save = String::from_utf8(output.stdout).unwrap();
    let mut world = World::create(Some(&save)).unwrap();
    world.claimed = [1, 1, 0, 0, 0, 0, 0, 0];
    world.present = world.claimed;
    world.game["actors"]["mara"]["place"] = json!("greek-greek-camp");
    world.project(0).unwrap();
    world.project(1).unwrap();
    let path = std::env::temp_dir().join(format!("ajax-{}.sqlite", crate::random_hex(12)));
    let c = store::open(&path).unwrap();
    full_store::schema(&c).unwrap();
    let id = "b".repeat(48);
    store::create(&c, &id, "owner", now()).unwrap();
    full_store::seed(&c, &id, &world, "ajax-prepared-vigil", now()).unwrap();
    (path, c, id, world)
}

#[test]
fn ajax_appeal_custody_spoken_accounts_and_second_carrier_replay_from_the_journal() {
    let (path, c, id, mut world) = fixture();
    assert_eq!(world.version, engine::version());
    assert!(world.game["packs"]["greek-drama"]["receipts"]["greek-ajax-bury-appeal"].is_null());
    for target in [
        "greek-trojan-camp-lane",
        "greek-road-ditch-path",
        "greek-greek-camp",
    ] {
        play(
            &c,
            &id,
            &mut world,
            0,
            &[("kind", "move"), ("target", target)],
        );
    }
    play(
        &c,
        &id,
        &mut world,
        0,
        &[("kind", "talk"), ("target", "greek-odysseus")],
    );
    for actor in [0, 1] {
        for target in [
            "greek-road-ditch-path",
            "greek-trojan-camp-lane",
            "greek-ajax-grave",
        ] {
            play(
                &c,
                &id,
                &mut world,
                actor,
                &[("kind", "move"), ("target", target)],
            );
        }
    }
    play(
        &c,
        &id,
        &mut world,
        1,
        &[("kind", "take"), ("item", "greek-shelter-blanket")],
    );
    play(&c, &id, &mut world, 0, &[("kind", "wait")]);
    assert!(world.game["packs"]["greek-drama"]["receipts"]["greek-ajax-bury-appeal"].is_null());
    assert_eq!(
        world.game["items"]["greek-shelter-blanket"]["holder"],
        "mara"
    );
    play(
        &c,
        &id,
        &mut world,
        1,
        &[("kind", "drop"), ("item", "greek-shelter-blanket")],
    );
    play(
        &c,
        &id,
        &mut world,
        0,
        &[("kind", "bury"), ("target", "greek-ajax")],
    );
    assert_eq!(
        world.game["packs"]["greek-drama"]["choices"]["greek-ajax-ending"],
        "appeal"
    );
    for actor in [0, 1] {
        for target in [
            "greek-trojan-camp-lane",
            "greek-road-ditch-path",
            "greek-greek-camp",
        ] {
            play(
                &c,
                &id,
                &mut world,
                actor,
                &[("kind", "move"), ("target", target)],
            );
        }
    }
    talk(&c, &id, &mut world, 0, "greek-ajax-account-appeal");
    let signed = world.game["packs"]["greek-drama"]["receipts"]["greek-ajax-record-appeal"].clone();
    for topic in ["greek-ajax-plea", "greek-ajax-account-appeal"] {
        talk(&c, &id, &mut world, 1, topic);
    }
    assert_eq!(
        world.game["packs"]["greek-drama"]["receipts"]["greek-ajax-record-appeal"],
        signed
    );
    for target in ["greek-ajax-landing", "greek-scylla"] {
        play(
            &c,
            &id,
            &mut world,
            1,
            &[("kind", "move"), ("target", target)],
        );
    }
    for target in ["greek-lemnos", "greek-pagasae"] {
        play(
            &c,
            &id,
            &mut world,
            1,
            &[("kind", "course"), ("target", target)],
        );
        play(&c, &id, &mut world, 1, &[("kind", "wait")]);
    }
    for target in [
        "greek-pagasae",
        "greek-pherae",
        "greek-trachis",
        "greek-oeta",
        "greek-delphi",
        "greek-road-sacred-way",
        "greek-civic-avenue",
        "greek-road-potters-lane",
        "greek-athens",
        "greek-road-athens-eleusis",
        "greek-eleusis",
        "greek-road-cithaeron-eleusis",
        "greek-cithaeron-shrine",
        "greek-cithaeron",
        "greek-battlefield",
        "greek-gate",
        "greek-courtyard",
    ] {
        if target == "greek-courtyard" {
            let guard = [("target", "greek-guard")];
            play(&c, &id, &mut world, 1, &[("kind", "threaten"), guard[0]]);
            while world.game["actors"]["greek-guard"]["place"] == "greek-gate" {
                play(&c, &id, &mut world, 1, &[("kind", "attack"), guard[0]]);
            }
        }
        play(
            &c,
            &id,
            &mut world,
            1,
            &[("kind", "move"), ("target", target)],
        );
    }
    let tell = [("kind", "talk"), ("target", "greek-baker")];
    for _ in 0..60 {
        if action(&world, 1, &tell).is_some() {
            break;
        }
        play(&c, &id, &mut world, 1, &[("kind", "wait")]);
    }
    play(&c, &id, &mut world, 1, &tell);
    assert!(world.game["items"].get("greek-ajax-plea").is_none());
    // The return is Mara's recorded choice; no quest record carries it.
    assert!(world.game.get("quests").is_none());
    let returned = world.game["log"]
        .as_array()
        .unwrap()
        .iter()
        .find(|e| e["verb"] == "talk" && e["actorId"] == "mara" && e["targetId"] == "greek-baker")
        .unwrap();
    assert_eq!(returned["actorId"], "mara");
    assert_eq!(
        world.game["packs"]["greek-drama"]["receipts"]["greek-ajax-return-appeal"],
        returned["turn"]
    );
    let expected = world.clone();
    drop(c);
    let c = store::open(&path).unwrap();
    assert_eq!(full_store::world(&c, &id, now()).unwrap(), expected);
    c.execute("DELETE FROM card_full_checkpoints", []).unwrap();
    assert_eq!(full_store::world(&c, &id, now()).unwrap(), expected);
}
