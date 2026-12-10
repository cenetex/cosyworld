use super::{
    art_dynamic,
    store::{sql_error, Result},
};
use rusqlite::{params, Connection, OptionalExtension};
use serde_json::{json, Value};

const CARD: &str = "grave-greek-polynices-shade";
const ASH_SPEAR: &str = "greek-guards-spear";
const OLD_SPEAR: &str = "greek-votive-spear";
const OFFERINGS: [(&str, &str); 6] = [
    ("greek-antigone-grave-honey", "honey"),
    ("greek-water-jar", "water jar"),
    ("greek-figs", "figs"),
    ("greek-bread", "bread"),
    ("greek-wine-skin", "wineskin"),
    (ASH_SPEAR, "Ash Spear"),
];
const TIERS: [(usize, &str); 5] = [
    (6, "uncommon"),
    (11, "rare"),
    (15, "epic"),
    (19, "legendary"),
    (21, "mythic"),
];

// The previous release issued a separate spear. Preserve the order of the
// original server ritual and the identities of drawings that already exist.
pub(super) fn migrate_store(c: &Connection) -> rusqlite::Result<()> {
    let tx = c.unchecked_transaction()?;
    tx.execute(
        "UPDATE card_grave_rituals SET offerings=replace(offerings,?2,?3)
         WHERE grave=?1 AND instr(offerings,?2)>0",
        params![
            CARD,
            json!(OLD_SPEAR).to_string(),
            json!(ASH_SPEAR).to_string()
        ],
    )?;
    tx.execute(
        "UPDATE card_dynamic_art SET instruction=replace(instruction,'votive spear','Ash Spear')
         WHERE card=?1 AND instr(instruction,'votive spear')>0 AND NOT EXISTS (
             SELECT 1 FROM card_art_drawings d WHERE d.card=card_dynamic_art.card
             AND d.slot=card_dynamic_art.slot AND d.revision=card_dynamic_art.revision AND d.sha IS NOT NULL)",
        [CARD],
    )?;
    tx.commit()
}

fn item_id(item: &Value) -> Option<&str> {
    item.as_str()
        .map(|id| if id == OLD_SPEAR { ASH_SPEAR } else { id })
}

fn current_chain(mut chain: Value) -> Value {
    if let Some(items) = chain.as_array_mut() {
        for item in items
            .iter_mut()
            .filter(|item| item.as_str() == Some(OLD_SPEAR))
        {
            *item = json!(ASH_SPEAR);
        }
    }
    chain
}

pub(super) fn level(game: &Value) -> usize {
    if game["packs"]["greek-drama"]["flags"]["greek-burial-performed"] != true {
        return 0;
    }
    3 + game["polynicesRitual"]["deliveries"]
        .as_array()
        .map_or(0, |d| d.len().min(18))
}

pub(super) fn canonical(c: &Connection) -> Result<Option<Value>> {
    let saved: Option<String> = c
        .query_row(
            "SELECT offerings FROM card_grave_rituals WHERE grave=?",
            [CARD],
            |r| r.get(0),
        )
        .optional()
        .map_err(sql_error)?;
    saved
        .map(|s| {
            serde_json::from_str(&s)
                .map(current_chain)
                .map_err(sql_error)
        })
        .transpose()
}

pub(super) fn pending(c: &Connection, game: &Value) -> Result<Option<Value>> {
    if level(game) == 0 {
        return Ok(None);
    }
    let ritual = &game["polynicesRitual"];
    Ok(canonical(c)?.filter(|chain| {
        &ritual["offerings"] != chain
            || ritual["deliveries"].as_array().is_some_and(|receipts| {
                receipts.iter().enumerate().any(|(index, receipt)| {
                    !receipt["item"].is_string() || receipt["item"] != chain[index]
                })
            })
    }))
}

fn valid(chain: &Value) -> bool {
    chain.as_array().is_some_and(|xs| {
        xs.len() == 18
            && OFFERINGS
                .iter()
                .all(|(id, _)| xs.iter().filter(|v| item_id(v) == Some(*id)).count() == 3)
    })
}

fn matching_receipts(receipts: &[Value], chain: &Value) -> usize {
    receipts
        .iter()
        .enumerate()
        .take_while(|(i, r)| r["item"].is_string() && item_id(&r["item"]) == item_id(&chain[*i]))
        .count()
}

