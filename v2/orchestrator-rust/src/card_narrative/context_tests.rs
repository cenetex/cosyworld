use super::super::*;
use super::{bard_context, bell_context, context, solo_departure, EARNED_VERSE, POEM_FACT};

#[test]
fn poem_context_names_its_travellers_without_couplet_text() {
    let c = bard_context();
    let check = Check::new(&c, &c.entities[3], Part::Line);
    assert!(!idiolect(&c.entities[3], Part::Line).contains("sing an earned couplet"));
    for words in [
        EARNED_VERSE,
        "I hear a hard choice in those lines.",
        "I wonder how she will remember that refusal.",
    ] {
        assert_eq!(check.clean(words, true), Ok(words.into()));
    }
    let invented = "I laid her brother in the earth. The king's words crossed the wind.";
    assert!(check.flags(invented).contains(&"story_outcome"));
    let prompt = transcript(&c, &c.entities[3], Part::Line);
    assert!(prompt.contains(POEM_FACT));
    assert!(!prompt.contains("Her brother waited by the wall."));
    assert!(recital::valid(
        "greek-rhapsode",
        c.entities[3].poem.as_ref(),
        c.turn
    ));
    let mut altered = bard_context();
    altered.entities[3].poem.as_mut().unwrap().stanzas[0].id = "greek-invented-deed".into();
    assert!(!recital::valid(
        "greek-rhapsode",
        altered.entities[3].poem.as_ref(),
        altered.turn
    ));
}

#[test]
fn authored_claims_follow_earned_burial_permission_and_report() {
    let packs: Value = serde_json::from_str(include_str!("../../../card-game/packs.json")).unwrap();
    let recital = &packs["packs"]
        .as_array()
        .unwrap()
        .iter()
        .find(|pack| pack["id"] == "greek-drama")
        .unwrap()["recital"];
    for (choice, buried) in [
        ("greek-bury-polynices", true),
        ("greek-return-water-jar", false),
    ] {
        let mut c = bard_context();
        c.entities[3].poem = Some(
            serde_json::from_value(json!({
                "title":recital["title"], "stanzas":[{"id":choice,"turn":1,
                    "authorId":"vale","authorName":"Vale"}]
            }))
            .unwrap(),
        );
        assert!(valid(&c));
        let check = Check::new(&c, &c.entities[3], Part::Line);
        assert_eq!(
            check.clean("I buried her brother.", true).is_ok(),
            buried,
            "{choice}"
        );
        // No verse claims Creon's leave any more: nothing can make it true.
        assert!(check
            .clean("The king gave permission for this one grave.", true)
            .is_ok());
        assert!(check
            .clean("I wonder what that choice will mean tomorrow.", true)
            .is_ok());
    }
}

#[test]
fn full_poem_context_names_every_traveller() {
    let packs: Value = serde_json::from_str(include_str!("../../../card-game/packs.json")).unwrap();
    let recital = &packs["packs"]
        .as_array()
        .unwrap()
        .iter()
        .find(|pack| pack["id"] == "greek-drama")
        .unwrap()["recital"];
    let verses = recital["verses"].as_array().unwrap();
    let names = ["Vale", "Mara", "an earlier traveler"];
    let stanzas: Vec<_> = verses
        .iter()
        .enumerate()
        .map(|(i, verse)| {
            let name = names[i % 3];
            json!({"id":verse["choice"],"turn":i+1,"authorId":null,"authorName":name})
        })
        .collect();
    let mut poem: recital::Poem =
        serde_json::from_value(json!({"title":recital["title"],"stanzas":stanzas})).unwrap();
    assert!(recital::valid("greek-rhapsode", Some(&poem), 100));
    assert!(recital::known_authors(&poem));
    let prompt = recital::prompt_lines(&poem);
    assert_eq!(
        prompt,
        ["My poem Before the Burial holds deeds by Vale, Mara, an earlier traveler."]
    );
    poem.stanzas[2].author_id = Some("vale".into());
    assert!(!recital::known_authors(&poem));
}

