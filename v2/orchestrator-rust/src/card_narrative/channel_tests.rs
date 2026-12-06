use super::super::conversation::{FOLLOW_UP, SAY_ALOUD};
use super::super::router_with_models;
use super::super::tests::{prompt_of, serve, test_config, turn_of};
use super::*;
use axum::{
    body::{to_bytes, Body},
    http::Request,
    routing::post,
    Router,
};
use std::{
    collections::BTreeMap,
    sync::{Arc, Mutex},
};
use tower::ServiceExt;

const TOKEN: &str = "discord-bot-token-for-tests-000000000000";
const WRONG: &str = "wrong-token-wrong-token-wrong-token-0000";

fn bearer(value: &str) -> HeaderMap {
    let mut headers = HeaderMap::new();
    headers.insert("authorization", value.parse().unwrap());
    headers
}

#[test]
fn only_a_long_matching_bearer_token_is_authorized() {
    let short = "short-token";
    assert_eq!(TOKEN.len(), 40);
    assert!(!authorized(&bearer(&format!("Bearer {TOKEN}")), None));
    assert!(!authorized(
        &bearer(&format!("Bearer {short}")),
        Some(short)
    ));
    assert!(!authorized(
        &bearer(&format!("Bearer {WRONG}")),
        Some(TOKEN)
    ));
    assert!(!authorized(&bearer(TOKEN), Some(TOKEN)));
    assert!(!authorized(&HeaderMap::new(), Some(TOKEN)));
    assert!(authorized(&bearer(&format!("Bearer {TOKEN}")), Some(TOKEN)));
}

#[test]
fn the_cast_comes_from_the_pack_catalog() {
    let residents = cast("lonely-forest").unwrap();
    let find = |id: &str| residents.iter().find(|r| r.id == id).unwrap().clone();
    assert_eq!(residents.len(), 9);
    let names: std::collections::BTreeSet<_> =
        residents.iter().map(|r| r.name.to_lowercase()).collect();
    assert_eq!(names.len(), residents.len());
    for (id, name, place) in [
        ("vale", "Vale", "attic"),
        ("moth", "Pip", "pond"),
        ("keeper", "Keeper", "station"),
    ] {
        assert_eq!(
            (find(id).name.as_str(), find(id).place.as_str()),
            (name, place)
        );
        assert_eq!(
            find(id).avatar,
            Some(format!("/card-game/assets/faces/assets-{id}.webp"))
        );
    }
    assert_eq!(find("rati").name, "RATi");
    assert_eq!(find("rati").place, "forest-cottage");
    for (id, portrait) in [
        ("rati", "/card-game/assets/lonely-forest/rati.png"),
        ("skull", "/card-game/assets/lonely-forest/skull.png"),
        (
            "whiskerwind",
            "/card-game/assets/lonely-forest/whiskerwind.png",
        ),
        ("oak", "/card-game/assets/lonely-forest/oakheart.webp"),
    ] {
        assert_eq!(find(id).portrait, portrait);
    }
    assert_eq!(
        find("rati").avatar.as_deref(),
        Some("/card-game/assets/faces/lonely-forest-rati.webp")
    );
    assert_eq!(
        find("oak").avatar.as_deref(),
        Some("/card-game/assets/faces/lonely-forest-oakheart.webp")
    );
    assert_eq!(find("oak").name, "Oak");
    assert!(cast("no-such-pack").is_none());
}

#[test]
fn a_server_world_brings_the_characters_talked_to_most_recently() {
    let fixed = cast("lonely-forest").unwrap();
    let ids = |list: &[Resident]| list.iter().map(|r| r.id.clone()).collect::<Vec<_>>();
    let talked = ["greek-antigone", "rue", "keeper"].map(String::from);
    let three = recent(fixed.clone(), &talked);
    assert_eq!(ids(&three), talked);
    assert_eq!(three[0].name, "Antigone");
    assert_eq!(
        three[0].portrait,
        "/card-game/assets/greek-drama/chthonic-antigone.png"
    );
    assert_eq!(
        three[0].avatar.as_deref(),
        Some("/card-game/assets/faces/greek-drama-chthonic-antigone.webp")
    );
    assert_eq!(
        (three[1].name.as_str(), three[1].portrait.as_str()),
        ("Rue", "/card-game/assets/shared/characters/rue.png")
    );
    let vale = &recent(fixed.clone(), &["vale".into(), "greek-elder".into()])[0];
    assert_eq!(
        (vale.name.as_str(), vale.portrait.as_str()),
        ("Vale", "/card-game/assets/vale.png")
    );
    let many: Vec<String> = pack("greek-drama").unwrap()["avatars"]
        .as_object()
        .unwrap()
        .keys()
        .take(TALKED + 2)
        .cloned()
        .collect();
    let capped = recent(fixed.clone(), &many);
    assert_eq!(ids(&capped), many[..TALKED]);
    let few = recent(fixed.clone(), &["keeper".into(), "nobody".into()]);
    let expected: Vec<_> = std::iter::once("keeper".to_string())
        .chain(ids(&fixed).into_iter().filter(|id| id != "keeper"))
        .take(TALKED)
        .collect();
    assert_eq!(ids(&few), expected);
    assert_eq!(recent(fixed.clone(), &[]), fixed[..TALKED]);
}

#[test]
fn a_character_from_any_pack_may_speak_in_the_room() {
    let ids = ["greek-antigone", "nobody", "keeper", "mara"].map(String::from);
    let all = joined(cast("lonely-forest").unwrap(), ids, false);
    assert_eq!(all.len(), 11);
    assert_eq!(all[9].id, "greek-antigone");
    assert_eq!(all[10].name, "Mara");
}

#[test]
fn every_face_avatar_is_a_public_asset() {
    let faces: Value =
        serde_json::from_str(include_str!("../../../card-game/assets/discord-faces.json")).unwrap();
    for portrait in faces.as_object().unwrap().keys() {
        let avatar = face_avatar(portrait).unwrap();
        let path = avatar.strip_prefix("/card-game/").unwrap();
        let (content_type, _) = cosyworld_orchestrator::card_assets::get(path)
            .unwrap_or_else(|| panic!("{avatar} is not a public card asset"));
        assert_eq!(content_type, "image/webp");
    }
}

#[test]
fn every_character_who_may_speak_in_the_room_has_a_face() {
    let travellers = shared_cast()["avatars"].as_array().unwrap().iter();
    let packs = packs()["packs"].as_array().unwrap().iter();
    let ids = travellers
        .filter_map(|human| human["id"].as_str().map(str::to_string))
        .chain(packs.flat_map(|p| p["avatars"].as_object().unwrap().keys().cloned()));
    for id in ids {
        if let Some(found) = resident(&id) {
            assert!(found.avatar.is_some(), "{id} has no Discord face");
        }
    }
}

