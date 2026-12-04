use super::super::tests::context;
use super::super::*;
use serde_json::json;

fn scene(blind: bool) -> Context {
    let mut c = context();
    c.outcome = Some(
        serde_json::from_value(json!({
            "card": {"kind":"arrive","target":null,"item":null,"receive":null,"destination":null,"accepted":null},
            "avatars": [
                {"id":"vale","location":"station","holding":["lamp"],"travel":null},
                {"id":"moth","location":"station","holding":[],"travel":null}
            ],
            "items": [
                {"id":"lamp","holder":"vale","location":"station"},
                {"id":"bell","holder":"station","location":"station"}
            ],
            "observations": []
        }))
        .unwrap(),
    );
    if blind {
        c.entities[0].senses = vec!["blind".into()];
    }
    c
}

fn prompt(c: &Context) -> String {
    let Prompt {
        system: _,
        lead,
        assistant,
        user,
    } = messages(c, &c.entities[0], Part::Line);
    [lead, assistant, user].join("\n")
}

#[test]
fn a_sighted_speaker_sees_the_scene() {
    let seen = prompt(&scene(false));
    assert!(seen.contains("Pip"), "{seen}");
    assert!(seen.contains("Bell"), "{seen}");
}

#[test]
fn a_blind_speaker_hears_the_talk_and_holds_only_what_is_in_hand() {
    let mut c = scene(true);
    c.conversation = vec![serde_json::from_value(
        json!({"actorId":"moth","text":"The night is long, and I am cold.","witnesses":["vale","moth"]}),
    )
    .unwrap()];
    let heard = prompt(&c);
    assert!(
        heard.contains("The night is long, and I am cold."),
        "{heard}"
    );
    assert!(!heard.contains("Pip"), "{heard}");
    assert!(!heard.contains("Empty station"), "{heard}");
    assert!(!heard.contains("Bell"), "{heard}");
    assert!(!heard.contains("a clock face ticks"), "{heard}");
    assert!(heard.contains("Lamp") || heard.contains("lamp"), "{heard}");
    assert!(!heard.to_lowercase().contains("blind"), "{heard}");
}

#[test]
fn a_known_voice_keeps_its_name_once_it_speaks() {
    let mut c = scene(true);
    c.entities[0].between =
        vec![serde_json::from_value(json!({"with":"moth","facts":[],"said":[]})).unwrap()];
    assert!(!prompt(&c).contains("Pip"));
    c.conversation = vec![serde_json::from_value(
        json!({"actorId":"moth","text":"It is only me.","witnesses":["vale","moth"]}),
    )
    .unwrap()];
    assert!(prompt(&c).contains("Pip"));
}

#[test]
fn only_known_senses_on_avatars_are_valid() {
    let mut c = scene(true);
    assert!(senses::valid(&c.entities[0]));
    c.entities[0].senses = vec!["deaf".into()];
    assert!(!senses::valid(&c.entities[0]));
    c.entities[2].senses = vec!["blind".into()];
    assert!(!senses::valid(&c.entities[2]));
}