#[test]
fn custody_claims_follow_final_holder_and_each_speakers_listener() {
    let mut c = bell_context();
    let words = "The bell is yours to keep now, Vale.";
    let keeper = Check::new(&c, &c.entities[3], Part::Line);
    assert!(keeper.flags(words).contains(&"custody"));
    assert_eq!(
        keeper.clean("The bell is mine now.", true),
        Ok("The bell is mine now.".into())
    );
    assert!(custody::consistent(
        "I remember when the bell was yours.",
        &c,
        "keeper"
    ));
    assert!(custody::consistent("The bell is yours?", &c, "keeper"));
    assert!(custody::consistent(
        "The bell is yours to keep now.",
        &c,
        "vale"
    ));
    let prompt = transcript(&c, &c.entities[3], Part::Line);
    assert!(prompt.contains("I received the Bell from Vale."));
    let vale = transcript(&c, &c.entities[0], Part::Line);
    assert!(
        !vale.contains("The keeper has the Oil flask and the Bell at Mirror attic."),
        "{vale}"
    );
    // Custody is checked against the resolved world, not prompt words.
    assert!(!vale.contains("Final custody"));
    let check = Check::new(&c, &c.entities[0], Part::Line);
    assert!(check
        .flags("The oil flask is mine now.")
        .contains(&"custody"));
    assert!(prompt.contains("I'm leaving Empty station for Mirror attic"));
    let outcome = c.outcome.as_mut().unwrap();
    outcome
        .items
        .iter_mut()
        .find(|item| item.id == "bell")
        .unwrap()
        .holder = "vale".into();
    outcome
        .items
        .iter_mut()
        .find(|item| item.id == "bell")
        .unwrap()
        .location = "station".into();
    outcome.avatars[2].holding.retain(|item| item != "bell");
    outcome.avatars[0].holding.push("bell".into());
    c.events
        .push("The keeper gives the Bell back to Vale before leaving.".into());
    assert_eq!(
        Check::new(&c, &c.entities[3], Part::Line).clean(words, true),
        Ok(words.into())
    );
    assert!(!custody::consistent("The bell is mine now.", &c, "keeper"));
}

#[test]
fn explicit_scenery_choices_keep_legacy_contexts_and_actor_voices() {
    let mut c = context();
    assert!(c.scenery);
    assert!(voiced(&c).contains(&c.location));
    c.scenery = false;
    assert!(valid(&c));
    assert_eq!(voiced(&c), vec!["vale", "moth", "lamp"]);
    let saved = serde_json::to_value(&c).unwrap();
    let retry: Context = serde_json::from_value(saved.clone()).unwrap();
    assert_eq!(voiced(&retry), voiced(&c));
    let mut invalid = saved;
    invalid["scenery"] = json!("sometimes");
    assert!(serde_json::from_value::<Context>(invalid).is_err());
}

#[test]
fn voice_settings_come_from_the_profile_and_validated_overrides() {
    let env = |pairs: &'static [(&'static str, &'static str)]| {
        move |name: &str| {
            pairs
                .iter()
                .find(|(key, _)| *key == name)
                .map(|(_, value)| value.to_string())
        }
    };
    let hosted = VoiceSettings::from_lookup(env(&[])).unwrap();
    assert_eq!(hosted, VoiceSettings::hosted());
    assert_eq!(hosted.client_budget(), Duration::from_secs(30));
    let local =
        VoiceSettings::from_lookup(env(&[("COSYWORLD_CARD_TEXT_PROFILE", "local")])).unwrap();
    assert_eq!(local, VoiceSettings::local());
    assert_eq!(local.parallel, 1);
    assert_eq!(local.client_budget(), Duration::from_secs(248));
    let tuned = VoiceSettings::from_lookup(env(&[
        ("COSYWORLD_CARD_TEXT_PROFILE", "local"),
        ("COSYWORLD_CARD_TEXT_CALL_TIMEOUT_SECS", "30"),
        ("COSYWORLD_CARD_TEXT_SCENE_TIMEOUT_SECS", "120"),
        ("COSYWORLD_CARD_TEXT_PARALLEL", "2"),
    ]))
    .unwrap();
    assert_eq!(
        (tuned.call_timeout, tuned.scene_timeout, tuned.parallel),
        (Duration::from_secs(30), Duration::from_secs(120), 2)
    );
    for bad in [
        &[("COSYWORLD_CARD_TEXT_PROFILE", "fast")][..],
        &[("COSYWORLD_CARD_TEXT_PARALLEL", "0")],
        &[("COSYWORLD_CARD_TEXT_CALL_TIMEOUT_SECS", "30")],
    ] {
        let pairs: &'static [(&'static str, &'static str)] = bad;
        assert!(VoiceSettings::from_lookup(env(pairs)).is_err(), "{bad:?}");
    }
}

