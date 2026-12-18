use super::{
    conversation, kind, memory_summaries, named_spans, senses, AiConfig, Context, Entity, Part,
    VoiceSettings,
};
use std::collections::{BTreeMap, VecDeque};
use std::sync::{Mutex, OnceLock};
use std::time::Duration;
use tokio::time::{timeout, Instant};

const CACHE_LIMIT: usize = 256;
const HOSTED_TIMEOUT: Duration = Duration::from_millis(2_500);

#[derive(Clone, Eq, PartialEq)]
struct CacheKey {
    base_url: String,
    model: Option<String>,
    actor: String,
    place: String,
    witnessed: Vec<String>,
}

fn cache() -> &'static Mutex<VecDeque<(CacheKey, String)>> {
    static CACHE: OnceLock<Mutex<VecDeque<(CacheKey, String)>>> = OnceLock::new();
    CACHE.get_or_init(|| Mutex::new(VecDeque::new()))
}

fn cached(key: &CacheKey) -> Option<String> {
    cache()
        .lock()
        .ok()?
        .iter()
        .find(|(k, _)| k == key)
        .map(|(_, text)| text.clone())
}

fn remember(key: CacheKey, text: String) {
    if let Ok(mut entries) = cache().lock() {
        entries.retain(|(k, _)| k != &key);
        if entries.len() >= CACHE_LIMIT {
            entries.pop_front();
        }
        entries.push_back((key, text));
    }
}

fn is_talk(context: &Context) -> bool {
    context
        .outcome
        .as_ref()
        .is_some_and(|outcome| outcome.card.kind == "talk")
}

fn call_budget(config: &AiConfig, settings: &VoiceSettings, deadline: Instant) -> Duration {
    let remaining = deadline.saturating_duration_since(Instant::now()) / 3;
    let local = config.base_url == "embedded://llama"
        || settings.call_timeout > VoiceSettings::hosted().call_timeout;
    let cap = if local {
        settings.call_timeout
    } else {
        settings.call_timeout.min(HOSTED_TIMEOUT)
    };
    remaining.min(cap)
}

pub(super) async fn prepare(
    config: &AiConfig,
    models: &BTreeMap<String, String>,
    settings: &VoiceSettings,
    deadline: Instant,
    context: &Context,
    entity: &Entity,
    part: Part,
) -> Option<Entity> {
    let deeds = entity.place_evidence.as_ref()?;
    if deeds.is_empty()
        || !is_talk(context)
        || !kind(&entity.id, "avatar")
        || !conversation::applies(context, entity, part)
    {
        return None;
    }
    let hidden = |id: &String| context.covered.contains(id) || context.concealed.contains(id);
    if hidden(&context.location)
        || hidden(&entity.id)
        || senses::hidden(context, entity, &context.location)
    {
        return None;
    }
    let witnessed: Vec<_> = deeds
        .iter()
        .filter(|deed| {
            named_spans(deed)
                .iter()
                .all(|(_, id)| !hidden(id) && !senses::hidden(context, entity, id))
        })
        .cloned()
        .collect();
    if witnessed.is_empty() {
        return None;
    }
    let budget = call_budget(config, settings, deadline);
    if budget.is_zero() {
        return None;
    }
    let model = settings
        .reflection_model
        .as_deref()
        .or_else(|| models.get(&entity.id).map(String::as_str));
    let key = CacheKey {
        base_url: config.base_url.clone(),
        model: model.map(String::from),
        actor: entity.id.clone(),
        place: context.location.clone(),
        witnessed: witnessed.clone(),
    };
    let text = match cached(&key) {
        Some(text) => text,
        None => {
            let text = timeout(
                budget,
                memory_summaries::for_dialogue(
                    config,
                    model,
                    budget,
                    &entity.id,
                    &context.location,
                    &witnessed,
                ),
            )
            .await
            .ok()??;
            remember(key, text.clone());
            text
        }
    };
    let mut speaker = entity.clone();
    speaker.place_memory = Some(text);
    Some(speaker)
}

