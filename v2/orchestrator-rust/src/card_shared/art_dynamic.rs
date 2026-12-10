use super::{
    art, art_draw,
    store::{sql_error, Result},
};
use crate::AppState;
use rusqlite::{params, Connection, OptionalExtension, TransactionBehavior};
use serde_json::Value;
use std::time::Duration;

pub(super) fn enqueue(
    c: &Connection,
    card: &str,
    slot: &str,
    revision: i64,
    kind: &str,
    definition: &Value,
    instruction: &str,
) -> Result<()> {
    c.execute("INSERT OR IGNORE INTO card_dynamic_art(card,slot,revision,kind,definition,instruction) VALUES(?,?,?,?,?,?)",
        params![card, slot, revision, kind, definition.to_string(), instruction]).map_err(sql_error)?;
    Ok(())
}

pub(super) fn enqueue_earned(c: &Connection, earned: &Value) -> Result<()> {
    let allowed = art::setting("COSYWORLD_DYNAMIC_ART_PACKS");
    for entry in earned.as_array().into_iter().flatten() {
        let Some(card) = entry["card"].as_str() else {
            continue;
        };
        let Some(tier @ ("uncommon" | "rare" | "epic" | "legendary" | "mythic")) =
            entry["tier"].as_str()
        else {
            continue;
        };
        let Some(kind) = entry["kind"].as_str() else {
            continue;
        };
        if card == super::grave_ritual::CARD
            || (!allowed.is_empty() && !allowed.split(',').any(|pack| entry["pack"] == pack.trim()))
        {
            continue;
        }
        let direction = match kind {
            "avatar" => "Keep the same face, recognizable clothing, and full-body pose. Reflect their growth in the details of their clothing and equipment.",
            "item" => "Keep the same silhouette, material, and function. Show how it has been used and refined through play.",
            "location" => "Keep the same composition, landmarks, and setting. Show a lived-in place with new traces of activity and care.",
            _ => continue,
        };
        enqueue(
            c,
            card,
            &format!("form-{tier}"),
            art_draw::current_revision(card),
            kind,
            &entry["definition"],
            &format!(
                "Redraw the same subject as they reach the {tier} tier. {direction} No lettering."
            ),
        )?;
    }
    Ok(())
}

fn lease(
    c: &mut Connection,
    now: i64,
    limit: i64,
) -> Result<Option<(String, String, art_draw::Job)>> {
    let pick = "SELECT j.card,j.slot,j.revision,j.kind,j.definition,j.instruction FROM card_dynamic_art j
        WHERE (j.tried=0 OR j.tried<?1) AND NOT EXISTS(SELECT 1 FROM card_art_drawings d
          WHERE d.card=j.card AND d.slot=j.slot AND ((d.sha IS NOT NULL AND d.revision>=j.revision) OR (d.sha IS NULL AND d.at>=?1)))
        AND NOT EXISTS(SELECT 1 FROM card_dynamic_art n WHERE n.card=j.card AND n.slot=j.slot AND n.revision>j.revision)
        ORDER BY j.tried,j.rowid LIMIT 1";
    let cutoff = now - 600_000;
    let job = c
        .query_row(pick, [cutoff], |r| {
            Ok((
                r.get::<_, String>(0)?,
                r.get::<_, String>(1)?,
                r.get::<_, i64>(2)?,
                r.get::<_, String>(3)?,
                r.get::<_, String>(4)?,
                r.get::<_, String>(5)?,
            ))
        })
        .optional()
        .map_err(sql_error)?;
    let Some((card, slot, revision, kind, definition, instruction)) = job else {
        return Ok(None);
    };
    let kind = match kind.as_str() {
        "avatar" => "avatar",
        "item" => "item",
        "location" => "location",
        _ => return Err("Unknown drawing kind.".into()),
    };
    let definition = serde_json::from_str(&definition).map_err(sql_error)?;
    let tx = c
        .transaction_with_behavior(TransactionBehavior::Immediate)
        .map_err(sql_error)?;
    let owner = format!("dynamic-art:{}", crate::random_hex(16));
    let day = now / 86_400_000;
    let claimed=tx.execute("UPDATE card_dynamic_art SET tried=?4 WHERE card=?1 AND slot=?2 AND revision=?3 AND (tried=0 OR tried<?5)",params![card,slot,revision,now,cutoff]).map_err(sql_error)?;
    if claimed == 0 {
        return Ok(None);
    }
    let stale=tx.query_row("DELETE FROM card_art_drawings WHERE card=? AND slot=? AND revision=? AND sha IS NULL AND at<? RETURNING user,day",
        params![card,slot,revision,cutoff],|r|Ok((r.get::<_,String>(0)?,r.get::<_,i64>(1)?))).optional().map_err(sql_error)?;
    if let Some((user, day)) = stale {
        art::refund(&tx, &user, day)?;
    }
    let leased=tx.execute("INSERT OR IGNORE INTO card_art_drawings(card,slot,revision,user,day,at) VALUES(?,?,?,?,?,?)",
        params![card,slot,revision,owner,day,now]).map_err(sql_error)?;
    if leased == 0 {
        return Ok(None);
    }
    let allowed = tx
        .execute(
            "INSERT INTO card_dynamic_art_attempts(day,used) SELECT ?1,1 WHERE ?2>0
          ON CONFLICT(day) DO UPDATE SET used=used+1 WHERE used<?2",
            params![day, limit],
        )
        .map_err(sql_error)?;
    if allowed == 0 {
        return Ok(None);
    }
    tx.commit().map_err(sql_error)?;
    Ok(Some((
        owner,
        card,
        (kind, definition, slot, instruction, day, revision),
    )))
}