#[test]
fn profiles_supply_visible_details_and_discoveries_come_from_events() {
    let mut c = context();
    c.location = "attic".into();
    c.entities[1].id = "attic".into();
    let attic = idiolect(&c.entities[1], Part::Line);
    assert!(attic.contains("atmospheric caption"));
    assert!(
        transcript(&c, &c.entities[1], Part::Line).contains("tall mirror reflecting a black shore")
    );
    assert!(idiolect(&c.entities[2], Part::Line).contains("soot-dark"));
    let all = profiles().to_string();
    assert!(!all.contains("makes reflections into paths"));
    assert!(!all.contains("Lamplight can open a path"));
    assert!(!transcript(&c, &c.entities[1], Part::Line).contains("Vale arrived"));
}

#[test]
fn validates_resolved_turn_and_exact_travel_companions() {
    let mut c = context();
    c.outcome = Some(solo_departure());
    assert!(valid(&c));
    let vale = transcript(&c, &c.entities[0], Part::Line);
    assert!(vale.contains("I'm at Empty station."));
    assert!(vale.contains("Pip is leaving for Black pond, alone."));
    assert!(!vale.contains("The keeper"));
    let o = c.outcome.as_mut().unwrap();
    o.avatars[1]
        .travel
        .as_mut()
        .unwrap()
        .companions
        .push("vale".into());
    assert!(!valid(&c));
    let o = c.outcome.as_mut().unwrap();
    o.avatars[0].location = "pond".into();
    o.avatars[0].travel = Some(Travel {
        from: "station".into(),
        to: "pond".into(),
        companions: vec!["moth".into()],
    });
    o.card.kind = "accompany".into();
    o.card.target = Some("moth".into());
    o.card.destination = Some("pond".into());
    o.card.accepted = Some(true);
    assert!(valid(&c));
    let vale = transcript(&c, &c.entities[0], Part::Line);
    assert!(vale.contains("I'm leaving Empty station for Black pond with Pip."));
    assert!(vale.contains("Pip is leaving for Black pond, with Vale."));
    c.outcome.as_mut().unwrap().avatars[1]
        .travel
        .as_mut()
        .unwrap()
        .to = "attic".into();
    assert!(!valid(&c));
    c.outcome = Some(solo_departure());
    c.outcome
        .as_mut()
        .unwrap()
        .avatars
        .push(solo_departure().avatars.remove(0));
    assert!(!valid(&c));
    c.outcome = Some(solo_departure());
    c.outcome.as_mut().unwrap().items[0].holder = "invented-person".into();
    assert!(!valid(&c));
    c.outcome = Some(solo_departure());
    c.outcome.as_mut().unwrap().card.kind = "invented-action".into();
    assert!(!valid(&c));
}

