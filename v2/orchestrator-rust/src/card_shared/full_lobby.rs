//! Public seats are fixed leases. Presence can change without moving a deadline.
use super::*;
use axum::extract::Query;
use rusqlite::Connection;

const DAY: i64 = 86_400_000;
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
    let mut q=c.prepare("SELECT world,actor,expires FROM card_room_claims WHERE user=? AND expires>? ORDER BY expires DESC,world").map_err(sql_error)?;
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

// The server assigns one solo run per account. Public rooms belong to the
// server, so leaving the last seat cannot retire a room or erase its score.
fn new_room(c: &Connection, solo_user: Option<&str>, t: i64) -> Result<(String, World)> {
    let id = crate::random_hex(24);
    let mode = if solo_user.is_some() {
        "solo"
    } else {
        "worlds"
    };
    let hide = match solo_user {
        Some(u) => unlocks::pick(c, u, &id, actor_index("vale")?)?,
        None => Value::Null,
    };
    let (w, initial) = with_history(super::super::full_world::run_seed(&id), &hide)?;
    c.execute(
        "INSERT INTO card_tables(id,owner,created) VALUES(?,'server:rooms',?)",
        params![id, t],
    )
    .map_err(sql_error)?;
    c.execute(
        "INSERT INTO card_rooms(world,mode,solo_user) VALUES(?,?,?)",
        params![id, mode, solo_user],
    )
    .map_err(sql_error)?;
    if solo_user.is_none() {
        c.execute(
            "INSERT INTO card_world_scores(world,level) VALUES(?,?)",
            params![id, initial],
        )
        .map_err(sql_error)?;
    }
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

fn candidates(c: &Connection, u: &str, t: i64) -> Result<Vec<String>> {
    let mut q = c
        .prepare(
            "SELECT r.world FROM card_rooms r JOIN card_tables t ON t.id=r.world
        LEFT JOIN card_world_scores b ON b.world=r.world
        LEFT JOIN card_room_claims s ON s.world=r.world AND s.expires>?1
        WHERE r.mode='worlds' AND t.retired_at IS NULL
        GROUP BY r.world HAVING count(s.actor)<8 AND count(CASE WHEN s.user=?2 THEN 1 END)=0
        ORDER BY count(s.actor) DESC,b.level DESC,t.created,r.world",
        )
        .map_err(sql_error)?;
    let rooms = q
        .query_map(params![t, u], |r| r.get(0))
        .map_err(sql_error)?
        .collect::<rusqlite::Result<Vec<_>>>()
        .map_err(sql_error)?;
    Ok(rooms)
}

fn assign(c: &Connection, u: &str, request: Play, t: i64) -> Result<Value> {
    let vale = actor_index("vale")?;
    if request.mode == "solo" && request.avatar.is_none() {
        if let Some(id) = solo(c, u)? {
            return Ok(json!({"id":id,"actor":"vale","mode":"solo","expiresAt":null}));
        }
        let (id, mut w) = new_room(c, Some(u), t)?;
        return sit(c, &id, &mut w, u, vale, t, false);
    }
    if request.mode != "worlds" {
        return Err("Choose Global or Worlds.".into());
    }
    let asked = request.avatar.as_deref().map(actor_index).transpose()?;
    let active = seats(c, u, t)?;
    if let Some(seat) = active
        .iter()
        .find(|s| asked.is_none_or(|a| s["actor"] == actor_id(a)))
    {
        return Ok(seat.clone());
    }
    if let Some(a) = asked {
        unlocks::require(c, u, a)?;
    }
    // A claim can move to a busier room after expiry. Free its old row
    // first, even if that room would be the last candidate.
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
    let first = *order
        .first()
        .ok_or("All your characters already have a room.")?;
    for id in candidates(c, u, t)? {
        let mut w = store::world(c, &id, t)?;
        store::expire(c, &id, &mut w, t)?;
        expire(c, &id, &mut w, t)?;
        for &a in &order {
            if w.claimed[a] != 0 {
                continue;
            }
            // Two newcomers both start with Vale. Offer a temporary seat
            // without permanently unlocking that character for the account.
            let mut next = w.clone();
            match store::guard(c, || sit(c, &id, &mut next, u, a, t, true)) {
                Ok(v) => return Ok(v),
                Err(e) if e == super::super::seat_guard::FULL => continue,
                Err(e) => return Err(e),
            }
        }
    }
    let (id, mut w) = new_room(c, None, t)?;
    sit(c, &id, &mut w, u, first, t, true)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::card_shared::{
        full_tests::{body, home_action},
        store as tables,
    };
    const T: i64 = 1_000_000;
    fn fixture() -> Connection {
        unlocks::ENFORCED.with(|v| v.set(true));
        let c =
            tables::open(&std::env::temp_dir().join(format!("lobby-{}.db", crate::random_hex(12))))
                .unwrap();
        store::schema(&c).unwrap();
        c
    }
    fn join(c: &Connection, u: &str, kind: &str, avatar: Option<&str>, t: i64) -> Result<Value> {
        store::guard(c, || {
            assign(
                c,
                u,
                Play {
                    mode: kind.into(),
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
        assert_eq!(
            candidates(&c, "bob", T + 1).unwrap(),
            vec![room["id"].as_str().unwrap()]
        );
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
    fn automatic_assignment_fills_busy_rooms_before_world_rank() {
        let c = fixture();
        let a = join(&c, "ann", "worlds", Some("vale"), T).unwrap();
        let b = join(&c, "bob", "worlds", Some("vale"), T + 1).unwrap();
        assert_ne!(a["id"], b["id"]);
        c.execute(
            "UPDATE card_world_scores SET level=9999 WHERE world=?",
            [b["id"].as_str().unwrap()],
        )
        .unwrap();
        let cat = join(&c, "cat", "worlds", None, T + 2).unwrap();
        assert_eq!(cat["id"], b["id"]);
        c.execute(
            "UPDATE card_world_scores SET level=10000 WHERE world=?",
            [a["id"].as_str().unwrap()],
        )
        .unwrap();
        assert_eq!(
            join(&c, "dan", "worlds", None, T + 3).unwrap()["id"],
            b["id"]
        );
        unlocks::grant(
            &c,
            "ann",
            actor_index("mara").unwrap(),
            a["id"].as_str().unwrap(),
        )
        .unwrap();
        let another = join(&c, "ann", "worlds", Some("mara"), T + 4).unwrap();
        assert_ne!(another["id"], a["id"]);
        assert_eq!(seats(&c, "ann", T + 5).unwrap().len(), 2);
        assert_eq!(seats(&c, "ann", T + DAY).unwrap().len(), 1);
        assert_eq!(
            join(&c, "ann", "worlds", None, T + DAY).unwrap()["id"],
            another["id"]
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
                    let seat = join(&tx, u, "worlds", None, T + 7 * 65_000).unwrap();
                    tx.commit().unwrap();
                    seat
                })
            })
            .into_iter()
            .collect();
        let seats: Vec<_> = threads.into_iter().map(|t| t.join().unwrap()).collect();
        assert_ne!(seats[0]["id"], seats[1]["id"]);
        assert_eq!(seats.iter().filter(|s| s["id"] == id).count(), 1);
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
