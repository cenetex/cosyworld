use super::{conversation, name, shared_scene, system_one, Context};
use crate::ai_gateway::AiConfig;
use axum::response::sse::Event;
use serde::{Deserialize, Serialize};
use serde_json::{json, Map, Value};
use std::{
    collections::BTreeMap,
    sync::Mutex,
    time::{Duration, Instant},
};
use tokio::sync::mpsc::UnboundedSender;

const CONFIDENCE: f64 = 0.5;
const WAIT: Duration = Duration::from_secs(if cfg!(test) { 1 } else { 2 });
const FEELINGS: [(&str, &str); 8] = [
    ("calm", "Settled, plain or matter of fact"),
    ("warm", "Kind, glad, grateful or tender"),
    ("amused", "Playful, teasing or joking"),
    ("guarded", "Wary, doubtful or holding something back"),
    ("angry", "Angry, scornful, stern or threatening"),
    ("afraid", "Afraid, nervous or pleading"),
    ("sad", "Grieving, sorry or hurt"),
    ("shocked", "Startled or stunned"),
];
const STRENGTHS: [(&str, &str); 3] = [
    ("slight", "Barely shows"),
    ("clear", "Plain to see"),
    ("strong", "Takes over the whole face"),
];
const CURSES: [&str; 6] = ["blind", "death", "mute", "exile", "raving", "mad"];

#[derive(Clone, Debug, Default, Deserialize, Serialize)]
#[serde(default, deny_unknown_fields)]
pub(super) struct Bonds {
    trust: BTreeMap<String, BTreeMap<String, i64>>,
    curses: BTreeMap<String, Vec<String>>,
}

fn on(setting: Option<&str>) -> bool {
    !matches!(
        setting
            .map(|value| value.trim().to_ascii_lowercase())
            .as_deref(),
        Some("0" | "off" | "false" | "no")
    )
}

fn set(config: &AiConfig, setting: Option<&str>) -> bool {
    !config.api_key.trim().is_empty() && on(setting)
}

fn enabled(config: &AiConfig) -> bool {
    let setting = std::env::var("COSYWORLD_CARD_FEELINGS").ok();
    set(config, setting.as_deref())
}

fn voiced(text: &str) -> bool {
    text.chars().any(char::is_alphanumeric)
}

fn questions(listener: bool) -> Value {
    let choice = |instructions: &str, options: &[(&str, &str)]| {
        let criteria: Map<String, Value> = options
            .iter()
            .map(|(id, text)| ((*id).to_string(), json!(text)))
            .collect();
        json!({"type": "choice", "instructions": instructions, "criteria": criteria})
    };
    let mut asked = json!({
        "feeling": choice("What does the speaker's face show while saying the line?", &FEELINGS),
        "strength": choice("How strongly does the speaker show it?", &STRENGTHS),
    });
    if listener {
        asked["reaction"] = choice(
            "What does the listener's face show on hearing the line?",
            &FEELINGS,
        );
    }
    asked
}

fn asked(
    context: &Context,
    speaker: &str,
    text: &str,
    before: Option<(&str, &str)>,
) -> (Value, Value) {
    let listener = conversation::listener(context, speaker);
    let trust = |from: &str, to: &str| {
        let bonds = context.bonds.as_ref()?;
        Some(match bonds.trust.get(from)?.get(to)? {
            ..=0 => "none",
            1 => "a little",
            2 => "some",
            _ => "much",
        })
    };
    let curses = |id: &str| -> Vec<&str> {
        let held = context.bonds.as_ref().and_then(|b| b.curses.get(id));
        CURSES
            .into_iter()
            .filter(|curse| held.is_some_and(|held| held.iter().any(|c| c == curse)))
            .collect()
    };
    let mut state = json!({
        "speaker": {"name": name(speaker), "curses": curses(speaker)},
        "line": text,
        "line_before": before.map(|(id, text)| json!({"speaker": name(id), "text": text})),
        "just_happened": context.action,
    });
    if let Some(other) = &listener {
        state["listener"] = json!({"name": name(other), "curses": curses(other)});
        state["trust"] = json!({
            "speaker_in_listener": trust(speaker, other),
            "listener_in_speaker": trust(other, speaker),
        });
    }
    (state, questions(listener.is_some()))
}