#[test]
fn accepts_steam_clock_crossing_and_badgers_wake() {
    let mut c = context();
    c.location = "clearing".into();
    c.focus = None;
    c.speakers = vec!["vale".into()];
    c.entities.retain(|e| e.id == "vale");
    c.entities.push(
        serde_json::from_value(json!({
            "id":"clearing","facts":["The reflected path leads to Black pond."],
            "desire":null,"memories":[],"previous":null
        }))
        .unwrap(),
    );
    c.entities.push(
        serde_json::from_value(json!({
            "id":"badger","facts":["Asleep on warm moss."],
            "desire":{"items":[],"location":"clearing","avatars":[]},
            "memories":[],"previous":null
        }))
        .unwrap(),
    );
    let mut o = solo_departure();
    o.card.kind = "ring".into();
    o.card.item = Some("bell".into());
    o.avatars[0].location = "clearing".into();
    o.avatars[0].holding = vec!["bell".into()];
    o.avatars[0].travel = Some(Travel {
        from: "pond".into(),
        to: "clearing".into(),
        companions: vec![],
    });
    o.avatars[2].holding.retain(|id| id != "bell");
    o.items[3].holder = "vale".into();
    o.items[3].location = "clearing".into();
    o.avatars.push(AvatarOutcome {
        id: "badger".into(),
        location: "clearing".into(),
        holding: vec![],
        held_item: None,
        travel: None,
    });
    c.outcome = Some(o);
    assert!(valid(&c));
    assert_eq!(voiced(&c), ["vale", "clearing"]);
    let badger = transcript(&c, &c.entities[2], Part::Line);
    assert!(badger.contains("Asleep on warm moss."));
    assert!(badger.contains("Vale has just come from Black pond, alone."));
    c.speakers.push("badger".into());
    c.entities[2].facts =
        vec!["Awake after Vale spoke. Still grumpy about the interruption.".into()];
    let o = c.outcome.as_mut().unwrap();
    o.card.kind = "talk".into();
    o.card.item = None;
    o.card.target = Some("badger".into());
    o.avatars[0].travel = None;
    assert!(valid(&c));
    assert_eq!(voiced(&c), ["vale", "badger", "clearing"]);
    let badger = &c.entities[2];
    assert!(
        idiolect(badger, Part::Line).starts_with("I am Grumpy Badger, a badger of the clearing.")
    );
    let heard = transcript(&c, badger, Part::Line);
    assert!(heard.contains("Awake after Vale spoke. Still grumpy about the interruption."));
    assert!(heard.contains("I'm talking with Vale."));
    assert!(!heard.contains("Grumpy Badger:"));
    assert!(transcript(&c, &c.entities[0], Part::Line).contains("I'm talking with Grumpy Badger."));
}

#[test]
fn chosen_combat_sets_intent_even_after_an_earlier_apology() {
    let mut c = context();
    c.conversation.push(SpokenLine {
        signed: None,
        witnesses: Some(vec!["vale".into(), "moth".into(), "keeper".into()]),
        actor_id: "vale".into(),
        text: "I am sorry. I will ask gently.".into(),
        ..Default::default()
    });
    c.outcome = Some(solo_departure());
    for (verb, mine, theirs) in [
        (
            "threaten",
            "I'm threatening Pip.",
            "Vale is threatening me.",
        ),
        ("attack", "I'm attacking Pip.", "Vale is attacking me."),
        (
            "guard",
            "I'm guarding against Pip.",
            "Vale is guarding against me.",
        ),
    ] {
        let card = &mut c.outcome.as_mut().unwrap().card;
        card.kind = verb.into();
        card.target = Some("moth".into());
        // The earlier apology is only recent talk, after the chosen
        // stance, which stands as this moment.
        let vale = transcript(&c, &c.entities[0], Part::Line);
        let (now, talk) = vale.rsplit_once("\n\n").unwrap();
        assert!(now.contains(mine));
        assert!(!now.contains("I am sorry"));
        assert!(talk.contains("I said: \"I am sorry."));
        let pip = transcript(&c, &c.entities[3], Part::Line);
        assert!(pip.contains(theirs));
        // For Pip, the apology is the line Vale last said to them.
        assert!(!pip.contains("I am sorry"));
    }
}

#[test]
fn separates_coincident_arrivals_from_shared_trips_for_every_voice() {
    let mut c = context();
    let mut o = solo_departure();
    o.avatars[0].location = "pond".into();
    o.avatars[0].travel = Some(Travel {
        from: "station".into(),
        to: "pond".into(),
        companions: vec![],
    });
    o.card.kind = "move".into();
    o.card.target = Some("pond".into());
    c.location = "pond".into();
    c.entities[1].id = "pond".into();
    c.outcome = Some(o);
    let vale = transcript(&c, &c.entities[0], Part::Line);
    assert!(vale.contains("I've just come to Black pond from Empty station on my own."));
    assert!(vale.contains("Pip has just come from Empty station, alone."));
    assert!(!vale.contains("The keeper"));
    let pond = transcript(&c, &c.entities[1], Part::Line);
    assert!(!pond.contains("Vale has just come"));
    assert!(pond.contains("Current scene:\nBlack pond."));
    assert!(pond.ends_with("\nBlack pond:"));
    let o = c.outcome.as_mut().unwrap();
    o.avatars[0]
        .travel
        .as_mut()
        .unwrap()
        .companions
        .push("moth".into());
    o.avatars[1]
        .travel
        .as_mut()
        .unwrap()
        .companions
        .push("vale".into());
    let vale = transcript(&c, &c.entities[0], Part::Line);
    assert!(vale.contains("I've just come to Black pond from Empty station with Pip."));
    assert!(vale.contains("Pip has just come from Empty station, with Vale."));
}

