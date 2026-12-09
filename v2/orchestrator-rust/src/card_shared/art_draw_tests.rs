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
        ["form-rare", "sleep", "hold-torch-not-lit", "strike", "hit"]
    );
    let mut lit = game.clone();
    lit["items"]["torch"]["lit"] = json!(true);
    lit["actors"]["kid"]["level"] = json!(2);
    assert_eq!(keys(&lit), ["sleep", "hold-torch-lit", "strike", "hit"]);
    let words = &slots(&packs, "kid", (true, false), kid, &game, &|_| true)[2].1;
    assert!(words.contains("Torch (not lit). A torch."));
    let (is_avatar, rock, _) = card(&packs, "", "rock").unwrap();
    assert_eq!(
        slots(&packs, "rock", (is_avatar, false), rock, &game, &|_| false)[0].0,
        "art"
    );
    let (_, book, _) = card(&packs, "", "book").unwrap();
    assert!(slots(&packs, "book", (false, false), book, &game, &|_| false).is_empty());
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
    let art = slots(&packs, "book", (false, reference), book, &game, &|_| true);
    assert_eq!(art[0].0, "art");
}
