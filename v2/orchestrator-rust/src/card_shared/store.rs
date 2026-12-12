use rusqlite::{params, Connection, OptionalExtension};
use serde_json::{json, Value};
use std::{
    collections::HashSet,
    path::{Path, PathBuf},
    sync::{Mutex, OnceLock, PoisonError},
    time::Duration,
};

type SchemaKey = (PathBuf, u64, i64);
static STORE_SCHEMA_READY: OnceLock<Mutex<HashSet<SchemaKey>>> = OnceLock::new();

pub(super) fn file_ino(path: &Path) -> u64 {
    #[cfg(unix)]
    {
        use std::os::unix::fs::MetadataExt;
        std::fs::metadata(path).map(|m| m.ino()).unwrap_or(0)
    }
    #[cfg(not(unix))]
    {
        let _ = path;
        0
    }
}

pub(super) fn schema_version(c: &Connection) -> rusqlite::Result<i64> {
    c.query_row("PRAGMA schema_version", [], |r| r.get(0))
}

pub(super) fn schema_cached(cache: &OnceLock<Mutex<HashSet<SchemaKey>>>, key: &SchemaKey) -> bool {
    cache
        .get_or_init(Default::default)
        .lock()
        .is_ok_and(|set| set.contains(key))
}

pub(super) fn remember_schema(cache: &OnceLock<Mutex<HashSet<SchemaKey>>>, key: SchemaKey) {
    if let Ok(mut set) = cache.get_or_init(Default::default).lock() {
        if set.len() >= 256 {
            set.clear();
        }
        set.insert(key);
    }
}