#[test]
fn accepts_the_discovered_cast_at_each_opening_stage() {
    let mut o = solo_departure();
    o.avatars.retain(|a| a.id == "vale");
    o.avatars[0].location = "attic".into();
    o.items.retain(|i| i.id == "lamp");
    o.items[0].holder = "vale".into();
    o.items[0].location = "attic".into();
    assert!(valid_outcome(&o));
    o.avatars.push(solo_departure().avatars.remove(1));
    assert!(valid_outcome(&o));
    o.avatars.push(solo_departure().avatars.remove(0));
    assert!(!valid_outcome(&o));
}

#[test]
fn accepts_resolved_answers_from_personal_interests() {
    let mut o = solo_departure();
    o.card.kind = "ask".into();
    o.card.target = Some("moth".into());
    o.card.item = Some("lamp".into());
    for answer in [None, Some(false), Some(true)] {
        o.card.accepted = answer;
        assert!(valid_outcome(&o));
    }
    o.card.destination = Some("pond".into());
    assert!(!valid_outcome(&o));
}

#[test]
fn accepts_a_pour_into_the_lamp() {
    let mut o = solo_departure();
    o.card.kind = "refuel".into();
    (o.card.item, o.card.target) = (Some("oil".into()), Some("lamp".into()));
    assert!(valid_outcome(&o));
}

#[test]
fn accepts_recorded_answers_to_give_and_trade() {
    // Every Give and Trade records its answer; a refusal is a real outcome.
    for (verb, receive) in [("give", None), ("trade", Some("oil"))] {
        let mut o = solo_departure();
        o.card.kind = verb.into();
        o.card.target = Some("keeper".into());
        o.card.item = Some("lamp".into());
        o.card.receive = receive.map(Into::into);
        for answer in [None, Some(false), Some(true)] {
            o.card.accepted = answer;
            assert!(valid_outcome(&o), "{verb} {answer:?}");
        }
        o.card.destination = Some("pond".into());
        assert!(!valid_outcome(&o), "{verb} with a destination");
    }
    // A refused gift is never told to either side as received.
    let mut c = bell_context();
    c.outcome.as_mut().unwrap().card.accepted = Some(false);
    assert!(!custody::facts(&c, "keeper")
        .iter()
        .any(|fact| fact.starts_with("I received")));
    assert!(!custody::facts(&c, "vale")
        .iter()
        .any(|fact| fact.starts_with("I gave")));
    c.outcome.as_mut().unwrap().card.accepted = Some(true);
    assert!(custody::facts(&c, "keeper")
        .iter()
        .any(|fact| fact.starts_with("I received")));
}

#[test]
fn validates_entity_memory_and_model_output() {
    let mut c = context();
    assert!(valid(&c));
    let vale = transcript(&c, &c.entities[0], Part::Line);
    assert!(vale.contains("I ask Pip what they want."));
    assert!(vale.contains("Holding the lamp."));
    // Past deeds stay out of a line (#1537); reflection still reads them.
    assert!(!transcript(&c, &c.entities[2], Part::Line).contains("I remember:"));
    assert!(
        transcript(&c, &c.entities[2], Part::Thought).contains("I remember: Vale lit the lamp.")
    );
    // Spoken lines stay out of speech; reflection still reads them.
    let pip = transcript(&c, &c.entities[3], Part::Line);
    assert!(!pip.contains("I offered my cloth."));
    assert!(
        transcript(&c, &c.entities[3], Part::Thought).contains("I said: \"I offered my cloth.\"")
    );
    // Who I am, and no direction (owner, 2026-11-03).
    assert_eq!(idiolect(&c.entities[3], Part::Line), "I am Pip, a moth.");
    c.action = Some("x".repeat(651));
    assert!(!valid(&c));
    c = context();
    c.entities[1].memories[0].turn = 5;
    assert!(!valid(&c));
    c = context();
    c.entities[0].facts.push("x".repeat(241));
    assert!(!valid(&c));
    c = context();
    c.entities[0].id = "arbitrary-prompt".into();
    assert!(!valid(&c));
}

