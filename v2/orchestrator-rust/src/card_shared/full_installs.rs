//! Only the bot can publish the set of installed servers.
use super::*;
use rusqlite::Connection;

pub(in crate::card_shared) fn schema(c: &Connection) -> rusqlite::Result<()> {
    c.execute_batch("
        CREATE TABLE IF NOT EXISTS card_discord_app (singleton INTEGER PRIMARY KEY CHECK(singleton=1), app TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS card_discord_installs (owner TEXT PRIMARY KEY, name TEXT NOT NULL);
        CREATE VIEW IF NOT EXISTS card_active_guilds AS
          SELECT r.world,i.name FROM card_rooms r JOIN card_tables t ON t.id=r.world
          JOIN card_discord_installs i ON i.owner=t.owner
          WHERE r.mode='worlds' AND t.retired_at IS NULL;
    ")
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub(super) struct Snapshot {
    application: String,
    guilds: Vec<Guild>,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Guild {
    id: String,
    name: String,
}

fn snowflake(value: &str) -> bool {
    (15..=20).contains(&value.len()) && value.bytes().all(|b| b.is_ascii_digit())
}

pub(super) fn sync(c: &mut Connection, body: Snapshot) -> Result<()> {
    if !snowflake(&body.application) {
        return Err("Invalid Discord application.".into());
    }
    let tx = c
        .transaction_with_behavior(TransactionBehavior::Immediate)
        .map_err(sql_error)?;
    tx.execute("INSERT INTO card_discord_app VALUES(1,?) ON CONFLICT(singleton) DO UPDATE SET app=excluded.app",[body.application]).map_err(sql_error)?;
    tx.execute("DELETE FROM card_discord_installs", [])
        .map_err(sql_error)?;
    {
        let mut put = tx
            .prepare("INSERT INTO card_discord_installs(owner,name) VALUES(?,?)")
            .map_err(sql_error)?;
        for g in body.guilds {
            let name = g.name.trim();
            if name.is_empty() || name.chars().count() > 100 {
                return Err("Invalid Discord server name.".into());
            }
            put.execute(params![guild::owner(&g.id)?, name])
                .map_err(sql_error)?;
        }
    }
    // An uninstall closes the seats at once. Reinstallation preserves the save and its peak.
    tx.execute("UPDATE card_room_claims SET expires=0 WHERE expires>0 AND world NOT IN (SELECT world FROM card_active_guilds)",[]).map_err(sql_error)?;
    tx.commit().map_err(sql_error)
}

pub(super) async fn report(
    State(state): State<AppState>,
    h: HeaderMap,
    Json(body): Json<Snapshot>,
) -> Response {
    reply(
        blocking(move || {
            if !guild::authorized(&h) {
                return Err("Sign in with your passkey.".into());
            }
            let mut c = db(&state)?;
            store::schema(&c)?;
            let gate = writer(&state);
            let _turn = turn(&gate);
            sync(&mut c, body)?;
            Ok(json!({"ok":true}))
        })
        .await,
    )
}

pub(super) fn url(c: &Connection) -> Result<Option<String>> {
    let app: Option<String> = c
        .query_row(
            "SELECT app FROM card_discord_app WHERE singleton=1",
            [],
            |r| r.get(0),
        )
        .optional()
        .map_err(sql_error)?;
    Ok(app
        .or_else(|| std::env::var("COSYWORLD_DISCORD_APPLICATION_ID").ok())
        .filter(|id| snowflake(id))
        .map(|id| {
            format!("https://discord.com/oauth2/authorize?client_id={id}&integration_type=0")
        }))
}
pub(super) async fn info(State(state): State<AppState>) -> Response {
    reply(
        blocking(move || {
            let c = db(&state)?;
            store::schema(&c)?;
            Ok(json!({"installUrl":url(&c)?}))
        })
        .await,
    )
}

pub(in crate::card_shared) fn active(c: &Connection, id: &str) -> Result<bool> {
    c.query_row(
        "SELECT EXISTS(SELECT 1 FROM card_active_guilds WHERE world=?)",
        [id],
        |r| r.get(0),
    )
    .map_err(sql_error)
}

pub(super) fn servers(
    c: &Connection,
    link: Option<&str>,
    seats: &[Value],
    t: i64,
) -> Result<Vec<Value>> {
    let mut result = Vec::new();
    let mut seen = std::collections::HashSet::new();
    let mut q=c.prepare("SELECT name, (SELECT COUNT(*) FROM card_room_claims WHERE world=?1 AND expires>?2)>=8 FROM card_active_guilds WHERE world=?1").map_err(sql_error)?;
    for id in link
        .into_iter()
        .chain(seats.iter().filter_map(|s| s["id"].as_str()))
    {
        if !seen.insert(id) {
            continue;
        }
        let row = q
            .query_row(params![id, t], |r| {
                Ok((r.get::<_, String>(0)?, r.get::<_, bool>(1)?))
            })
            .optional()
            .map_err(sql_error)?;
        if let Some((name, full)) = row {
            result.push(json!({"id":id,"name":name,"seed":store::name_seed(c,id)?,"full":full}));
        }
    }
    Ok(result)
}

#[cfg(test)]
pub(super) fn fixture(c: &mut Connection, ids: &[&str]) -> Result<()> {
    sync(
        c,
        Snapshot {
            application: "123456789012345678".into(),
            guilds: ids
                .iter()
                .map(|id| Guild {
                    id: id.to_string(),
                    name: format!("Private {id}"),
                })
                .collect(),
        },
    )
}
