use std::{sync::OnceLock, time::Duration};

use base64::Engine;
use reqwest::{header, Url};
use serde_json::{json, Value};

const URL_ENV: &str = "COSYWORLD_NANO_VOICE_URL";
const TOKEN_ENV: &str = "COSYWORLD_NANO_VOICE_TOKEN";
const REVISION_ENV: &str = "COSYWORLD_NANO_VOICE_REVISION";
const TIMEOUT: Duration = Duration::from_secs(45);

pub(crate) struct Config {
    url: Url,
    token: String,
    pub(crate) revision: String,
}

impl Config {
    pub(crate) fn from_env() -> Result<Option<Self>, String> {
        let trimmed = |name| {
            std::env::var(name)
                .ok()
                .map(|value| value.trim().to_owned())
                .filter(|value| !value.is_empty())
        };
        Self::parse(trimmed(URL_ENV), trimmed(TOKEN_ENV), trimmed(REVISION_ENV))
    }

    fn parse(
        url: Option<String>,
        token: Option<String>,
        revision: Option<String>,
    ) -> Result<Option<Self>, String> {
        let (url, token, revision) = match (url, token, revision) {
            (None, None, None) => return Ok(None),
            (Some(url), Some(token), Some(revision)) => (url, token, revision),
            _ => {
                return Err(format!(
                    "Configure {URL_ENV}, {TOKEN_ENV}, and {REVISION_ENV} together."
                ))
            }
        };
        let url = Url::parse(&url).map_err(|_| format!("Invalid {URL_ENV}."))?;
        let loopback = matches!(url.host_str(), Some("localhost" | "127.0.0.1" | "[::1]"));
        if !(url.scheme() == "https" || (url.scheme() == "http" && loopback))
            || url.host_str().is_none()
            || !url.username().is_empty()
            || url.password().is_some()
            || url.query().is_some()
            || url.fragment().is_some()
            || url.path() != "/v1/speech"
        {
            return Err(format!(
                "{URL_ENV} must be an HTTPS /v1/speech URL (HTTP is allowed on loopback)."
            ));
        }
        if !token.bytes().all(|b| b.is_ascii_graphic()) {
            return Err(format!("Invalid {TOKEN_ENV}."));
        }
        if revision.len() > 96
            || !revision
                .bytes()
                .all(|b| b.is_ascii_alphanumeric() || b"-_.".contains(&b))
        {
            return Err(format!("Invalid {REVISION_ENV}."));
        }
        Ok(Some(Self {
            url,
            token,
            revision,
        }))
    }

    pub(super) async fn synthesize(&self, body: &Value) -> Result<Vec<u8>, String> {
        static HTTP: OnceLock<Result<reqwest::Client, reqwest::Error>> = OnceLock::new();
        let unreachable = || "The voice provider could not be reached.".to_string();
        let client = HTTP
            .get_or_init(|| {
                reqwest::Client::builder()
                    .redirect(reqwest::redirect::Policy::none())
                    .build()
            })
            .as_ref()
            .map_err(|_| unreachable())?;
        let response = client
            .post(self.url.clone())
            .timeout(TIMEOUT)
            .bearer_auth(&self.token)
            .json(body)
            .send()
            .await
            .map_err(|_| unreachable())?;
        if !response.status().is_success() {
            return Err(format!(
                "The voice provider answered {}.",
                response.status().as_u16()
            ));
        }
        if !response
            .headers()
            .get(header::CONTENT_TYPE)
            .and_then(|value| value.to_str().ok())
            .is_some_and(|mime| {
                mime.split(';')
                    .next()
                    .is_some_and(|kind| kind.trim().eq_ignore_ascii_case("audio/mpeg"))
            })
        {
            return Err("The voice provider sent no usable audio.".into());
        }
        super::bounded_audio(response).await
    }
}

const DELIVERY_TAGS: &[&str] = &[
    "angry",
    "chuckle",
    "clear throat",
    "cough",
    "crying",
    "dramatic",
    "fear",
    "gasp",
    "groan",
    "happy",
    "laugh",
    "narration",
    "sarcastic",
    "shush",
    "sigh",
    "sniff",
    "surprised",
    "whispering",
];

pub(super) fn speech_text(
    cast: &Value,
    voice: &Value,
    words: &str,
    delivery: Option<&str>,
) -> String {
    // Only trusted speech metadata can provide a Nano tag. Render literal
    // brackets without brackets so player/narrator words cannot inject a tag.
    let words = words.replace(['[', ']'], "");
    let tag = [
        delivery,
        voice["nano_delivery"].as_str(),
        cast["nano_delivery"].as_str(),
    ]
    .into_iter()
    .flatten()
    .find(|tag| DELIVERY_TAGS.contains(tag));
    tag.map_or_else(|| words.clone(), |tag| format!("[{tag}] {words}"))
}

pub(super) fn payload(voice: &Value, text: &str) -> Option<Value> {
    let (_, reference) = cosyworld_orchestrator::card_assets::get(voice["file"].as_str()?)?;
    Some(json!({
        "text": text,
        "reference": base64::engine::general_purpose::STANDARD.encode(reference),
    }))
}
