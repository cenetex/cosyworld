use super::*;

#[test]
fn a_card_lists_its_missing_drawings_in_order() {
    let packs = json!([{"id":"school","avatars":{"kid":{"name":"Kid","portrait":"a.webp",
        "poses":[{"portrait":"b.webp","requires":[{"kind":"holding","item":"book"}]}]}},
        "items":{"book":{"name":"Book","art":"c.webp"},"torch":{"name":"Torch","text":"A torch.","art":"d.webp"},"rock":{"name":"Rock"}}}]);
    let game = json!({"actors":{"kid":{"level":12}},"items":{
        "book":{"holder":"kid"},"torch":{"holder":"kid","lit":false},"rock":{"holder":"yard"}}});
    assert!(card(&packs, "forest", "kid").is_none());
    let (avatar, kid, _) = card(&packs, "forest, school", "kid").unwrap();
    let keys = |game: &Value| -> Vec<String> {
        slots(&packs, "kid", (avatar, false), kid, game, &|path| {
            path.ends_with("kid-guard.webp")
        })
        .into_iter()
        .map(|(slot, _)| slot)
        .collect()
    };
    assert_eq!(
        keys(&game),
        ["sleep", "hold-torch-not-lit", "strike", "hit"]
    );
    let mut lit = game.clone();
    lit["items"]["torch"]["lit"] = json!(true);
    assert_eq!(keys(&lit), ["sleep", "hold-torch-lit", "strike", "hit"]);
    let words = &slots(&packs, "kid", ("avatar", false), kid, &game, &|_| true)[1].1;
    assert!(words.contains("Torch (not lit). A torch."));
    let (is_avatar, rock, _) = card(&packs, "", "rock").unwrap();
    assert_eq!(
        slots(&packs, "rock", (is_avatar, false), rock, &game, &|_| false)[0].0,
        "art"
    );
    let (_, book, _) = card(&packs, "", "book").unwrap();
    assert!(slots(&packs, "book", ("item", false), book, &game, &|_| false).is_empty());
}

#[test]
fn a_card_takes_its_own_art_revision_or_its_packs() {
    let packs = json!([
        {"id":"school","art":{"revision":3,"cards":{"yard":5}},
         "avatars":{"kid":{}},"items":{"book":{}},"places":{"yard":{}}},
        {"id":"forest","avatars":{"owl":{}}}]);
    assert_eq!(revision(&packs, "kid"), 3);
    assert_eq!(revision(&packs, "book"), 3);
    assert_eq!(revision(&packs, "yard"), 5);
    assert_eq!(revision(&packs, "owl"), 0);
    assert_eq!(revision(&packs, "nobody"), 0);
}

#[test]
fn a_pack_of_reference_paintings_opens_the_base_slots() {
    let packs = json!([{"id":"school","art":{"reference":true},
        "avatars":{"kid":{"name":"Kid","portrait":"a.webp"}},
        "items":{"book":{"name":"Book","art":"c.webp"}}}]);
    let game = json!({"actors":{"kid":{"level":1}},"items":{}});
    let (avatar, kid, reference) = card(&packs, "", "kid").unwrap();
    assert!(reference);
    let first = &slots(&packs, "kid", (avatar, reference), kid, &game, &|_| true)[0];
    assert_eq!(first.0, "portrait");
    let (_, book, reference) = card(&packs, "", "book").unwrap();
    let art = slots(&packs, "book", ("item", reference), book, &game, &|_| true);
    assert_eq!(art[0].0, "art");
}

#[test]
fn manual_drawing_only_offers_base_item_and_location_art() {
    let packs = json!([{"id":"school","avatars":{},
        "items":{"book":{"name":"Book","art":"c.webp"},"gem":{"name":"Gem","art":"g.webp","startLevel":11}},
        "places":{"yard":{"name":"Yard","backdrop":"y.webp"},"shed":{"name":"Shed"}}}]);
    let game = json!({"items":{"book":{"level":7}},"ecosystem":{"itemLevel":{"book":15},"placeLevel":{"shed":6}},
        "placeMet":{"yard":["a","b","c","d","e","f","g","h","i","j"]}});
    let keys = |id: &str| -> Vec<String> {
        let (kind, data, reference) = card(&packs, "", id).unwrap();
        slots(&packs, id, (kind, reference), data, &game, &|_| true)
            .into_iter()
            .map(|(slot, _)| slot)
            .collect()
    };
    assert_eq!(card(&packs, "", "yard").unwrap().0, "location");
    assert!(keys("book").is_empty());
    assert!(keys("gem").is_empty());
    assert!(keys("yard").is_empty());
    assert_eq!(keys("shed"), ["art"]);
    let plain = json!({});
    let (kind, data, _) = card(&packs, "", "book").unwrap();
    assert!(slots(&packs, "book", (kind, false), data, &plain, &|_| true).is_empty());
}

#[test]
fn the_forest_draws_each_missing_picture_once_from_the_pool() {
    let c = rusqlite::Connection::open_in_memory().unwrap();
    c.execute_batch(
        "CREATE TABLE card_members(world TEXT, actor INTEGER, user TEXT, seen INTEGER)",
    )
    .unwrap();
    super::super::art::schema(&c).unwrap();
    let packs = json!([
        {"id":"school","art":{"reference":true},
         "avatars":{"kid":{"name":"Kid","portrait":"a.webp"}},
         "items":{"book":{"name":"Book","art":"c.webp"}}},
        {"id":"forest","avatars":{"owl":{"name":"Owl","portrait":"o.webp"}}}]);
    let banked = |c: &rusqlite::Connection| -> i64 {
        c.query_row("SELECT banked FROM card_art_pool", [], |r| r.get(0))
            .unwrap()
    };
    let mut skip = vec![];
    let next = |skip: &[(String, String)], limit: i64| {
        own_job(&c, &packs, ("school", skip), (limit, 100, 5), &|_| true)
    };
    let (card, job) = next(&skip, 2).unwrap().unwrap();
    assert_eq!((card.as_str(), job.2.as_str()), ("kid", "portrait"));
    assert_eq!(banked(&c), 75);
    finish(&c, FOREST, &card, &job.2, job.5, job.4, None);
    assert_eq!(banked(&c), 100);
    skip.push((card, job.2));
    let mut seen = vec![];
    while let Ok(Some((card, job))) = next(&skip, 3) {
        finish(&c, FOREST, &card, &job.2, job.5, job.4, Some("abc"));
        seen.push(format!("{card} {}", job.2));
    }
    assert_eq!(seen, ["book art", "kid sleep"]);
    assert_eq!(banked(&c), 50);
    assert!(next(&skip, 9).unwrap().is_none());
    assert!(next(&[], 2).is_err());
    assert!(own_job(&c, &packs, ("", &[]), (9, 100, 5), &|_| true)
        .unwrap()
        .is_none());
    assert_eq!(banked(&c), 50);
}

#[test]
fn stage_variants_map_png_sources_to_optimized_stage_webp() {
    let body = br#"{
        "version": 1,
        "images": {
            "assets/station.png": { "stage": "assets/optimized/stage/png/station.webp", "card": "assets/optimized/card/png/station.webp" },
            "assets/pond.webp": { "stage": "assets/pond.webp" },
            "assets/broken.png": {}
        }
    }"#;
    let variants = parse_stage_variants(body);
    assert_eq!(
        variants.get("assets/station.png").map(String::as_str),
        Some("assets/optimized/stage/png/station.webp")
    );
    assert!(!variants.contains_key("assets/pond.webp"));
    assert!(!variants.contains_key("assets/broken.png"));
}