fn request(messages: Value) -> LinesRequest {
    serde_json::from_value(
        json!({"pack": "lonely-forest", "addressed": "rati", "messages": messages}),
    )
    .unwrap()
}

#[test]
fn requests_follow_the_contract() {
    let residents = cast("lonely-forest").unwrap();
    let check = |messages: Value| validate(&request(messages), &residents);
    let human = json!({"author": "Mara", "text": "Hello there."});
    let rati = json!({"resident": "rati", "text": "Hi."});
    assert!(check(json!([human])).is_ok());
    assert!(check(json!([rati, human])).is_ok());
    assert!(check(json!([])).is_err());
    assert!(check(Value::Array(vec![human.clone(); 13])).is_err());
    assert!(check(Value::Array(vec![human.clone(); 12])).is_ok());
    assert!(check(json!([{"author": "Mara", "resident": "rati", "text": "Hi."}])).is_err());
    assert!(check(json!([{"text": "Hi."}])).is_err());
    assert!(check(json!([{"author": "Mara", "text": "Hi.\u{7}"}])).is_err());
    assert!(check(json!([{"author": "Ma\nra", "text": "Hi."}])).is_err());
    assert!(check(json!([{"author": "Mara", "text": "a".repeat(401)}])).is_err());
    assert!(check(json!([{"author": "Mara", "text": "a".repeat(400)}])).is_ok());
    assert!(check(json!([{"resident": "mara", "text": "Hi."}, human])).is_err());
    assert!(check(json!([human, rati])).is_ok());
    let mut addressed = request(json!([human]));
    addressed.addressed = Some("mara".into());
    assert!(validate(&addressed, &residents).is_err());
    addressed.addressed = None;
    assert!(validate(&addressed, &residents).is_err());
    let mut going = request(json!([human, rati]));
    going.addressed = None;
    going.continuing = Some("rati".into());
    assert!(validate(&going, &residents).is_ok());
    going.continuing = Some("skull".into());
    assert!(validate(&going, &residents).is_err());
    going.continuing = Some("rati".into());
    going.addressed = Some("rati".into());
    assert!(validate(&going, &residents).is_err());
    assert!(serde_json::from_value::<LinesRequest>(
        json!({"pack": "lonely-forest", "messages": [human], "user": "1"})
    )
    .is_err());
}

#[test]
fn people_cannot_speak_as_residents() {
    for name in ["rati", "RATi", "Skull", "  skull ", "Vale", "pip", "Keeper"] {
        assert_eq!(label(name), "Someone");
    }
    assert_eq!(label("Ma\nra  Jun"), "Ma ra Jun");
    assert_eq!(label(&"m".repeat(40)).chars().count(), 32);
    assert_eq!(label("Mara"), "Mara");
}

fn intent_config(address: std::net::SocketAddr) -> AiConfig {
    seeing_config(address, json!(["text"]))
}

fn seeing_config(address: std::net::SocketAddr, inputs: Value) -> AiConfig {
    let mut config = test_config(address);
    config.registry = Some(Arc::new(
        crate::ai_gateway::CapabilityRegistrySnapshot::from_json(
            &json!({
                "schema_version": 1, "snapshot_version": "discord-test",
                "declared": [{
                    "requested_model_id": "test-entity-model", "provider": "openai_compatible",
                    "concrete_model": {"model_id": "test-entity-model"},
                    "input_modalities": inputs, "output_modalities": ["text"],
                    "supported_parameters": {"structured_output": true, "json_mode": true},
                    "data_policy": {"retention": "none", "training": "prohibited"},
                    "capabilities": ["world_content", "intent_json"],
                    "prompt_adapter": {"id": "openai-chat", "version": "1"}
                }], "discovered": []
            })
            .to_string(),
        )
        .unwrap(),
    ));
    config
}

fn provider(
    seen: Arc<Mutex<Vec<Value>>>,
    intent: &'static str,
    voice: Option<&'static str>,
) -> Router {
    let judged = seen.clone();
    Router::new()
        .route(
            "/systemone",
            post(move |Json(body): Json<Value>| {
                let seen = judged.clone();
                async move {
                    seen.lock().unwrap().push(body);
                    match serde_json::from_str::<Value>(intent) {
                        Ok(answer) => Json(answer).into_response(),
                        Err(_) => (StatusCode::INTERNAL_SERVER_ERROR, "down").into_response(),
                    }
                }
            }),
        )
        .route(
            "/chat/completions",
            post(move |Json(body): Json<Value>| {
                let seen = seen.clone();
                async move {
                    seen.lock().unwrap().push(body.clone());
                    match voice {
                        Some(text) => Json(json!({
                            "model": body["model"],
                            "choices": [{"message": {"content": text}, "finish_reason": "stop"}]
                        }))
                        .into_response(),
                        None => (StatusCode::INTERNAL_SERVER_ERROR, "down").into_response(),
                    }
                }
            }),
        )
}

async fn post_lines(
    intent: &'static str,
    voice: Option<&'static str>,
    token: &str,
    body: Value,
) -> (StatusCode, Value, Vec<Value>) {
    post_lines_to(json!(["text"]), intent, voice, token, body).await
}

async fn post_lines_to(
    inputs: Value,
    intent: &'static str,
    voice: Option<&'static str>,
    token: &str,
    body: Value,
) -> (StatusCode, Value, Vec<Value>) {
    std::env::set_var("COSYWORLD_BOT_TOKEN", TOKEN);
    let seen = Arc::new(Mutex::new(Vec::new()));
    let (address, server) = serve(provider(seen.clone(), intent, voice)).await;
    let app = router_with_models::<()>(
        Arc::new(Some(seeing_config(address, inputs))),
        Ok(BTreeMap::new()),
        Ok(VoiceSettings::hosted()),
    );
    let request = Request::post("/discord/lines")
        .header("content-type", "application/json")
        .header("authorization", format!("Bearer {token}"))
        .body(Body::from(serde_json::to_vec(&body).unwrap()))
        .unwrap();
    let response = app.oneshot(request).await.unwrap();
    let status = response.status();
    let bytes = to_bytes(response.into_body(), 64 * 1024).await.unwrap();
    server.abort();
    let requests = seen.lock().unwrap().clone();
    (status, serde_json::from_slice(&bytes).unwrap(), requests)
}

fn talk(addressed: Option<&str>) -> Value {
    json!({
        "pack": "lonely-forest",
        "addressed": addressed,
        "messages": [
            {"author": "Mara", "text": "Is anyone in the cottage?"},
            {"resident": "rati", "text": "The kettle is on."},
            {"author": "Jun", "text": "RATi, can I come in?"}
        ]
    })
}

