import { accountRevision } from "./account-revision.mjs";
import { createElysiumPortrait, UNNAMED_ELYSIUM_RESIDENT } from "./elysium-portrait.mjs";
import { levelTier, packDefinitions, packPeople, packThings, standoffFor } from "./rules.mjs";
import { portrait } from "./scene.mjs";
import { sleepingPortrait } from "./sleep-portraits.mjs";

const POSES = ["strike", "brace", "hit"];
const ROUTE = "/card-game/art";
const INDEX_EVERY_MS = 60_000;
const CLOSED = [
  "That card cannot be drawn here.",
  "Nothing is left to draw on this card.",
];

export const holdKey = (id, item) =>
  [
    `hold-${id}`,
    ...Object.entries(item)
      .filter(([, value]) => typeof value === "boolean")
      .map(([field, value]) => (value ? field : `not-${field}`))
      .sort(),
  ].join("-");

const withSleep = (world, id, sleeping) => ({
  ...world,
  actors: { ...world.actors, [id]: { ...world.actors[id], sleeping } },
});

const referencePacks = new Set(
  packDefinitions.filter((pack) => pack.art?.reference).map((pack) => pack.id),
);

export const liveArt = {
  people: packPeople,
  items: packThings,
  reference: (id) => referencePacks.has(packPeople[id]?.packId),
  plain: (world, id) =>
    !standoffFor(world, id) &&
    portrait(id, null, withSleep(world, id, false)) ===
    `./${packPeople[id].portrait}`,
  sleepArt: (world, id) =>
    Boolean(sleepingPortrait(world, id, true)) ||
    portrait(id, null, withSleep(world, id, true)) !==
      portrait(id, null, withSleep(world, id, false)),
};

function slotsOf(world, id, art) {
  const person = art.people[id];
  if (!person || !world?.actors?.[id]) return null;
  const tier = levelTier(world.actors[id].level ?? 0);
  const posed = (item) =>
    person.poses?.some((pose) =>
      pose.requires?.some((c) => c.kind === "holding" && c.item === item),
    );
  const holds = Object.keys(world.items ?? {})
    .filter(
      (item) =>
        world.items[item].holder === id && art.items[item] && !posed(item),
    )
    .sort()
    .map((item) => holdKey(item, world.items[item]));
  const base = art.reference?.(id) ? ["portrait"] : [];
  return { base, form: tier.rank ? [`form-${tier.id}`] : [], holds };
}

export function shownSlots(world, id, sleeping, art = liveArt) {
  const slots = slotsOf(world, id, art);
  if (!slots) return [];
  if (sleeping) return art.sleepArt(world, id) ? [] : ["sleep"];
  return art.plain(world, id) ? [...slots.holds, ...slots.form, ...slots.base] : [];
}

export function drawPlan(world, id, drawn, art = liveArt) {
  const slots = slotsOf(world, id, art);
  if (!slots) return null;
  const awake = art.plain(world, id) ? [...slots.base, ...slots.form, ...slots.holds] : [];
  const open = [
    ...[...slots.base, ...slots.form].filter((slot) => awake.includes(slot)),
    ...(art.sleepArt(world, id) ? [] : ["sleep"]),
    ...slots.holds.filter((slot) => awake.includes(slot)),
  ];
  const all = [...slots.base, ...slots.form, "sleep", ...slots.holds, ...POSES];
  return {
    missing: open.filter((slot) => !drawn.has(slot)),
    skip: all.filter((slot) => !open.includes(slot)),
  };
}

export function drawButton({ on, price, points, busy, refused }, plan) {
  if (!on || !points || refused || !plan?.missing.length) return null;
  if (busy) return { label: "Drawing…", blocked: true };
  if (!points.claimed)
    return points.share > 0
      ? { label: `Claim ${points.share} points`, press: "claim" }
      : { label: "No points left today", blocked: true };
  return points.balance >= price
    ? { label: `Draw portrait (${price})`, press: "draw" }
    : { label: "No points left today", blocked: true };
}

export function createCardArt(worldId, redraw, send = (...a) => fetch(...a)) {
  const drawings = new Map();
  const refused = new Set();
  let key = 0,
    on = false,
    price = 0,
    points = null,
    busy = false,
    loadedAt = -Infinity,
    seenRevision;

  const drawn = (id) => drawings.get(id) ?? new Map();
  async function ask(path, body) {
    try {
      const response = await send(`${ROUTE}${path}`, {
        credentials: "same-origin",
        cache: "no-store",
        method: body === undefined ? "GET" : "POST",
        headers: { ...accountRevision.headers(), "Content-Type": "application/json" },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
      const reply = await response.json().catch(() => ({}));
      return response.ok ? reply : { failed: response.status, error: reply.error };
    } catch {
      return { failed: 0 };
    }
  }
  function changed() {
    key++;
    redraw();
  }
  async function loadIndex() {
    loadedAt = Date.now();
    const index = await ask("");
    if (index.failed !== undefined) return;
    ({ on, price } = index);
    drawings.clear();
    for (const { card, slot, sha } of index.drawings ?? [])
      drawings.set(card, drawn(card).set(slot, sha));
    changed();
  }
  async function loadPoints(claim) {
    const next = await ask("/points", claim ? {} : undefined);
    if (next.failed !== undefined && claim) return;
    points = next.failed === undefined ? next : null;
    changed();
  }
  async function run(work) {
    busy = true;
    changed();
    try {
      await work();
    } finally {
      busy = false;
      changed();
    }
  }
  const state = (id) => ({ on, price, points, busy, refused: refused.has(id) });

  return {
    get key() {
      return key;
    },
    observe(world) {
      if (!worldId || world.revision === seenRevision) return;
      seenRevision = world.revision;
      if (Date.now() - loadedAt < INDEX_EVERY_MS) return;
      const first = loadedAt === -Infinity;
      void loadIndex().then(() => first && on && loadPoints(false));
    },
    source(world, id, sleeping, art = liveArt) {
      if (!drawings.has(id)) return null;
      const sha = shownSlots(world, id, sleeping, art)
        .map((slot) => drawn(id).get(slot))
        .find(Boolean);
      return sha ? `${ROUTE}/${sha}` : null;
    },
    button(world, id, art = liveArt) {
      if (!worldId) return null;
      const plan = drawPlan(world, id, drawn(id), art);
      const shown = drawButton(state(id), plan);
      if (!shown?.press) return shown;
      const press =
        shown.press === "claim"
          ? () => run(() => loadPoints(true))
          : () =>
              run(async () => {
                const made = await ask("", { world: worldId, card: id, skip: plan.skip });
                if (CLOSED.includes(made.error)) refused.add(id);
                await loadIndex();
                await loadPoints(false);
              });
      return { ...shown, press };
    },
  };
}

export { UNNAMED_ELYSIUM_RESIDENT };
export function createDrawnPortraits(worldId, redraw, saveKey) {
  const portraits = createElysiumPortrait(worldId, redraw, saveKey);
  const drawings = createCardArt(worldId, redraw);
  return Object.create(portraits, {
    drawings: { value: drawings },
    key: { get: () => `${portraits.key}.${drawings.key}` },
    sync: {
      value(world) {
        drawings.observe(world);
        portraits.sync(world);
      },
    },
  });
}
