//! Public seats are fixed leases. Presence can change without moving a deadline.
use super::*;
use axum::extract::Query;
use rusqlite::Connection;

pub(super) const DAY: i64 = 86_400_000;
pub(in crate::card_shared) fn schema(c: &Connection) -> rusqlite::Result<()> {
    c.execute_batch(
        "
       CREATE TABLE IF NOT EXISTS card_rooms(
         world TEXT PRIMARY KEY, mode TEXT NOT NULL CHECK(mode IN ('solo','worlds')),
         solo_user TEXT UNIQUE, CHECK((mode='solo')=(solo_user IS NOT NULL)));
       CREATE TABLE IF NOT EXISTS card_room_claims(
         world TEXT NOT NULL, actor INTEGER NOT NULL CHECK(actor BETWEEN 0 AND 7),
         user TEXT NOT NULL, expires INTEGER NOT NULL,
         PRIMARY KEY(world,actor), UNIQUE(world,user), UNIQUE(user,actor));
       CREATE INDEX IF NOT EXISTS card_room_deadline ON card_room_claims(expires);
    ",
    )
}

pub(in crate::card_shared) fn mode(c: &Connection, id: &str) -> Result<Option<String>> {
    if guild::owned(c, id)? {
        return Ok(Some("worlds".into()));
    }
    c.query_row("SELECT mode FROM card_rooms WHERE world=?", [id], |r| {
        r.get(0)
    })
    .optional()
    .map_err(sql_error)
}
pub(in crate::card_shared) fn deadline(c: &Connection, id: &str, u: &str) -> Result<Option<i64>> {
    c.query_row(
        "SELECT expires FROM card_room_claims WHERE world=? AND user=?",
        [id, u],
        |r| r.get(0),
    )
    .optional()
    .map_err(sql_error)
}
pub(in crate::card_shared) fn due(c: &Connection, id: &str, t: i64) -> Result<bool> {
    c.query_row(
        "SELECT EXISTS(SELECT 1 FROM card_room_claims WHERE world=? AND expires<=?)",
        params![id, t],
        |r| r.get(0),
    )
    .map_err(sql_error)
}

// Release, never reset. A returning visitor gets the character as the last
// traveler left it. Finish pending narration before another account can sit.
pub(super) fn expire(c: &Connection, id: &str, w: &mut World, t: i64) -> Result<()> {
    let mut q = c
        .prepare("SELECT actor FROM card_room_claims WHERE world=? AND expires<=?")
        .map_err(sql_error)?;
    let actors = q
        .query_map(params![id, t], |r| r.get::<_, usize>(0))
        .map_err(sql_error)?
        .collect::<rusqlite::Result<Vec<_>>>()
        .map_err(sql_error)?;
    for a in actors {
        if w.claimed[a] == 1 {
            store::silence_working(c, id, Some(a), t)?;
            leave(c, id, w, a, "release", t)?;
        }
        guild::unbind(c, id, w, a)?;
        c.execute(
            "DELETE FROM card_room_claims WHERE world=? AND actor=?",
            params![id, a],
        )
        .map_err(sql_error)?;
    }
    Ok(())
}

fn solo(c: &Connection, u: &str) -> Result<Option<String>> {
    c.query_row("SELECT world FROM card_rooms WHERE solo_user=?", [u], |r| {
        r.get(0)
    })
    .optional()
    .map_err(sql_error)
}

fn seats(c: &Connection, u: &str, t: i64) -> Result<Vec<Value>> {
    let mut q=c.prepare("SELECT world,actor,expires FROM card_room_claims JOIN card_active_guilds USING(world) WHERE user=? AND expires>? ORDER BY expires DESC,world").map_err(sql_error)?;
    let mut seats = vec![];
    for r in q
        .query_map(params![u, t], |r| {
            Ok((
                r.get::<_, String>(0)?,
                r.get::<_, usize>(1)?,
                r.get::<_, i64>(2)?,
            ))
        })
        .map_err(sql_error)?
    {
        let (id, a, end) = r.map_err(sql_error)?;
        seats.push(json!({"id":id,"actor":actor_id(a),"seed":store::name_seed(c,&id)?,"expiresAt":end,"mode":"worlds"}));
    }
    Ok(seats)
}

