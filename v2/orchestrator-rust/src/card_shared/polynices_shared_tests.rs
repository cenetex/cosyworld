use super::{
    full_store,
    full_world::{actor_id, World},
    grave_ritual, now, store,
};
use rusqlite::Connection;
use serde_json::{json, Value};

const HOLLOW: &str = "greek-polynices-hollow";
const BANK: &str = "greek-aether-bank";
const SHADE: &str = "greek-polynices-shade";

fn ready(seed: u32) -> World {
    let mut w = World::seeded(None, Some(seed)).unwrap();
    w.claimed[..2].fill(1);
    w.present[..2].fill(1);
    let s = &mut w.game;
    s.as_object_mut().unwrap().remove("opening");
    s["turn"] = json!(20);
    s["revision"] = json!(20);
    s["crossings"]["pond-greek-harbor"]["discovered"] = json!(true);
    for (flag, receipt, turn) in [
        ("greek-polynices-heard", "greek-hear-polynices", 16),
        ("greek-polynices-anointed", "greek-anoint-polynices", 18),
        ("greek-polynices-veiled", "greek-shroud-polynices", 19),
    ] {
        s["packs"]["greek-drama"]["flags"][flag] = json!(true);
        s["packs"]["greek-drama"]["receipts"][receipt] = json!(turn);
    }
    for (actor, place) in [("vale", HOLLOW), ("greek-antigone", HOLLOW), ("mara", BANK)] {
        s["actors"][actor]["place"] = json!(place);
        s["actors"][actor]["visited"]
            .as_array_mut()
            .unwrap()
            .push(json!(place));
    }
    s["items"]["greek-creon-writ"]["holder"] = json!("greek-guard");
    s["items"]["greek-shovel"]["holder"] = json!("vale");
    w
}

fn command(w: &World, seat: usize, fields: Value) -> Value {
    let view = w.project(seat).unwrap();
    let actions = view["actions"].as_array().unwrap();
    let a = actions
        .iter()
        .find(|a| fields.as_object().unwrap().iter().all(|(k, v)| a[k] == *v))
        .unwrap_or_else(|| {
            panic!(
                "missing {fields} at {} for {}",
                w.room(seat).unwrap(),
                actor_id(seat)
            )
        });
    json!({"op":"play","actor":actor_id(seat),"action":a})
}

fn play(c: &Connection, id: &str, w: &mut World, seat: usize, fields: Value) {
    let cmd = command(w, seat, fields);
    full_store::commit_play(c, id, w, cmd, None, now()).unwrap();
}

fn publish(c: &Connection, id: &str, w: &World) {
    store::create(c, id, "owner", now()).unwrap();
    full_store::seed(c, id, w, "polynices-rite", now()).unwrap();
}

#[test]
fn independent_funerals_share_a_chain_keep_their_deliveries_and_replay_without_checkpoints() {
    let path =
        std::env::temp_dir().join(format!("polynices-shared-{}.sqlite", crate::random_hex(12)));
    let mut c = store::open(&path).unwrap();
    full_store::schema(&c).unwrap();
    let mut first = ready(17);
    let mut second = ready(91);
    let bury = json!({"kind":"give","item":"greek-shovel","target":"greek-antigone"});
    let preview = |w: &World| {
        let mut copy = w.clone();
        copy.apply(&command(w, 0, bury.clone())).unwrap();
        copy.game["polynicesRitual"]["offerings"].clone()
    };
    let chain = preview(&first);
    assert_eq!(chain.as_array().unwrap().len(), 18);
    assert_ne!(preview(&second), chain);
    let gift = chain[0].as_str().unwrap();
    first.game["items"][gift]["holder"] = json!("mara");
    let a = "a".repeat(48);
    let b = "b".repeat(48);
    let tx = c.transaction().unwrap();
    publish(&tx, &a, &first);
    publish(&tx, &b, &second);
    play(&tx, &a, &mut first, 0, bury.clone());
    play(&tx, &b, &mut second, 0, bury);
    assert_eq!(grave_ritual::canonical(&tx).unwrap(), Some(chain.clone()));
    assert_eq!(second.game["polynicesRitual"]["offerings"], chain);
    play(&tx, &a, &mut first, 1, json!({"phase":"enter-aether"}));
    for _ in 0..2 {
        let view = first.project(1).unwrap();
        if view["actions"]
            .as_array()
            .unwrap()
            .iter()
            .any(|a| a["ritual"] == "polynices" && a["kind"] == "accept")
        {
            break;
        }
        play(&tx, &a, &mut first, 1, json!({"phase":"descend"}));
    }
    play(
        &tx,
        &a,
        &mut first,
        1,
        json!({"kind":"accept","ritual":"polynices","target":SHADE}),
    );
    for phase in ["retreat", "return-ferry"] {
        play(&tx, &a, &mut first, 1, json!({"phase":phase}));
    }
    // Mara carries the offering. She waits at the landing for daylight on the walk to the grave.
    while first.game["turn"].as_u64().unwrap() % 48 >= 24 {
        play(&tx, &a, &mut first, 1, json!({"kind":"wait","sleep":null}));
    }
    for place in [
        "greek-road-descent",
        "greek-eleusis-lower-precinct",
        "greek-eleusis",
        "greek-road-cithaeron-eleusis",
        "greek-cithaeron-shrine",
        "greek-cithaeron",
        "greek-battlefield",
        HOLLOW,
    ] {
        play(
            &tx,
            &a,
            &mut first,
            1,
            json!({"kind":"move","target":place}),
        );
    }
    play(
        &tx,
        &a,
        &mut first,
        1,
        json!({"kind":"drop","ritual":"polynices","item":gift}),
    );
    assert_eq!(
        first.game["polynicesRitual"]["deliveries"],
        json!([{"item":gift,"by":"mara","turn":first.game["turn"]}])
    );
    assert_eq!(second.game["polynicesRitual"]["deliveries"], json!([]));
    let mut foreign = first.game.clone();
    let ritual = &mut foreign["polynicesRitual"];
    ritual["offerings"].as_array_mut().unwrap().swap(0, 1);
    ritual["deliveries"][0]["item"] = ritual["offerings"][0].clone();
    let imported = World::create(Some(&foreign.to_string())).unwrap();
    let imported_id = "c".repeat(48);
    publish(&tx, &imported_id, &imported);
    let repaired = full_store::world(&tx, &imported_id, now()).unwrap();
    assert_eq!(
        repaired.game["polynicesRitual"],
        json!({"offerings":chain,"deliveries":[],"acceptedBy":[]})
    );
    World::create(Some(&repaired.game.to_string())).expect("the canonicalized import validates");
    let painted: i64 = tx
        .query_row(
            "SELECT count(*) FROM card_dynamic_art WHERE card='grave-greek-polynices-shade'",
            [],
            |r| r.get(0),
        )
        .unwrap();
    assert_eq!(painted, 0);
    tx.execute("DELETE FROM card_full_checkpoints", []).unwrap();
    tx.commit().unwrap();
    drop(c);
    let c = store::open(&path).unwrap();
    assert_eq!(full_store::world(&c, &a, now()).unwrap(), first);
    assert_eq!(full_store::world(&c, &b, now()).unwrap(), second);
    assert_eq!(
        full_store::world(&c, &imported_id, now()).unwrap(),
        repaired
    );
    let _ = std::fs::remove_file(path);
}
