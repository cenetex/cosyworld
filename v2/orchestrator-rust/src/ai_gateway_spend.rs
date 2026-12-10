use super::{
    ai_provider_name, AiConfig, AiGatewayError, OPENROUTER_APP_REFERER, OPENROUTER_APP_TITLE,
    OPENROUTER_KEY_PROBE_TIMEOUT, OPENROUTER_KEY_RESPONSE_MAX_BYTES,
};
use std::{
    sync::{Arc, OnceLock},
    time::{Duration, SystemTime, UNIX_EPOCH},
};
use tokio::time::Instant;

pub(super) const SERVER_PAID_DAILY_LIMIT_USD: f64 = 20.0;
pub(crate) const SERVER_PAID_VOICE_SHARE: f64 = 1.0 / 3.0;
pub(crate) const SERVER_PAID_VOICE_DAILY_LIMIT_USD: f64 =
    SERVER_PAID_DAILY_LIMIT_USD * SERVER_PAID_VOICE_SHARE;
pub(crate) const SERVER_PAID_VOICE_USD_PER_TEXT_BYTE: f64 = 50.0 / 1_000_000.0;
pub(crate) const SERVER_PAID_VOICE_CLIPS_PER_PASSKEY_DAY: u64 = 60;
const SERVER_PAID_USAGE_CACHE_TTL: Duration = Duration::from_secs(15);
const SERVER_PAID_USAGE_CACHE_HEADROOM_USD: f64 = 1.0;
// Reservations are held in memory per server key. Estimates are deliberately
// generous; OpenRouter's `usage_daily` stays authoritative once a call lands.
const SERVER_PAID_CHAT_ESTIMATE_USD: f64 = 0.02;
pub(crate) const SERVER_PAID_VOICE_ESTIMATE_USD: f64 = 0.05;
pub(super) const SERVER_PAID_IMAGE_ESTIMATE_USD: f64 = 0.25;

static SERVER_PAID_LEDGERS: OnceLock<
    std::sync::Mutex<std::collections::HashMap<String, Arc<ServerSpendLedger>>>,
> = OnceLock::new();

#[derive(Clone, Copy)]
struct CachedDailyUsage {
    usage_daily: f64,
    fetched_at: Instant,
    utc_day: u64,
}

/// Per-key admission state. `admission` serializes only the usage probe and
/// the reservation; `reserved_micro_usd` is what admitted, still-running
/// calls are expected to cost but `usage_daily` does not show yet.
#[derive(Default)]
pub(super) struct ServerSpendLedger {
    admission: tokio::sync::Mutex<()>,
    cached_usage: std::sync::Mutex<Option<CachedDailyUsage>>,
    pub(super) reserved_micro_usd: std::sync::atomic::AtomicU64,
}

/// An admitted call's reservation. Dropping it (success, failure or
/// cancellation) releases the estimate; the next probe sees the real spend.
pub(crate) struct ServerSpendReservation {
    ledger: Arc<ServerSpendLedger>,
    micro_usd: u64,
}

impl Drop for ServerSpendReservation {
    fn drop(&mut self) {
        self.ledger
            .reserved_micro_usd
            .fetch_sub(self.micro_usd, std::sync::atomic::Ordering::SeqCst);
    }
}

pub(super) fn server_spend_ledger(config: &AiConfig) -> Arc<ServerSpendLedger> {
    let key = format!("{}\0{}", config.base_url, config.api_key);
    let mut ledgers = SERVER_PAID_LEDGERS
        .get_or_init(Default::default)
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner());
    Arc::clone(ledgers.entry(key).or_default())
}

pub(super) fn current_unix_secs() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs()
}

pub(super) fn next_utc_day_unix(now: u64) -> u64 {
    (now / 86_400).saturating_add(1).saturating_mul(86_400)
}

pub(super) fn server_daily_spend_exhausted(usage_daily: f64) -> bool {
    usage_daily >= SERVER_PAID_DAILY_LIMIT_USD
}