pub(super) fn observations(context: &Context, entity: &Entity) -> Vec<String> {
    let Some(outcome) = context
        .outcome
        .as_ref()
        .filter(|_| entity.place_evidence.is_some())
    else {
        return Vec::new();
    };
    let here = |id: &str| {
        outcome
            .avatars
            .iter()
            .find(|a| a.id == id && a.location == context.location)
    };
    let visible = |id: &String| {
        !context.covered.contains(id)
            && !context.concealed.contains(id)
            && !senses::hidden(context, entity, id)
    };
    if here(&entity.id).is_none() || !visible(&context.location) {
        return Vec::new();
    }
    let mut lines = Vec::new();
    if let Some(other) = super::listener(context, &entity.id)
        .as_deref()
        .and_then(here)
    {
        let obscured = context
            .covered
            .iter()
            .chain(&context.concealed)
            .any(|id| kind(id, "item"));
        if !obscured && visible(&other.id) && other.holding.is_empty() && other.held_item.is_none()
        {
            lines.push(format!("{} has empty hands.", super::name(&other.id)));
        }
    }
    let memory = entity.place_memory.as_deref().unwrap_or_default();
    let on_ground: Vec<_> = outcome
        .items
        .iter()
        .filter(|item| {
            item.holder == context.location
                && item.location == context.location
                && visible(&item.id)
        })
        .filter(|item| {
            super::mentions(memory, &super::name(&item.id))
                || entity
                    .desire
                    .as_ref()
                    .is_some_and(|want| want.items.contains(&item.id))
        })
        .take(3)
        .map(|item| super::person::the(&super::name(&item.id)))
        .collect();
    if !on_ground.is_empty() {
        let verb = if on_ground.len() == 1 { "is" } else { "are" };
        lines.push(super::sentence(format!(
            "{} {verb} on the ground here.",
            super::person::list(&on_ground)
        )));
    }
    lines
}

#[cfg(test)]
mod tests {
    use super::super::{
        complete_selected, shared_lines,
        tests::{plain_provider, serve, test_config, turn_of},
        untrusted, valid,
    };
    use super::*;
    use serde_json::{json, Value};
    use std::sync::{Arc, Mutex};

    const PLACE: &str = "greek-polynices-hollow";
    const ISMENE: &str = "greek-ismene";
    const TOKEN: &str = "greek-household-token";
    const TOKEN_WISH: &str = "I want the Household Token given to someone I haven't met yet. I would be glad of your help.";
    const TOKEN_RECEIPT: &str = "I witnessed this long ago at The Hillside Sanctuary: Vale gives the Household Token to Ismene. Things may have changed since.";
    const MEMORY: &str = "I put down the Olive Oil and the Black cloth here.";
    const OPENER: &str = "Will you stay beside me, Ismene?";

    fn hollow() -> Context {
        let oil = "Vale puts the Olive Oil in Polynices' Hollow.";
        let cloth = "Vale puts the Black cloth in Polynices' Hollow.";
        serde_json::from_value(json!({
            "revision":54,"turn":54,"location":PLACE,"scenery":false,"speakers":["vale",ISMENE],
            "entities":[
                {"id":PLACE,"facts":[],"memories":[]},
                {"id":"vale","facts":[],"memories":[],"desire":{"items":[],"avatars":[]},"perception":{},"placeEvidence":[oil,cloth]},
                {"id":ISMENE,"facts":[TOKEN_WISH,TOKEN_RECEIPT],"memories":[],"desire":{"items":[TOKEN],"avatars":[]},"perception":{},"placeEvidence":[cloth]}
            ],
            "outcome":{"card":{"kind":"talk","target":ISMENE},"avatars":[
                {"id":"vale","location":PLACE,"holding":[]},{"id":ISMENE,"location":PLACE,"holding":[TOKEN],"heldItem":TOKEN}
            ],"items":[{"id":TOKEN,"location":PLACE,"holder":ISMENE},{"id":"greek-oil-flask","location":PLACE,"holder":PLACE},{"id":"cloth","location":PLACE,"holder":PLACE}]}
        })).unwrap()
    }

    #[tokio::test]
    async fn local_and_shared_talk_use_each_witnesses_recollection_before_present_custody() {
        let requests = Arc::new(Mutex::new(Vec::new()));
        let provider = plain_provider(requests.clone(), |body, stem| {
            let user = turn_of(body, "user");
            if let Ok(evidence) = serde_json::from_str::<Value>(&user) {
                let vale = evidence["character"]["name"] == "Vale";
                assert_eq!(
                    evidence["places"][0]["evidence"]
                        .as_str()
                        .unwrap()
                        .contains("Olive Oil"),
                    vale
                );
                let memory = if vale {
                    MEMORY
                } else {
                    "I watched Vale put down the Black cloth."
                };
                return json!({PLACE: memory}).to_string();
            }
            if stem == "Vale:" {
                OPENER.into()
            } else {
                "I can stay a little longer.".into()
            }
        });
        let (address, server) = serve(provider).await;
        let config = test_config(address);
        let raw = hollow();
        assert!(valid(&raw));
        let scene = serde_json::to_value(&raw).unwrap();
        let c = untrusted::trusted(raw).unwrap();
        let ids = &c.speakers;
        let models = BTreeMap::new();
        complete_selected(
            &config,
            &c,
            &models,
            &VoiceSettings::hosted(),
            ids,
            false,
            None,
        )
        .await
        .unwrap();
        shared_lines(&config, &scene, "vale", ids, &models)
            .await
            .unwrap();
        let requests = requests.lock().unwrap();
        assert_eq!(requests.len(), 6);
        for (vale_call, ismene_call) in [(&requests[1], &requests[3]), (&requests[4], &requests[5])]
        {
            let vale = turn_of(vale_call, "assistant");
            let ismene = turn_of(ismene_call, "assistant");
            assert!(vale.find(MEMORY).unwrap() < vale.find("I'm carrying nothing.").unwrap());
            assert!(vale.contains("on the ground here."));
            assert!(ismene.contains("I watched Vale put down the Black cloth."));
            assert!(ismene
                .contains("Vale gave me the Household Token long ago at The Hillside Sanctuary."));
            assert!(
                ismene.contains("I'm carrying the Household Token."),
                "{ismene}"
            );
            // Her want is her goal for the talk, not a fact among the rest.
            // A shared scene has her words; a local one only her desire, the
            // Token she already holds, which sets no goal.
            assert!(!ismene.contains(TOKEN_WISH));
            let goal = "What I want from this talk: the Household Token given to someone I haven't met yet.";
            let shared = !std::ptr::eq(ismene_call, &requests[3]);
            assert_eq!(
                ismene.matches(goal).count(),
                usize::from(shared),
                "{ismene}"
            );
            assert_eq!(
                ismene.contains("What I want from this talk"),
                shared,
                "{ismene}"
            );
            assert!(!ismene.contains("I would be glad of your help."));
            assert!(!ismene.contains("Oedipus"));
            assert!(ismene.contains("Vale has empty hands."));
            assert!(!ismene.contains("Olive Oil"));
            assert!(turn_of(ismene_call, "user").contains(OPENER));
        }
        server.abort();
    }

