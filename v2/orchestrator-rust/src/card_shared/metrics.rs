use serde_json::{json, Value};
use std::sync::atomic::{AtomicU64, Ordering};

static DEADLINE_ERRORS: AtomicU64 = AtomicU64::new(0);
static STORAGE_BUSY: AtomicU64 = AtomicU64::new(0);
static STORAGE_FAULTS: AtomicU64 = AtomicU64::new(0);
static NARRATOR_TIMEOUTS: AtomicU64 = AtomicU64::new(0);
static NARRATOR_FAULTS: AtomicU64 = AtomicU64::new(0);
static ENGINE_HOST_ERRORS: AtomicU64 = AtomicU64::new(0);
static WORKER_RETRIES: AtomicU64 = AtomicU64::new(0);
static SPEECH_SETTLED_ON_TRANSIENT: AtomicU64 = AtomicU64::new(0);

pub(super) fn record_deadline_error() {
    DEADLINE_ERRORS.fetch_add(1, Ordering::Relaxed);
}
pub(super) fn record_storage_busy() {
    STORAGE_BUSY.fetch_add(1, Ordering::Relaxed);
}
pub(super) fn record_storage_fault() {
    STORAGE_FAULTS.fetch_add(1, Ordering::Relaxed);
}
pub(super) fn record_narrator_timeout() {
    NARRATOR_TIMEOUTS.fetch_add(1, Ordering::Relaxed);
}
pub(super) fn record_narrator_fault() {
    NARRATOR_FAULTS.fetch_add(1, Ordering::Relaxed);
}
pub(super) fn record_engine_host_error() {
    ENGINE_HOST_ERRORS.fetch_add(1, Ordering::Relaxed);
}
pub(super) fn record_worker_retry() {
    WORKER_RETRIES.fetch_add(1, Ordering::Relaxed);
}
pub(super) fn record_speech_settled_on_transient() {
    SPEECH_SETTLED_ON_TRANSIENT.fetch_add(1, Ordering::Relaxed);
}

pub(crate) fn snapshot() -> Value {
    json!({
        "deadline_errors": DEADLINE_ERRORS.load(Ordering::Relaxed),
        "storage_busy": STORAGE_BUSY.load(Ordering::Relaxed),
        "storage_faults": STORAGE_FAULTS.load(Ordering::Relaxed),
        "narrator_timeouts": NARRATOR_TIMEOUTS.load(Ordering::Relaxed),
        "narrator_faults": NARRATOR_FAULTS.load(Ordering::Relaxed),
        "engine_host_errors": ENGINE_HOST_ERRORS.load(Ordering::Relaxed),
        "worker_retries": WORKER_RETRIES.load(Ordering::Relaxed),
        "speech_settled_on_transient": SPEECH_SETTLED_ON_TRANSIENT.load(Ordering::Relaxed),
    })
}