#[tokio::test]
async fn an_addressed_resident_answers_in_first_person_without_an_intent_call() {
    let reply = "Come in, the door sticks but it opens.";
    let (status, body, requests) = post_lines("{}", Some(reply), TOKEN, talk(Some("rati"))).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(
        body,
        json!({"lines": [{"id": "rati", "name": "RATi", "text": reply}]})
    );
    assert!(!requests.is_empty());
    assert!(requests.iter().all(|r| r.get("questions").is_none()));
    let voice = &requests[0];
    let turns: Vec<_> = voice["messages"].as_array().unwrap().iter().collect();
    let roles: Vec<_> = turns.iter().map(|t| t["role"].as_str().unwrap()).collect();
    assert_eq!(roles, ["system", "user", "assistant", "user"]);
    let opening = format!("You are RATi, host of the cottage. {SAY_ALOUD}");
    assert_eq!(turn_of(voice, "system"), opening);
    let heard = "Jun says, \u{201c}RATi, can I come in?\u{201d}";
    assert_eq!(turn_of(voice, "user"), heard);
    let view = turn_of(voice, "assistant");
    let said = "Mara said: \"Is anyone in the cottage?\" I said: \"The kettle is on.\"";
    assert!(
        view.contains(said) && view.contains("I'm talking with Jun."),
        "{view}"
    );
    assert_eq!(prompt_of(voice).matches("Reply with").count(), 1);
}

#[tokio::test]
async fn a_resident_whose_own_line_is_newest_is_asked_to_add_to_it() {
    let reply = "Mind the step, it creaks.";
    let own = "Come in, the door sticks.";
    let mut body = json!({
        "pack": "lonely-forest",
        "messages": [
            {"author": "Jun", "text": "RATi, can I come in?"},
            {"resident": "rati", "text": own}
        ]
    });
    body["continuing"] = json!("rati");
    body["channel"] = json!({"residents": [{"id": "rati", "lines": [own]}]});
    let (status, answer, requests) = post_lines("{}", Some(reply), TOKEN, body).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(
        answer,
        json!({"lines": [{"id": "rati", "name": "RATi", "text": reply}]})
    );
    assert_eq!(turn_of(&requests[0], "user"), FOLLOW_UP);
    let view = turn_of(&requests[0], "assistant");
    let said = format!("Jun said: \"RATi, can I come in?\" I said: \"{own}\"");
    assert!(view.contains(&said), "{view}");
}

#[tokio::test]
async fn a_failed_voice_is_silence() {
    let (status, body, requests) = post_lines("{}", None, TOKEN, talk(Some("skull"))).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body, json!({"lines": [], "reason": "no-line"}));
    assert!(!requests.is_empty());
}

#[tokio::test]
async fn channel_awareness_is_data_in_the_view_and_the_prompt_shape_holds() {
    let reply = "Come in, all of you.";
    let mut body = talk(Some("rati"));
    body["channel"] = json!({
        "quiet": 300,
        "active": ["skull", "Mara", "RATi"],
        "residents": [{"id": "rati", "lines": ["The kettle is on."], "streak": 2, "since": 120}]
    });
    body["notes"] = json!({"topic": "the corridor.", "goal": "Jun wants in.", "summary": "Jun asked about the corridor."});
    let (status, answer, requests) = post_lines("{}", Some(reply), TOKEN, body).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(answer["lines"][0]["text"], reply);
    let voice = &requests[0];
    let view = turn_of(voice, "assistant");
    for line in [
        "Jun and Mara and Skull are here with me.",
        "I have spoken 2 times in a row here.",
        "I last spoke here 2 minutes ago.",
        "It was quiet here for 5 minutes before this.",
        "We have been talking about the corridor.",
        "So far here: Jun asked about the corridor.",
    ] {
        assert!(view.contains(line), "{line}: {view}");
    }
    assert!(!view.contains("alone"));
    let card = pack("lonely-forest").unwrap()["avatars"]["rati"]["text"].as_str();
    let card = card.unwrap_or("Home:");
    for authored in [card, "Home:", "Likes:", "Sore:", "Paths from home"] {
        assert!(!prompt_of(voice).contains(authored), "{authored}");
    }
}

#[test]
fn awareness_follows_the_contract() {
    let residents = cast("lonely-forest").unwrap();
    let mut asked = request(json!([{"author": "Mara", "text": "Hi."}]));
    asked.channel.active = vec!["x".repeat(33)];
    assert!(validate(&asked, &residents).is_err());
    asked.channel.active = vec!["Mara".into(); 13];
    assert!(validate(&asked, &residents).is_err());
    let with = |residents: Value| {
        serde_json::from_value::<LinesRequest>(json!({
            "pack": "lonely-forest",
            "addressed": "rati",
            "messages": [{"author": "Mara", "text": "Hi."}],
            "channel": {"residents": residents}
        }))
    };
    let ok = with(json!([{"id": "rati", "lines": ["a", "b", "c"]}])).unwrap();
    assert!(validate(&ok, &residents).is_ok());
    let long = with(json!([{"id": "rati", "lines": ["a", "b", "c", "d"]}])).unwrap();
    assert!(validate(&long, &residents).is_err());
    let stranger = with(json!([{"id": "mara"}])).unwrap();
    assert!(validate(&stranger, &residents).is_err());
    assert!(with(json!([{"id": "rati", "text": "x"}])).is_err());
}

#[test]
fn a_place_thread_with_a_long_named_resident_follows_the_contract() {
    let long = "greek-story-euripides-hippolytus-second";
    assert!(long.len() > 32);
    let asked: LinesRequest = serde_json::from_value(json!({
        "pack": "lonely-forest",
        "guild": "100000000000000001",
        "continuing": "vale",
        "channel": {
            "active": [long, "vale"],
            "residents": [
                {"id": long, "lines": ["The house is quiet."], "streak": 0, "since": 0},
                {"id": "vale", "lines": ["It listens."], "streak": 1, "since": 0}
            ],
            "quiet": 0
        },
        "messages": [
            {"resident": long, "text": "The house is quiet."},
            {"resident": "vale", "text": "It listens."}
        ]
    }))
    .unwrap();
    let ids = [long, "vale"].map(String::from);
    let residents = joined(cast("lonely-forest").unwrap(), ids, false);
    assert_eq!(validate(&asked, &residents), Ok(()));
    let heard = present(&residents[0], &residents, &asked);
    assert!(heard.contains(&long.to_string()), "{heard:?}");
}