pub(super) fn install(game: &mut Value, chain: &Value) -> Result<()> {
    if !valid(chain) {
        return Err("The shared grave is missing its offerings.".into());
    }
    if !game["polynicesRitual"].is_object() {
        game["polynicesRitual"] = json!({"acceptedBy":[],"deliveries":[]});
    }
    let ritual = &mut game["polynicesRitual"];
    if let Some(receipts) = ritual["deliveries"].as_array_mut() {
        let kept = matching_receipts(receipts, chain);
        let trimmed = kept < receipts.len();
        receipts.truncate(kept);
        // Keep the spelling in the recorded command so historical rules can
        // replay it. A current command upgrades the same receipts in place.
        for (index, receipt) in receipts.iter_mut().enumerate() {
            if receipt["item"] == OLD_SPEAR && chain[index] == ASH_SPEAR {
                receipt["formerly"] = json!(OLD_SPEAR);
            }
            if receipt["item"] != chain[index] {
                receipt["item"] = chain[index].clone();
            }
        }
        if trimmed || item_id(&ritual["offerings"][kept]) != item_id(&chain[kept]) {
            ritual["acceptedBy"] = json!([]);
        }
    }
    ritual["offerings"] = chain.clone();
    Ok(())
}

pub(super) fn played(
    c: &Connection,
    game: &mut Value,
    before: usize,
    command: &mut Value,
) -> Result<()> {
    let after = level(game);
    if after <= before {
        return Ok(());
    }
    let candidate = &game["polynicesRitual"]["offerings"];
    if !valid(candidate) {
        return Ok(());
    }
    if (before, after) == (0, 3) {
        c.execute(
            "INSERT OR IGNORE INTO card_grave_rituals(grave,offerings) VALUES(?,?)",
            params![CARD, current_chain(candidate.clone()).to_string()],
        )
        .map_err(sql_error)?;
    }
    let Some(chain) = canonical(c)? else {
        return Ok(());
    };
    if candidate != &chain {
        install(game, &chain)?;
        command["graveOfferings"] = chain.clone();
    }
    earned(c, &chain, before, level(game))
}