fn picked(answers: &Map<String, Value>) -> (Option<Value>, f64) {
    let sure = |id: &str, options: &[(&'static str, &str)]| {
        let (choice, confidence) = system_one::choice(answers, id)?;
        let known = options.iter().find(|(name, _)| *name == choice)?.0;
        Some((known, confidence))
    };
    let Some((feeling, confidence)) = sure("feeling", &FEELINGS) else {
        return (None, 0.0);
    };
    if confidence < CONFIDENCE {
        return (None, confidence);
    }
    let mut pick = json!({"feeling": feeling});
    for (id, options) in [("reaction", &FEELINGS[..]), ("strength", &STRENGTHS[..])] {
        if let Some((choice, _)) = sure(id, options).filter(|(_, c)| *c >= CONFIDENCE) {
            pick[id] = json!(choice);
        }
    }
    (Some(pick), confidence)
}

async fn pick(config: &AiConfig, state: Value, questions: Value) -> Option<Value> {
    let started = Instant::now();
    let ask = system_one::ask(config, "card_feeling_call", &state, questions);
    let (pick, confidence, reason) = match tokio::time::timeout(WAIT, ask).await {
        Ok(Ok(answers)) => match picked(&answers) {
            (Some(pick), confidence) => (Some(pick), confidence, "ok".to_string()),
            (None, confidence) => (None, confidence, "unsure".to_string()),
        },
        Ok(Err(reason)) => (None, 0.0, reason),
        Err(_) => (None, 0.0, "jev-timeout".to_string()),
    };
    tracing::info!(
        feature = "card_feeling",
        latency_ms = started.elapsed().as_millis() as u64,
        confidence,
        used = pick.is_some(),
        reason = %reason,
        "card feeling"
    );
    pick
}

#[derive(Default)]
pub(super) struct Lines(Mutex<Vec<(String, String)>>);

impl Lines {
    fn add(&self, context: &Context, id: &str, text: &str) -> (Value, Value) {
        let mut said = self.0.lock().unwrap_or_else(|e| e.into_inner());
        let before = said
            .last()
            .map(|(id, text)| (id.as_str(), text.as_str()))
            .or_else(|| {
                let line = context.conversation.last()?;
                Some((line.actor_id.as_str(), line.text.as_str()))
            });
        let request = asked(context, id, text, before);
        said.push((id.to_string(), text.to_string()));
        request
    }

    pub(super) fn follow(
        &self,
        config: &AiConfig,
        context: &Context,
        sender: &UnboundedSender<Event>,
        entry: &str,
    ) {
        if !enabled(config) {
            return;
        }
        let Ok(entry) = serde_json::from_str::<Value>(entry) else {
            return;
        };
        let (Some(id), Some(text)) = (entry["id"].as_str(), entry["text"].as_str()) else {
            return;
        };
        if !voiced(text) {
            return;
        }
        let (state, questions) = self.add(context, id, text);
        let (config, sender, id) = (config.clone(), sender.clone(), id.to_string());
        tokio::spawn(async move {
            if let Some(pick) = pick(&config, state, questions).await {
                let event = json!({"type": "feeling", "id": id, "pick": pick});
                let _ = sender.send(Event::default().data(event.to_string()));
            }
        });
    }
}

pub(crate) async fn shared(
    config: &AiConfig,
    scene: &Value,
    actor: &str,
    lines: &Value,
) -> Vec<(String, String, Value)> {
    let spoken: Vec<(String, String)> = lines
        .as_array()
        .into_iter()
        .flatten()
        .filter_map(|line| {
            let id = line["actorId"].as_str()?;
            Some((id.to_string(), line["text"].as_str()?.to_string()))
        })
        .filter(|(_, text)| voiced(text))
        .collect();
    let ids: Vec<String> = spoken.iter().map(|(id, _)| id.clone()).collect();
    if !enabled(config) {
        return Vec::new();
    }
    let Ok((context, _)) = shared_scene(scene, actor, &ids) else {
        return Vec::new();
    };
    let said = Lines::default();
    let jobs = spoken.into_iter().map(|(id, text)| {
        let (state, questions) = said.add(&context, &id, &text);
        async move {
            let pick = pick(config, state, questions).await?;
            Some((id, text, pick))
        }
    });
    futures_util::future::join_all(jobs)
        .await
        .into_iter()
        .flatten()
        .collect()
}

#[cfg(test)]
#[path = "feeling_tests.rs"]
mod tests;