#[tokio::test]
async fn a_resident_answers_another_resident_who_named_it_and_six_replies_are_enough() {
    let reply = "Only the wind.";
    let mut body = json!({
        "pack": "lonely-forest",
        "addressed": "rati",
        "messages": [
            {"author": "Jun", "text": "Is anyone awake?"},
            {"resident": "skull", "text": "RATi, did you hear that?"}
        ]
    });
    let (status, answer, requests) = post_lines("{}", Some(reply), TOKEN, body.clone()).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(answer["lines"][0]["id"], "rati");
    assert!(requests.iter().all(|r| r.get("questions").is_none()));
    let heard = "Skull says, \u{201c}RATi, did you hear that?\u{201d}";
    assert_eq!(turn_of(&requests[0], "user"), heard);
    assert!(turn_of(&requests[0], "assistant").contains("Jun said: \"Is anyone awake?\""));
    let more = vec![json!({"resident": "vale", "text": "Only the owls."}); 5];
    body["messages"].as_array_mut().unwrap().extend(more);
    let (_, enough, asked) = post_lines("{}", Some(reply), TOKEN, body).await;
    assert_eq!(enough, json!({"lines": [], "reason": "enough"}));
    assert!(asked.is_empty());
}

const PICTURE: &str = "https://cdn.discordapp.com/attachments/1/2/pond.png?ex=1&is=2&hm=3";

fn shared(text: &str) -> Value {
    json!({
        "pack": "lonely-forest",
        "addressed": "rati",
        "messages": [
            {"author": "Mara", "text": "Is anyone in the cottage?"},
            {"author": "Jun", "text": text, "images": [PICTURE]}
        ]
    })
}

#[test]
fn images_come_only_from_discord_and_stay_few() {
    let residents = cast("lonely-forest").unwrap();
    let check = |messages: Value| validate(&request(messages), &residents);
    let with = |images: Value| json!([{"author": "Mara", "text": "", "images": images}]);
    assert!(check(with(json!([PICTURE]))).is_ok());
    assert!(check(with(json!([
        "https://media.discordapp.net/attachments/1/2/a.webp"
    ])))
    .is_ok());
    assert!(check(with(json!([PICTURE, PICTURE]))).is_ok());
    assert!(check(with(json!([PICTURE, PICTURE, PICTURE]))).is_err());
    assert!(check(with(json!([
        "http://cdn.discordapp.com/attachments/1/2/a.png"
    ])))
    .is_err());
    assert!(check(with(json!(["https://example.com/a.png"]))).is_err());
    assert!(check(with(json!(["https://cdn.discordapp.com.evil.net/a.png"]))).is_err());
    assert!(check(with(json!(["https://cdn.discordapp.com:8443/a.png"]))).is_err());
    assert!(check(with(json!(["data:image/png;base64,AAAA"]))).is_err());
    assert!(check(json!([{"author": "Mara", "text": ""}])).is_err());
    let two = json!({"author": "Mara", "text": "Look.", "images": [PICTURE, PICTURE]});
    assert!(check(json!([two, two])).is_ok());
    assert!(check(json!([two, two, {"author": "Jun", "text": "", "images": [PICTURE]}])).is_err());
    assert_eq!(shown("", &[PICTURE.into()]).as_deref(), Some(SHARES));
    assert_eq!(
        shown("Look.", &[PICTURE.into()]).as_deref(),
        Some("Look. [shares an image]")
    );
}

#[tokio::test]
async fn a_seeing_model_gets_the_image_in_the_user_turn() {
    let reply = "That is the pond at dusk.";
    let (status, body, requests) = post_lines_to(
        json!(["text", "image"]),
        "{}",
        Some(reply),
        TOKEN,
        shared(""),
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["lines"][0]["text"], reply);
    let voice = &requests[0];
    let user = voice["messages"].as_array().unwrap().last().unwrap();
    assert_eq!(user["role"], "user");
    assert_eq!(
        user["content"],
        json!([
            {"type": "text", "text": "Jun says, \u{201c}[shares an image]\u{201d}"},
            {"type": "image_url", "image_url": {"url": PICTURE}}
        ])
    );
    assert!(!turn_of(voice, "system").contains("image"));
    assert!(!turn_of(voice, "assistant").contains("discordapp"));
    assert!(!body.to_string().contains("discordapp"));
}

#[tokio::test]
async fn a_blind_model_gets_a_placeholder_and_no_link() {
    let reply = "Oh, what have you brought?";
    let (status, body, requests) =
        post_lines("{}", Some(reply), TOKEN, shared("Look at this")).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["lines"][0]["text"], reply);
    let voice = &requests[0];
    let heard = "Jun says, \u{201c}Look at this [shares an image]\u{201d}";
    assert_eq!(turn_of(voice, "user"), heard);
    assert!(!voice.to_string().contains("discordapp"));
    assert!(!body.to_string().contains("discordapp"));
}

#[tokio::test]
async fn jev_reads_a_placeholder_never_the_link() {
    let answer = r#"{"answers": {"next": {"type": "choice", "choice": "vale",
            "probabilities": {"vale": 0.8, "none": 0.2}, "confidence": 0.8}}}"#;
    let mut body = met();
    body["state"]["history"][1] =
        json!({"person": "Ash", "text": "", "images": [PICTURE], "ago": 2});
    let (status, _, asked) = post_coordinate(answer, body.clone()).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(asked[0]["state"]["history"][1]["text"], SHARES);
    assert!(!asked[0].to_string().contains("discordapp"));
    body["state"]["history"][0] =
        json!({"person": "Ash", "text": "", "images": [PICTURE, PICTURE, PICTURE]});
    let (status, _, asked) = post_coordinate(answer, body.clone()).await;
    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert!(asked.is_empty());
    body["state"]["history"][0] =
        json!({"person": "Ash", "text": "", "images": [PICTURE, PICTURE]});
    body["state"]["history"][1]["images"] = json!([PICTURE, PICTURE]);
    body["state"]["history"]
        .as_array_mut()
        .unwrap()
        .push(json!({"person": "Ash", "text": "", "images": ["http://cdn.discordapp.com/a.png"]}));
    let (status, _, _) = post_coordinate(answer, body).await;
    assert_eq!(status, StatusCode::BAD_REQUEST);
}