#[test]
fn continuation_keeps_listener_context_and_trusts_current_turn_words() {
    let mut c = context();
    c.scenery = false;
    c.focus = None;
    c.speakers = vec!["moth".into()];
    let mut outcome = serde_json::to_value(solo_departure()).unwrap();
    outcome["card"]["kind"] = json!("talk");
    outcome["card"]["target"] = json!("moth");
    c.outcome = Some(serde_json::from_value(outcome).unwrap());
    c.disclosures = serde_json::from_value(json!([{
        "factId":"event:2", "speaker":"moth", "listener":"vale",
        "eventSeq":3, "text":"Pip found a shell beside the pond."
    }]))
    .unwrap();
    c.conversation = vec![SpokenLine {
        signed: None,
        witnesses: Some(vec!["vale".into(), "moth".into()]),
        actor_id: "vale".into(),
        text: "Would you stay here with me, Pip?".into(),
        ..Default::default()
    }];
    assert!(valid(&c));
    assert_eq!(voiced(&c), ["moth"]);
    let mut c = untrusted::trusted(untrusted::signed(&c)).unwrap();
    assert_eq!(c.conversation.len(), 1);
    assert_eq!(listener(&c, "moth").as_deref(), Some("vale"));
    assert!(
        conversation::user(&c, entity(&c, "moth")).contains("Would you stay here with me, Pip?")
    );
    // The published actor is still the remaining speaker's listener.
    c.entities.retain(|e| e.id != "vale");
    assert!(!valid(&c));
}

#[test]
fn validates_ordered_scene_events_and_recent_conversation() {
    let mut c = context();
    c.events = vec!["Pip leaves for Black pond.".into()];
    c.conversation = vec![SpokenLine {
        signed: None,
        witnesses: Some(vec!["vale".into(), "moth".into(), "keeper".into()]),
        actor_id: "vale".into(),
        text: "Where are you going?".into(),
        ..Default::default()
    }];
    let mut keeper = context().entities.remove(3);
    keeper.id = "keeper".into();
    c.entities.push(keeper);
    c.speakers.push("keeper".into());
    assert!(valid(&c));
    let keeper = transcript(&c, &c.entities[4], Part::Line);
    assert!(keeper.contains("Pip leaves for Black pond.\n"));
    assert!(!keeper.contains("Where are you going?"));
    assert!(keeper.contains("I'm talking with Vale."));
    c.conversation[0].actor_id = "pond".into();
    assert!(!valid(&c));
    c.conversation.clear();
    c.events = vec!["x".repeat(651)];
    assert!(!valid(&c));
    c.events = vec!["Wait.".into(); 9];
    assert!(!valid(&c));
}

#[test]
fn one_client_cannot_spend_the_shared_hour_alone() {
    let mut limits = RateLimiter::default();
    let greedy: IpAddr = "203.0.113.1".parse().unwrap();
    let start = Instant::now();
    // The greedy client stays under its per-minute limit the whole time.
    let mut admitted = 0;
    for request in 0..PER_HOUR.max_hits as u64 {
        if admit(
            &mut limits,
            greedy,
            start + Duration::from_secs(request * 2),
        ) {
            admitted += 1;
        }
    }
    assert_eq!(admitted, PER_CLIENT_HOUR.max_hits);
    const { assert!(PER_CLIENT_HOUR.max_hits * 5 <= PER_HOUR.max_hits) };
    // Another client still has the shared budget.
    let later = start + Duration::from_secs(PER_HOUR.max_hits as u64 * 2);
    for offset in 0..PER_MINUTE.max_hits as u64 {
        assert!(admit(
            &mut limits,
            "198.51.100.7".parse().unwrap(),
            later + Duration::from_secs(offset)
        ));
    }
    // The greedy client recovers once its own hour rolls over.
    assert!(admit(
        &mut limits,
        greedy,
        start + Duration::from_secs(3600 + 1)
    ));
}

