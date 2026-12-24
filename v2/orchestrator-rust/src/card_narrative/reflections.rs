//! Private reflections run in the background.
//! A client's next admitted scene cancels its unfinished reflection.
use super::*;
use std::collections::HashMap;

pub(super) fn router() -> Router<TextState> {
    Router::new().route("/card-game/reflections", post(generate))
}

#[derive(Default)]
struct ActiveCancels {
    next_id: u64,
    waiters: HashMap<IpAddr, Vec<(u64, tokio::sync::oneshot::Sender<()>)>>,
}

struct CancelWaiter {
    client: IpAddr,
    id: u64,
    active: Arc<Mutex<ActiveCancels>>,
    rx: tokio::sync::oneshot::Receiver<()>,
}

impl CancelWaiter {
    async fn replaced(mut self) {
        let _ = (&mut self.rx).await;
    }
}

impl Drop for CancelWaiter {
    fn drop(&mut self) {
        if let Ok(mut active) = self.active.lock() {
            let empty = if let Some(list) = active.waiters.get_mut(&self.client) {
                list.retain(|(id, _)| *id != self.id);
                list.is_empty()
            } else {
                false
            };
            if empty {
                active.waiters.remove(&self.client);
            }
        }
    }
}

pub(super) struct Queue {
    /// Active per-client cancellation handles for queued reflections.
    active: Arc<Mutex<ActiveCancels>>,
    capacity: Arc<Semaphore>,
    in_flight: Arc<InFlight>,
}

impl Queue {
    pub(super) fn new(capacity: usize) -> Self {
        Self {
            active: Arc::new(Mutex::new(ActiveCancels::default())),
            capacity: Arc::new(Semaphore::new(capacity.max(1))),
            in_flight: Arc::new(InFlight::default()),
        }
    }

    pub(super) fn cancel_client(&self, client: IpAddr) {
        let waiters = self
            .active
            .lock()
            .ok()
            .and_then(|mut active| active.waiters.remove(&client));
        for (_, tx) in waiters.into_iter().flatten() {
            let _ = tx.send(());
        }
    }

    fn subscribe(&self, client: IpAddr) -> CancelWaiter {
        let (tx, rx) = tokio::sync::oneshot::channel();
        let id = self
            .active
            .lock()
            .map(|mut active| {
                active.next_id = active.next_id.wrapping_add(1);
                let id = active.next_id;
                active.waiters.entry(client).or_default().push((id, tx));
                id
            })
            .unwrap_or(0);
        CancelWaiter {
            client,
            id,
            active: self.active.clone(),
            rx,
        }
    }
}