#[derive(Deserialize)]
pub(super) struct Board {
    world: Option<String>,
}
pub(super) async fn list(
    State(state): State<AppState>,
    h: HeaderMap,
    Query(query): Query<Board>,
) -> Response {
    reply(
        blocking(move || {
            let u = user(&state, &h, false)?;
            let mut c = db(&state)?;
            store::schema(&c)?;
            let tx = c.transaction().map_err(sql_error)?;
            let t = now();
            let seats = seats(&tx, &u, t)?;
            let current = seats
                .iter()
                .find(|s| s["id"].as_str() == query.world.as_deref())
                .or(seats.first())
                .and_then(|s| s["id"].as_str());
            let mut out = super::super::scores::boards(&tx, &u, current)?;
            out["servers"] = json!(installs::servers(&tx, query.world.as_deref(), &seats, t)?);
            out["installUrl"] = json!(installs::url(&tx)?);
            out["seats"] = json!(seats);
            out["solo"] = json!(solo(&tx, &u)?.map(|id| json!({"id":id,"actor":"vale"})));
            out["now"] = json!(t);
            out["unlocked"] = unlocks::ids(&tx, &u)?;
            Ok(out)
        })
        .await,
    )
}
#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub(super) struct Play {
    mode: String,
    avatar: Option<String>,
    world: Option<String>,
}

pub(super) async fn play(
    State(state): State<AppState>,
    h: HeaderMap,
    Json(request): Json<Play>,
) -> Response {
    let app = state.clone();
    let result = blocking(move || {
        let revision = super::super::revision(&app, &h, true)?;
        admit(&revision.user)?;
        let mut c = db(&app)?;
        store::schema(&c)?;
        let gate = writer(&app);
        let _turn = turn(&gate);
        let tx = c
            .transaction_with_behavior(TransactionBehavior::Immediate)
            .map_err(sql_error)?;
        revision.check(&tx).map_err(|e| e.to_string())?;
        let assigned = assign(&tx, &revision.user, request, now())?;
        tx.commit().map_err(sql_error)?;
        Ok(assigned)
    })
    .await;
    if let Ok(value) = &result {
        if let Some(id) = value["id"].as_str() {
            kick(state, id.to_owned());
        }
    }
    reply(result)
}

fn new_solo(c: &Connection, u: &str, t: i64) -> Result<(String, World)> {
    let id = crate::random_hex(24);
    let hide = unlocks::pick(c, u, &id, actor_index("vale")?)?;
    let (w, _) = with_history(super::super::full_world::run_seed(&id), &hide)?;
    c.execute(
        "INSERT INTO card_tables(id,owner,created) VALUES(?,'server:solo',?)",
        params![id, t],
    )
    .map_err(sql_error)?;
    c.execute(
        "INSERT INTO card_rooms(world,mode,solo_user) VALUES(?,'solo',?)",
        params![id, u],
    )
    .map_err(sql_error)?;
    store::seed(c, &id, &w, "lobby", t)?;
    Ok((id, w))
}

fn sit(
    c: &Connection,
    id: &str,
    w: &mut World,
    u: &str,
    a: usize,
    t: i64,
    public: bool,
) -> Result<Value> {
    bindings::claim(c, id, u, a)?;
    let cmd = claim_command(c, w, u, a)?;
    store::commit(c, id, w, cmd, t)?;
    store::commit(c, id, w, json!({"op":"enter","actor":actor_id(a)}), t)?;
    c.execute(
        "INSERT INTO card_members(world,actor,user,seen) VALUES(?,?,?,?)",
        params![id, a, u, t],
    )
    .map_err(sql_error)?;
    let until = public.then_some(t + DAY);
    if let Some(end) = until {
        c.execute(
            "INSERT INTO card_room_claims(world,actor,user,expires) VALUES(?,?,?,?)",
            params![id, a, u, end],
        )
        .map_err(sql_error)?;
    }
    opening::enqueue(c, id, u, w, a, t)?;
    Ok(
        json!({"id":id,"actor":actor_id(a),"mode":if public {"worlds"} else {"solo"},"expiresAt":until}),
    )
}

