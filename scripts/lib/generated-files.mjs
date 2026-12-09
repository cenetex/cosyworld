// The one list of committed outputs that `npm run regen` rebuilds and
// `npm run land` never merges by hand. No side effects, so any script can
// import it.
export const RULES_DIR = "v2/orchestrator-rust/src/card_shared";

export const GENERATED_FILES = [
  `${RULES_DIR}/narrator.js`,
  `${RULES_DIR}/content.json`,
  "v2/card-game/world-history.json",
  "v2/orchestrator-rust/src/card_narrative/authored-text.json",
  "test/journeys/checkpoints.json",
  "v2/card-game/packs.json",
  "v2/card-game/media-manifest.json",
  "v2/card-game/image-variants.json",
  "v2/card-game/music-streams.json",
  "v2/card-game/assets/music/radio-catalog.json",
];

export const isLevelMap = (file) =>
  /^docs\/maps\/[^/]+\.graph\.json$/u.test(file);
export function classify(file) {
  if (GENERATED_FILES.includes(file) || isLevelMap(file)) return "generated";
  return "other";
}