pub(super) async fn generate(
    State(state): State<TextState>,
    ConnectInfo(peer): ConnectInfo<SocketAddr>,
    headers: HeaderMap,
    Json(mut context): Json<Context>,
) -> Response {
    let Ok(settings) = state.settings.as_ref() else {
        return StatusCode::SERVICE_UNAVAILABLE.into_response();
    };
    // The private route includes the resting avatar even on a quiet Wait.
    if let Some(id) = context.resting.clone() {
        if !context.speakers.contains(&id) {
            context.speakers.insert(0, id);
        }
    }
    if !same_origin(&headers) {
        return StatusCode::BAD_REQUEST.into_response();
    }
    if let Some(part) = fault(&context, true) {
        voice_scenes::invalid("reflections", part);
        return StatusCode::BAD_REQUEST.into_response();
    }
    // One request at a time per client, and a per-client screening limit,
    // before the scene's text is checked: checking it is real work.
    let client = peer.ip();
    let Some(slot) = state.background.in_flight.try_enter(client, 1) else {
        return StatusCode::TOO_MANY_REQUESTS.into_response();
    };
    if !state.limits.lock().is_ok_and(|mut limits| {
        limits.allow(
            format!("card-reflect-screen:{client}"),
            PER_MINUTE,
            Instant::now(),
        )
    }) {
        return StatusCode::TOO_MANY_REQUESTS.into_response();
    }
    let context = match super::screened(context).await {
        Ok(context) => context,
        Err(failure) => {
            super::voice_scenes::invalid("reflections", failure.label());
            return StatusCode::BAD_REQUEST.into_response();
        }
    };
    let (Some(config), Ok(models)) = (state.ai.as_ref(), state.character_models.as_ref()) else {
        return StatusCode::SERVICE_UNAVAILABLE.into_response();
    };
    // Most scenes have no one due: answer at once, without spending the
    // client's story budget.
    if due(&context).next().is_none() {
        return Json(json!({"type":"complete","revision":context.revision,"reflections":[]}))
            .into_response();
    }
    let Ok(mut limits) = state.limits.lock() else {
        return StatusCode::SERVICE_UNAVAILABLE.into_response();
    };
    if !admit(&mut limits, client, Instant::now()) {
        return StatusCode::TOO_MANY_REQUESTS.into_response();
    }
    drop(limits);
    let Ok(permit) = state.background.capacity.clone().try_acquire_owned() else {
        return StatusCode::TOO_MANY_REQUESTS.into_response();
    };
    let cancelled = state.background.subscribe(client).replaced();
    let config = config.clone();
    let models = models.clone();
    let settings = settings.clone();
    let (sender, receiver) = mpsc::channel(1);
    tokio::spawn(async move {
        tokio::select! {
            _ = sender.closed() => {},
            _ = cancelled => {},
            mut value = complete(&config, &context, &models, &settings) => {
                super::untrusted::sign_reflections(&mut value, &context);
                let _ = sender.send(Event::default().data(value.to_string())).await;
            }
        }
        // Free the client's slot before its stream ends, so a reply in hand
        // never meets a busy slot on the next scene.
        drop((permit, slot));
        drop(sender);
    });
    Sse::new(
        tokio_stream::wrappers::ReceiverStream::new(receiver)
            .map(Ok::<_, std::convert::Infallible>),
    )
    .into_response()
}

pub(super) fn valid_residents(context: &Context, ids: &BTreeSet<&str>) -> bool {
    context.residents.len() <= context.entities.len()
        && context.residents.iter().collect::<BTreeSet<_>>().len() == context.residents.len()
        && context.residents.iter().all(|id| {
            kind(id, "avatar")
                && ids.contains(id.as_str())
                && !context.speakers.contains(id)
                && !context.covered.contains(id)
        })
}

fn due(context: &Context) -> impl Iterator<Item = &String> {
    context
        .resting
        .iter()
        .chain(&context.residents)
        .filter(|id| {
            context
                .entities
                .iter()
                .any(|e| &e.id == *id && reflection_due(context, e).0)
        })
        .take(2)
}

async fn complete(
    config: &AiConfig,
    context: &Context,
    models: &BTreeMap<String, String>,
    settings: &VoiceSettings,
) -> Value {
    let entries = generate_entries(config, context, models, settings).await;
    json!({"type":"complete","revision":context.revision,"reflections":entries})
}

async fn generate_entries(
    config: &AiConfig,
    context: &Context,
    models: &BTreeMap<String, String>,
    settings: &VoiceSettings,
) -> Vec<Value> {
    let deadline = tokio::time::Instant::now() + settings.scene_timeout;
    let mut entries = Vec::new();
    for id in due(context) {
        if let Some(reflection) =
            reflection::generate(config, context, models, settings, deadline, id).await
        {
            entries.push(json!({"id":id,"reflection":reflection}));
        }
    }
    entries
}

pub(crate) async fn shared(
    config: &AiConfig,
    scene: &Value,
    actor: &str,
    spoke: &[String],
    models: &BTreeMap<String, String>,
) -> Vec<Value> {
    let Ok((mut context, settings)) = super::shared_scene(scene, actor, spoke) else {
        return Vec::new();
    };
    context.resting = context
        .resting
        .filter(|id| id == actor && spoke.contains(id));
    generate_entries(config, &context, models, &settings).await
}

#[cfg(test)]
mod tests {
    use super::*;
    use axum::body::Body;
    use tower::ServiceExt;

