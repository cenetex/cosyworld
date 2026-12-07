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

#[test]
fn a_fated_avatar_uses_its_new_expression() {
    let mut c = scene(false);
    for (voice, mode) in [
        ("movement", expression::Mode::Movement),
        ("emoji", expression::Mode::Emoji),
    ] {
        c.entities[0].expression = Some(voice.into());
        assert!(senses::valid(&c.entities[0]));
        assert_eq!(expression::of(&c.entities[0]), mode);
    }
    c.entities[1].expression = Some("movement".into());
    assert!(!senses::valid(&c.entities[1]));
}

#[test]
fn a_form_seed_replaces_the_profile_seed() {
    let mut c = scene(false);
    let before = messages(&c, &c.entities[0], Part::Line).system;
    c.entities[0].seed = Some("Vale, home from the hollow.".into());
    let after = messages(&c, &c.entities[0], Part::Line).system;
    assert!(
        after.contains("You are Vale, home from the hollow."),
        "{after}"
    );
    assert_ne!(before, after);
    assert!(valid(&c));
}

#[test]
fn a_seed_belongs_to_an_avatar_and_stays_short() {
    let mut c = scene(false);
    c.entities[1].seed = Some("A station.".into());
    assert!(!valid(&c));
    c.entities[1].seed = None;
    c.entities[0].seed = Some("x".repeat(121));
    assert!(!valid(&c));
}

#[test]
fn a_blind_waking_names_no_place_and_no_sight() {
    let mut c = scene(true);
    c.waking = true;
    c.speakers = vec!["vale".into()];
    let woke = prompt(&c);
    assert!(!woke.contains("Empty station"), "{woke}");
    assert!(!woke.contains("a clock face ticks"), "{woke}");
    assert!(!woke.contains("Bell"), "{woke}");
}

fn crowd(blind: bool, perceived: bool) -> Context {
    let mut c = scene(blind);
    if let Some(outcome) = c.outcome.as_mut() {
        outcome.avatars.push(
            serde_json::from_value(
                json!({"id":"badger","location":"station","holding":[],"travel":null}),
            )
            .unwrap(),
        );
    }
    if perceived {
        c.entities[0].perception = Some(Default::default());
    }
    c
}

#[test]
fn a_speaker_knows_how_everyone_here_goes() {
    for perceived in [false, true] {
        let heard = prompt(&crowd(false, perceived));
        assert!(heard.contains("by he/him"), "{heard}");
        assert!(heard.contains("Badger"), "{heard}");
    }
}

#[test]
fn a_blind_speaker_hears_no_names_through_pronouns() {
    for perceived in [false, true] {
        let heard = prompt(&crowd(true, perceived));
        assert!(!heard.contains("Badger"), "{heard}");
        assert!(!heard.contains("Pip"), "{heard}");
        assert!(!heard.contains("goes by"), "{heard}");
    }
}

#[test]
fn a_blind_prophet_still_names_the_doomed() {
    let mut c = scene(true);
    c.entities[0]
        .facts
        .push("I know Pip will die at home after rising once more.".into());
    let heard = prompt(&c);
    assert!(
        heard.contains("I know Pip will die at home after rising once more."),
        "{heard}"
    );
    assert_eq!(heard.matches("Pip").count(), 1, "{heard}");
    assert!(!heard.contains("Bell"), "{heard}");
}

#[test]
fn one_who_became_tiresias_is_named_and_gendered_as_him() {
    let mut c = scene(false);
    if let Some(outcome) = c.outcome.as_mut() {
        outcome.avatars.push(
            serde_json::from_value(
                json!({"id":"greek-tiresias","location":"station","holding":[],"travel":null}),
            )
            .unwrap(),
        );
    }
    let heard = prompt(&c);
    assert!(heard.contains("Tiresias by he/him"), "{heard}");
    assert!(!heard.contains("Ismene"), "{heard}");
}

#[test]
fn oedipus_is_gendered_as_he_him() {
    let mut c = scene(false);
    if let Some(outcome) = c.outcome.as_mut() {
        outcome.avatars.push(
            serde_json::from_value(
                json!({"id":"greek-colonus-keeper","location":"station","holding":[],"travel":null}),
            )
            .unwrap(),
        );
    }
    let heard = prompt(&c);
    assert!(heard.contains("Oedipus by he/him"), "{heard}");
}
