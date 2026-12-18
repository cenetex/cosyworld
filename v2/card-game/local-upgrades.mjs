import { accountStorage as localStorage } from "./account-reset-storage.mjs";
import { humanAvatarIds } from "./rules.mjs";
import { upgradesOf } from "./scarves.mjs";

// Signed-out play is its own passkey. Its upgrades live in this browser and
// never reach a shared world, which reads the signed-in passkey's set.
// A WebView with DOM storage off throws on reading `localStorage` itself, so
// the default is looked up inside each guard, never as a parameter default.
export const LOCAL_UPGRADES_KEY = "cosyworld.local.upgrades";
const browserStorage = () => localStorage;
function readLocal(storage = browserStorage) {
  try {
    const saved = JSON.parse(storage()?.getItem(LOCAL_UPGRADES_KEY) || "{}");
    return saved && typeof saved === "object" ? saved : {};
  } catch {
    return {};
  }
}
const merged = (...sets) =>
  [...new Set(sets.flat().filter((u) => typeof u === "string"))].sort();

export function rememberLocalUpgrades(world, storage) {
  const store = storage ? () => storage : browserStorage;
  const saved = readLocal(store);
  for (const id of humanAvatarIds)
    if (upgradesOf(world, id).length)
      saved[id] = merged(saved[id] || [], upgradesOf(world, id));
  try {
    store()?.setItem(LOCAL_UPGRADES_KEY, JSON.stringify(saved));
  } catch {
    /* The upgrade stays in this world's save. */
  }
}

export function wearLocalUpgrades(world, storage) {
  const saved = readLocal(storage ? () => storage : browserStorage);
  const own = (id) => (Array.isArray(saved[id]) ? saved[id] : []);
  const deck = merged(...humanAvatarIds.map(own)).filter((u) =>
    u.startsWith("arcanum-"),
  );
  for (const id of humanAvatarIds) {
    const actor = world?.actors?.[id];
    const worn = merged(own(id), deck);
    if (!actor || !worn.length) continue;
    actor.upgrades = merged(actor.upgrades || [], worn);
  }
  return world;
}