async fn post_coordinate(answer: &'static str, body: Value) -> (StatusCode, Value, Vec<Value>) {
    std::env::set_var("COSYWORLD_BOT_TOKEN", TOKEN);
    let seen = Arc::new(Mutex::new(Vec::new()));
    let (address, server) = serve(provider(seen.clone(), answer, None)).await;
    let app = router_with_models::<()>(
        Arc::new(Some(intent_config(address))),
        Ok(BTreeMap::new()),
        Ok(VoiceSettings::hosted()),
    );
    let request = Request::post("/discord/coordinate")
        .header("content-type", "application/json")
        .header("authorization", format!("Bearer {TOKEN}"))
        .body(Body::from(serde_json::to_vec(&body).unwrap()))
        .unwrap();
    let (status, body) = read(app.oneshot(request).await.unwrap()).await;
    server.abort();
    let requests = seen.lock().unwrap().clone();
    (status, body, requests)
}

fn met() -> Value {
    json!({
        "pack": "lonely-forest",
        "residents": ["vale", "rati"],
        "state": {
            "notes": {"topic": "meeting"},
            "residents": {"vale": {"streak": 0}},
            "history": [
                {"person": "Ash", "text": "evening all", "ago": 40},
                {"person": "Ash", "text": "Vale have you met RATi?", "ago": 2, "named": ["Vale", "RATi"]}
            ]
        }
    })
}

#[tokio::test]
async fn the_coordinator_asks_who_speaks_next() {
    let answer = r#"{"answers": {"next": {"type": "choice", "choice": "vale",
            "probabilities": {"vale": 0.876, "rati": 0.1, "none": 0, "mara": 0.0}, "confidence": 0.8}},
            "usage": {"cost": 0.000017}}"#;
    let (status, body, requests) = post_coordinate(answer, met()).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(
        body,
        json!({"reason": "ok", "answers": {"next": {"choice": "vale", "confidence": 0.8,
                "probabilities": {"vale": 0.88, "rati": 0.1, "none": 0.0}, "people": 0.0}}})
    );
    assert_eq!(requests.len(), 1);
    let asked = &requests[0];
    assert_eq!(asked["questions"].as_object().unwrap().len(), 1);
    let criteria = asked["questions"]["next"]["criteria"].as_object().unwrap();
    assert_eq!(
        criteria.keys().collect::<Vec<_>>(),
        ["none", "person:Ash", "person:other", "rati", "vale"]
    );
    assert_eq!(
        criteria["person:Ash"],
        "Ash, a person, speaks next: still mid-thought, or the people talk among themselves"
    );
    assert_eq!(
        criteria["none"],
        "Nobody speaks next: nothing waits for an answer"
    );
    let state = &asked["state"];
    assert_eq!(state["notes"]["topic"], "meeting");
    assert_eq!(state["residents"]["vale"]["streak"], 0);
    assert_eq!(state["residents"]["vale"]["profile"]["name"], "Vale");
    assert_eq!(state["world"]["homes"]["RATi"], "Cosy Cottage");
    assert_eq!(
        state["history"][1],
        json!({"speaker": "Ash", "role": "person", "text": "Vale have you met RATi?", "ago": 2, "named": ["Vale", "RATi"]})
    );
    assert_eq!(
        state["last"],
        json!({"speaker": "Ash", "role": "person", "text": "Vale have you met RATi?"})
    );
    assert_eq!(state["answered"], false);
    let mut replied = met();
    replied["state"]["previous"] = json!({"next": {"choice": "vale"}});
    replied["state"]["history"]
        .as_array_mut()
        .unwrap()
        .push(json!({"resident": "vale", "text": "Not yet.", "ago": 1}));
    let (_, _, asked) = post_coordinate(answer, replied).await;
    let state = &asked[0]["state"];
    assert_eq!(
        state["last"],
        json!({"speaker": "Vale", "role": "resident", "text": "Not yet."})
    );
    assert_eq!(state["answered"], true);
    assert!(state.get("previous").is_none());
    let (_, body, _) = post_coordinate(
            r#"{"answers": {"next": {"type": "choice", "choice": "mara", "probabilities": {}, "confidence": 0.9}}}"#,
            met(),
        )
        .await;
    assert_eq!(
        body,
        json!({"reason": "ok", "answers": {"next": {"choice": "none", "confidence": 0.0,
                "probabilities": {}, "people": 0.0}}})
    );
}

#[tokio::test]
async fn people_who_may_speak_next_are_counted_apart_from_none() {
    let answer = r#"{"answers": {"next": {"type": "choice", "choice": "person:ratimics",
            "probabilities": {"person:ratimics": 0.55, "person:Ash": 0.13, "rati": 0.2, "vale": 0.02,
            "none": 0.05, "person:other": 0.05}, "confidence": 0.55}}}"#;
    let mut body = met();
    let history = body["state"]["history"].as_array_mut().unwrap();
    history.push(json!({"resident": "rati", "text": "Hello.", "ago": 1}));
    history.push(json!({"person": "ratimics", "text": "hold on, let me think", "ago": 0}));
    let (_, apart, asked) = post_coordinate(answer, body.clone()).await;
    let criteria = asked[0]["questions"]["next"]["criteria"]
        .as_object()
        .unwrap();
    assert_eq!(
        criteria.keys().collect::<Vec<_>>(),
        [
            "none",
            "person:Ash",
            "person:other",
            "person:ratimics",
            "rati",
            "vale"
        ]
    );
    assert!(criteria["rati"].as_str().unwrap().starts_with("RATi "));
    assert!(criteria["person:ratimics"]
        .as_str()
        .unwrap()
        .starts_with("ratimics, a person, "));
    assert_eq!(asked[0]["state"]["history"][3]["speaker"], "ratimics");
    assert_eq!(
        apart,
        json!({"reason": "ok", "answers": {"next": {"choice": "rati", "confidence": 0.2,
                "probabilities": {"rati": 0.2, "vale": 0.02, "none": 0.05}, "people": 0.73}}})
    );
    let unlisted = r#"{"answers": {"next": {"type": "choice", "choice": "person:other",
            "probabilities": {"person:other": 0.7, "rati": 0.05, "none": 0.25}, "confidence": 0.7}}}"#;
    let (_, answer, _) = post_coordinate(unlisted, body).await;
    assert_eq!(
        answer,
        json!({"reason": "ok", "answers": {"next": {"choice": "none", "confidence": 0.25,
                "probabilities": {"rati": 0.05, "none": 0.25}, "people": 0.7}}})
    );
}

#[test]
fn the_twelve_most_recent_people_are_choices_once() {
    let mut body = met();
    let mut names: Vec<String> = (1..=13).map(|n| format!("Guest {n}")).collect();
    names.extend(["Guest 13".to_string(), "RATi".to_string()]);
    body["state"]["history"] = names
        .iter()
        .map(|name| json!({"person": name, "text": "hi"}))
        .collect();
    let request: CoordinateRequest = serde_json::from_value(body).unwrap();
    let named = people(&request);
    assert_eq!(named.len(), 12);
    assert_eq!(named[..3], ["Someone", "Guest 13", "Guest 12"]);
    assert_eq!(named[11], "Guest 3");
    let criteria = asked(&request, &cast("lonely-forest").unwrap());
    assert_eq!(criteria["next"]["criteria"].as_object().unwrap().len(), 16);
}

