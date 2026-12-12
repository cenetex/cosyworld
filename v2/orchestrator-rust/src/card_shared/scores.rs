//! Peak levels in server-managed games. Only the host's successful play
//! result supplies levels. A lobby read never claims a seat or creates a score.
use super::{
    bindings::holder_name,
    full_store::name_seed,
    full_world::actor_id,
    store::{sql_error, Result},
};
use rusqlite::{params, Connection, OptionalExtension};
use serde_json::{json, Value};

pub(super) fn schema(c: &Connection) -> rusqlite::Result<()> {
    crate::account_revision::schema(c)?;
    c.execute_batch(
        "CREATE TABLE IF NOT EXISTS card_player_scores(
            user TEXT PRIMARY KEY, actor INTEGER NOT NULL CHECK(actor BETWEEN 0 AND 7),
            level INTEGER NOT NULL CHECK(level BETWEEN 0 AND 21));
         CREATE INDEX IF NOT EXISTS card_player_ranks ON card_player_scores(level DESC,user);
         CREATE TABLE IF NOT EXISTS card_world_scores(
            world TEXT PRIMARY KEY, level INTEGER NOT NULL CHECK(level >= 1));
         CREATE INDEX IF NOT EXISTS card_world_ranks ON card_world_scores(level DESC,world);
         CREATE TRIGGER IF NOT EXISTS card_scores_reset_first AFTER INSERT ON account_revisions
            WHEN NEW.revision > 0 BEGIN DELETE FROM card_player_scores WHERE user=NEW.user; END;
         CREATE TRIGGER IF NOT EXISTS card_scores_reset AFTER UPDATE OF revision ON account_revisions
            WHEN NEW.revision > OLD.revision BEGIN DELETE FROM card_player_scores WHERE user=NEW.user; END;",
    )
}

pub(super) fn record(c: &Connection, id: &str, actor: usize, result: &Value) -> Result<()> {
    let seat = c
        .query_row(
            "SELECT m.user,r.mode FROM card_rooms r JOIN card_members m USING(world)
         WHERE r.world=? AND m.actor=? AND r.mode IN ('solo','worlds')",
            params![id, actor],
            |row| Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?)),
        )
        .optional()
        .map_err(sql_error)?;
    let Some((user, mode)) = seat else {
        return Ok(());
    };
    let score = &result["scores"];
    let level = |key: &str| score[key].as_i64().ok_or("Missing verified play level.");
    let (player, before, world) = (level("player")?, level("before")?, level("world")?);
    // A reassigned character may already be experienced. Its new holder
    // earns a public personal best when their own play raises its level.
    if mode == "solo" || player > before {
        c.execute(
            "INSERT INTO card_player_scores(user,actor,level) VALUES(?,?,?)
             ON CONFLICT(user) DO UPDATE SET actor=excluded.actor,level=excluded.level
             WHERE excluded.level > card_player_scores.level",
            params![user, actor, player],
        )
        .map_err(sql_error)?;
    }
    if mode == "worlds" {
        c.execute(
            "INSERT INTO card_world_scores(world,level) VALUES(?,?)
             ON CONFLICT(world) DO UPDATE SET level=excluded.level
             WHERE excluded.level > card_world_scores.level",
            params![id, world],
        )
        .map_err(sql_error)?;
    }
    Ok(())
}

fn board(
    c: &Connection,
    sql: &str,
    mine: Option<&str>,
    label: impl Fn(&str, usize) -> Result<Value>,
) -> Result<Value> {
    let mut query = c.prepare(sql).map_err(sql_error)?;
    let mut rows = query.query([mine]).map_err(sql_error)?;
    let mut top = vec![];
    let mut you = Value::Null;
    while let Some(row) = rows.next().map_err(sql_error)? {
        let key: String = row.get(0).map_err(sql_error)?;
        let mut entry = label(&key, row.get(1).map_err(sql_error)?)?;
        let rank: i64 = row.get(3).map_err(sql_error)?;
        entry["rank"] = json!(rank);
        entry["level"] = json!(row.get::<_, i64>(2).map_err(sql_error)?);
        if Some(key.as_str()) == mine {
            you = entry.clone();
        }
        if rank <= 4 {
            top.push(entry);
        }
    }
    Ok(json!({"top": top, "you": you}))
}