pub(super) fn start(state: &AppState) {
    let state = state.clone();
    tokio::spawn(async move {
        let mut tick = tokio::time::interval(Duration::from_secs(15));
        loop {
            tick.tick().await;
            let limit = art::setting("COSYWORLD_DYNAMIC_ART_ATTEMPTS_PER_DAY")
                .parse()
                .unwrap_or(4);
            if limit <= 0 {
                continue;
            }
            let job = super::db(&state).and_then(|mut c| lease(&mut c, super::now(), limit));
            let (owner, card, job) = match job {
                Ok(Some(job)) => job,
                Ok(None) => continue,
                Err(error) => {
                    tracing::warn!(%error,"could not lease a dynamic card drawing");
                    continue;
                }
            };
            let subject = crate::routes::SharedArtKind::Earned(job.0);
            let painted = art_draw::paint(&state, "dynamic-art", &card, &job, subject).await;
            if let Err(error) = &painted {
                tracing::warn!(%error, %card, slot=%job.2, "dynamic card drawing deferred");
            }
            if let Ok(c) = super::db(&state) {
                art::finish(
                    &c,
                    &owner,
                    &card,
                    &job.2,
                    job.5,
                    job.4,
                    painted.as_deref().ok(),
                );
            }
        }
    });
}

#[cfg(test)]
mod tests {
    use super::super::{full_store, full_world::World, store};
    use super::*;
    use serde_json::json;

    #[test]
    fn two_hosted_worlds_earn_one_shared_item_painting() {
        let mut c = store::open(std::path::Path::new(":memory:")).unwrap();
        full_store::schema(&c).unwrap();
        let gem = "wilderness-emerald";
        let fragment = "wilderness-emerald-fragment";
        let now = 86_400_000;
        for (index, seed) in [11, 29].into_iter().enumerate() {
            let id = format!("{seed:032x}");
            let mut w = World::seeded(None, Some(seed)).unwrap();
            w.claimed[0] = 1;
            w.present[0] = 1;
            w.game.as_object_mut().unwrap().remove("opening");
            w.game["actors"]["vale"]["place"] = json!("attic");
            w.game["items"][gem]["holder"] = json!("attic");
            w.game["items"][gem]["level"] = json!(5);
            w.game["items"][fragment]["holder"] = json!("vale");
            w.game["usedUp"]
                .as_array_mut()
                .unwrap()
                .retain(|item| item != gem && item != fragment);
            store::create(&c, &id, "owner", now).unwrap();
            full_store::seed(&c, &id, &w, "tier-art-test", now).unwrap();

            let view = w.project(0).unwrap();
            let fuse = view["actions"]
                .as_array()
                .unwrap()
                .iter()
                .find(|a| a["kind"] == "fuse" && a["target"] == gem)
                .expect("the traveler can fuse the fragment into the gem");
            let command = json!({"op": "play", "actor": "vale", "action": fuse});
            full_store::commit_play(&c, &id, &mut w, command, None, now).unwrap();
            assert_eq!(w.game["items"][gem]["level"], 6);
            if index == 0 {
                let (owner, card, job) = lease(&mut c, now, 4).unwrap().unwrap();
                assert_eq!(
                    (card.as_str(), job.0, job.2.as_str()),
                    (gem, "item", "form-uncommon")
                );
                assert!(job.1["art"].as_str().is_some());
                art::finish(
                    &c,
                    &owner,
                    &card,
                    &job.2,
                    job.5,
                    job.4,
                    Some("shared-emerald"),
                );
            }
        }
        let paintings = art::drawn(&c).unwrap();
        assert_eq!(paintings.len(), 1);
        assert_eq!(paintings[0].2, "shared-emerald");
        assert!(lease(&mut c, now + 600_001, 4).unwrap().is_none());
        let attempts: i64 = c
            .query_row("SELECT used FROM card_dynamic_art_attempts", [], |r| {
                r.get(0)
            })
            .unwrap();
        assert_eq!(attempts, 1);
    }

    #[test]
    fn restarts_share_the_attempt_cap_and_late_workers_cannot_replace_a_retry() {
        let mut c = Connection::open_in_memory().unwrap();
        art::schema(&c).unwrap();
        for card in ["grave", "grave", "hero"] {
            enqueue(&c, card, "form-rare", 1, "location", &json!({}), "rites").unwrap();
        }
        let now = 86_400_000;
        let (first, card, job) = lease(&mut c, now, 1).unwrap().unwrap();
        assert_eq!(card, "grave");
        assert!(lease(&mut c, now, 1).unwrap().is_none());
        art::finish(&c, &first, &card, &job.2, 1, job.4, None);
        assert!(lease(&mut c, now + 600_001, 1).unwrap().is_none());
        let tomorrow = now * 2;
        let (_, hero, _) = lease(&mut c, tomorrow, 4).unwrap().unwrap();
        assert_eq!(hero, "hero");
        let (old, card, job) = lease(&mut c, tomorrow + 1, 4).unwrap().unwrap();
        let (new, _, _) = lease(&mut c, tomorrow + 600_002, 4).unwrap().unwrap();
        assert_ne!(old, new);
        let (retry, retried, _) = lease(&mut c, tomorrow + 600_003, 4).unwrap().unwrap();
        assert_eq!(retried, card);
        art::finish(&c, &old, &card, &job.2, 1, job.4, None);
        art::finish(&c, &retry, &card, &job.2, 1, job.4, Some("image"));
        assert_eq!(art::drawn(&c).unwrap()[0].2, "image");
    }
}