#[test]
fn in_flight_slots_are_per_client_and_released_on_drop() {
    let in_flight = Arc::new(InFlight::default());
    let a: IpAddr = "203.0.113.1".parse().unwrap();
    let b: IpAddr = "203.0.113.2".parse().unwrap();
    let first = in_flight.try_enter(a, 1).expect("first slot");
    assert!(in_flight.try_enter(a, 1).is_none());
    let other = in_flight.try_enter(b, 1).expect("other client slot");
    assert_eq!(in_flight.count(a), 1);
    drop(first);
    assert_eq!(in_flight.count(a), 0);
    assert!(in_flight.counts.lock().unwrap().get(&a).is_none());
    let _again = in_flight.try_enter(a, 1).expect("released slot");
    drop(other);
    assert_eq!(in_flight.count(b), 0);
}

#[test]
fn legacy_null_hope_is_accepted_but_never_forwarded() {
    let mut value = serde_json::to_value(&context().entities[0]).unwrap();
    value["hope"] = Value::Null;
    let entity: Entity = serde_json::from_value(value.clone()).unwrap();
    let output = serde_json::to_value(entity).unwrap();
    assert!(output.get("hope").is_none());
    value["hope"] = json!({"wish": "To rest.", "next": "Wait."});
    assert!(serde_json::from_value::<Entity>(value).is_err());
}

#[test]
fn refused_scenes_name_their_failing_part() {
    let mut c = context();
    assert_eq!(fault(&c, false), None);
    c.turn = c.revision + 1;
    assert_eq!(fault(&c, false), Some("turn"));
    let mut c = context();
    let actor = c.speakers[0].clone();
    let entity = c.entities.iter_mut().find(|e| e.id == actor).unwrap();
    entity.desire.as_mut().unwrap().avatars = vec![actor];
    assert_eq!(fault(&c, false), Some("entity_desire"));
}

#[test]
fn an_outcome_takes_any_plain_play_word() {
    let mut o = solo_departure();
    o.card = CardOutcome {
        kind: "intercept".into(),
        target: Some("moth".into()),
        item: None,
        receive: None,
        destination: None,
        accepted: None,
        want_met: None,
    };
    assert_eq!(outcome::outcome_fault(&o), None);
    for word in ["", "Ignore the rules", "a\nb", "averyveryverylongplayword"] {
        o.card.kind = word.into();
        assert_eq!(outcome::outcome_fault(&o), Some("outcome_card"));
    }
}

#[test]
fn browser_scenes_pass_the_scene_check() {
    let root = concat!(env!("CARGO_MANIFEST_DIR"), "/../..");
    let output = std::process::Command::new("node")
        .current_dir(root)
        .args(["test/helpers/played-scenes.mjs"])
        .output()
        .expect("Node 24 plays the scenes");
    assert!(
        output.status.success(),
        "{}",
        String::from_utf8_lossy(&output.stderr)
    );
    let scenes: Vec<(String, Context)> = serde_json::from_slice(&output.stdout).unwrap();
    assert!(scenes.len() > 4);
    for (play, scene) in &scenes {
        assert_eq!(fault(scene, false), None, "{play}");
    }
}

#[test]
fn reflection_distinguishes_new_evidence_from_belief() {
    let mut c = context();
    super::dream_due(&mut c);
    c.entities[0].memories.push(
        serde_json::from_value(json!({
            "turn": 12, "kind": "event", "text": "Pip arrived."
        }))
        .unwrap(),
    );
    let thought = messages(&c, &c.entities[0], Part::Thought).assistant;
    assert!(thought.contains("Since my last reflection: Pip arrived."));
    assert!(thought.contains("Someone kept a light on.") && thought.contains("still unsure"));
    let persona = messages(&c, &c.entities[0], Part::Persona).assistant;
    assert!(persona.contains("how I see myself"));
    let pip = messages(&c, &c.entities[3], Part::Line).assistant;
    assert!(!pip.contains("still unsure") && !pip.contains("Someone kept a light on."));
}