#[tokio::test]
async fn a_failed_or_empty_jev_call_returns_a_reason() {
    let (status, body, _) = post_coordinate("not json", met()).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body, json!({"answers": null, "reason": "jev-http-500"}));
    let mut impostor = met();
    impostor["state"]["history"][0]["person"] = json!("RATi");
    let (_, body, asked) = post_coordinate(r#"{"answers": {}}"#, impostor).await;
    assert_eq!(body, json!({"answers": null, "reason": "jev-shape"}));
    assert_eq!(asked[0]["state"]["history"][0]["speaker"], "Someone");
    let (_, body, _) = post_coordinate(r#"{"nothing": 1}"#, met()).await;
    assert_eq!(body, json!({"answers": null, "reason": "jev-shape"}));
}

#[tokio::test]
async fn a_bad_coordinate_request_reaches_no_model() {
    let mut stranger = met();
    stranger["residents"] = json!(["nobody"]);
    let mut empty = met();
    empty["state"]["history"] = json!([]);
    let mut both = met();
    both["state"]["history"][0]["resident"] = json!("vale");
    let mut long = met();
    long["state"]["history"][0]["text"] = json!("s".repeat(401));
    let mut crowd = met();
    crowd["residents"] = json!(vec!["vale"; 9]);
    let mut bare = met();
    bare["state"]["history"] = json!("none");
    let mut mute = met();
    mute["state"]["history"][0] = json!({"person": "Mara"});
    let mut nameless = met();
    nameless["state"]["history"][0] = json!({"text": "Hello."});
    let mut absent = met();
    absent["state"]["history"][0] = json!({"resident": "nobody", "text": "Hello."});
    for (body, fault) in [
        (stranger, "each resident must be one of the cast"),
        (crowd, "send 1 to 8 residents"),
        (bare, "state needs a history list"),
        (empty, "send 1 to 200 history lines"),
        (mute, "each history line needs a text"),
        (
            both,
            "each history line needs one resident or one person of 1 to 32 characters",
        ),
        (
            nameless,
            "each history line needs one resident or one person of 1 to 32 characters",
        ),
        (absent, "each history resident must be one of the cast"),
        (
            long,
            "each history text needs 1 to 400 characters or 1 to 2 Discord images",
        ),
    ] {
        let (status, answer, requests) = post_coordinate("{}", body).await;
        assert_eq!(status, StatusCode::BAD_REQUEST);
        assert_eq!(answer["error"], fault);
        assert!(requests.is_empty());
    }
}

#[test]
fn a_discord_message_is_a_talk_with_the_resident_in_its_world() {
    let residents = cast("lonely-forest").unwrap();
    let vale = residents.iter().find(|r| r.id == "vale").unwrap();
    let read = "I read this just now in Creon's Writ, by Creon: The guard shall open the gate.";
    let heard = "Pip told me this just now at Black pond: The keeper wants the Bell.";
    let seen = json!({"place": "pond", "here": ["moth"], "holds": ["lamp"], "items": ["bell"],
            "lines": [{"speaker": "Pip", "text": "The pond is still."}], "known": [read, heard]});
    let mut asked = request(json!([{"author": "Mara", "text": "Hello there."}]));
    let told = |asked: &LinesRequest| {
        let context = scene(vale, &residents, asked).unwrap();
        let part = super::super::Part::Line;
        (
            context.location.clone(),
            super::super::transcript(&context, &context.entities[0], part),
        )
    };
    let (home, alone) = told(&asked);
    assert_eq!(home, "attic");
    assert!(alone.contains("I'm talking with Mara."), "{alone}");
    asked.view = Some(seen);
    let (at, view) = told(&asked);
    assert_eq!(at, "pond");
    for line in [
        "I'm carrying the Lamp.",
        "The Bell is on the ground here.",
        "I remember: Pip: The pond is still.",
        read,
        heard,
    ] {
        assert!(view.contains(line), "{line}: {view}");
    }
    assert!(view.contains("Pip and Mara are here with me."), "{view}");
    let card = forest_data()["people"]["vale"]["text"]
        .as_str()
        .unwrap_or("Home:");
    for authored in [card, "Home:", "Paths from home", "Items here:"] {
        assert!(!view.contains(authored), "{authored}: {view}");
    }
    asked.view = Some(json!({"place": "greek-colonus", "holds": [], "lines": []}));
    let (colonus, view) = told(&asked);
    assert_eq!(colonus, "greek-colonus");
    assert!(
        view.contains("I'm at Colonus Grove.") && !view.contains("Oedipus"),
        "{view}"
    );
}

#[test]
fn a_resident_tells_the_model_its_own_want_and_nothing_when_it_has_none() {
    let residents = cast("lonely-forest").unwrap();
    let vale = residents.iter().find(|r| r.id == "vale").unwrap();
    let mut asked = request(json!([{"author": "Mara", "text": "What do you want?"}]));
    let told = |asked: &LinesRequest| {
        let context = scene(vale, &residents, asked).unwrap();
        super::super::transcript(&context, &context.entities[0], super::super::Part::Line)
    };
    let seen = |own: Value| json!({"place": "pond", "here": ["moth"], "lines": [], "own": own});
    let favour = "Owes a favour to Pip; willing to share a spare or take a detour with them.";
    asked.view = Some(seen(json!(["I want the Lamp.", favour])));
    let wants = told(&asked);
    assert!(wants.contains("I want the Lamp."), "{wants}");
    assert!(wants.contains("I owe Pip a favour;"), "{wants}");
    asked.view = Some(seen(json!([])));
    assert!(!told(&asked).contains("I want"));
}

#[test]
fn a_long_history_is_trimmed_from_the_oldest_line() {
    let line = json!({"speaker": "Ash", "role": "person", "text": "a".repeat(400)});
    let mut state = json!({"history": vec![line; 400]});
    let questions = json!({"owed": {"type": "noul", "instructions": "x"}});
    let tokens = system_one::fit(&mut state, &questions);
    assert!(tokens <= system_one::TOKENS_PER_QUESTION);
    assert!(state["history"].as_array().unwrap().len() < 400);
}

#[tokio::test]
async fn notes_come_from_the_cheap_model_and_a_bad_shape_is_dropped() {
    std::env::set_var("COSYWORLD_DISCORD_NOTES_MODEL", "test-entity-model");
    let post_notes = |answer: &'static str, body: Value| async move {
        let seen = Arc::new(Mutex::new(Vec::new()));
        let (address, server) = serve(provider(seen.clone(), "{}", Some(answer))).await;
        let app = router_with_models::<()>(
            Arc::new(Some(intent_config(address))),
            Ok(BTreeMap::new()),
            Ok(VoiceSettings::hosted()),
        );
        let request = Request::post("/discord/notes")
            .header("content-type", "application/json")
            .header("authorization", format!("Bearer {TOKEN}"))
            .body(Body::from(serde_json::to_vec(&body).unwrap()))
            .unwrap();
        let (status, body) = read(app.oneshot(request).await.unwrap()).await;
        server.abort();
        let requests = seen.lock().unwrap().clone();
        (status, body, requests)
    };
    std::env::set_var("COSYWORLD_BOT_TOKEN", TOKEN);
    let chat = json!({"pack": "lonely-forest", "messages": [
        {"author": "Ash", "text": "what about gin"},
        {"resident": "rati", "text": "Gin is for later."}
    ]});
    let good =
        r#"{"topic":"gin","goal":"get RATi to pour gin","summary":"Ash asks RATi for gin."}"#;
    let (status, body, requests) = post_notes(good, chat.clone()).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["notes"]["topic"], "gin", "{body}");
    assert_eq!(requests[0]["model"], "test-entity-model");
    assert_eq!(requests[0]["max_tokens"], 320);
    assert!(turn_of(&requests[0], "user").ends_with("RATi: Gin is for later."));
    for bad in [r#"{"topic":"","goal":"g","summary":"s"}"#, "not json"] {
        let (_, body, _) = post_notes(bad, chat.clone()).await;
        assert_eq!(body, json!({"notes": null, "reason": "schema"}));
    }
    let mut long = chat.clone();
    long["notes"] = json!({"topic": "t", "goal": "g", "summary": "s".repeat(301)});
    let (status, _, requests) = post_notes(good, long).await;
    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert!(requests.is_empty());
}

