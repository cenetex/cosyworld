use super::{
    fates, full, full_store,
    full_world::{actor_index, World},
    store,
};
use rusqlite::Connection;
use serde_json::json;

fn open(official: bool) -> Connection {
    fates::OFFICIAL.with(|o| o.set(official));
    let path = std::env::temp_dir().join(format!("card-fates-{}.sqlite", crate::random_hex(12)));
    let c = store::open(&path).unwrap();
    full_store::schema(&c).unwrap();
    c
}
fn game(doom: Option<i64>, level: u64) -> serde_json::Value {
    let mut mara = json!({"arcana": {"proved": [], "level": level}});
    if let Some(tier) = doom {
        mara["doom"] = json!({"by": "greek-tiresias", "turn": 3, "tier": tier});
    }
    json!({"actors": {"mara": mara}})
}

#[test]
fn the_lowest_doom_wins_and_is_never_lifted() {
    let c = open(true);
    let mara = actor_index("mara").unwrap();
    assert_eq!(fates::doom(&c, "u", mara).unwrap(), None);
    fates::record(&c, "u", mara, &game(Some(3), 0)).unwrap();
    assert_eq!(fates::doom(&c, "u", mara).unwrap(), Some(3));
    fates::record(&c, "u", mara, &game(Some(4), 0)).unwrap();
    assert_eq!(fates::doom(&c, "u", mara).unwrap(), Some(3));
    fates::record(&c, "u", mara, &game(Some(1), 0)).unwrap();
    assert_eq!(fates::doom(&c, "u", mara).unwrap(), Some(1));
    fates::record(&c, "u", mara, &game(None, 0)).unwrap();
    assert_eq!(fates::doom(&c, "u", mara).unwrap(), Some(1));
    assert_eq!(fates::doom(&c, "other", mara).unwrap(), None);
}

#[test]
fn the_best_tier_reached_is_the_proof_of_play() {
    let c = open(true);
    let mara = actor_index("mara").unwrap();
    fates::record(&c, "u", mara, &game(None, 3)).unwrap();
    assert_eq!(fates::earned(&c, "u").unwrap(), json!({}));
    fates::record(&c, "u", mara, &game(None, 12)).unwrap();
    fates::record(&c, "u", mara, &game(None, 7)).unwrap();
    assert_eq!(fates::earned(&c, "u").unwrap(), json!({"mara": 2}));
    fates::record(&c, "u", mara, &game(None, 40)).unwrap();
    assert_eq!(fates::earned(&c, "u").unwrap(), json!({"mara": 5}));
}

#[test]
fn a_travelers_completed_quests_determine_their_best_tier() {
    let c = open(true);
    let mara = actor_index("mara").unwrap();
    for (quests, best) in [
        (6, 0),
        (21, 1),
        (65, 1),
        (66, 2),
        (120, 3),
        (190, 4),
        (231, 5),
    ] {
        let mut state = game(None, 3);
        state["actors"]["mara"]["arcana"]["questCount"] = json!(quests);
        fates::record(&c, "u", mara, &state).unwrap();
        let earned = if best == 0 {
            json!({})
        } else {
            json!({ "mara": best })
        };
        assert_eq!(fates::earned(&c, "u").unwrap(), earned);
    }
}

#[test]
fn other_servers_keep_dooms_inside_the_world() {
    let c = open(false);
    let mara = actor_index("mara").unwrap();
    fates::record(&c, "u", mara, &game(Some(1), 21)).unwrap();
    let rows: i64 = c
        .query_row("SELECT COUNT(*) FROM card_avatar_fates", [], |r| r.get(0))
        .unwrap();
    assert_eq!(rows, 0);
    assert_eq!(fates::doom(&c, "u", mara).unwrap(), None);
    assert_eq!(fates::earned(&c, "u").unwrap(), json!({}));
}

#[test]
fn a_claim_carries_the_account_doom_into_new_rules_only() {
    let mut c = open(true);
    let mara = actor_index("mara").unwrap();
    fates::record(&c, "u", mara, &game(Some(2), 0)).unwrap();
    let tx = c.transaction().unwrap();
    let mut w = World::create(None).unwrap();
    w.version = format!("full-card-world/{}", fates::DOOM_RULES);
    let command = full::claim_command(&tx, &w, "u", mara).unwrap();
    assert_eq!(command["progress"]["doom"], json!(2));
    w.version = format!("full-card-world/{}", fates::DOOM_RULES - 1);
    let command = full::claim_command(&tx, &w, "u", mara).unwrap();
    assert!(command["progress"].get("doom").is_none());
    let vale = actor_index("vale").unwrap();
    w.version = format!("full-card-world/{}", fates::DOOM_RULES);
    let command = full::claim_command(&tx, &w, "u", vale).unwrap();
    assert!(command["progress"].get("doom").is_none());
}