pub(super) fn boards(c: &Connection, user: &str, current_room: Option<&str>) -> Result<Value> {
    let global = board(
        c,
        "SELECT * FROM (SELECT user,actor,level,row_number() OVER (ORDER BY level DESC,user) rank
         FROM card_player_scores) WHERE rank<=4 OR user=? ORDER BY rank",
        Some(user),
        |user, actor| Ok(json!({"name": holder_name(user), "actor": actor_id(actor)})),
    )?;
    let worlds = board(
        c,
        "SELECT * FROM (SELECT s.world,0,s.level,row_number() OVER (ORDER BY s.level DESC,s.world) rank
         FROM card_world_scores s JOIN card_active_guilds r USING(world))
         WHERE rank<=4 OR world=? ORDER BY rank",
        current_room,
        |world, _| Ok(json!({"seed": name_seed(c,world)?})),
    )?;
    Ok(json!({"global": global, "worlds": worlds}))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn db() -> Connection {
        let c = Connection::open_in_memory().unwrap();
        schema(&c).unwrap();
        schema(&c).unwrap();
        c.execute_batch(
            "CREATE TABLE card_rooms(world TEXT PRIMARY KEY, mode TEXT NOT NULL);
             CREATE VIEW card_active_guilds AS SELECT world FROM card_rooms WHERE mode='worlds';
             CREATE TABLE card_members(world TEXT,actor INTEGER,user TEXT,PRIMARY KEY(world,actor));
             CREATE TABLE card_full_checkpoints(world TEXT PRIMARY KEY,state TEXT);",
        )
        .unwrap();
        c
    }

    fn seat(c: &Connection, id: &str, mode: &str, user: &str, actor: usize) {
        c.execute("INSERT INTO card_rooms VALUES(?,?)", [id, mode])
            .unwrap();
        c.execute(
            "INSERT INTO card_members VALUES(?,?,?)",
            params![id, actor, user],
        )
        .unwrap();
    }

    fn play(before: i64, player: i64, world: i64) -> Value {
        json!({"ok":true,"scores":{"before":before,"player":player,"world":world}})
    }

    #[test]
    fn a_new_holder_must_gain_a_level_and_each_peak_survives_a_loss() {
        let c = db();
        seat(&c, "room", "worlds", "ann", 1);
        seat(&c, "alone", "solo", "ann", 0);
        c.execute("INSERT INTO card_members VALUES('private',1,'ann')", [])
            .unwrap();
        record(&c, "private", 1, &play(0, 21, 50)).unwrap();
        record(&c, "room", 0, &play(0, 21, 50)).unwrap();
        record(&c, "room", 1, &play(9, 9, 7)).unwrap();
        let initial = boards(&c, "ann", Some("room")).unwrap();
        assert!(initial["global"]["you"].is_null());
        assert_eq!(initial["worlds"]["you"]["level"], 7);
        record(&c, "room", 1, &play(9, 10, 6)).unwrap();
        record(&c, "room", 1, &play(10, 8, 5)).unwrap();
        record(&c, "alone", 0, &play(1, 1, 99)).unwrap();
        let b = boards(&c, "ann", Some("room")).unwrap();
        assert_eq!(b["global"]["you"]["actor"], actor_id(1));
        assert_eq!(b["global"]["you"]["level"], 10);
        assert_eq!(b["worlds"]["top"].as_array().unwrap().len(), 1);
        assert_eq!(b["worlds"]["you"]["level"], 7);
        record(&c, "alone", 0, &play(11, 11, 99)).unwrap();
        let b = boards(&c, "ann", None).unwrap();
        assert_eq!(b["global"]["top"].as_array().unwrap().len(), 1);
        assert_eq!(b["global"]["you"]["actor"], actor_id(0));
        assert_eq!(b["global"]["you"]["level"], 11);
        assert!(b["worlds"]["you"].is_null());
    }

    #[test]
    fn boards_read_four_rows_and_my_rank_without_identifiers_or_writes() {
        let c = db();
        for i in 1..=6 {
            let id = format!("secret-{i}");
            seat(&c, &id, "worlds", &format!("private-{i}"), 0);
            record(&c, &id, 0, &play(0, i.min(5), i.min(5))).unwrap();
        }
        c.execute(
            "INSERT INTO card_full_checkpoints VALUES('secret-1',?)",
            [json!({"game":{"run":{"seed":222}}}).to_string()],
        )
        .unwrap();
        let changes = || {
            c.query_row("SELECT total_changes()", [], |row| row.get::<_, i64>(0))
                .unwrap()
        };
        let before = changes();
        let b = boards(&c, "private-1", Some("secret-1")).unwrap();
        for key in ["global", "worlds"] {
            assert_eq!(b[key]["top"].as_array().unwrap().len(), 4);
            assert_eq!(b[key]["top"][3]["level"], 3);
            assert_eq!(b[key]["you"]["rank"], 6);
        }
        assert_eq!(b["global"]["top"][0]["name"], holder_name("private-5"));
        assert_eq!(b["worlds"]["you"]["seed"], 222);
        assert!(!b.to_string().contains("private-"));
        assert!(!b.to_string().contains("secret-"));
        assert_eq!(changes(), before);
    }

    #[test]
    fn only_the_reset_account_loses_its_score() {
        let c = db();
        seat(&c, "room", "worlds", "ann", 0);
        seat(&c, "alone", "solo", "bob", 1);
        record(&c, "room", 0, &play(1, 2, 3)).unwrap();
        record(&c, "alone", 1, &play(0, 1, 4)).unwrap();
        c.execute("INSERT INTO account_revisions VALUES('ann',0)", [])
            .unwrap();
        assert_eq!(
            boards(&c, "ann", None).unwrap()["global"]["you"]["level"],
            2
        );
        c.execute(
            "UPDATE account_revisions SET revision=1 WHERE user='ann'",
            [],
        )
        .unwrap();
        let b = boards(&c, "ann", Some("room")).unwrap();
        assert!(b["global"]["you"].is_null());
        assert_eq!(b["global"]["top"][0]["name"], holder_name("bob"));
        assert_eq!(b["worlds"]["you"]["level"], 3);
        c.execute("INSERT INTO account_revisions VALUES('bob',1)", [])
            .unwrap();
        assert_eq!(boards(&c, "bob", None).unwrap()["global"]["top"], json!([]));
    }
}