#[tokio::test]
async fn a_bad_token_reaches_no_model() {
    let (status, body, requests) =
        post_lines("{}", Some("Hello."), WRONG, talk(Some("rati"))).await;
    assert_eq!(status, StatusCode::UNAUTHORIZED);
    assert_eq!(body, json!({"error": "unauthorized"}));
    assert!(requests.is_empty());
}

const ONE: Option<&str> = Some("100000000000000001");
const TWO: Option<&str> = Some("100000000000000002");
const THREE: Option<&str> = Some("100000000000000003");

#[test]
fn discord_spend_has_minute_hour_and_day_budgets_for_each_server() {
    let start = Instant::now();
    let mut limits = RateLimiter::default();
    for _ in 0..LIMIT.max_hits {
        assert!(spend(&mut limits, "lines", ONE, start));
    }
    assert!(!spend(&mut limits, "lines", ONE, start));
    assert!(spend(&mut limits, "lines", TWO, start));
    assert!(spend(&mut limits, "coordinate", ONE, start));
    for (limit, gap) in [(PER_HOUR, 3), (PER_DAY, 13)] {
        let mut limits = RateLimiter::default();
        let mut admitted = 0;
        for call in 0..limit.max_hits as u64 + 20 {
            let at = start + Duration::from_secs(call * gap);
            if spend(&mut limits, "lines", ONE, at) {
                admitted += 1;
            }
        }
        assert_eq!(admitted, limit.max_hits);
    }
    let mut limits = RateLimiter::default();
    for _ in 0..LIMIT.max_hits * GUILDS_AT_ONCE {
        assert!(spend(&mut limits, "lines", None, start));
    }
    assert!(!spend(&mut limits, "lines", None, start));
    assert!(spend(&mut limits, "coordinate", None, start));
    assert_eq!(room(ONE), "100000000000000001");
    for odd in [None, Some(""), Some("12345"), Some("not-a-server-id-0001")] {
        assert_eq!(room(odd), NO_GUILD);
    }
    const { assert!(PER_HOUR.max_hits * GUILDS_AT_ONCE <= super::super::PER_HOUR.max_hits) };
    const { assert!(PER_DAY.max_hits < PER_HOUR.max_hits * 24) };
    const { assert!(CONCURRENCY < super::super::TOTAL_CONCURRENCY) };
}

#[tokio::test]
async fn the_thirty_first_call_in_a_minute_is_refused() {
    std::env::set_var("COSYWORLD_BOT_TOKEN", TOKEN);
    let app = router_with_models::<()>(
        Arc::new(None),
        Ok(BTreeMap::new()),
        Ok(VoiceSettings::hosted()),
    );
    let body = serde_json::to_vec(&talk(Some("rati"))).unwrap();
    let post = || {
        Request::post("/discord/lines")
            .header("content-type", "application/json")
            .header("authorization", format!("Bearer {TOKEN}"))
            .body(Body::from(body.clone()))
            .unwrap()
    };
    for _ in 0..LIMIT.max_hits {
        let (status, body) = read(app.clone().oneshot(post()).await.unwrap()).await;
        assert_eq!(status, StatusCode::OK);
        assert_eq!(body, json!({"lines": [], "reason": "not-configured"}));
    }
    let (status, _) = read(app.clone().oneshot(post()).await.unwrap()).await;
    assert_eq!(status, StatusCode::TOO_MANY_REQUESTS);
}

fn slots() -> TextState {
    TextState {
        memory_summaries: Arc::default(),
        background: Arc::new(super::super::reflections::Queue::new(1)),
        ai: Arc::new(None),
        character_models: Arc::new(Ok(BTreeMap::new())),
        settings: Arc::new(Ok(VoiceSettings::hosted())),
        limits: Arc::new(Mutex::new(RateLimiter::default())),
        in_flight: Arc::new(super::super::InFlight::default()),
        capacity: Arc::new(tokio::sync::Semaphore::new(super::super::TOTAL_CONCURRENCY)),
        discord_capacity: Arc::new(tokio::sync::Semaphore::new(CONCURRENCY)),
        discord_guilds: Arc::new(GuildSlots::default()),
    }
}

#[tokio::test]
async fn two_servers_do_not_block_each_other_and_one_server_speaks_one_line_at_a_time() {
    let state = slots();
    let first = enter(&state, ONE, Duration::ZERO).await.expect("a slot");
    assert!(enter(&state, ONE, Duration::ZERO).await.is_none());
    let second = enter(&state, TWO, Duration::ZERO).await.expect("a slot");
    assert_eq!(
        state.capacity.available_permits(),
        super::super::TOTAL_CONCURRENCY - CONCURRENCY
    );
    assert!(enter(&state, THREE, Duration::ZERO).await.is_none());
    assert!(enter(&state, None, Duration::ZERO).await.is_none());
    drop(first);
    let unnamed = enter(&state, None, Duration::ZERO).await.expect("a slot");
    assert!(enter(&state, Some("odd"), Duration::ZERO).await.is_none());
    drop((second, unnamed));
    assert_eq!(state.discord_capacity.available_permits(), CONCURRENCY);
}

