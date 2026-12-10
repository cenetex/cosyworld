use crate::ai_gateway::spend::{
    SERVER_PAID_VOICE_CLIPS_PER_PASSKEY_DAY, SERVER_PAID_VOICE_DAILY_LIMIT_USD,
    SERVER_PAID_VOICE_USD_PER_TEXT_BYTE,
};
use rusqlite::{params, Connection};

fn schema(c: &Connection) -> rusqlite::Result<()> {
    c.execute_batch(
        "CREATE TABLE IF NOT EXISTS card_voice_days (
            day INTEGER NOT NULL,
            user TEXT NOT NULL,
            clips INTEGER NOT NULL,
            text_bytes INTEGER NOT NULL,
            PRIMARY KEY (day, user)
        );",
    )
}

fn today() -> i64 {
    (crate::util::now_unix_secs() / 86_400) as i64
}

pub(super) fn refused(
    c: &Connection,
    user: &str,
    text_bytes: u64,
) -> rusqlite::Result<Option<&'static str>> {
    schema(c)?;
    let day = today();
    let (mine, all): (i64, i64) = c.query_row(
        "SELECT COALESCE(SUM(CASE WHEN user = ?2 THEN clips END), 0),
                COALESCE(SUM(text_bytes), 0)
         FROM card_voice_days WHERE day = ?1",
        params![day, user],
        |row| Ok((row.get(0)?, row.get(1)?)),
    )?;
    let spend = (all as u64 + text_bytes) as f64 * SERVER_PAID_VOICE_USD_PER_TEXT_BYTE;
    Ok(if mine as u64 >= SERVER_PAID_VOICE_CLIPS_PER_PASSKEY_DAY {
        Some("passkey_daily")
    } else if spend > SERVER_PAID_VOICE_DAILY_LIMIT_USD {
        Some("voice_budget")
    } else {
        None
    })
}

pub(super) fn record(c: &Connection, user: &str, text_bytes: u64) -> rusqlite::Result<()> {
    schema(c)?;
    let day = today();
    c.execute(
        "INSERT INTO card_voice_days VALUES (?1, ?2, 1, ?3)
         ON CONFLICT (day, user) DO UPDATE SET
            clips = clips + 1, text_bytes = text_bytes + excluded.text_bytes",
        params![day, user, text_bytes as i64],
    )?;
    c.execute(
        "DELETE FROM card_voice_days WHERE day < ?1",
        params![day - 2],
    )?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_passkey_and_the_server_each_have_a_daily_voice_allowance() {
        let c = Connection::open_in_memory().unwrap();
        assert_eq!(refused(&c, "u1", 100).unwrap(), None);
        for _ in 0..SERVER_PAID_VOICE_CLIPS_PER_PASSKEY_DAY {
            record(&c, "u1", 100).unwrap();
        }
        assert_eq!(refused(&c, "u1", 100).unwrap(), Some("passkey_daily"));
        assert_eq!(refused(&c, "u2", 100).unwrap(), None);
        let budget_bytes =
            (SERVER_PAID_VOICE_DAILY_LIMIT_USD / SERVER_PAID_VOICE_USD_PER_TEXT_BYTE) as u64;
        record(&c, "u3", budget_bytes).unwrap();
        assert_eq!(refused(&c, "u2", 100).unwrap(), Some("voice_budget"));
        c.execute("UPDATE card_voice_days SET day = day - 1", [])
            .unwrap();
        assert_eq!(refused(&c, "u1", 100).unwrap(), None, "a new UTC day");
    }
}
