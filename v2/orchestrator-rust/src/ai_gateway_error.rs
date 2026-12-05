use super::{
    chat_response,
    spend::{current_unix_secs, SERVER_PAID_DAILY_LIMIT_USD},
    RegistryError,
};
use crate::ai_readiness::AiReadinessGate;
use std::{fmt, time::Duration};

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub(crate) enum AiFailureKind {
    Registry,
    Capability,
    Alias,
    Client,
    Timeout,
    Transport,
    ProviderHttp {
        status: u16,
        retry_after_secs: Option<u64>,
    },
    Readiness {
        reason_code: &'static str,
        retry_at_unix: Option<u64>,
        terminal: bool,
    },
    InvalidResponse,
    InvalidChatResponse(chat_response::Problem),
}

impl AiFailureKind {
    pub(crate) fn code(self) -> &'static str {
        match self {
            Self::Registry => "inference_registry_error",
            Self::Capability => "inference_capability_mismatch",
            Self::Alias => "inference_alias_unresolved",
            Self::Client => "inference_client_error",
            Self::Timeout => "inference_timeout",
            Self::Transport => "inference_transport_error",
            Self::ProviderHttp { .. } => "inference_provider_error",
            Self::Readiness { reason_code, .. } => reason_code,
            Self::InvalidResponse | Self::InvalidChatResponse(_) => "inference_invalid_response",
        }
    }
}

#[derive(Clone, Debug)]
pub(crate) struct AiGatewayError {
    pub(super) kind: AiFailureKind,
    pub(super) message: String,
    pub(crate) attempts: u8,
    pub(crate) latency: Duration,
}

impl AiGatewayError {
    pub(super) fn daily_spend_exhausted(feature: &str, retry_at_unix: u64) -> Self {
        Self {
            kind: AiFailureKind::Readiness {
                reason_code: "inference_daily_spend_exhausted",
                retry_at_unix: Some(retry_at_unix),
                terminal: true,
            },
            message: format!(
                "AI {feature} is paused because the ${SERVER_PAID_DAILY_LIMIT_USD:.0} UTC daily server budget is exhausted"
            ),
            attempts: 0,
            latency: Duration::ZERO,
        }
    }

    pub(super) fn daily_spend_check_unavailable(feature: &str) -> Self {
        Self {
            kind: AiFailureKind::Readiness {
                reason_code: "inference_daily_spend_check_unavailable",
                retry_at_unix: Some(current_unix_secs().saturating_add(60)),
                terminal: false,
            },
            message: format!("AI {feature} paused because server spend could not be verified"),
            attempts: 0,
            latency: Duration::ZERO,
        }
    }

    pub(super) fn registry(feature: &str, error: RegistryError) -> Self {
        let kind = match error.code() {
            "inference_capability_mismatch" => AiFailureKind::Capability,
            "inference_alias_unresolved" => AiFailureKind::Alias,
            _ => AiFailureKind::Registry,
        };
        Self {
            kind,
            message: format!("AI {feature} registry rejected the request: {error}"),
            attempts: 0,
            latency: Duration::ZERO,
        }
    }

    pub(crate) fn readiness(feature: &str, gate: AiReadinessGate) -> Self {
        let reason_code = gate.reason_code().unwrap_or("ai_route_unavailable");
        Self {
            kind: AiFailureKind::Readiness {
                reason_code,
                retry_at_unix: gate.retry_at_unix(),
                terminal: gate.is_terminal_block(),
            },
            message: format!("AI {feature} exact route is not ready ({reason_code})"),
            attempts: 0,
            latency: Duration::ZERO,
        }
    }

    pub(super) fn provider_http(
        feature: &str,
        status: reqwest::StatusCode,
        retry_after: Option<Duration>,
        detail: Option<&str>,
        attempts: u8,
        latency: Duration,
    ) -> Self {
        Self {
            kind: AiFailureKind::ProviderHttp {
                status: status.as_u16(),
                retry_after_secs: retry_after.map(|duration| duration.as_secs()),
            },
            message: format!(
                "{feature} provider returned HTTP {status}{}",
                detail
                    .map(|detail| format!(": {detail}"))
                    .unwrap_or_default()
            ),
            attempts,
            latency,
        }
    }

    pub(crate) fn code(&self) -> &'static str {
        self.kind.code()
    }

    pub(crate) fn response_detail(&self) -> Option<&'static str> {
        match self.kind {
            AiFailureKind::InvalidChatResponse(problem) => Some(problem.label()),
            _ => None,
        }
    }

    pub(crate) fn retryable_chat_response(&self) -> bool {
        matches!(self.kind, AiFailureKind::InvalidChatResponse(problem) if problem.retryable())
    }

    pub(crate) fn provider_http_status(&self) -> Option<u16> {
        match self.kind {
            AiFailureKind::ProviderHttp { status, .. } => Some(status),
            _ => None,
        }
    }

    pub(crate) fn retry_after(&self) -> Option<Duration> {
        match self.kind {
            AiFailureKind::ProviderHttp {
                retry_after_secs: Some(seconds),
                ..
            } => Some(Duration::from_secs(seconds)),
            _ => None,
        }
    }
}

impl fmt::Display for AiGatewayError {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(
            formatter,
            "{} (code={}, attempts={}, latency_ms={})",
            self.message,
            self.code(),
            self.attempts,
            self.latency.as_millis()
        )
    }
}
