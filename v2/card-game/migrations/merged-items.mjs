import merged from "../merged-items.json" with { type: "json" };
import { bringBack, gone, useUp, usedUp } from "../item-use.mjs";
import { humanAvatarIds } from "../human-cast.mjs";
import { entityEnabled, packThings } from "../pack-registry.mjs";
import { rootHolder } from "../world/items.mjs";

const HANDS = 3;
const authoredHolder = (id) => packThings[id]?.holder;
const moved = (s, id) =>
  !usedUp(s, id) && !gone(s, id) &&
  (s.items[id].history.length > 0 || Boolean(s.actors?.[rootHolder(s, id)]));
const untouched = (s, id) =>
  !gone(s, id) && !s.items[id].history.length &&
  (usedUp(s, id) || s.items[id].holder === authoredHolder(id));

export function upgradeWillowsBank(s) {
  const bank = "willows-bank", camp = "willows-camp";
  const paddle = s.items?.["willows-paddle"], rope = s.items?.["willows-rope"];
  if (!paddle || !rope) return;
  if (gone(s, "willows-rope")) {
    s.gone = s.gone.filter((id) => id !== "willows-rope");
    if (!s.gone.length) delete s.gone;
  }
  const laid = rope.holder === bank && !usedUp(s, "willows-rope") &&
    (s.packs.willows.revision >= 9 || rope.history.length > 0);
  const freed = laid || paddle.holder !== bank || paddle.history.length > 0 ||
    Boolean(s.opened?.["willows-paddle"]?.length);
  if (!freed) useUp(s, "willows-paddle", bank);
  else if (usedUp(s, "willows-paddle") && !gone(s, "willows-paddle"))
    bringBack(s, "willows-paddle", paddle.holder);
  if (laid) useUp(s, "willows-rope", camp);
  else if (rope.holder === "willows-swede" && !rope.history.length)
    rope.holder = camp;
}

function ropePriority(s, id, start) {
  if (gone(s, id) || usedUp(s, id)) return -1;
  const owner = rootHolder(s, id);
  if (humanAvatarIds.includes(owner)) return s.actors[owner].heldItem === id ? 3 : 2;
  return s.items[id].history.length || s.items[id].holder !== start ? 1 : 0;
}

function transferCustody(s, old, to) {
  if (old === "greek-story-aristophanes-peace-object" && to === "willows-rope") {
    const from = ropePriority(s, old, "greek-piraeus-pilot");
    return from > 0 && from > ropePriority(s, to, "willows-camp");
  }
  return moved(s, old) && untouched(s, to);
}

function enabledWhenMade(s, id) {
  if (!usedUp(s, id)) return entityEnabled(s, id);
  const was = s.usedUp;
  s.usedUp = was.filter((other) => other !== id);
  const ok = entityEnabled(s, id);
  s.usedUp = was;
  return ok;
}

export const mergedItems = (merges = merged) =>
  Object.entries(merges ?? {}).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));

function rewriteWants(a, map) {
  for (const w of [a?.want, ...(a?.under || [])].filter(Boolean)) {
    if (w.kind === "item" && map.has(w.target)) w.target = map.get(w.target);
    if (Array.isArray(w.step?.items))
      w.step.items = [...new Set(w.step.items.map((id) => map.get(id) ?? id))];
  }
}

function keepHands(s, actors, leaving) {
  const count = {};
  for (const id of Object.keys(s.items)) {
    if (leaving.has(id)) continue;
    const root = rootHolder(s, id);
    count[root] = (count[root] ?? 0) + 1;
  }
  for (const [actor, targets] of actors) {
    const a = s.actors[actor];
    if (s.sharedMigration?.inventoryAllowances?.[actor]) continue;
    for (const id of [...targets].reverse()) {
      if ((count[actor] ?? 0) <= HANDS || s.items[id].holder !== actor) continue;
      s.items[id].holder = a.place;
      if (a.heldItem === id) delete a.heldItem;
      count[actor] -= 1;
    }
  }
}

// A thing folded into another keeps its custody: the one that survives takes
// its holder and history when it is itself untouched, a human's copy first.
export function mergeItems(s, merges = merged) {
  const pairs = mergedItems(merges).filter(
    ([old, to]) => old !== to && s.items?.[old] && s.items[to],
  );
  if (!pairs.length) return [];
  const map = new Map(pairs);
  const human = (id) => humanAvatarIds.includes(rootHolder(s, id)) ? 0 : 1;
  const taken = new Set(), placed = new Map();
  for (const [old, to] of [...pairs].sort((a, b) => human(a[0]) - human(b[0]))) {
    const item = s.items[old];
    if (!taken.has(to) && transferCustody(s, old, to) && enabledWhenMade(s, to)) {
      if (usedUp(s, to)) s.usedUp = s.usedUp.filter((id) => id !== to);
      Object.assign(s.items[to], { holder: item.holder, history: item.history });
      taken.add(to);
      for (const other of Object.values(s.items))
        if (other?.holder === old) other.holder = to;
      const root = rootHolder(s, to);
      if (s.actors?.[root]) placed.set(root, [...(placed.get(root) || []), to]);
    }
    for (const [id, a] of Object.entries(s.actors || {})) {
      if (a.heldItem !== old) continue;
      if (s.items[to].holder === id) a.heldItem = to;
      else delete a.heldItem;
    }
    for (const life of Object.values(s.life?.actors || {})) {
      const kept = life?.attachments?.[old];
      if (kept === undefined) continue;
      life.attachments[to] ??= kept;
      delete life.attachments[old];
    }
    for (const fact of Object.values(s.knowledge?.facts || {}))
      if (fact?.source?.about === old) fact.source.about = to;
  }
  for (const a of Object.values(s.actors || {})) rewriteWants(a, map);
  keepHands(s, placed, new Set(map.keys()));
  return [...taken].sort();
}