pub(super) fn uses_server_paid_openrouter(config: &AiConfig) -> bool {
    config.server_paid && ai_provider_name(Some(config)) == "openrouter"
}

pub(crate) async fn enforce_server_paid_daily_limit(
    config: &AiConfig,
    feature: &str,
) -> Result<Option<ServerSpendReservation>, AiGatewayError> {
    enforce_server_paid_daily_limit_estimating(config, feature, SERVER_PAID_CHAT_ESTIMATE_USD).await
}

/// Admit one server-paid call under the UTC daily budget. Only the usage
/// probe and the reservation are serialized; the returned reservation is held
/// by the caller through the provider request without blocking other calls.
/// OpenRouter's `usage_daily` is authoritative for the key; reservations of
/// calls still in flight are added so concurrent calls cannot all observe the
/// same just-below-limit balance.
pub(crate) async fn enforce_server_paid_daily_limit_estimating(
    config: &AiConfig,
    feature: &str,
    estimate_usd: f64,
) -> Result<Option<ServerSpendReservation>, AiGatewayError> {
    if !uses_server_paid_openrouter(config) {
        return Ok(None);
    }
    let ledger = server_spend_ledger(config);
    let admission = ledger.admission.lock().await;
    let today = current_unix_secs() / 86_400;
    let reserved_micro = ledger
        .reserved_micro_usd
        .load(std::sync::atomic::Ordering::SeqCst);
    let reserved_usd = reserved_micro as f64 / 1_000_000.0;
    let cached = ledger
        .cached_usage
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner())
        .filter(|entry| {
            entry.utc_day == today
                && entry.fetched_at.elapsed() < SERVER_PAID_USAGE_CACHE_TTL
                && entry.usage_daily + reserved_usd + estimate_usd.max(0.0)
                    < SERVER_PAID_DAILY_LIMIT_USD - SERVER_PAID_USAGE_CACHE_HEADROOM_USD
        })
        .map(|entry| entry.usage_daily);
    let usage_daily = match cached {
        Some(usage_daily) => usage_daily,
        None => {
            let usage_daily = crate::ai_readiness::probe_openrouter_usage_daily(
                &config.base_url,
                &config.api_key,
                OPENROUTER_APP_REFERER,
                OPENROUTER_APP_TITLE,
                OPENROUTER_KEY_PROBE_TIMEOUT,
                OPENROUTER_KEY_RESPONSE_MAX_BYTES,
            )
            .await
            .ok_or_else(|| AiGatewayError::daily_spend_check_unavailable(feature))?;
            *ledger
                .cached_usage
                .lock()
                .unwrap_or_else(|poisoned| poisoned.into_inner()) = Some(CachedDailyUsage {
                usage_daily,
                fetched_at: Instant::now(),
                utc_day: today,
            });
            usage_daily
        }
    };
    let reserved_micro = ledger
        .reserved_micro_usd
        .load(std::sync::atomic::Ordering::SeqCst);
    if server_daily_spend_exhausted(usage_daily + reserved_micro as f64 / 1_000_000.0) {
        return Err(AiGatewayError::daily_spend_exhausted(
            feature,
            next_utc_day_unix(current_unix_secs()),
        ));
    }
    let micro_usd = (estimate_usd.max(0.0) * 1_000_000.0).round() as u64;
    ledger
        .reserved_micro_usd
        .fetch_add(micro_usd, std::sync::atomic::Ordering::SeqCst);
    tracing::debug!(
        feature,
        usage_daily_usd = usage_daily,
        reserved_usd = reserved_micro as f64 / 1_000_000.0,
        daily_limit_usd = SERVER_PAID_DAILY_LIMIT_USD,
        "admitted server-paid inference under the UTC daily budget"
    );
    drop(admission);
    Ok(Some(ServerSpendReservation { ledger, micro_usd }))
}