    #[tokio::test]
    async fn non_talk_scenes_skip_dialogue_memory_summary_calls() {
        let requests = Arc::new(Mutex::new(Vec::new()));
        let (address, server) = serve(plain_provider(requests.clone(), |_, _| "{}".into())).await;
        let mut c = hollow();
        c.outcome.as_mut().unwrap().card.kind = "wait".into();
        let speaker = super::super::entity(&c, "vale");
        let remembered = prepare(
            &test_config(address),
            &BTreeMap::new(),
            &VoiceSettings::hosted(),
            Instant::now() + std::time::Duration::from_secs(4),
            &c,
            speaker,
            Part::Line,
        )
        .await;
        assert!(remembered.is_none());
        assert_eq!(requests.lock().unwrap().len(), 0);
        server.abort();
    }

    #[test]
    fn a_wish_alone_does_not_put_the_item_in_my_hand() {
        let mut scene = hollow();
        let inventory = |scene: &Context| {
            let ismene = scene.entities.iter().find(|e| e.id == ISMENE).unwrap();
            super::super::custody::carrying(scene, ismene)
        };
        scene
            .outcome
            .as_mut()
            .unwrap()
            .items
            .iter_mut()
            .find(|item| item.id == TOKEN)
            .unwrap()
            .holder = "vale".into();
        assert_eq!(inventory(&scene).as_deref(), Some("I'm carrying nothing."));
        scene.outcome = None;
        assert_eq!(inventory(&scene), None);
    }

    #[tokio::test]
    async fn hidden_deeds_and_unavailable_memory_leave_only_current_state() {
        let requests = Arc::new(Mutex::new(Vec::new()));
        let (address, server) = serve(plain_provider(requests.clone(), |_, _| "{}".into())).await;
        let mut c = hollow();
        c.covered.push("greek-oil-flask".into());
        let speaker = super::super::entity(&c, "vale");
        let remembered = prepare(
            &test_config(address),
            &BTreeMap::new(),
            &VoiceSettings::hosted(),
            Instant::now() + std::time::Duration::from_secs(4),
            &c,
            speaker,
            Part::Line,
        )
        .await;
        assert!(remembered.is_none());
        let prompt = super::super::messages(&c, speaker, Part::Line);
        assert!(!prompt.assistant.contains("What I remember here"));
        assert!(!prompt.assistant.contains("has empty hands"));
        let requests = requests.lock().unwrap();
        assert_eq!(requests.len(), 1);
        assert!(!turn_of(&requests[0], "user").contains("Olive Oil"));
        server.abort();
    }

    #[test]
    fn hosted_dialogue_memory_budget_is_capped_while_local_keeps_its_room() {
        let hosted = VoiceSettings::hosted();
        let local = VoiceSettings::local();
        let config = test_config("127.0.0.1:9".parse().unwrap());
        let deadline = Instant::now() + Duration::from_secs(22);

        let hosted_budget = call_budget(&config, &hosted, deadline);
        assert!(hosted_budget <= HOSTED_TIMEOUT);
        assert!(hosted_budget > Duration::from_secs(2));

        let local_deadline = Instant::now() + Duration::from_secs(240);
        let local_budget = call_budget(&config, &local, local_deadline);
        assert!(local_budget > Duration::from_secs(60));

        let mut embedded = config;
        embedded.base_url = "embedded://llama".into();
        let embedded_budget = call_budget(&embedded, &hosted, deadline);
        assert!(embedded_budget > Duration::from_secs(6));
    }
}