fn assign(c: &Connection, u: &str, request: Play, t: i64) -> Result<Value> {
    let vale = actor_index("vale")?;
    if request.mode == "solo" && request.avatar.is_none() && request.world.is_none() {
        if let Some(id) = solo(c, u)? {
            return Ok(json!({"id":id,"actor":"vale","mode":"solo","expiresAt":null}));
        }
        let (id, mut w) = new_solo(c, u, t)?;
        return sit(c, &id, &mut w, u, vale, t, false);
    }
    if request.mode != "worlds" {
        return Err("Choose Global or Worlds.".into());
    }
    let id = request
        .world
        .as_deref()
        .ok_or("Open the /who link in your Discord server.")?;
    if !installs::active(c, id)? {
        return Err("Open the /who link in your Discord server.".into());
    }
    let asked = request.avatar.as_deref().map(actor_index).transpose()?;
    let active = seats(c, u, t)?;
    if let Some(seat) = active.iter().find(|s| s["id"] == id) {
        if asked.is_some_and(|a| seat["actor"] != actor_id(a)) {
            return Err("You already have a character in this world.".into());
        }
        return Ok(seat.clone());
    }
    if let Some(a) = asked {
        unlocks::require(c, u, a)?;
        if active.iter().any(|s| s["actor"] == actor_id(a)) {
            return Err("You already have this character in another Discord world.".into());
        }
    }
    let mut q = c
        .prepare("SELECT world FROM card_room_claims WHERE user=? AND expires<=?")
        .map_err(sql_error)?;
    let old = q
        .query_map(params![u, t], |r| r.get::<_, String>(0))
        .map_err(sql_error)?
        .collect::<rusqlite::Result<Vec<_>>>()
        .map_err(sql_error)?;
    for id in old {
        let mut w = store::world(c, &id, t)?;
        expire(c, &id, &mut w, t)?;
    }
    let open = unlocks::unlocked(c, u)?;
    let mut order: Vec<_> = (0..8)
        .filter(|&a| {
            asked.is_none_or(|i| i == a) && !active.iter().any(|s| s["actor"] == actor_id(a))
        })
        .collect();
    order.sort_by_key(|&a| (a != vale, !open[a]));
    let mut w = store::world(c, id, t)?;
    store::expire(c, id, &mut w, t)?;
    expire(c, id, &mut w, t)?;
    for a in order {
        if w.claimed[a] != 0 {
            continue;
        }
        let mut next = w.clone();
        match store::guard(c, || sit(c, id, &mut next, u, a, t, true)) {
            Ok(v) => return Ok(v),
            Err(e) if e == super::super::seat_guard::FULL => continue,
            Err(e) => return Err(e),
        }
    }
    Err(if asked.is_some() {
        "That character is unavailable in this Discord world."
    } else {
        "No seats are available in this Discord world."
    }
    .into())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::card_shared::{
        full_tests::{body, home_action},
        store as tables,
    };
    const T: i64 = 1_000_000;
    const FIRST: &str = "100000000000000001";
    const SECOND: &str = "100000000000000002";
    fn fixture() -> Connection {
        unlocks::ENFORCED.with(|v| v.set(true));
        let mut c =
            tables::open(&std::env::temp_dir().join(format!("lobby-{}.db", crate::random_hex(12))))
                .unwrap();
        store::schema(&c).unwrap();
        installs::fixture(&mut c, &[FIRST, SECOND]).unwrap();
        guild::ensure(&c, FIRST, T).unwrap();
        c
    }
    fn join(c: &Connection, u: &str, kind: &str, avatar: Option<&str>, t: i64) -> Result<Value> {
        let target = if kind == "worlds" {
            Some(guild::ensure(c, FIRST, t)?)
        } else {
            None
        };
        join_id(c, u, kind, target, avatar, t)
    }
    fn join_id(
        c: &Connection,
        u: &str,
        kind: &str,
        world: Option<String>,
        avatar: Option<&str>,
        t: i64,
    ) -> Result<Value> {
        store::guard(c, || {
            assign(
                c,
                u,
                Play {
                    mode: kind.into(),
                    world,
                    avatar: avatar.map(String::from),
                },
                t,
            )
        })
    }
    #[test]
    fn new_players_meet_and_only_the_deadline_frees_the_character() {
        let mut c = fixture();
        let ann = join(&c, "ann", "worlds", None, T).unwrap();
        let id = ann["id"].as_str().unwrap();
        assert_eq!(ann["actor"], "vale");
        let ranks = crate::card_shared::scores::boards(&c, "ann", Some(id)).unwrap();
        assert!(ranks["worlds"]["you"]["level"].as_u64().unwrap() > 1);
        assert_eq!(ann["expiresAt"], T + DAY);
        let bob = join(&c, "bob", "worlds", None, T + 1).unwrap();
        assert_eq!(bob["id"], id);
        assert_ne!(ann["actor"], bob["actor"]);
        let rejoin = join(&c, "bob", "worlds", None, T + 2).unwrap();
        assert_eq!(rejoin["actor"], bob["actor"]);
        assert_eq!(rejoin["expiresAt"], bob["expiresAt"]);
        assert!(join(&c, "ann", "worlds", Some("mara"), T + 3).is_err());
        for op in ["claim", "release", "reset"] {
            assert!(run(&c, id, "ann", &body(op, Some("mara")), T + 4).is_err());
        }
        run(&c, id, "ann", &body("leave", None), T + 5).unwrap();
        let state = run(&c, id, "ann", &body("heartbeat", None), T + DAY - 1).unwrap();
        assert_eq!(state["expiresAt"], T + DAY);
        assert!(store::view_readonly(&mut c, id, "ann", None, T + DAY)
            .unwrap()
            .is_none());
        assert_eq!(seats(&c, "ann", T + DAY).unwrap().len(), 0);
        let ended = run(&c, id, "ann", &body("heartbeat", None), T + DAY).unwrap();
        assert_eq!(ended["actor"], Value::Null);
        assert_eq!(ended["mode"], "worlds");
        assert!(run(&c, id, "ann", &body("play", None), T + DAY).is_err());
        let replacement = join(&c, "cat", "worlds", Some("vale"), T + DAY).unwrap();
        assert_eq!(replacement["id"], id);
        assert_eq!(replacement["expiresAt"], T + DAY * 2);
        assert_eq!(
            store::snapshot(&c, id, "ann", T + DAY).unwrap()["actor"],
            Value::Null
        );
        assert_eq!(
            store::snapshot(&c, id, "bob", T + DAY).unwrap()["actor"],
            bob["actor"]
        );
        assert!(!due(&c, id, T + DAY).unwrap());
    }
    #[test]
    fn solo_and_old_saves_stay_out_of_matchmaking_and_dedupe() {
        let c = fixture();
        let a = actor_index("vale").unwrap();
        let old = found(&c, "ann", a, None, T).unwrap();
        let s = join(&c, "ann", "solo", None, T).unwrap();
        assert_eq!(join(&c, "ann", "solo", None, T + DAY).unwrap(), s);
        let sid = s["id"].as_str().unwrap();
        let room = join(&c, "ann", "worlds", None, T + 1).unwrap();
        assert_ne!(room["id"], old);
        assert_ne!(room["id"], sid);
        assert!(store::snapshot(&c, sid, "bob", T + 1).is_err());
        assert!(run(&c, sid, "bob", &body("claim", Some("vale")), T + 1).is_err());
        assert!(!dedupe::pending(&c, "ann").unwrap());
        assert!(bindings::seats_elsewhere(&c, &old, "ann", a)
            .unwrap()
            .is_empty());
        assert_eq!(bindings::mine(&c, &old, "ann").unwrap(), Some(a));
        assert!(join_id(&c, "bob", "worlds", Some(old), None, T + 1).is_err());
        assert!(join_id(&c, "bob", "worlds", Some(sid.into()), None, T + 1).is_err());
        let mut world = store::world(&c, sid, T).unwrap();
        let wait = home_action(&world, a, "wait");
        store::commit(
            &c,
            sid,
            &mut world,
            json!({"op":"play","actor":"vale","action":wait}),
            T + 2,
        )
        .unwrap();
        let ranks = crate::card_shared::scores::boards(&c, "ann", None).unwrap();
        assert_eq!(ranks["global"]["you"]["actor"], "vale");
        assert_eq!(ranks["worlds"]["top"].as_array().unwrap().len(), 1);
    }
    #[test]
    fn only_linked_servers_or_claims_show_up_and_removal_preserves_the_save() {
        let mut c = fixture();
        let a = guild::ensure(&c, FIRST, T).unwrap();
        let b = guild::ensure(&c, SECOND, T).unwrap();
        assert_ne!(a, b);
        assert!(join_id(&c, "ann", "worlds", None, None, T).is_err());
        assert!(join_id(&c, "ann", "worlds", Some("fake".into()), None, T).is_err());
        assert!(installs::servers(&c, None, &[], T).unwrap().is_empty());
        let servers = installs::servers(&c, Some(&b), &[], T).unwrap();
        assert_eq!(servers.len(), 1);
        assert_eq!(servers[0]["name"], format!("Private {SECOND}"));
        let seat = join_id(&c, "ann", "worlds", Some(b.clone()), Some("vale"), T).unwrap();
        assert_eq!(seat["id"], b);
        assert!(join_id(&c, "ann", "worlds", Some(a.clone()), Some("vale"), T).is_err());
        let other = join(&c, "ann", "worlds", None, T).unwrap();
        assert_ne!(other["actor"], "vale");
        let current = seats(&c, "ann", T).unwrap();
        assert_eq!(
            installs::servers(&c, Some(&b), &current, T).unwrap().len(),
            2
        );
        let board = crate::card_shared::scores::boards(&c, "ann", Some(&b)).unwrap();
        assert_eq!(board["worlds"]["top"].as_array().unwrap().len(), 2);
        for hidden in [FIRST, SECOND, &a, &b, "Private"] {
            assert!(!board.to_string().contains(hidden));
        }
        assert!(installs::fixture(&mut c, &["bad"]).is_err());
        assert!(installs::active(&c, &b).unwrap());
        installs::fixture(&mut c, &[FIRST]).unwrap();
        assert!(!installs::active(&c, &b).unwrap());
        assert!(join_id(&c, "bob", "worlds", Some(b.clone()), None, T + 1).is_err());
        assert!(run(&c, &b, "ann", &body("heartbeat", None), T + 1).unwrap()["actor"].is_null());
        assert_eq!(
            crate::card_shared::scores::boards(&c, "ann", None).unwrap()["worlds"]["top"]
                .as_array()
                .unwrap()
                .len(),
            1
        );
        assert_eq!(seats(&c, "ann", T + 1).unwrap().len(), 1);
        installs::fixture(&mut c, &[FIRST, SECOND]).unwrap();
        assert_eq!(guild::ensure(&c, SECOND, T + 2).unwrap(), b);
        assert_eq!(
            join_id(&c, "bob", "worlds", Some(b.clone()), Some("vale"), T + 2).unwrap()["id"],
            b
        );
    }
    #[test]
    fn two_connections_cannot_take_the_same_last_seat() {
        use std::sync::{Arc, Barrier};
        let c = fixture();
        let mut id = Value::Null;
        for i in 0..7 {
            let seat = join(&c, &format!("player{i}"), "worlds", None, T + i * 65_000).unwrap();
            if i == 0 {
                id = seat["id"].clone();
            }
            assert_eq!(seat["id"], id);
        }
        let barrier = Arc::new(Barrier::new(2));
        let threads: Vec<_> = ["eight", "nine"]
            .map(|u| {
                let start = barrier.clone();
                let path = std::path::PathBuf::from(c.path().unwrap());
                std::thread::spawn(move || {
                    unlocks::ENFORCED.with(|v| v.set(true));
                    let mut con = tables::open(&path).unwrap();
                    store::schema(&con).unwrap();
                    start.wait();
                    let tx = con
                        .transaction_with_behavior(TransactionBehavior::Immediate)
                        .unwrap();
                    let seat = join(&tx, u, "worlds", None, T + 7 * 65_000);
                    tx.commit().unwrap();
                    seat
                })
            })
            .into_iter()
            .collect();
        let seats: Vec<_> = threads.into_iter().map(|t| t.join().unwrap()).collect();
        assert_eq!(seats.iter().filter(|s| s.is_err()).count(), 1);
        assert_eq!(seats.iter().flatten().filter(|s| s["id"] == id).count(), 1);
        assert_eq!(
            installs::servers(&c, id.as_str(), &[], T + 7 * 65000).unwrap()[0]["full"],
            true
        );
        assert_eq!(
            c.query_row(
                "SELECT count(*) FROM card_rooms WHERE mode='worlds'",
                [],
                |r| r.get::<_, i64>(0)
            )
            .unwrap(),
            1
        );
        assert_eq!(
            c.query_row(
                "SELECT count(*) FROM card_room_claims WHERE world=?",
                [id.as_str().unwrap()],
                |r| r.get::<_, i64>(0)
            )
            .unwrap(),
            8
        );
    }
}
