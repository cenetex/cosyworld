use super::super::tests::context;
use super::super::*;
use serde_json::json;

fn scene(blind: bool) -> Context {
    let mut c = context();
    c.outcome = Some(
        serde_json::from_value(json!({
            "card": {"kind":"arrive","target":null,"item":null,"receive":null,"destination":null,"accepted":null},
            "avatars": [
                {"id":"vale","location":"station","holding":["lamp","cloth"],"heldItem":"lamp","travel":null},
                {"id":"moth","location":"station","holding":[],"travel":null}
            ],
            "items": [
                {"id":"lamp","holder":"vale","location":"station"},
                {"id":"cloth","holder":"vale","location":"station"},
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
    assert!(seen.to_lowercase().contains("black cloth"), "{seen}");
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
    assert!(!heard.to_lowercase().contains("black cloth"), "{heard}");
    assert!(!heard.contains("a clock face ticks"), "{heard}");
    assert!(heard.contains("Lamp") || heard.contains("lamp"), "{heard}");
    assert!(!heard.to_lowercase().contains("blind"), "{heard}");
}

#[test]
fn the_first_active_talk_names_the_partner_and_leaves_other_people_anonymous() {
    let mut c = crowd(true, false);
    let outcome = c.outcome.as_mut().unwrap();
    outcome.card.kind = "talk".into();
    outcome.card.target = Some("moth".into());
    let first = prompt(&c);
    assert!(first.contains("Pip"), "{first}");
    assert!(!first.contains("Badger"), "{first}");

    c.entities[0].between =
        vec![serde_json::from_value(json!({"with":"moth","facts":[],"said":[]})).unwrap()];
    c.conversation = vec![serde_json::from_value(
        json!({"actorId":"moth","text":"It is only me.","witnesses":["vale","moth"]}),
    )
    .unwrap()];
    c.outcome.as_mut().unwrap().card.kind = "wait".into();
    let later = prompt(&c);
    assert!(later.contains("It is only me."), "{later}");
    assert!(!later.contains("Pip"), "{later}");

    let outcome = c.outcome.as_mut().unwrap();
    outcome.card.target = None;
    outcome.talk_from = Some("moth".into());
    assert!(valid_outcome(outcome));
    let greeted = prompt(&c);
    assert!(greeted.contains("Pip"), "{greeted}");
    assert!(!greeted.contains("Badger"), "{greeted}");
}

#[test]
fn a_blind_voice_uses_only_the_chosen_item_and_anonymous_paths() {
    let mut c = scene(true);
    let speaker = &c.entities[0];
    let actual = "I can take the Black Cloth from Pip and look toward Black pond.";
    let (line, _) = Check::new(&c, speaker, Part::Line)
        .verdict(actual, true)
        .unwrap();
    assert!(
        !line.contains("Black Cloth") && !line.contains("Pip") && !line.contains("Black pond"),
        "{line}"
    );
    let held = "I still have the Lamp.";
    let (line, _) = Check::new(&c, speaker, Part::Line)
        .verdict(held, true)
        .unwrap();
    assert!(line.contains("Lamp"), "{line}");

    c.entities[0]
        .facts
        .push("The way to Black pond starts here.".into());
    let seen = prompt(&c);
    assert!(!seen.contains("Black pond"), "{seen}");
    c.outcome.as_mut().unwrap().avatars[0].held_item = None;
    let empty = prompt(&c);
    assert!(!empty.to_lowercase().contains("lamp"), "{empty}");
}

#[test]
fn a_blind_resident_does_not_name_the_item_or_giver_in_a_take_result() {
    let mut c = scene(false);
    let mut oedipus = c.entities[0].clone();
    oedipus.id = "greek-colonus-keeper".into();
    oedipus.senses = vec!["blind".into()];
    c.outcome.as_mut().unwrap().card.kind = "take".into();
    c.outcome.as_mut().unwrap().card.item = Some("greek-household-token".into());
    c.speakers = vec!["vale".into(), oedipus.id.clone()];
    c.entities.push(oedipus.clone());
    let raw = "I take the Household Token from Vale.";
    let (blind, _) = Check::new(&c, &oedipus, Part::Line)
        .verdict(raw, true)
        .unwrap();
    assert_eq!(blind, "I take something from someone.");
    let (sighted, _) = Check::new(&c, &c.entities[3], Part::Line)
        .verdict(raw, true)
        .unwrap();
    assert_eq!(sighted, raw);
}

#[test]
fn a_blind_resident_knows_what_he_took_and_is_holding() {
    let mut c = scene(false);
    let resident = "greek-colonus-keeper";
    let token = "greek-household-token";
    let mut oedipus = c.entities[3].clone();
    oedipus.id = resident.into();
    oedipus.facts.clear();
    oedipus.memories.clear();
    oedipus.senses = vec!["blind".into()];
    oedipus.perception = Some(Default::default());
    c.entities[3] = oedipus;
    c.speakers = vec![resident.into()];
    let mut outcome = c.outcome.take().unwrap();
    outcome.card.kind = "ask".into();
    outcome.card.item = Some("lamp".into());
    outcome.card.target = Some(resident.into());
    outcome.card.accepted = Some(true);
    let avatar = &mut outcome.avatars[1];
    avatar.id = resident.into();
    avatar.holding = vec![token.into()];
    avatar.held_item = Some(token.into());
    outcome.items[2].id = token.into();
    outcome.items[2].holder = resident.into();
    c.outcome = Some(outcome);

    let speaker = &c.entities[3];
    let prompt = messages(&c, speaker, Part::Line).assistant;
    assert!(
        prompt.contains("I'm holding the Household Token."),
        "{prompt}"
    );
    assert!(
        !prompt.contains("Vale") && !prompt.contains("Lamp"),
        "{prompt}"
    );

    let check = Check::new(&c, speaker, Part::Line);
    for line in [
        "I stand here, Oedipus, before you. I ask you, who are you that you hold Household Token in your hand?",
        "Why are you holding the Household Token?",
        "The Household Token is in your hand.",
    ] {
        assert_eq!(check.verdict(line, true), Err("custody"), "{line}");
    }
    for line in [
        "I have the Household Token in my hand.",
        "Would you hold the Household Token for me?",
        "Do you want to hold the Household Token?",
    ] {
        let (spoken, _) = check.verdict(line, true).unwrap();
        assert_eq!(spoken, line);
    }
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
fn a_blind_prophet_remembers_the_doom_but_keeps_its_subject_anonymous() {
    let mut c = scene(true);
    c.entities[0]
        .facts
        .push("I know Pip will die at home after rising once more.".into());
    let heard = prompt(&c);
    assert!(
        heard.contains("I know someone will die at home after rising once more."),
        "{heard}"
    );
    assert!(!heard.contains("Pip"), "{heard}");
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