#[tokio::test]
async fn discord_leaves_the_game_its_slots_and_waits_when_the_game_is_full() {
    let state = slots();
    let players: Vec<_> = (0..super::super::TOTAL_CONCURRENCY)
        .map(|_| state.capacity.clone().try_acquire_owned().unwrap())
        .collect();
    assert!(enter(&state, ONE, Duration::ZERO).await.is_none());
    assert_eq!(state.discord_capacity.available_permits(), CONCURRENCY);
    drop(players);
    assert!(enter(&state, ONE, Duration::ZERO).await.is_some());
}

#[tokio::test]
async fn a_request_waits_for_its_servers_slot_longer_than_a_line_takes() {
    let state = slots();
    let held = enter(&state, ONE, Duration::ZERO).await.expect("a slot");
    assert!(enter(&state, ONE, Duration::from_millis(20))
        .await
        .is_none());
    let waiting = {
        let state = state.clone();
        tokio::spawn(async move { enter(&state, ONE, ADDRESSED_WAIT).await.is_some() })
    };
    tokio::time::sleep(Duration::from_millis(30)).await;
    drop(held);
    assert!(waiting.await.unwrap());
    const { assert!(ADDRESSED_WAIT.as_secs() > ADDRESSED_SCENE.as_secs()) };
}

#[tokio::test]
async fn idle_server_slots_are_forgotten_and_busy_ones_are_kept() {
    let state = slots();
    let held = enter(&state, ONE, Duration::ZERO).await.expect("a slot");
    for n in 0..GUILD_SLOTS * 3 {
        let guild = format!("2{n:017}");
        let slot = enter(&state, Some(&guild), Duration::ZERO).await;
        drop(slot.expect("a slot"));
    }
    assert!(state.discord_guilds.0.lock().unwrap().len() <= GUILD_SLOTS);
    assert!(enter(&state, ONE, Duration::ZERO).await.is_none());
    drop(held);
    assert!(enter(&state, ONE, Duration::ZERO).await.is_some());
}

#[test]
fn addressed_lines_use_tighter_hosted_deadlines() {
    let hosted = VoiceSettings::hosted();
    let tight = brisk(hosted.clone());
    assert_eq!(tight.call_timeout, ADDRESSED_CALL);
    assert_eq!(tight.scene_timeout, ADDRESSED_SCENE);
    assert_eq!(tight.fallback_models, hosted.fallback_models);
    assert_eq!(tight.reflection_model, hosted.reflection_model);
    assert!(ADDRESSED_CALL < hosted.call_timeout && ADDRESSED_SCENE < hosted.scene_timeout);
    assert_eq!(brisk(VoiceSettings::local()), VoiceSettings::local());
}

async fn read(response: Response) -> (StatusCode, Value) {
    let status = response.status();
    let bytes = to_bytes(response.into_body(), 64 * 1024).await.unwrap();
    (status, serde_json::from_slice(&bytes).unwrap())
}

#[tokio::test]
async fn a_void_resident_is_called_by_its_chosen_name() {
    std::env::set_var("COSYWORLD_BOT_TOKEN", TOKEN);
    let mut state = crate::test_support::test_app_state(None);
    let root = std::env::temp_dir().join(format!("discord-names-{}", crate::random_hex(8)));
    let dir = root.join("elysium-models").join("elysium-claude");
    std::fs::create_dir_all(&dir).unwrap();
    std::fs::write(dir.join("name.txt"), "Quill Ashby").unwrap();
    state.generated_asset_dir = Arc::new(root.clone());
    let app = router_with_models::<()>(
        Arc::new(None),
        Ok(BTreeMap::new()),
        Ok(VoiceSettings::hosted()),
    )
    .layer(Extension(state));
    let request = Request::get("/discord/cast?pack=elysium")
        .header("authorization", format!("Bearer {TOKEN}"))
        .body(Body::empty())
        .unwrap();
    let (status, body) = read(app.oneshot(request).await.unwrap()).await;
    assert_eq!(status, StatusCode::OK);
    let name = |id: &str| {
        body["residents"]
            .as_array()
            .unwrap()
            .iter()
            .find(|r| r["id"] == id)
            .map(|r| r["name"].clone())
    };
    assert_eq!(name("elysium-claude"), Some(json!("Quill Ashby")));
    assert_eq!(name("elysium-gemini"), Some(json!("Resident of Void 003")));
    let _ = std::fs::remove_dir_all(root);
}

#[tokio::test]
async fn the_cast_route_needs_the_token_and_a_known_pack() {
    std::env::set_var("COSYWORLD_BOT_TOKEN", TOKEN);
    let app = router_with_models::<()>(
        Arc::new(None),
        Ok(BTreeMap::new()),
        Ok(VoiceSettings::hosted()),
    );
    let get = |uri: &str, token: &str| {
        Request::get(uri)
            .header("authorization", format!("Bearer {token}"))
            .body(Body::empty())
            .unwrap()
    };
    let (status, body) = read(
        app.clone()
            .oneshot(get("/discord/cast?pack=lonely-forest", TOKEN))
            .await
            .unwrap(),
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["pack"], "lonely-forest");
    let residents = body["residents"].as_array().unwrap();
    assert_eq!(residents.len(), 9);
    assert!(residents.contains(&json!({
        "id": "rati",
        "name": "RATi",
        "portrait": "/card-game/assets/lonely-forest/rati.png",
        "avatar": "/card-game/assets/faces/lonely-forest-rati.webp"
    })));
    let (status, body) = read(
        app.clone()
            .oneshot(get("/discord/cast?pack=nowhere", TOKEN))
            .await
            .unwrap(),
    )
    .await;
    assert_eq!(status, StatusCode::NOT_FOUND);
    assert_eq!(body, json!({"error": "unknown pack"}));
    let guild = "/discord/cast?pack=lonely-forest&guild=100000000000000009";
    let (status, body) = read(app.clone().oneshot(get(guild, TOKEN)).await.unwrap()).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["residents"].as_array().unwrap().len(), 9);
    let (status, _) = read(app.oneshot(get("/discord/cast", WRONG)).await.unwrap()).await;
    assert_eq!(status, StatusCode::UNAUTHORIZED);
}
