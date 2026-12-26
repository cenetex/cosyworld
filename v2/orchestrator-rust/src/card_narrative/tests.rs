use super::*;
use axum::{
    body::{to_bytes, Body},
    http::Request,
};
use tower::ServiceExt;

#[path = "check_tests.rs"]
mod check_tests;
#[path = "context_tests.rs"]
mod context_tests;
#[path = "escalation_tests.rs"]
mod escalation_tests;
#[path = "route_tests.rs"]
mod route_tests;

/// Vale chose Wait: due a first thought, not yet a dream.
pub(super) fn resting(c: &mut Context) {
    c.resting = Some("vale".into());
}
/// Vale waited with two thoughts settled since any dream, so a thought
/// and a dream are both due. Earlier events count as new since then.
/// A dream is due only on waking from a long rest that dreamed by the
/// rules (rules 133): the halfway glimpse.
pub(super) fn dream_due(c: &mut Context) {
    resting(c);
    c.rest = Some("long".into());
    c.dream = Some("glimpse".into());
    c.turn = c.turn.max(20);
    c.revision = c.revision.max(c.turn);
    let vale = &mut c.entities[0];
    for m in vale.memories.iter_mut().filter(|m| m.kind == "event") {
        m.turn = m.turn.max(12);
    }
    vale.inner_life
        .get_or_insert_with(InnerLife::default)
        .thoughts = vec![
        InnerMoment {
            signed: None,
            turn: 2,
            text: "The road is long.".into(),
        },
        InnerMoment {
            signed: None,
            turn: 9,
            text: "Someone kept a light on.".into(),
        },
    ];
}
pub(super) fn context() -> Context {
    serde_json::from_value(json!({"revision":4,"turn":4,"location":"station","focus":"lamp","speakers":["vale","moth"],"action":"Vale asks Pip what they want.","entities":[
        {"id":"vale","facts":["Holding the lamp."],"desire":{"items":["oil"],"location":"attic","avatars":["keeper"]},"memories":[],"previous":null},
        {"id":"station","facts":["Pip and Vale are here."],"desire":null,"memories":[{"turn":1,"kind":"event","text":"Vale arrived."}],"previous":null},
        {"id":"lamp","facts":["Held by Vale. Fuel 7/12."],"desire":null,"memories":[{"turn":2,"kind":"event","text":"Vale lit the lamp."}],"previous":null},
        {"id":"moth","facts":["Holding the black cloth."],"desire":{"items":["lamp"],"location":"pond","avatars":["vale"]},"memories":[{"turn":3,"kind":"expression","text":"Pip: I offered my cloth."}],"previous":null}
    ]})).unwrap()
}
pub(super) fn solo_departure() -> TurnOutcome {
    serde_json::from_value(json!({
        "card":{"kind":"wait","target":null,"item":null,"receive":null,"destination":null,"accepted":null},
        "avatars":[
            {"id":"vale","location":"station","holding":[],"travel":null},
            {"id":"moth","location":"pond","holding":["lamp","cloth"],"travel":{"from":"station","to":"pond","companions":[]}},
            {"id":"keeper","location":"attic","holding":["oil","bell"],"travel":null}
        ],
        "items":[
            {"id":"lamp","holder":"moth","location":"pond"},
            {"id":"cloth","holder":"moth","location":"pond"},
            {"id":"oil","holder":"keeper","location":"attic"},
            {"id":"bell","holder":"keeper","location":"attic"}
        ]
    })).unwrap()
}
/// Sentence-initial words that would turn a prompt into an instruction.
const IMPERATIVES: &[&str] = &[
    "Write", "Return", "Use", "Keep", "Describe", "Speak", "Give", "Let", "Make", "Avoid", "Never",
    "Always", "Do", "Don't", "Answer", "Respond", "Treat", "Include", "Say", "Greet", "Ask",
    "Remember", "Stay", "Be",
];
fn assert_no_instructions(text: &str) {
    for marker in ["you are", "You are", "JSON", "must ", "should "] {
        assert!(!text.contains(marker), "{marker:?} in {text}");
    }
    for sentence in text.split(['\n', '.', '!', '?', ':']) {
        let first = sentence.split_whitespace().next().unwrap_or("");
        assert!(
            !IMPERATIVES.contains(&first),
            "{first:?} opens {sentence:?}"
        );
    }
}
/// A provider that answers each stem with plain text and records requests.
const EARNED_VERSE: &str = "I told her I would turn away. Her brother waited by the wall.";
const POEM_FACT: &str = "My poem Before the Burial holds deeds by Vale.";
pub(super) fn bard_context() -> Context {
    let mut value = serde_json::to_value(context()).unwrap();
    value["speakers"] = json!(["vale", "greek-rhapsode"]);
    value["outcome"] = serde_json::to_value(solo_departure()).unwrap();
    value["outcome"]["card"]["kind"] = json!("talk");
    value["outcome"]["card"]["target"] = json!("greek-rhapsode");
    value["entities"][3]["id"] = json!("greek-rhapsode");
    value["entities"][3]["facts"] = json!([]);
    value["entities"][3]["poem"] = json!({
        "title":"Before the Burial",
        "stanzas":[{"id":"greek-return-water-jar","turn":1,"authorId":"vale","authorName":"Vale"}]
    });
    value["entities"][3]["memories"] = json!([]);
    serde_json::from_value(value).unwrap()
}
fn bell_context() -> Context {
    let mut c = context();
    c.speakers = vec!["vale".into(), "keeper".into()];
    c.action = Some("Vale gives the Bell to The keeper.".into());
    c.entities[0].facts.clear();
    c.entities[3].id = "keeper".into();
    c.entities[3].facts.clear();
    c.entities[3].memories.clear();
    c.entities[3].desire = None;
    let mut outcome = solo_departure();
    outcome.card.kind = "give".into();
    outcome.card.item = Some("bell".into());
    outcome.card.target = Some("keeper".into());
    outcome.avatars[2].travel = Some(Travel {
        from: "station".into(),
        to: "attic".into(),
        companions: vec![],
    });
    c.outcome = Some(outcome);
    c
}
pub(crate) fn plain_provider(
    seen: Arc<Mutex<Vec<Value>>>,
    reply: impl Fn(&Value, &str) -> String + Clone + Send + Sync + 'static,
) -> Router {
    Router::new().route(
        "/chat/completions",
        post(move |Json(body): Json<Value>| {
            let seen = seen.clone();
            let reply = reply.clone();
            async move {
                seen.lock().unwrap().push(body.clone());
                // A raw dream sends its user turn without a system voice.
                let stem = stem_of(&body);
                let text = reply(&body, &stem);
                Json(json!({"model":body["model"],"choices":[{"message":{"content":text},"finish_reason":"stop"}]}))
            }
        }),
    )
}
pub(crate) fn stem_reply(stem: &str) -> String {
    if stem.ends_with(", to myself:") {
        "I felt welcome.".into()
    } else if stem.ends_with(", who I am now:") {
        "I am still proud, but I am learning to accept help.".into()
    } else if stem == "Last night I dreamed:" {
        "A warm lamp floated through my sleep.".into()
    } else if ["Empty station:", "Lamp:", "Black pond:"].contains(&stem) {
        "Dust settles where the lamp stood.".into()
    } else {
        "I remember the kindness beside the lamp.".into()
    }
}
pub(super) fn request(context: &Context) -> Request<Body> {
    let mut request = Request::post("/card-game/text")
        .header("content-type", "application/json")
        .header("host", "localhost")
        .header("origin", "http://localhost")
        .body(Body::from(
            serde_json::to_vec(&untrusted::signed(context)).unwrap(),
        ))
        .unwrap();
    request
        .extensions_mut()
        .insert(ConnectInfo("127.0.0.1:1234".parse::<SocketAddr>().unwrap()));
    request
}
pub(crate) fn test_config(address: SocketAddr) -> AiConfig {
    AiConfig {
        api_key: "test-secret".into(),
        base_url: format!("http://{address}"),
        model: "unused-voice-model".into(),
        registry: Some(Arc::new(
            crate::ai_gateway::CapabilityRegistrySnapshot::from_json(
                &json!({
                    "schema_version": 1, "snapshot_version": "card-world-text-test",
                    "declared": [{
                        "requested_model_id": "test-entity-model", "provider": "openai_compatible",
                        "concrete_model": {"model_id": "test-entity-model"},
                        "input_modalities": ["text"], "output_modalities": ["text"],
                        "supported_parameters": {"structured_output": true, "json_mode": true},
                        "data_policy": {"retention": "none", "training": "prohibited"},
                        "capabilities": ["world_content"],
                        "prompt_adapter": {"id": "openai-chat", "version": "1"}
                    }], "discovered": []
                })
                .to_string(),
            )
            .unwrap(),
        )),
        ..AiConfig::default()
    }
}
fn request_from(context: &Context, client: &str) -> Request<Body> {
    let mut request = request(context);
    request
        .extensions_mut()
        .insert(ConnectInfo(client.parse::<SocketAddr>().unwrap()));
    request
        .headers_mut()
        .insert("accept", "text/event-stream".parse().unwrap());
    request
}
async fn error_text(response: Response) -> String {
    let bytes = to_bytes(response.into_body(), 4096).await.unwrap();
    serde_json::from_slice::<Value>(&bytes).unwrap()["error"]
        .as_str()
        .unwrap()
        .to_string()
}
/// Serves a mock provider on a loopback port.
pub(crate) async fn serve(provider: Router) -> (SocketAddr, tokio::task::JoinHandle<()>) {
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let address = listener.local_addr().unwrap();
    let server = tokio::spawn(async move {
        axum::serve(listener, provider).await.unwrap();
    });
    (address, server)
}
fn cast_models() -> BTreeMap<String, String> {
    [
        ("vale", "vale-model"),
        ("moth", "moth-model"),
        ("keeper", "keeper-model"),
        ("badger", "badger-model"),
        ("listener", "listener-model"),
    ]
    .into_iter()
    .map(|(id, m)| (id.into(), m.into()))
    .collect()
}
/// A test configuration whose registry declares the cast models, the
/// entity model and the given tier models for world content; `true`
/// marks a tier model that thinks by default. The table's own
/// world-content model is pinned as `COSYWORLD_CARD_TEXT_MODEL` pins it.
pub(crate) fn tiered_config(address: SocketAddr, tiers: &[(&str, bool)]) -> AiConfig {
    let mut config = test_config(address);
    config
        .capability_models
        .insert(ModelCapability::WorldContent, "test-entity-model".into());
    let declared: Vec<_> = cast_models()
        .into_values()
        .chain(["test-entity-model".to_string()])
        .map(|id| (id, false))
        .chain(tiers.iter().map(|(id, reasoning)| (id.to_string(), *reasoning)))
        .map(|(id, reasoning)| json!({
            "requested_model_id":id,"provider":"openrouter","concrete_model":{"model_id":id},
            "input_modalities":["text"],"output_modalities":["text"],
            "supported_parameters":{"json_mode":true,"structured_output":true,"reasoning":reasoning},
            "capabilities":["world_content"],"prompt_adapter":{"id":"openai-chat","version":"1"}
        }))
        .collect();
    config.registry = Some(Arc::new(
        crate::ai_gateway::CapabilityRegistrySnapshot::from_json(
            &json!({"schema_version":1,"snapshot_version":"tier-test","declared":declared,"discovered":[]})
                .to_string(),
        )
        .unwrap(),
    ));
    config
}
async fn scene(app: &Router, context: &Context) -> (StatusCode, Value) {
    let response = app.clone().oneshot(request(context)).await.unwrap();
    let status = response.status();
    let bytes = to_bytes(response.into_body(), 64 * 1024).await.unwrap();
    (status, serde_json::from_slice(&bytes).unwrap())
}
/// A spoken scene, then the browser's separate reflection request, with
/// each reflection joined to its speaker's entry. The line never waits on
/// or carries a reflection (#2016).
async fn scene_and_growth(app: &Router, context: &Context) -> (StatusCode, Value) {
    let (status, mut result) = scene(app, context).await;
    if status != StatusCode::OK {
        return (status, result);
    }
    let entries = result["entries"].as_array_mut().unwrap();
    assert!(entries.iter().all(|e| e.get("reflection").is_none()));
    let mut grow = request(context);
    *grow.uri_mut() = "/card-game/reflections".parse().unwrap();
    let response = app.clone().oneshot(grow).await.unwrap();
    assert_eq!(response.status(), StatusCode::OK);
    let bytes = to_bytes(response.into_body(), 64 * 1024).await.unwrap();
    let text = String::from_utf8(bytes.to_vec()).unwrap();
    let data = text
        .lines()
        .find_map(|line| line.strip_prefix("data:"))
        .unwrap_or(&text);
    let growth: Value = serde_json::from_str(data.trim()).unwrap();
    assert_eq!(growth["revision"], json!(context.revision));
    for grown in growth["reflections"].as_array().unwrap() {
        let entry = entries.iter_mut().find(|e| e["id"] == grown["id"]).unwrap();
        entry["reflection"] = grown["reflection"].clone();
    }
    (status, result)
}
/// Who a captured request asks, such as `Pip:`. Reflections end with
/// their cue; a conversation turn names its speaker in its system
/// message's first line.
/// Every message of a captured request, joined.
pub(crate) fn prompt_of(body: &Value) -> String {
    body["messages"]
        .as_array()
        .unwrap()
        .iter()
        .filter_map(|m| m["content"].as_str())
        .collect::<Vec<_>>()
        .join("\n")
}
/// A call's turn by role: its view (first assistant turn) or the line
/// it answers (last user turn).
pub(crate) fn turn_of(body: &Value, role: &str) -> String {
    let turns = body["messages"].as_array().unwrap().iter();
    let mut turns = turns.filter(|m| m["role"] == role);
    let turn = if role == "user" {
        turns.next_back()
    } else {
        turns.next()
    };
    turn.and_then(|m| m["content"].as_str())
        .unwrap_or_default()
        .into()
}
pub(crate) fn stem_of(body: &Value) -> String {
    let messages = body["messages"].as_array().unwrap();
    let user = messages.last().unwrap()["content"].as_str().unwrap();
    // A character's view is its assistant turn; a place's, the system.
    let view = |role| messages.iter().find(|m| m["role"] == role);
    let system = view("assistant")
        .or(view("system"))
        .and_then(|m| m["content"].as_str())
        .unwrap_or_default();
    let cue = system.lines().last().filter(|cue| cue.ends_with(':'));
    let last = cue.filter(|_| user == crate::ai_gateway::SILENCE);
    let last = last.unwrap_or(user.lines().last().unwrap_or_default());
    let first = system.lines().next().unwrap_or_default();
    // A speaking avatar is named by its system turn ("You are Pip, a
    // moth."), a gesture voice by its own view ("I am Pip, a moth.").
    let identity = view("system")
        .and_then(|m| m["content"].as_str())
        .unwrap_or_default();
    let speaker = profiles()
        .as_object()
        .unwrap()
        .iter()
        .find(|(id, p)| {
            (p["kind"] == "avatar"
                && (i_am(id) == first
                    || i_am(id).replacen("I am ", "You are ", 1)
                        == identity
                            .strip_suffix(conversation::SAY_ALOUD)
                            .or_else(|| {
                                identity
                                    .split_once("\nSpeak directly to ")
                                    .map(|(who, _)| who)
                            })
                            .unwrap_or(identity)
                            .trim_end()))
                || p["idiolect"]
                    .as_str()
                    .is_some_and(|i| system.starts_with(i))
        })
        .map(|(id, _)| name(id));
    // The speaker's own first words name the part, as the old cues did.
    match (messages.len() > 1, speaker, last) {
        (true, Some(who), "I think to myself:") => format!("{who}, to myself:"),
        (true, Some(who), "Who I am now:") => format!("{who}, who I am now:"),
        (true, Some(who), _) if !last.ends_with(':') => format!("{who}:"),
        _ => last.to_string(),
    }
}
pub(crate) fn models_for(requests: &[Value], stem: &str) -> Vec<String> {
    requests
        .iter()
        .filter(|body| stem_of(body) == stem)
        .map(|body| body["model"].as_str().unwrap().to_string())
        .collect()
}
