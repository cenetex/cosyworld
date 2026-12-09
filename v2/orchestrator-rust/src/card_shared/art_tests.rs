use super::*;

const DAY: i64 = DAY_MS;

fn db(seen: &[&str]) -> Connection {
    let c = Connection::open_in_memory().unwrap();
    c.execute_batch(
        "CREATE TABLE card_members(world TEXT, actor INTEGER, user TEXT, seen INTEGER)",
    )
    .unwrap();
    schema(&c).unwrap();
    for user in seen {
        c.execute(
            "INSERT INTO card_members VALUES('w',0,?,?)",
            params![user, 10 * DAY],
        )
        .unwrap();
    }
    c
}

fn banked(c: &Connection) -> i64 {
    c.query_row(
        "SELECT banked FROM card_art_pool ORDER BY day DESC LIMIT 1",
        [],
        |r| r.get(0),
    )
    .unwrap()
}

#[test]
fn the_pool_is_off_until_it_is_seeded() {
    let c = db(&["ann"]);
    assert_eq!(points(&c, "ann", 0, 10 * DAY, true).unwrap_err(), OFF);
    assert_eq!(
        begin(&c, "ann", "card", "sleep", 0, 0, 10 * DAY).unwrap_err(),
        OFF
    );
}

#[test]
fn a_share_is_the_pool_split_by_recent_passkeys_and_capped() {
    let c = db(&["ann", "bo", "cy"]);
    assert_eq!(
        points(&c, "ann", 240, 10 * DAY, false).unwrap()["share"],
        80
    );
    let rich = db(&["ann"]);
    assert_eq!(
        points(&rich, "ann", 5000, 10 * DAY, false).unwrap()["share"],
        100
    );
}

#[test]
fn a_passkey_claims_once_a_day_and_unspent_points_go_back() {
    let c = db(&["ann", "bo"]);
    let first = points(&c, "ann", 200, 10 * DAY, true).unwrap();
    assert_eq!((first["balance"].as_i64(), banked(&c)), (Some(100), 100));
    assert!(points(&c, "ann", 200, 10 * DAY + 5, true).is_err());
    begin(&c, "ann", "card", "sleep", 0, 200, 10 * DAY + 6).unwrap();
    let next = points(&c, "ann", 200, 11 * DAY, false).unwrap();
    assert_eq!(
        (next["claimed"].as_bool(), next["balance"].as_i64()),
        (Some(false), Some(0))
    );
    assert_eq!(banked(&c), 175);
    assert_eq!(next["share"], 87);
}

#[test]
fn a_drawing_is_paid_once_and_a_failed_one_is_refunded() {
    let c = db(&["ann", "bo"]);
    let now = 10 * DAY;
    assert!(begin(&c, "ann", "card", "sleep", 0, 200, now).is_err());
    assert!(drawn(&c).unwrap().is_empty());
    points(&c, "ann", 200, now, true).unwrap();
    points(&c, "bo", 200, now, true).unwrap();
    let day = begin(&c, "ann", "card", "sleep", 0, 200, now).unwrap();
    assert!(begin(&c, "bo", "card", "sleep", 0, 200, now).is_err());
    assert_eq!(points(&c, "bo", 200, now, false).unwrap()["balance"], 100);
    finish(&c, "ann", "card", "sleep", 0, day, None);
    assert_eq!(points(&c, "ann", 200, now, false).unwrap()["balance"], 100);
    let day = begin(&c, "bo", "card", "sleep", 0, 200, now).unwrap();
    finish(&c, "bo", "card", "sleep", 0, day, Some("abc"));
    assert!(begin(&c, "ann", "card", "sleep", 0, 200, now + LEASE_MS + 1).is_err());
    assert_eq!(
        drawn(&c).unwrap(),
        [("card".into(), "sleep".into(), "abc".into(), 0)]
    );
    begin(&c, "ann", "card", "hit", 0, 200, now).unwrap();
    begin(&c, "bo", "card", "hit", 0, 200, now + LEASE_MS + 1).unwrap();
    assert_eq!(points(&c, "ann", 200, now, false).unwrap()["balance"], 100);
}

#[test]
fn a_raised_revision_draws_again_and_keeps_the_old_picture_until_then() {
    let c = db(&["ann"]);
    let now = 10 * DAY;
    points(&c, "ann", 200, now, true).unwrap();
    let day = begin(&c, "ann", "card", "sleep", 0, 200, now).unwrap();
    finish(&c, "ann", "card", "sleep", 0, day, Some("old"));
    let day = begin(&c, "ann", "card", "sleep", 2, 200, now).unwrap();
    assert!(begin(&c, "ann", "card", "sleep", 2, 200, now).is_err());
    assert_eq!(drawn(&c).unwrap()[0].2, "old");
    finish(&c, "ann", "card", "sleep", 2, day, Some("new"));
    assert_eq!(
        drawn(&c).unwrap(),
        [("card".into(), "sleep".into(), "new".into(), 2)]
    );
    assert!(begin(&c, "ann", "card", "sleep", 2, 200, now).is_err());
}

#[test]
fn an_older_table_gains_the_revision_and_keeps_its_drawings() {
    let c = Connection::open_in_memory().unwrap();
    c.execute_batch(
        "CREATE TABLE card_art_drawings(card TEXT NOT NULL, slot TEXT NOT NULL, sha TEXT, user TEXT NOT NULL, day INTEGER NOT NULL, at INTEGER NOT NULL, PRIMARY KEY(card,slot));
         INSERT INTO card_art_drawings VALUES('card','sleep','abc','ann',1,2);",
    )
    .unwrap();
    schema(&c).unwrap();
    schema(&c).unwrap();
    assert_eq!(
        drawn(&c).unwrap(),
        [("card".into(), "sleep".into(), "abc".into(), 0)]
    );
}
