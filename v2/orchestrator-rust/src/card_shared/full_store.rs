use super::{
    content, engine, full_floor as floor,
    full_world::{actor_id, actor_index, run_seed, World},
    store::{self, sql_error, Result},
};
use rusqlite::{params, Connection, OptionalExtension};
use serde_json::{json, Value};

static FULL_SCHEMA_READY: std::sync::OnceLock<
    std::sync::Mutex<std::collections::HashSet<(std::path::PathBuf, u64, i64)>>,
> = std::sync::OnceLock::new();

pub(super) fn schema(c: &Connection) -> Result<()> {
    schema_sqlite(c).map_err(sql_error)
}
pub(super) fn schema_sqlite(c: &Connection) -> rusqlite::Result<()> {
    let file_path = c
        .path()
        .filter(|path| !path.is_empty())
        .map(std::path::PathBuf::from);
    if let Some(path) = file_path.as_deref() {
        let key = (
            path.to_path_buf(),
            store::file_ino(path),
            store::schema_version(c)?,
        );
        if store::schema_cached(&FULL_SCHEMA_READY, &key) {
            return Ok(());
        }
    }
    let gate = file_path
        .as_deref()
        .map(crate::canonical_journal::sqlite_write_gate);
    let _turn = gate.as_deref().map(super::full::turn);
    c.execute_batch("
      CREATE TABLE IF NOT EXISTS card_full_log(seq INTEGER PRIMARY KEY AUTOINCREMENT,world TEXT NOT NULL,command TEXT NOT NULL,at INTEGER NOT NULL);
      CREATE INDEX IF NOT EXISTS card_full_log_world ON card_full_log(world,seq);
      CREATE INDEX IF NOT EXISTS card_full_log_actor_plays ON card_full_log(world,json_extract(command,'$.actor')) WHERE json_extract(command,'$.op')='play';
      CREATE TABLE IF NOT EXISTS card_full_checkpoints(world TEXT PRIMARY KEY,seq INTEGER NOT NULL,state TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS card_full_plays(id TEXT PRIMARY KEY,world TEXT NOT NULL,actor INTEGER NOT NULL,user TEXT NOT NULL,room TEXT NOT NULL,command TEXT NOT NULL,status TEXT NOT NULL,created INTEGER NOT NULL,until_at INTEGER NOT NULL DEFAULT 0,result TEXT NOT NULL DEFAULT '{}',narrative TEXT NOT NULL DEFAULT '{}',retries INTEGER NOT NULL DEFAULT 0);
      CREATE INDEX IF NOT EXISTS card_full_plays_room ON card_full_plays(world,room,status,created);
      CREATE INDEX IF NOT EXISTS card_full_plays_user ON card_full_plays(user,created);
      CREATE INDEX IF NOT EXISTS card_full_plays_created ON card_full_plays(created);
      CREATE INDEX IF NOT EXISTS card_full_plays_status ON card_full_plays(world,status,created);
      CREATE INDEX IF NOT EXISTS card_full_plays_actor ON card_full_plays(world,actor,status,created);
      CREATE TABLE IF NOT EXISTS card_full_sync(world TEXT NOT NULL,user TEXT NOT NULL,chain TEXT NOT NULL,PRIMARY KEY(world,user));
      CREATE TABLE IF NOT EXISTS card_full_scenes(seq INTEGER PRIMARY KEY AUTOINCREMENT,world TEXT NOT NULL,room TEXT NOT NULL,play TEXT NOT NULL UNIQUE,content TEXT NOT NULL);
      CREATE INDEX IF NOT EXISTS card_full_scenes_room ON card_full_scenes(world,room,seq);
      CREATE TABLE IF NOT EXISTS card_full_packs(hash TEXT PRIMARY KEY,revision TEXT NOT NULL,content TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS card_full_rules(seq INTEGER PRIMARY KEY AUTOINCREMENT,version TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS card_full_elysium_receipts(world TEXT NOT NULL,resident TEXT NOT NULL,scattered INTEGER NOT NULL,returned INTEGER,PRIMARY KEY(world,resident));
    ")?;
    if let Some(path) = file_path {
        let key = (
            path.clone(),
            store::file_ino(&path),
            store::schema_version(c)?,
        );
        store::remember_schema(&FULL_SCHEMA_READY, key);
    }
    Ok(())
}
// A version names its bundle's hash, so it carries no order. The store keeps
// the order the servers started in: the last one to start holds the newest rules.
fn newest_rules(c: &Connection) -> Result<Option<String>> {
    c.query_row(
        "SELECT version FROM card_full_rules ORDER BY seq DESC LIMIT 1",
        [],
        |r| r.get(0),
    )
    .optional()
    .map_err(sql_error)
}
/// Record this server's rules as the newest. Run once as the server starts.
pub(super) fn arrive(c: &Connection) -> Result<()> {
    if newest_rules(c)?.as_deref() != Some(engine::version()) {
        c.execute(
            "INSERT INTO card_full_rules(version) VALUES(?)",
            [engine::version()],
        )
        .map_err(sql_error)?;
    }
    Ok(())
}
// A world on other rules is older unless a later server has started.
fn older(c: &Connection) -> Result<bool> {
    Ok(newest_rules(c)?.is_none_or(|newest| newest == engine::version()))
}
fn checkpoint(c: &Connection, id: &str, w: &World, seq: i64) -> Result<()> {
    c.execute("INSERT INTO card_full_checkpoints(world,seq,state) VALUES(?,?,?) ON CONFLICT(world) DO UPDATE SET seq=excluded.seq,state=excluded.state",params![id,seq,serde_json::to_string(w).map_err(sql_error)?]).map_err(sql_error)?;
    Ok(())
}
pub(super) fn name_seed(c: &Connection, id: &str) -> Result<u32> {
    let seed: Option<i64> = c
        .query_row(
            "SELECT json_extract(state,'$.game.run.seed') FROM card_full_checkpoints WHERE world=?",
            [id],
            |r| r.get(0),
        )
        .optional()
        .map_err(sql_error)?
        .flatten();
    Ok(seed
        .and_then(|s| u32::try_from(s).ok())
        .unwrap_or_else(|| run_seed(id)))
}
pub(super) fn seed(c: &Connection, id: &str, w: &World, reason: &str, now: i64) -> Result<()> {
    if w.pack.is_some() {
        content::save(c)?;
    }
    c.execute(
        "INSERT INTO card_full_log(world,command,at) VALUES(?,?,?)",
        params![
            id,
            json!({"op":"seed","reason":reason,"state":w}).to_string(),
            now
        ],
    )
    .map_err(sql_error)?;
    checkpoint(c, id, w, c.last_insert_rowid())
}
pub(super) fn replay(
    c: &Connection,
    id: &str,
    mut seq: i64,
    mut state: Option<World>,
    mut apply: impl FnMut(i64, &mut World, &Value) -> Result<()>,
) -> Result<(i64, Option<World>)> {
    if let Some(pack) = state.as_ref().and_then(|w| w.pack.as_deref()) {
        content::preload(c, pack)?;
    }
    let mut q = c
        .prepare("SELECT seq,command FROM card_full_log WHERE world=? AND seq>? ORDER BY seq")
        .map_err(sql_error)?;
    let rows = q
        .query_map(params![id, seq], |r| {
            Ok((r.get::<_, i64>(0)?, r.get::<_, String>(1)?))
        })
        .map_err(sql_error)?;
    for row in rows {
        let (s, text) = row.map_err(sql_error)?;
        let mut command: Value = serde_json::from_str(&text).map_err(sql_error)?;
        take_surface(&mut command);
        if command["op"] == "seed" {
            if state.is_some() {
                return Err("This world's history needs attention.".into());
            }
            let seeded: World =
                serde_json::from_value(command["state"].clone()).map_err(sql_error)?;
            if let Some(pack) = seeded.pack.as_deref() {
                content::preload(c, pack)?;
            }
            state = Some(seeded);
        } else {
            let pack = match command["op"].as_str() {
                Some("repack") => command["to"].as_str(),
                _ => command["pack"].as_str(),
            };
            if let Some(pack) = pack {
                content::preload(c, pack)?;
            }
            apply(
                s,
                state
                    .as_mut()
                    .ok_or("This world's history needs its first record.")?,
                &command,
            )?;
        }
        seq = s;
    }
    Ok((seq, state))
}

pub(super) fn view_readonly(
    c: &mut Connection,
    id: &str,
    u: &str,
    cursor: Option<&str>,
    now: i64,
) -> Result<Option<Value>> {
    let tx = c.transaction().map_err(sql_error)?;
    super::full::retire::open(&tx, id)?;
    store::exists(&tx, id)?;
    let sql = "SELECT seq,state FROM card_full_checkpoints WHERE world=?";
    let Some((seq, state)): Option<(i64, String)> = tx
        .query_row(sql, [id], |r| Ok((r.get(0)?, r.get(1)?)))
        .optional()
        .map_err(sql_error)?
    else {
        return Ok(None);
    };
    let behind: bool = tx
        .query_row(
            "SELECT EXISTS(SELECT 1 FROM card_full_log WHERE world=? AND seq>?)",
            params![id, seq],
            |r| r.get(0),
        )
        .map_err(sql_error)?;
    let w: World = serde_json::from_str(&state).map_err(sql_error)?;
    if behind || w.version != engine::version() || w.pack.as_deref() != Some(content::current()) {
        return Ok(None);
    }
    if super::grave_ritual::pending(&tx, &w.game)?.is_some() {
        return Ok(None);
    }
    if super::full::lobby::due(&tx, id, now)? || expire_due(&tx, id, &w, now)? {
        return Ok(None);
    }
    let snap = snapshot_world(&tx, id, u, &w, now)?;
    super::sync::respond(&tx, id, u, snap, cursor, true)
}

pub(super) fn world(c: &Connection, id: &str, now: i64) -> Result<World> {
    store::exists(c, id)?;
    if floor::below(c, id)? {
        return Err(floor::CLOSED.into());
    }
    let cached: Option<(i64, String)> = c
        .query_row(
            "SELECT seq,state FROM card_full_checkpoints WHERE world=?",
            [id],
            |r| Ok((r.get(0)?, r.get(1)?)),
        )
        .optional()
        .map_err(sql_error)?;
    let (seq, state) = match cached {
        Some((seq, state)) => (
            seq,
            Some(serde_json::from_str::<World>(&state).map_err(sql_error)?),
        ),
        None => (0, None),
    };
    let checkpoint_seq = seq;
    // Rows written under other rules cannot be replayed: the world opens as
    // its checkpoint holds it and upgrades from there.
    let mut skipped = 0;
    let (seq, state) = replay(c, id, seq, state, |_, world, command| {
        if world.version == engine::version() {
            return world.apply(command).map(|_| ());
        }
        skipped += 1;
        Ok(())
    })?;
    if let Some(mut w) = state {
        if w.version != engine::version() {
            if !older(c)? {
                return Err(engine::UPDATING.into());
            }
            if skipped > 0 {
                tracing::warn!(world = id, skipped, from = %w.version, "skipped journal rows written under other rules");
            }
            let from = w.version.clone();
            let mut upgrade =
                json!({"op":"upgrade", "from":from, "to":engine::version(), "seed":run_seed(id)});
            content::save(c)?;
            upgrade["pack"] = json!(content::current());
            commit(c, id, &mut w, upgrade, now)?;
        } else if w.pack.as_deref() != Some(content::current()) {
            content::save(c)?;
            let repack = json!({"op":"repack", "from":w.pack, "to":content::current(), "revision":content::REVISION});
            commit(c, id, &mut w, repack, now)?;
        } else if seq > checkpoint_seq {
            checkpoint(c, id, &w, seq)?;
        }
        if let Some(chain) = super::grave_ritual::pending(c, &w.game)? {
            let command = json!({"op":"grave_ritual","offerings":chain});
            w.apply(&command)?;
            record(c, id, &w, &command, now)?;
        }
        return Ok(w);
    }
    Err(floor::CLOSED.into())
}
pub(super) fn commit(
    c: &Connection,
    id: &str,
    w: &mut World,
    command: Value,
    now: i64,
) -> Result<Value> {
    let (mut result, scene) = commit_play(c, id, w, command, None, now)?;
    if let Some(scene) = scene {
        match super::narrator::context(&scene) {
            Ok(context) => result["context"] = context,
            Err(error) => {
                tracing::error!(error = %error, "the narrator could not describe a committed play")
            }
        }
    }
    Ok(result)
}

pub(super) fn record(
    c: &Connection,
    id: &str,
    w: &World,
    command: &Value,
    now: i64,
) -> Result<i64> {
    c.execute(
        "INSERT INTO card_full_log(world,command,at) VALUES(?,?,?)",
        params![id, command.to_string(), now],
    )
    .map_err(sql_error)?;
    let seq = c.last_insert_rowid();
    checkpoint(c, id, w, seq)?;
    Ok(seq)
}

pub(super) fn commit_play(
    c: &Connection,
    id: &str,
    w: &mut World,
    mut command: Value,
    revealed: Option<Value>,
    now: i64,
) -> Result<(Value, Option<Value>)> {
    let surface = take_surface(&mut command);
    let before = super::grave_ritual::level(&w.game);
    let result = w.apply(&command)?;
    if command["op"] == "play" {
        super::grave_ritual::played(c, &mut w.game, before, &mut command)?;
        super::art_dynamic::enqueue_earned(c, &result["earnedTierArt"])?;
    }
    if let Some(surface) = surface {
        command["surface"] = surface;
    }

    if command["op"] == "play" && super::full::lobby::mode(c, id)?.is_some() {
        let actor = actor_index(command["actor"].as_str().unwrap_or_default())?;
        super::scores::record(c, id, actor, &result)?;
    }
    let seq = record(c, id, w, &command, now)?;
    // The play is already journaled, so narrator work must not return an error here.
    let mut scene_req = None;
    if command["op"] == "play" {
        let Ok(a) = actor_index(command["actor"].as_str().unwrap_or_default()) else {
            return Ok((result, None));
        };
        // Passkeys retain all upgrades from a play, including gifts or trades to other travelers (#1873).
        for seat in 0..8 {
            let kept = super::bindings::holder(c, id, seat).and_then(|holder| match holder {
                Some(user) => super::bindings::record_upgrades(c, &user, seat, &w.game)
                    .and_then(|()| super::fates::record(c, &user, seat, &w.game)),
                None => Ok(()),
            });
            if let Err(error) = kept {
                tracing::error!(error = %error, "could not keep an avatar's upgrades")
            }
        }
        if let Err(error) = super::unlocks::record(c, id, &result, seq) {
            tracing::error!(%error,"could not record an unlock");
        }
        let mut scene = w.request("context", a);
        scene["action"] = command["action"].clone();
        if let Some(revealed) = revealed {
            scene["revealed"] = revealed;
        }
        scene_req = Some(scene);
    }
    Ok((result, scene_req))
}

pub(super) fn trim_narrative(scene: &Value, room: &str, failed: bool) -> String {
    let mut kept = serde_json::Map::new();
    if room == "elysium-void-001" {
        if let Some(events) = scene.get("events") {
            kept.insert("events".into(), events.clone());
        }
    }
    if !failed {
        if let Some(actor) = scene.get("actor") {
            kept.insert("actor".into(), actor.clone());
        }
        if scene["opening"] == true {
            kept.insert("opening".into(), json!(true));
        }
        let mini: serde_json::Map<String, Value> =
            ["resting", "speakers", "scenery", "focus", "residents"]
                .into_iter()
                .filter_map(|k| scene["context"].get(k).map(|v| (k.into(), v.clone())))
                .collect();
        if !mini.is_empty() {
            kept.insert("context".into(), Value::Object(mini));
        }
    }
    Value::Object(kept).to_string()
}
fn expire_due(c: &Connection, id: &str, w: &World, now: i64) -> Result<bool> {
    let mut q = c
        .prepare("SELECT actor FROM card_members WHERE world=? AND seen<?")
        .map_err(sql_error)?;
    let stale: Vec<usize> = q
        .query_map(params![id, now - 60_000], |r| r.get(0))
        .map_err(sql_error)?
        .collect::<std::result::Result<_, _>>()
        .map_err(sql_error)?;
    let pending = "SELECT EXISTS(SELECT 1 FROM card_full_plays WHERE world=? AND actor=? AND status IN ('waiting','retry'))";
    for a in stale {
        if a >= 8
            || w.present[a] == 1
            || c.query_row(pending, params![id, a], |r| r.get::<_, bool>(0))
                .map_err(sql_error)?
        {
            return Ok(true);
        }
    }
    let due = "SELECT EXISTS(SELECT 1 FROM card_full_plays WHERE world=? AND status='working' AND until_at<?) OR EXISTS(SELECT 1 FROM card_full_plays WHERE world=? AND status='playing' AND until_at<=?)";
    c.query_row(due, params![id, now, id, now], |r| r.get(0))
        .map_err(sql_error)
}

// Runs `f` in a savepoint: a failure rolls back what it wrote.
pub(super) fn guard<T>(c: &Connection, f: impl FnOnce() -> Result<T>) -> Result<T> {
    c.execute_batch("SAVEPOINT guard").map_err(sql_error)?;
    let out = f();
    let end = if out.is_ok() {
        "RELEASE guard"
    } else {
        "ROLLBACK TO guard; RELEASE guard"
    };
    c.execute_batch(end).map_err(sql_error)?;
    out
}
pub(super) fn expire(c: &Connection, id: &str, w: &mut World, now: i64) -> Result<()> {
    let mut q = c
        .prepare("SELECT actor FROM card_members WHERE world=? AND seen<?")
        .map_err(sql_error)?;
    let stale = q
        .query_map(params![id, now - 60_000], |r| r.get::<_, usize>(0))
        .map_err(sql_error)?
        .collect::<std::result::Result<Vec<_>, _>>()
        .map_err(sql_error)?;
    for a in stale {
        if a >= 8 {
            return Err("This world's avatar claims need attention.".into());
        }
        if w.present[a] == 1 {
            let mut left = w.clone();
            let out = guard(c, || {
                commit(
                    c,
                    id,
                    &mut left,
                    json!({"op":"leave","actor":actor_id(a)}),
                    now,
                )
            });
            match out {
                Ok(_) => *w = left,
                Err(e) if super::full::is_infrastructure_error(&e) => return Err(e),
                Err(_) => continue,
            }
        }
        c.execute("UPDATE card_full_plays SET status='cancelled',narrative=CASE WHEN json_extract(narrative,'$.opening')=1 THEN narrative ELSE '{}' END WHERE world=? AND actor=? AND status IN ('waiting','retry')",params![id,a]).map_err(sql_error)?;
    }
    silence_working(c, id, None, now)?;
    c.execute("UPDATE card_full_plays SET status='done' WHERE world=? AND status='playing' AND until_at<=?",params![id,now]).map_err(sql_error)?;
    Ok(())
}
pub(super) fn silence_working(
    c: &Connection,
    id: &str,
    actor: Option<usize>,
    now: i64,
) -> Result<()> {
    let mut q=c.prepare("SELECT id,room,result FROM card_full_plays WHERE world=?1 AND status='working' AND ((?2 IS NULL AND until_at<?3) OR actor=?2)").map_err(sql_error)?;
    let interrupted = q
        .query_map(params![id, actor, now], |r| {
            Ok((
                r.get::<_, String>(0)?,
                r.get::<_, String>(1)?,
                r.get::<_, String>(2)?,
            ))
        })
        .map_err(sql_error)?
        .collect::<std::result::Result<Vec<_>, _>>()
        .map_err(sql_error)?;
    // Interrupted speech stays silent, with "…" in the view and no retry.
    for (play, room, text) in interrupted {
        let mut scene: Value = serde_json::from_str(&text).map_err(sql_error)?;
        let voices = scene["actor"]
            .as_str()
            .and_then(|actor| actor_index(actor).ok())
            .map(|actor| super::full_speech::voices(&scene, actor))
            .unwrap_or_default();
        if let Some(seq) = scene["events"].as_array().and_then(|events| {
            events
                .iter()
                .filter_map(|e| e["seq"].as_f64())
                .reduce(f64::max)
        }) {
            scene["after"] = json!(seq);
        }
        let kept = trim_narrative(&scene, &room, true);
        for key in ["context", "profiles", "events"] {
            scene
                .as_object_mut()
                .ok_or("The scene needs attention.")?
                .remove(key);
        }
        scene["lines"] = json!([]);
        if !voices.is_empty() {
            scene["silent"] = json!(voices);
        }
        scene["failed"] = json!(true);
        scene["starts_at"] = json!(now);
        scene["until_at"] = json!(now);
        c.execute(
            "INSERT OR IGNORE INTO card_full_scenes(world,room,play,content) VALUES(?,?,?,?)",
            params![id, room, play, scene.to_string()],
        )
        .map_err(sql_error)?;
        c.execute(
            "UPDATE card_full_plays SET status='done',result=?,narrative=? WHERE id=?",
            params![scene.to_string(), kept, play],
        )
        .map_err(sql_error)?;
        // Late words for this play are dropped; its voices show "…".
        let end = if actor.is_some() {
            "superseded"
        } else {
            "expired"
        };
        tracing::warn!(feature = "card_voice", %play, voices = voices.len(), end, "shared card words gave way");
        crate::routes::card_game::narrative::voice_scenes::shared(end, voices.len());
    }
    Ok(())
}
#[cfg(test)]
pub(super) fn snapshot(c: &Connection, id: &str, user: &str, now: i64) -> Result<Value> {
    let w = world(c, id, now)?;
    snapshot_world(c, id, user, &w, now)
}
pub(super) fn snapshot_world(
    c: &Connection,
    id: &str,
    user: &str,
    w: &World,
    now: i64,
) -> Result<Value> {
    let actor = store::member(c, id, user)?;
    let mode = super::full::lobby::mode(c, id)?;
    let expires = super::full::lobby::deadline(c, id, user)?;
    if mode.as_deref() == Some("solo") && actor.is_none() {
        return Err("This solo game belongs to another player.".into());
    }
    if mode.as_deref() == Some("worlds")
        && (actor.is_none()
            || expires.is_none_or(|t| t <= now)
            || !super::full::installs::active(c, id)?)
    {
        return Ok(
            json!({"id":id,"actor":null,"mode":"worlds","expiresAt":null,"now":now,"seed":name_seed(c,id)?,"version":w.version}),
        );
    }
    // An owner can free even a released bound avatar (#1825). `holders` omits account IDs.
    let bound = super::bindings::bound(c, id)?;
    let holders = super::bindings::holders(c, id)?;
    let owner = super::bindings::owner(c, id, user)?;
    let Some(a) = actor else {
        let mine = super::bindings::mine(c, id, user)?.map(actor_id);
        // The seed names the world on a friend's link (#1877).
        let seed = name_seed(c, id)?;
        let gift = super::unlocks::gift(c, id, w, user)?.map(actor_id);
        return Ok(
            json!({"id":id,"actor":null,"claimed":w.claimed,"bound":bound,"holders":holders,"mine":mine,"owner":owner,"seed":seed,"gift":gift,"now":now,"version":w.version}),
        );
    };
    let a = usize::try_from(a)
        .ok()
        .filter(|a| *a < 8)
        .ok_or("The avatar claim needs attention.")?;
    let room = w.room(a)?;
    let here = w.present[a] == 1;
    let projected = w.project(a)?;
    // Only this avatar's committed plays count, even after their scenes leave recent history.
    let music_started: bool = c
        .query_row(
            "SELECT EXISTS(SELECT 1 FROM card_full_log WHERE world=? AND json_extract(command,'$.actor')=? AND json_extract(command,'$.op')='play')",
            params![id, actor_id(a)],
            |r| r.get(0),
        )
        .map_err(sql_error)?;
    let mut q=c.prepare("SELECT id,actor,status,retries,coalesce(json_extract(narrative,'$.opening'),0) FROM card_full_plays WHERE world=? AND (room=? OR actor=?) AND status IN ('waiting','retry','working','playing') ORDER BY created,id").map_err(sql_error)?;
    let queue=q.query_map(params![id,room,a],|r|Ok(json!({"id":r.get::<_,String>(0)?,"actor":actor_id(r.get::<_,usize>(1)?),"status":r.get::<_,String>(2)?,"attempt":r.get::<_,i32>(3)?,"opening":r.get::<_,bool>(4)?}))).map_err(sql_error)?.collect::<std::result::Result<Vec<_>,_>>().map_err(sql_error)?;
    // Retain 100 action scene references, including silent plays, to voice older visible words.
    let mut q=c.prepare("SELECT content FROM card_full_scenes WHERE world=? AND room=? ORDER BY seq DESC LIMIT 100").map_err(sql_error)?;
    let history = if here {
        q.query_map(params![id, room], |r| r.get::<_, String>(0))
            .map_err(sql_error)?
            .map(|r| serde_json::from_str::<Value>(&r.map_err(sql_error)?).map_err(sql_error))
            .collect::<Result<Vec<_>>>()?
    } else {
        vec![]
    };
    let nudge: Option<usize> = c
        .query_row(
            "SELECT sender FROM card_nudges WHERE world=? AND target=? AND at>?",
            params![id, a, now - 15_000],
            |r| r.get(0),
        )
        .optional()
        .map_err(sql_error)?;
    let recent: Option<(String, String)> = c.query_row(
        "SELECT id,result FROM card_full_plays WHERE world=? AND actor=? AND user=? AND status IN ('failed','cancelled') ORDER BY created DESC,rowid DESC LIMIT 1",
        params![id,a,user], |r| Ok((r.get(0)?, r.get(1)?))).optional().map_err(sql_error)?;
    let notice = recent
        .as_ref()
        .and_then(|(_, s)| serde_json::from_str::<Value>(s).ok())
        .and_then(|s| s["error"].as_str().map(str::to_owned));
    let notice_code = notice.as_deref().and_then(super::refusal_code);
    Ok(
        json!({"id":id,"mode":mode,"expiresAt":expires,"version":w.version,"actor":actor_id(a),"music_started":music_started,"claimed":w.claimed,"bound":bound,"holders":holders,"owner":owner,"present":w.present,"world":projected["world"],"actions":projected["actions"],"exits":projected["exits"],"queue":if here{queue}else{vec![]},"history":history,"nudge":nudge.filter(|a|*a<8).map(actor_id),"now":now,"notice":notice,"notice_code":notice_code,"notice_play":recent.map(|r| r.0),"reveal_groups":true}),
    )
}
pub(super) struct PlayRequest<'a> {
    pub action: Value,
    pub key: &'a str,
    pub revealed: Option<&'a [String]>,
    pub surface: &'a str,
}

fn take_surface(command: &mut Value) -> Option<Value> {
    command.as_object_mut()?.remove("surface")
}

pub(super) fn take_revealed(command: &mut Value) -> Option<Value> {
    command.as_object_mut()?.remove("revealed")
}

pub(super) fn pending_plays(c: &Connection, id: &str) -> Result<bool> {
    c.query_row("SELECT EXISTS(SELECT 1 FROM card_full_plays WHERE world=? AND status IN ('waiting','retry'))",[id], |r| r.get(0)).map_err(sql_error)
}

pub(super) const COMMAND_BYTES: usize = 32 * 1024;
const MAX_REVEALS: usize = 1024;

pub(super) fn read_reveals<'de, D: serde::Deserializer<'de>>(
    d: D,
) -> std::result::Result<Option<Vec<String>>, D::Error> {
    use serde::{de::Error, Deserialize};
    #[derive(Deserialize)]
    #[serde(untagged)]
    enum Reveals {
        List(Vec<String>),
        Groups(std::collections::BTreeMap<String, Vec<String>>),
    }
    match Option::<Reveals>::deserialize(d)? {
        None => Ok(None),
        Some(Reveals::List(ids)) => Ok(Some(ids)),
        Some(Reveals::Groups(groups)) => {
            let mut ids = Vec::new();
            for (prefix, suffixes) in groups {
                if prefix.len() >= 128 || ids.len() + suffixes.len() > MAX_REVEALS {
                    return Err(D::Error::custom("Choose valid revealed cards."));
                }
                ids.extend(suffixes.iter().map(|suffix| format!("{prefix}{suffix}")));
            }
            Ok(Some(ids))
        }
    }
}

fn valid_reveal(ids: &[String]) -> bool {
    ids.len() <= MAX_REVEALS
        && ids
            .iter()
            .all(|id| id.len() < 128 && crate::routes::card_game::narrative::known_card(id))
        && ids.iter().collect::<std::collections::BTreeSet<_>>().len() == ids.len()
}
/// Record a rejection or check its separate per-user budget, sized to the queued-play minute limit.
fn rejections(user: &str, record: bool) -> bool {
    use crate::rate_limit::{RateLimit, RateLimiter};
    use std::{
        sync::{Mutex, OnceLock, PoisonError},
        time::{Duration, Instant},
    };
    const LIMIT: RateLimit = RateLimit {
        max_hits: 24,
        window: Duration::from_secs(60),
    };
    static LIMITS: OnceLock<Mutex<RateLimiter>> = OnceLock::new();
    let mut limits = LIMITS
        .get_or_init(Default::default)
        .lock()
        .unwrap_or_else(PoisonError::into_inner);
    let key = format!("full-reject:{user}");
    if record {
        limits.allow(key, LIMIT, Instant::now());
        false
    } else {
        limits.spent(&key, LIMIT, Instant::now())
    }
}

pub(super) fn enqueue(
    c: &Connection,
    id: &str,
    user: &str,
    w: &World,
    a: usize,
    play: PlayRequest<'_>,
    now: i64,
) -> Result<()> {
    let PlayRequest {
        action,
        key,
        revealed,
        surface,
    } = play;
    if revealed.is_some_and(|ids| !valid_reveal(ids)) {
        return Err("Choose valid revealed cards.".into());
    }
    let mut command = json!({"op":"play","actor":actor_id(a),"action":action});
    command["surface"] = json!(surface);
    let old: Option<(String, String, String)> = c
        .query_row(
            "SELECT world,user,command FROM card_full_plays WHERE id=?",
            [key],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
        )
        .optional()
        .map_err(sql_error)?;
    if let Some((world, owner, prior)) = old {
        let mut prior: Value = serde_json::from_str(&prior).map_err(sql_error)?;
        take_revealed(&mut prior);
        return if world == id && owner == user && prior == command {
            Ok(())
        } else {
            Err("Use a fresh play request.".into())
        };
    }
    let (minute,hour):(i32,i32)=c.query_row("SELECT coalesce(sum(created>?),0),count(*) FROM card_full_plays WHERE user=? AND created>?",params![now-60_000,user,now-3_600_000],|r|Ok((r.get(0)?,r.get(1)?))).map_err(sql_error)?;
    let total: i32 = c
        .query_row(
            "SELECT count(*) FROM card_full_plays WHERE created>?",
            [now - 3_600_000],
            |r| r.get(0),
        )
        .map_err(sql_error)?;
    if minute >= 24 || hour >= 240 || total >= 1200 {
        return Err("The table is resting for a moment. Try your play shortly.".into());
    }
    let pending:i32=c.query_row("SELECT count(*) FROM card_full_plays WHERE world=? AND actor=? AND status IN ('waiting','retry')",params![id,a],|r|r.get(0)).map_err(sql_error)?;
    if pending > 0 {
        return Err("Your play is already at the table.".into());
    }
    // Rejected plays leave no queue row, so budget probes that hold the shared writer lock separately.
    if rejections(user, false) {
        return Err("The table is resting for a moment. Try your play shortly.".into());
    }
    let mut probe = w.clone();
    let surface_field = take_surface(&mut command);
    let probe_result = probe.apply(&command);
    if let Some(surface) = surface_field {
        command["surface"] = surface;
    }
    if let Err(error) = probe_result {
        rejections(user, true);
        return Err(error);
    }
    silence_working(c, id, Some(a), now)?;
    c.execute(
        "UPDATE card_full_plays SET status='done' WHERE world=? AND actor=? AND status='playing'",
        params![id, a],
    )
    .map_err(sql_error)?;
    let room = w.room(a)?;
    let count:i32=c.query_row("SELECT count(*) FROM card_full_plays WHERE world=? AND room=? AND status IN ('waiting','retry','working','playing')",params![id,room],|r|r.get(0)).map_err(sql_error)?;
    if count >= 4 {
        return Err("Four plays are at the table. Yours can follow shortly.".into());
    }
    // The queue keeps the first reveal snapshot until the worker removes it before rules and journaling.
    if let Some(revealed) = revealed {
        command["revealed"] = json!(revealed);
    }
    c.execute("INSERT INTO card_full_plays(id,world,actor,user,room,command,status,created) VALUES(?,?,?,?,?,?,'waiting',?)",params![key,id,a,user,room,command.to_string(),now]).map_err(sql_error)?;
    Ok(())
}
#[cfg(test)]
mod tests {
    use super::*;
    const T: i64 = 1_000_000;
    fn opened(version: &str, then: Option<Value>) -> Result<World> {
        opened_after(version, then, None)
    }
    fn opened_after(version: &str, then: Option<Value>, later: Option<&str>) -> Result<World> {
        let path =
            std::env::temp_dir().join(format!("card-newer-{}.sqlite", crate::random_hex(12)));
        let c = store::open(&path).unwrap();
        schema(&c).unwrap();
        arrive(&c).unwrap();
        if let Some(later) = later {
            c.execute("INSERT INTO card_full_rules(version) VALUES(?)", [later])
                .unwrap();
        }
        let id = "a".repeat(48);
        store::create(&c, &id, "ann", T).unwrap();
        let mut w = World::create(None).unwrap();
        w.version = version.into();
        seed(&c, &id, &w, "test-create", T).unwrap();
        if let Some(command) = then {
            c.execute(
                "INSERT INTO card_full_log(world,command,at) VALUES(?,?,?)",
                params![id, command.to_string(), T],
            )
            .unwrap();
        }
        let opened = world(&c, &id, T + 1);
        let _ = std::fs::remove_file(path);
        opened
    }
    #[test]
    fn other_rules_upgrade_unless_a_later_server_started_and_old_ones_are_closed() {
        let other = "full-card-world/0123456789abcdef";
        let closed = floor::CLOSED;
        let play = json!({"op":"release","actor":"mara"});
        for version in [other, "full-card-world/236"] {
            for then in [None, Some(play.clone())] {
                assert_eq!(opened(version, then).unwrap().version, engine::version());
            }
            assert_eq!(
                opened_after(version, None, Some(other)).unwrap_err(),
                engine::UPDATING
            );
        }
        let upgrade = json!({"op":"upgrade","from":engine::version(),"to":other,"seed":1});
        assert_eq!(
            opened(engine::version(), Some(upgrade)).unwrap_err(),
            engine::UPDATING
        );
        assert_eq!(opened("full-card-world/1", None).unwrap_err(), closed);
        assert_eq!(opened("full-card-world/235", None).unwrap_err(), closed);
        assert_eq!(opened("full-card-world/x", None).unwrap_err(), closed);
        assert_eq!(opened("other-world/999", None).unwrap_err(), closed);
        assert!(opened(engine::version(), None).is_ok());
    }

    #[test]
    fn plays_indexes_exist_and_trimmed_narrative_drops_bloat() {
        let path = std::env::temp_dir().join(format!("card-idx-{}.sqlite", crate::random_hex(12)));
        let c = store::open(&path).unwrap();
        schema(&c).unwrap();
        let sql = "SELECT count(*) FROM sqlite_master WHERE type='index' AND name=?";
        for idx in ["card_full_plays_status", "card_full_plays_actor"] {
            assert_eq!(c.query_row(sql, [idx], |r| r.get::<_, i64>(0)).unwrap(), 1);
        }
        let scene = json!({"actor":"vale","opening":true,"profiles":{"huge":"x"},"events":[{"verb":"drop"}],"context":{"resting":"vale","speakers":[],"scenery":false,"entities":[1,2,3]}});
        let kept: Value = serde_json::from_str(&trim_narrative(&scene, "pond", false)).unwrap();
        let want = json!({"actor":"vale","opening":true,"context":{"resting":"vale","speakers":[],"scenery":false}});
        assert_eq!(kept, want);
        assert_eq!(trim_narrative(&scene, "pond", true), "{}");
        let void: Value =
            serde_json::from_str(&trim_narrative(&scene, "elysium-void-001", true)).unwrap();
        assert_eq!(void, json!({"events":[{"verb":"drop"}]}));
        drop(c);
        let _ = std::fs::remove_file(path);
    }

    #[test]
    fn play_wire_accepts_the_entire_catalog_and_keeps_validating_ids() {
        use super::super::full::Command;
        let ids: Vec<_> = crate::routes::card_game::narrative::shared_profiles()
            .as_object()
            .unwrap()
            .keys()
            .cloned()
            .collect();
        let wire =
            json!({"op":"play","key":"play-wire-0001","action":{"kind":"wait"},"revealed":ids});
        assert!(wire.to_string().len() < COMMAND_BYTES);
        let play: Command = serde_json::from_value(wire).unwrap();
        assert!(valid_reveal(play.revealed.as_ref().unwrap()));
        let grouped = |cards: Value| {
            serde_json::from_value::<Command>(json!({"op":"play","revealed":cards}))
                .unwrap()
                .revealed
                .unwrap()
        };
        let decoded = grouped(json!({"":["vale"],"greek-":["antigone","ismene"]}));
        assert!(valid_reveal(&decoded));
        assert_eq!(decoded, ["vale", "greek-antigone", "greek-ismene"]);
        assert!(!valid_reveal(&grouped(json!({"v":["ale"],"":["vale"]}))));
        assert!(!valid_reveal(&grouped(json!({"greek-":["missing"]}))));
    }

    #[test]
    fn polling_preserves_play_budget_and_identifies_the_latest_failure() {
        use super::super::{admit, admit_request, full_tests};
        let user = crate::random_hex(12);
        for _ in 0..120 {
            admit_request(&user, "shared-view").unwrap();
        }
        assert!(admit_request(&user, "shared-view").is_err());
        admit(&user).unwrap();
        let (path, mut c, id) = full_tests::fixture();
        full_tests::claim(&mut c, &id, 0);
        assert!(!pending_plays(&c, &id).unwrap());
        for play in ["one", "two"] {
            c.execute("INSERT INTO card_full_plays(id,world,actor,user,room,command,status,created) VALUES(?,?,0,'user0','station','{}','waiting',1)",params![play,id]).unwrap();
            assert!(pending_plays(&c, &id).unwrap());
            c.execute(
                "UPDATE card_full_plays SET status='failed',result=? WHERE id=?",
                params![json!({"error":"Same refusal"}).to_string(), play],
            )
            .unwrap();
            assert!(!pending_plays(&c, &id).unwrap());
            let view = snapshot(&c, &id, "user0", super::super::now()).unwrap();
            assert_eq!(view["notice_play"], play);
            assert_eq!(view["notice"], "Same refusal");
        }
        drop(c);
        let _ = std::fs::remove_file(path);
    }
}