fn earned(c: &Connection, chain: &Value, before: usize, after: usize) -> Result<()> {
    for (level, tier) in TIERS
        .into_iter()
        .filter(|(level, _)| before < *level && after >= *level)
    {
        let offerings = chain
            .as_array()
            .into_iter()
            .flatten()
            .take(level - 3)
            .filter_map(|v| {
                OFFERINGS
                    .iter()
                    .find(|(id, _)| v.as_str() == Some(*id))
                    .map(|(_, name)| *name)
            })
            .collect::<Vec<_>>();
        let scene = json!({"name":"Polynices’ Grave","text":"The resting place of Polynices at the Hollow near Thebes.","backdrop":"assets/greek-drama/polynices-hollow-buried-day.webp"});
        let instruction=format!("Paint the same daylight landscape and grave, preserving the reference composition, palette and setting. The {tier} grave has received these offerings in order: {}. Represent the listed offerings as stains, reliefs, or silhouettes carved into the grave marker. Weave the latest offering into the grave’s decoration. Keep the ground clear of recoverable equipment. No lettering.",offerings.join(", "));
        art_dynamic::enqueue(
            c,
            CARD,
            &format!("form-{tier}"),
            1,
            "location",
            &scene,
            &instruction,
        )?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn buried(reverse: bool) -> Value {
        let mut offerings = OFFERINGS.map(|(id, _)| id).repeat(3);
        if reverse {
            offerings.reverse();
        }
        json!({"packs":{"greek-drama":{"flags":{"greek-burial-performed":true}}},
            "polynicesRitual":{"offerings":offerings,"acceptedBy":[],"deliveries":[]}})
    }

    #[test]
    fn first_committed_burial_supplies_later_worlds_and_only_earned_landscapes() {
        let mut c = Connection::open_in_memory().unwrap();
        crate::card_shared::art::schema(&c).unwrap();
        let mut winner = buried(false);
        let mut other = buried(true);
        let tx = c.transaction().unwrap();
        played(&tx, &mut other, 0, &mut json!({"op":"play"})).unwrap();
        tx.rollback().unwrap();
        assert_eq!(canonical(&c).unwrap(), None);
        played(&c, &mut winner, 0, &mut json!({"op":"play"})).unwrap();
        let chain = winner["polynicesRitual"]["offerings"].clone();
        assert_eq!(pending(&c, &other).unwrap(), Some(chain.clone()));
        let mut journal = json!({"op":"play"});
        played(&c, &mut other, 0, &mut journal).unwrap();
        assert_eq!(journal["graveOfferings"], chain);
        assert_eq!(other, winner);
        let mut legacy = json!({"packs":winner["packs"]});
        let existing = pending(&c, &legacy).unwrap().unwrap();
        install(&mut legacy, &existing).unwrap();
        assert_eq!(legacy, winner);
        other["polynicesRitual"]["deliveries"] = json!([{}, {}, {}]);
        for _ in 0..2 {
            played(&c, &mut other, 5, &mut journal).unwrap();
        }
        let (slots, kind, scene, words): (String, String, String, String) = c
            .query_row(
                "SELECT group_concat(slot),kind,definition,instruction FROM card_dynamic_art",
                [],
                |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?)),
            )
            .unwrap();
        assert_eq!(
            (slots.as_str(), kind.as_str()),
            ("form-uncommon", "location")
        );
        assert!(scene.contains("polynices-hollow-buried-day.webp"));
        assert!(words.contains("honey, water jar, figs"));
        assert!(!words.contains("wineskin"));
    }

    #[test]
    fn a_foreign_third_delivery_cannot_buy_an_uncommon_grave() {
        let c = Connection::open_in_memory().unwrap();
        crate::card_shared::art::schema(&c).unwrap();
        let mut already_buried = buried(true);
        already_buried["polynicesRitual"]["deliveries"] = json!([{"item":already_buried["polynicesRitual"]["offerings"][0], "by":"vale","turn":10}]);
        played(&c, &mut already_buried, 3, &mut json!({"op":"play"})).unwrap();
        assert_eq!(canonical(&c).unwrap(), None);
        let mut first = buried(false);
        let chain = first["polynicesRitual"]["offerings"].clone();
        let mut foreign = first.clone();
        let ritual = &mut foreign["polynicesRitual"];
        ritual["offerings"].as_array_mut().unwrap().swap(2, 3);
        let receipts = ritual["offerings"].as_array().unwrap()[..3]
            .iter()
            .enumerate()
            .map(|(i, id)| json!({"item":id,"by":"vale","turn":10+i}))
            .collect::<Vec<_>>();
        ritual["deliveries"] = json!(receipts);
        ritual["acceptedBy"] = json!(["vale"]);
        played(&c, &mut foreign, 5, &mut json!({"op":"play"})).unwrap();
        assert_eq!(canonical(&c).unwrap(), None);
        played(&c, &mut first, 0, &mut json!({"op":"play"})).unwrap();
        let mut command = json!({"op":"play"});
        played(&c, &mut foreign, 5, &mut command).unwrap();
        assert_eq!(command["graveOfferings"], chain);
        assert_eq!(
            foreign["polynicesRitual"]["deliveries"],
            json!(&receipts[..2])
        );
        assert_eq!(foreign["polynicesRitual"]["acceptedBy"], json!([]));
        assert_eq!(
            c.query_row("SELECT count(*) FROM card_dynamic_art", [], |r| r
                .get::<_, i64>(0))
                .unwrap(),
            0
        );
    }

    #[test]
    fn stored_ritual_and_unpainted_jobs_adopt_the_ash_spear_once() {
        let c = Connection::open_in_memory().unwrap();
        let schema = crate::card_shared::art::schema;
        schema(&c).unwrap();
        let chain = buried(true)["polynicesRitual"]["offerings"].clone();
        let old_json = chain.to_string().replace(ASH_SPEAR, OLD_SPEAR);
        c.execute(
            "INSERT INTO card_grave_rituals VALUES(?,?)",
            params![CARD, old_json],
        )
        .unwrap();
        for slot in ["form-uncommon", "form-rare"] {
            art_dynamic::enqueue(
                &c,
                CARD,
                slot,
                1,
                "location",
                &json!({}),
                "Offerings: votive spear.",
            )
            .unwrap();
        }
        c.execute("INSERT INTO card_art_drawings(card,slot,revision,sha,user,day,at) VALUES(?,'form-rare',1,'saved','dynamic-art:past',5,17)", [CARD]).unwrap();
        c.execute("UPDATE card_dynamic_art SET tried=17 WHERE card=?", [CARD])
            .unwrap();
        c.execute("INSERT INTO card_dynamic_art_attempts VALUES(5,1)", [])
            .unwrap();

        for _ in 0..2 {
            schema(&c).unwrap();
            assert_eq!(canonical(&c).unwrap(), Some(chain.clone()));
            let stored: String = c
                .query_row(
                    "SELECT offerings FROM card_grave_rituals WHERE grave=?",
                    [CARD],
                    |r| r.get(0),
                )
                .unwrap();
            assert_eq!(serde_json::from_str::<Value>(&stored).unwrap(), chain);
            let mut jobs = c
                .prepare("SELECT slot,instruction,tried FROM card_dynamic_art ORDER BY slot")
                .unwrap();
            let jobs = jobs
                .query_map([], |r| {
                    Ok((
                        r.get::<_, String>(0)?,
                        r.get::<_, String>(1)?,
                        r.get::<_, i64>(2)?,
                    ))
                })
                .unwrap()
                .collect::<rusqlite::Result<Vec<_>>>()
                .unwrap();
            assert_eq!(
                jobs,
                vec![
                    ("form-rare".into(), "Offerings: votive spear.".into(), 17),
                    ("form-uncommon".into(), "Offerings: Ash Spear.".into(), 17)
                ]
            );
            assert_eq!(
                c.query_row("SELECT sha FROM card_art_drawings", [], |r| r
                    .get::<_, String>(0))
                    .unwrap(),
                "saved"
            );
            assert_eq!(
                c.query_row("SELECT used FROM card_dynamic_art_attempts", [], |r| r
                    .get::<_, i64>(0))
                    .unwrap(),
                1
            );
        }
        earned(&c, &chain, 14, 15).unwrap();
        let prompt: String = c
            .query_row(
                "SELECT instruction FROM card_dynamic_art WHERE slot='form-epic'",
                [],
                |r| r.get(0),
            )
            .unwrap();
        assert!(prompt.contains("Ash Spear, wineskin"));
        assert!(!prompt.contains("votive spear"));
    }

    #[test]
    fn recorded_ritual_replays_before_worlds_upgrade_independently() {
        use crate::card_shared::full_world::World;
        let c = Connection::open_in_memory().unwrap();
        crate::card_shared::art::schema(&c).unwrap();
        let chain = buried(true)["polynicesRitual"]["offerings"].clone();
        let old_json = chain.to_string().replace(ASH_SPEAR, OLD_SPEAR);
        let old: Value = serde_json::from_str(&old_json).unwrap();
        let old_command = json!({"op":"grave_ritual","offerings":old});
        c.execute(
            "INSERT INTO card_grave_rituals VALUES(?,?)",
            params![CARD, old_json],
        )
        .unwrap();
        let mut waiting = World {
            version: "historic".into(),
            game: buried(true),
            claimed: [0; 8],
            present: [0; 8],
            pack: None,
        };
        waiting.game["polynicesRitual"] =
            json!({"offerings": old,"deliveries":[],"acceptedBy":["vale"]});
        let mut delivered = waiting.clone();
        let receipt = json!({"item":OLD_SPEAR,"turn":72,"by":"mara"});
        delivered.game["polynicesRitual"]["deliveries"] = json!([receipt]);
        let before_upgrade = delivered.clone();
        delivered.apply(&old_command).unwrap();
        assert_eq!(delivered, before_upgrade);

        for world in [&mut waiting, &mut delivered] {
            let offerings = pending(&c, &world.game).unwrap().unwrap();
            assert_eq!(offerings, chain);
            let command = json!({"op":"grave_ritual","offerings":offerings});
            world.apply(&command).unwrap();
            assert_eq!(pending(&c, &world.game).unwrap(), None);
            assert_eq!(world.game["polynicesRitual"]["acceptedBy"], json!(["vale"]));
        }
        assert_eq!(level(&waiting.game), 3);
        assert_eq!(level(&delivered.game), 4);
        assert_eq!(
            delivered.game["polynicesRitual"]["deliveries"],
            json!([{"item":ASH_SPEAR,"formerly":OLD_SPEAR,"turn":72,"by":"mara"}])
        );
        assert_eq!(old_command["offerings"][0], OLD_SPEAR);
        assert_eq!(
            c.query_row("SELECT count(*) FROM card_dynamic_art", [], |r| r
                .get::<_, i64>(0))
                .unwrap(),
            0
        );
    }
}