pub(super) type Result<T> = std::result::Result<T, String>;
pub(super) fn open(path: &Path) -> Result<Connection> {
    open_sqlite(path, busy_timeout()).map_err(err)
}
#[cfg(not(test))]
fn busy_timeout() -> Duration {
    Duration::from_secs(5)
}
#[cfg(test)]
thread_local! {
    /// A test thread can shorten the wait so any SQLite writer contention
    /// fails at once instead of hiding behind the five-second timeout.
    pub(super) static TEST_BUSY_TIMEOUT: std::cell::Cell<Duration> =
        const { std::cell::Cell::new(Duration::from_secs(5)) };
}
#[cfg(test)]
fn busy_timeout() -> Duration {
    TEST_BUSY_TIMEOUT.with(std::cell::Cell::get)
}
pub(super) fn open_sqlite(path: &Path, busy_timeout: Duration) -> rusqlite::Result<Connection> {
    let c = Connection::open(path)?;
    c.busy_timeout(busy_timeout)?;
    let _ = c.execute_batch("PRAGMA synchronous = NORMAL; PRAGMA temp_store = MEMORY;");
    let key = (path.to_path_buf(), file_ino(path), schema_version(&c)?);
    if schema_cached(&STORE_SCHEMA_READY, &key) {
        return Ok(c);
    }
    // Schema checks can migrate saved data, so a cold open is a writer.
    let gate = crate::canonical_journal::sqlite_write_gate(path);
    let _turn = gate.lock().unwrap_or_else(PoisonError::into_inner);
    let key = (path.to_path_buf(), file_ino(path), schema_version(&c)?);
    if schema_cached(&STORE_SCHEMA_READY, &key) {
        return Ok(c);
    }
    // Back-fill bindings only when their table is new: a write on every open
    // would contend with the world's writers.
    let new_bindings = c
        .query_row(
            "SELECT 1 FROM sqlite_master WHERE type='table' AND name='card_bindings'",
            [],
            |_| Ok(()),
        )
        .optional()?
        .is_none();
    c.execute_batch("
      CREATE TABLE IF NOT EXISTS card_tables(id TEXT PRIMARY KEY, owner TEXT NOT NULL, created INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS card_members(world TEXT NOT NULL, actor INTEGER NOT NULL, user TEXT NOT NULL, seen INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(world,actor), UNIQUE(world,user));
      CREATE INDEX IF NOT EXISTS card_tables_owner ON card_tables(owner);
      CREATE INDEX IF NOT EXISTS card_members_user ON card_members(user);
      -- A passkey's avatar in a world (bindings.rs).
      CREATE TABLE IF NOT EXISTS card_bindings(world TEXT NOT NULL, actor INTEGER NOT NULL, user TEXT NOT NULL, PRIMARY KEY(world,actor), UNIQUE(world,user));
      -- An avatar's level between seats (bindings.rs).
      CREATE TABLE IF NOT EXISTS card_avatar_progress(user TEXT NOT NULL, actor INTEGER NOT NULL, progress TEXT NOT NULL, PRIMARY KEY(user,actor));
      -- A passkey's one-way cosmetic upgrades for an avatar (bindings.rs).
      CREATE TABLE IF NOT EXISTS card_avatar_upgrades(user TEXT NOT NULL, actor INTEGER NOT NULL, upgrade TEXT NOT NULL, PRIMARY KEY(user,actor,upgrade));
      CREATE TABLE IF NOT EXISTS card_nudges(world TEXT NOT NULL, target INTEGER NOT NULL, sender INTEGER NOT NULL, at INTEGER NOT NULL, PRIMARY KEY(world,target));
    ")?;
    // A world nobody is in retires (full_retire.rs): it leaves the list and
    // the eight, and its journal and rows stay for replay.
    let retired = c
        .prepare("SELECT 1 FROM pragma_table_info('card_tables') WHERE name='retired_at'")?
        .exists([])?;
    if !retired {
        if let Err(e) = c.execute("ALTER TABLE card_tables ADD COLUMN retired_at INTEGER", []) {
            // Another connection added it first.
            if !e.to_string().contains("duplicate column") {
                return Err(e);
            }
        }
    }
    // Current members are bound; an avatar released before bindings existed
    // was never recorded.
    if new_bindings {
        c.execute(
            "INSERT OR IGNORE INTO card_bindings(world,actor,user) SELECT world,actor,user FROM card_members",
            [],
        )?;
    }
    super::unlocks::schema(&c)?;
    super::fates::schema(&c)?;
    super::art::schema(&c)?;
    let final_version = schema_version(&c)?;
    remember_schema(
        &STORE_SCHEMA_READY,
        (path.to_path_buf(), file_ino(path), final_version),
    );
    Ok(c)
}
pub(super) const STORAGE_BUSY: &str = "The shared world is taking a moment. Try again.";
pub(super) const STORAGE_FAULT: &str =
    "The shared world could not be read or saved. This is a storage fault.";
fn err(e: impl std::fmt::Display) -> String {
    storage_error(&e.to_string()).into()
}
fn storage_error(text: &str) -> &'static str {
    if text.to_lowercase().contains("is locked") {
        super::metrics::record_storage_busy();
        tracing::warn!(cause = "sqlite_busy", error = text, "storage busy");
        STORAGE_BUSY
    } else {
        super::metrics::record_storage_fault();
        tracing::error!(cause = "sqlite_fault", error = text, "storage fault");
        STORAGE_FAULT
    }
}
pub(super) fn exists(c: &Connection, id: &str) -> Result<()> {
    if c.query_row("SELECT 1 FROM card_tables WHERE id=?", [id], |r| {
        r.get::<_, i32>(0)
    })
    .optional()
    .map_err(err)?
    .is_some()
    {
        Ok(())
    } else {
        Err("Open a shared world from its invitation.".into())
    }
}
pub(super) fn member(c: &Connection, id: &str, user: &str) -> Result<Option<i32>> {
    c.query_row(
        "SELECT actor FROM card_members WHERE world=? AND user=?",
        params![id, user],
        |r| r.get(0),
    )
    .optional()
    .map_err(err)
}
pub(super) fn create(c: &Connection, id: &str, user: &str, now: i64) -> Result<()> {
    let count: i64 = c
        .query_row(
            "SELECT count(*) FROM card_tables WHERE owner=? AND retired_at IS NULL",
            [user],
            |r| r.get(0),
        )
        .map_err(err)?;
    // Eight world slots per passkey (#1846).
    if count >= 8 {
        return Err("You have 8 worlds. Continue one of them.".into());
    }
    c.execute(
        "INSERT INTO card_tables(id,owner,created) VALUES(?,?,?)",
        params![id, user, now],
    )
    .map_err(err)?;
    Ok(())
}
pub(super) fn list(c: &Connection, user: &str) -> Result<Value> {
    // `bound` is the avatar this person returns as there (bindings.rs), and
    // `full` says every avatar there belongs to someone. `owner` marks the
    // person's own world slots, and `held` the seats someone holds (#1877).
    let mut q=c.prepare("SELECT t.id,m.actor,(SELECT count(*) FROM card_members c WHERE c.world=t.id),b.actor,(SELECT count(*) FROM card_bindings f WHERE f.world=t.id),t.owner=?,(SELECT group_concat(actor) FROM card_members c WHERE c.world=t.id),(SELECT group_concat(actor) FROM card_bindings f WHERE f.world=t.id) FROM card_tables t LEFT JOIN card_members m ON m.world=t.id AND m.user=? LEFT JOIN card_bindings b ON b.world=t.id AND b.user=? WHERE t.retired_at IS NULL AND (t.owner=? OR m.user=? OR b.user=?) ORDER BY t.created DESC LIMIT 64").map_err(err)?;
    let rows=q.query_map(params![user,user,user,user,user,user],|r|{
        let mut held=[0;8];
        for seats in [r.get::<_,Option<String>>(6)?,r.get::<_,Option<String>>(7)?].into_iter().flatten() {
            for a in seats.split(',').filter_map(|a| a.parse::<usize>().ok()).filter(|a| *a < 8) {
                held[a]=1;
            }
        }
        Ok(json!({"id":r.get::<_,String>(0)?,"actor":r.get::<_,Option<i32>>(1)?,"claimed":r.get::<_,i32>(2)?,"bound":r.get::<_,Option<i32>>(3)?,"full":r.get::<_,i32>(4)?>=8,"owner":r.get::<_,bool>(5)?,"held":held}))
    }).map_err(err)?.collect::<std::result::Result<Vec<_>,_>>().map_err(err)?;
    Ok(json!({"worlds":rows}))
}
pub(super) fn sql_error(e: impl std::fmt::Display) -> String {
    err(e)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn open_after_schema_change_waits_for_the_database_write_turn() {
        let path = std::env::temp_dir().join(format!(
            "card-store-schema-turn-{}.sqlite",
            crate::random_hex(12)
        ));
        let mut c = open(&path).unwrap();
        c.pragma_update(None, "journal_mode", "WAL").unwrap();
        let gate = crate::canonical_journal::sqlite_write_gate(&path);
        let turn = gate.lock().unwrap();
        // A schema change forces the next open to rerun the data migrations.
        c.execute("CREATE TABLE cache_miss (id INTEGER)", [])
            .unwrap();
        let tx = c
            .transaction_with_behavior(rusqlite::TransactionBehavior::Immediate)
            .unwrap();
        let (result, completed) = std::sync::mpsc::channel();
        let (start, started) = std::sync::mpsc::channel();
        let opening_path = path.clone();
        let opener = std::thread::spawn(move || {
            start.send(()).unwrap();
            let opened = open_sqlite(&opening_path, Duration::from_millis(1)).map(drop);
            result.send(opened).unwrap();
        });
        started.recv().unwrap();
        assert!(matches!(
            completed.recv_timeout(Duration::from_millis(100)),
            Err(std::sync::mpsc::RecvTimeoutError::Timeout)
        ));
        tx.commit().unwrap();
        drop(turn);
        completed
            .recv_timeout(Duration::from_secs(5))
            .unwrap()
            .unwrap();
        opener.join().unwrap();
        drop(c);
        let _ = std::fs::remove_file(path);
    }

    #[test]
    fn open_sets_normal_synchronous_and_caches_schema_across_reopens() {
        let path = std::env::temp_dir().join(format!(
            "card-store-pragma-{}.sqlite",
            crate::random_hex(12)
        ));
        let c = open(&path).unwrap();
        let sync: i64 = c.query_row("PRAGMA synchronous", [], |r| r.get(0)).unwrap();
        assert_eq!(sync, 1);
        super::super::full_store::schema(&c).unwrap();
        let indexed: i64 = c
            .query_row(
                "SELECT count(*) FROM sqlite_master WHERE type='index' AND name='card_full_plays_created'",
                [],
                |r| r.get(0),
            )
            .unwrap();
        assert_eq!(indexed, 1);
        let c2 = open(&path).unwrap();
        super::super::full_store::schema(&c2).unwrap();
        drop((c, c2));
        let _ = std::fs::remove_file(path);
    }
}
