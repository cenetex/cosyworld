use super::*;

#[test]
fn a_card_lists_its_missing_drawings_in_order() {
    let packs = json!([{"id":"school","avatars":{"kid":{"name":"Kid","portrait":"a.webp",
        "poses":[{"portrait":"b.webp","requires":[{"kind":"holding","item":"book"}]}]}},
        "items":{"book":{"name":"Book","art":"c.webp"},"torch":{"name":"Torch","text":"A torch.","art":"d.webp"},"rock":{"name":"Rock"}}}]);
    let game = json!({"actors":{"kid":{"level":12}},"items":{
        "book":{"holder":"kid"},"torch":{"holder":"kid","lit":false},"rock":{"holder":"yard"}}});
    assert!(card(&packs, "forest", "kid").is_none());
    let (avatar, kid) = card(&packs, "forest, school", "kid").unwrap();
    let keys = |game: &Value| -> Vec<String> {
        slots(&packs, "kid", avatar, kid, game, &|path| {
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
    let words = &slots(&packs, "kid", true, kid, &game, &|_| true)[2].1;
    assert!(words.contains("Torch (not lit). A torch."));
    let (is_avatar, rock) = card(&packs, "", "rock").unwrap();
    assert_eq!(
        slots(&packs, "rock", is_avatar, rock, &game, &|_| false)[0].0,
        "art"
    );
    let (_, book) = card(&packs, "", "book").unwrap();
    assert!(slots(&packs, "book", false, book, &game, &|_| false).is_empty());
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