    #[tokio::test]
    async fn a_sleeping_witness_can_think_without_speaking_or_sharing_the_players_dream() {
        let mut c = super::super::tests::context();
        c.speakers.truncate(1);
        c.residents = vec!["moth".into()];
        c.entities[3].memories.push(Memory {
            seq: Some(3),
            turn: 4,
            kind: "event".into(),
            text: "A friend visited.".into(),
            signed: None,
        });
        assert!(valid(&c));
        let seen = Arc::new(Mutex::new(Vec::new()));
        let provider = super::super::tests::plain_provider(seen, |_, _| "I hear you.".into());
        let (address, server) = super::super::tests::serve(provider).await;
        let config = super::super::tests::test_config(address);
        let scene = serde_json::to_value(&c).unwrap();
        let rows = shared(&config, &scene, "vale", &c.speakers, &BTreeMap::new()).await;
        assert_eq!(rows.len(), 1);
        assert_eq!(rows[0]["id"], "moth");
        assert_eq!(rows[0]["reflection"]["evidence"], json!([3]));
        server.abort();
        super::super::tests::dream_due(&mut c);
        assert_eq!(reflection_due(&c, entity(&c, "moth")), (true, false));
        c.residents.push("vale".into());
        assert!(!valid(&c));
    }

    #[tokio::test]
    async fn private_route_serves_both_profiles_behind_the_scene_guard() {
        for settings in [VoiceSettings::hosted(), VoiceSettings::local()] {
            let mut c = super::super::tests::context();
            c.location = "unknown-room".into();
            let mut request = axum::http::Request::builder()
                .uri("/card-game/reflections")
                .method("POST")
                .header("Content-Type", "application/json")
                .body(Body::from(serde_json::to_vec(&c).unwrap()))
                .unwrap();
            request
                .extensions_mut()
                .insert(ConnectInfo("127.0.0.1:1234".parse::<SocketAddr>().unwrap()));
            let response = router_with_models(Arc::new(None), Ok(BTreeMap::new()), Ok(settings))
                .oneshot(request)
                .await
                .unwrap();
            assert_eq!(response.status(), StatusCode::BAD_REQUEST);
        }
    }

    #[tokio::test]
    async fn spoken_scenes_skip_thoughts_until_the_private_request() {
        let seen = Arc::new(Mutex::new(Vec::new()));
        let provider =
            super::super::tests::plain_provider(seen.clone(), |_, _| "I hear you.".into());
        let (address, server) = super::super::tests::serve(provider).await;
        let mut c = super::super::tests::context();
        c.entities[0].memories.push(Memory {
            signed: None,
            seq: Some(1),
            turn: 1,
            kind: "event".into(),
            text: "A friend visited.".into(),
        });
        super::super::tests::resting(&mut c);
        let config = super::super::tests::test_config(address);
        for settings in [VoiceSettings::hosted(), VoiceSettings::local()] {
            seen.lock().unwrap().clear();
            let spoken = super::super::complete(&config, &c, &BTreeMap::new(), &settings, None)
                .await
                .unwrap();
            assert!(spoken["entries"]
                .as_array()
                .unwrap()
                .iter()
                .all(|e| e.get("reflection").is_none()));
            let requests = seen.lock().unwrap().len();
            assert!(requests <= voiced(&c).len() * 2);
            let result = complete(&config, &c, &BTreeMap::new(), &settings).await;
            assert!(seen.lock().unwrap().len() > requests);
            assert!(result.get("reflections").is_some());
        }
        c.speakers.clear();
        c.scenery = false;
        seen.lock().unwrap().clear();
        let result = complete(&config, &c, &BTreeMap::new(), &VoiceSettings::hosted()).await;
        assert!(!seen.lock().unwrap().is_empty());
        assert!(result["reflections"]
            .as_array()
            .is_some_and(|v| !v.is_empty()));
        // Only the same client's newer scene drops its private future, even
        // when another client admits a scene before the task wakes up.
        let queue = Queue::new(2);
        let (mine, other): (IpAddr, IpAddr) =
            ("127.0.0.1".parse().unwrap(), "127.0.0.2".parse().unwrap());
        let waiting = tokio::spawn(queue.subscribe(mine).replaced());
        queue.cancel_client(other);
        tokio::task::yield_now().await;
        assert!(!waiting.is_finished());
        queue.cancel_client(mine);
        queue.cancel_client(other);
        tokio::time::timeout(Duration::from_secs(1), waiting)
            .await
            .unwrap()
            .unwrap();
        assert!(queue.active.lock().unwrap().waiters.is_empty());
        server.abort();
    }
}
