const NUMBERS = {
  DISCORD_POLL_MS: 10000,
  DISCORD_ADDRESSED_DEBOUNCE_MS: 1500,
  DISCORD_TYPING_MS: 8000,
  DISCORD_DAILY_REPLIES: 500,
  DISCORD_CONTEXT_MESSAGES: 12,
  DISCORD_CAST_REFRESH_MS: 3600000,
  DISCORD_BEAT_MIN_CHARS: 140,
  DISCORD_COORDINATE_INLINE_MS: 1500,
  DISCORD_DECISION_MESSAGES: 150,
  DISCORD_DECISION_MS: 3600000,
  DISCORD_NOTES_EVERY: 4,
  DISCORD_LINE_NOTES: 0,
  DISCORD_NONE_MARGIN: 0.1,
  DISCORD_SPEAK_FLOOR: 0.2,
  DISCORD_FRESH_SHARE: 0.5,
  DISCORD_MAX_RESIDENT_RUN: 6,
  DISCORD_LINE_GAP_MS: 4000,
  DISCORD_SCENE_THREADS: 1,
  DISCORD_SCENE_FRESH_MS: 3600000,
  DISCORD_SCENE_GAP_MS: 1500,
  DISCORD_PLACE_RUN: 2,
  DISCORD_PLACE_QUIET_MS: 20000,
  DISCORD_PLACE_POST_MS: 3600000,
};

function number(value, fallback) {
  if (value === undefined || value === null || String(value).trim() === "") return fallback;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
}

export function readConfig(env = {}) {
  const config = {
    DISCORD_TOKEN: env.DISCORD_TOKEN || "",
    COSYWORLD_BOT_TOKEN: env.COSYWORLD_BOT_TOKEN || "",
    ORCHESTRATOR_URL: (env.ORCHESTRATOR_URL || "http://127.0.0.1:3102").replace(/\/+$/, ""),
    DISCORD_STATE_FILE: env.DISCORD_STATE_FILE || "./discord-state.json",
    DISCORD_CHANNEL_NAME: env.DISCORD_CHANNEL_NAME || "lonely-forest",
    DISCORD_PACK: env.DISCORD_PACK || "lonely-forest",
  };
  for (const [key, fallback] of Object.entries(NUMBERS)) {
    config[key] = number(env[key], fallback);
  }
  return config;
}
