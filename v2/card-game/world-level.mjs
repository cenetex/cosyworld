import { accountStorage as localStorage } from "./account-reset-storage.mjs";
import { tiers } from "./level-tiers.mjs";
import { worldLevel } from "./world/world-points.mjs";
export { worldLevel, worldPoints } from "./world/world-points.mjs";

// The browser remembers each world's tier by its logo key (title-logo.mjs),
// so ☰ can colour a world it is not playing now, until that one is opened
// again.
export const TIER_KEY = "cosyworld.world-tier";
const REMEMBERED = 40;
// Blocked storage throws even on reading `localStorage`.
function browserStorage() {
  try {
    return localStorage;
  } catch {
    return null;
  }
}
function read(storage) {
  try {
    return JSON.parse(storage?.getItem(TIER_KEY) || "{}") || {};
  } catch {
    return {};
  }
}
export function cachedWorldTier(key, storage = browserStorage()) {
  const id = read(storage)[key];
  return tiers.find((tier) => tier.id === id) || tiers[0];
}
export function rememberWorldTier(key, tier, storage = browserStorage()) {
  const memory = read(storage);
  if (memory[key] === tier.id) return;
  delete memory[key];
  memory[key] = tier.id;
  const keys = Object.keys(memory);
  for (const old of keys.slice(0, Math.max(0, keys.length - REMEMBERED)))
    delete memory[old];
  try {
    storage?.setItem(TIER_KEY, JSON.stringify(memory));
  } catch {}
}

// Colours an element by a world tier, as a card's rarity edge. Common keeps
// today's neutral look, so the first colour (Uncommon) is noticed.
export function tintByTier(node, tier) {
  if (tier.rank) {
    node.dataset.worldTier = tier.id;
    node.style.setProperty("--world-tier", tier.color);
  } else {
    delete node.dataset.worldTier;
    node.style.removeProperty("--world-tier");
  }
}

// The world being played: the page's logos glow in its tier (style.css),
// and the tier is remembered for ☰.
let shown = "";
export function showWorldTier(world, key, root = document.documentElement) {
  const { tier } = worldLevel(world);
  if (shown === `${key} ${tier.id}`) return tier;
  shown = `${key} ${tier.id}`;
  tintByTier(root, tier);
  rememberWorldTier(key, tier);
  return tier;
}
