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
        let instruction=format!("Paint the same daylight landscape and grave, preserving the reference composition, palette and setting. The {tier} grave has received these offerings in order: {}. Show lasting traces of the rites, such as a honey stain or a spear motif carved into the marker. Weave the latest offering into the grave’s decoration. Keep the ground clear of recoverable equipment. No lettering.",offerings.join(", "));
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
}
