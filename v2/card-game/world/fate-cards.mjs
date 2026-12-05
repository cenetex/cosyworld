import { dormant, entityActive, packPeople, packPlaces, wasOf } from "../pack-registry.mjs";
import { fateAvatars, humanAvatars } from "../human-cast.mjs";
import { levelTier } from "../level-tiers.mjs";
import { canonicalFate, CURSE_FORMS, CURSES, seeded, turnForm } from "./fates.mjs";
import { residentForm } from "./forms.mjs";
import forest from "../forest.json" with { type: "json" };
import { DAYLIGHT_TURNS } from "../pack-rules.mjs";

const DRAWERS = humanAvatars.filter((a) => a.carriesFates).map((a) => a.id);
const FATE_AVATAR = Object.fromEntries(fateAvatars.map((a) => [a.fate, a.id]));
const SCATTERED = [...humanAvatars, ...fateAvatars].filter((a) => a.scatters).map((a) => a.id);
const dayOf = (s) => Math.floor(s.turn / (2 * DAYLIGHT_TURNS));

export const scatterPlaces = (s) =>
  [...Object.keys(forest.places), ...Object.keys(packPlaces)].filter((place) => entityActive(s, place)).sort();

const carried = (s, b) => b.fateStack?.find((card) => {
  const a = s.actors[card.for];
  return a && !a.fate && !heldFate(s, card.for, card.fate) && !dormant(s, card.for) && entityActive(s, card.for);
});

export function scatterFates(s) {
  const day = dayOf(s);
  let spots;
  for (const id of SCATTERED) {
    const a = s.actors[id];
    if (!a || a.fate || a.sleeping || dormant(s, id) || !entityActive(s, id) ||
      s.standoffs?.some((c) => c.challenger === id || c.defender === id))
      continue;
    const out = Boolean(carried(s, a)) && a.delivered !== day, home = packPeople[id]?.home;
    if (out && a.scattered === day) continue;
    if (out) a.scattered = day;
    const place = out ? seeded(s, `scatter:${id}:${day}`, (spots ??= scatterPlaces(s))) : entityActive(s, home) && home;
    if (!place || place === a.place) continue;
    a.place = place;
    if (!a.visited.includes(place)) a.visited.push(place);
    delete a.homeward;
  }
}
const FATE_NAMES = { blind: "Blind", death: "Death", mute: "Mute", exile: "Exile", raving: "Raving", mad: "Mad" };

function formFates(form) {
  if (!form) return [];
  const fates = [];
  if (form.senses?.includes("blind")) fates.push("blind");
  if (form.fate === "shade" || form.lastWalk) fates.push("death");
  if (form.expression === "movement") fates.push("mute");
  if (form.exile) fates.push("exile");
  if (form.expression === "emoji" || form.unbelieved) fates.push("raving");
  if (form.mad) fates.push("mad");
  return fates;
}

export const walked = (actor) => Boolean(actor?.lastWalk) && Object.hasOwn(actor, "exile");

function activeFates(world, id) {
  const actor = world.actors[id];
  const fates = formFates(residentForm(world, id)).filter((fate) => fate !== "death" || !walked(actor));
  fates.push(...Object.keys(actor.curses ?? {}));
  if (actor.doom || actor.fate) fates.push("death");
  return fates;
}

export const bearers = (s) => Object.keys(s.actors).filter((id) => Array.isArray(s.actors[id].fateStack)).sort();
const heldFate = (s, id, fate) =>
  activeFates(s, id).includes(fate) || Object.hasOwn(s.actors[id].fateCards ?? {}, fate);
export const fateComing = (s, id, fate) =>
  bearers(s).some((bearer) => s.actors[bearer].fateStack.some((card) => card.for === id && card.fate === fate));
export const holdsFate = (s, id, fate) => heldFate(s, id, fate) || fateComing(s, id, fate);

export const fateAvatarOf = (s, fate) =>
  Array.isArray(s.actors[FATE_AVATAR[fate]]?.fateStack) ? FATE_AVATAR[fate] : null;

export const fateFits = (s, id, by, fate) => {
  const a = s.actors[id], bearer = fateAvatarOf(s, fate);
  return Boolean(a && bearer) && id !== by && id !== bearer && !a.fate && !dormant(s, id) && !holdsFate(s, id, fate);
};

export function layFate(s, id, by, fate) {
  if (!fateFits(s, id, by, fate)) return false;
  s.actors[fateAvatarOf(s, fate)].fateStack.push({ fate, for: id, by, turn: s.turn });
  return true;
}

export function layCurse(s, id, by) {
  const a = s.actors[id];
  if (!a || a.fate) return false;
  const fate = seeded(s, `curse:${by}:${id}`, CURSES.filter((one) => !holdsFate(s, id, one)));
  return Boolean(fate) && layFate(s, id, by, fate);
}

function bereave(s, dead) {
  const mourners = Object.keys(s.actors).filter(
    (id) =>
      id !== dead && !s.actors[id].fate && CURSES.some((fate) => !holdsFate(s, id, fate)) &&
      (s.actors[id].trust?.[dead] ?? 0) > 0 && entityActive(s, id),
  );
  const most = Math.max(0, ...mourners.map((id) => s.actors[id].trust[dead]));
  const id = seeded(s, `bereaved:${dead}`, mourners.filter((other) => s.actors[other].trust[dead] === most));
  return id && layCurse(s, id, dead) ? id : null;
}

export function handOver(s, card, level) {
  const id = card.for, a = s.actors[id];
  (a.curses ??= {})[card.fate] = { by: card.by, turn: s.turn };
  (a.fateCards ??= {})[card.fate] = s.turn;
  if (card.fate === "death")
    a.doom ??= { by: card.by, turn: s.turn, tier: levelTier(level(s, id)).rank, want: true };
  else turnForm(s, id, a, CURSE_FORMS[card.fate]);
}

function drawFate(s, bearer) {
  const open = Object.keys(s.actors)
    .filter((id) => id !== bearer && !s.actors[id].fate && !dormant(s, id))
    .flatMap((id) => CURSES.filter((fate) => id !== FATE_AVATAR[fate] && !holdsFate(s, id, fate)).map((fate) => `${fate}:${id}`));
  const drawn = seeded(s, `fated:${bearer}:${s.turn}:${s.actors[bearer].fateStack.length}`, open);
  if (!drawn) return;
  const [fate, id] = drawn.split(":");
  s.actors[bearer].fateStack.push({ fate, for: id, by: bearer, turn: s.turn });
}

export function passFateCards(s, level) {
  for (const bearer of bearers(s)) {
    const b = s.actors[bearer];
    if (!dormant(s, bearer) && entityActive(s, bearer)) {
      const one = SCATTERED.includes(bearer), day = dayOf(s), carry = one && b.delivered !== day && carried(s, b);
      let passed = 0;
      b.fateStack = b.fateStack.filter((card) => {
        const a = s.actors[card.for];
        if (!a || a.fate || heldFate(s, card.for, card.fate)) return false;
        if (one && card !== carry) return true;
        if (a.place !== b.place || dormant(s, card.for) || !entityActive(s, card.for)) return true;
        handOver(s, card, level);
        passed++;
        if (one) b.delivered = day;
        return false;
      });
      if (DRAWERS.includes(bearer)) for (let i = 0; i < passed; i++) drawFate(s, bearer);
    }
    if (DRAWERS.includes(bearer) && !b.fateStack.length) drawFate(s, bearer);
  }
}

export function settleCurses(s, level) {
  for (const [id, a] of Object.entries(s.actors))
    if (a.fate?.turn === s.turn && !Object.hasOwn(a.fate, "mourner")) a.fate.mourner = bereave(s, id);
  scatterFates(s);
  passFateCards(s, level);
}

export function installFates(s) {
  for (const id of [...DRAWERS, ...Object.values(FATE_AVATAR)]) if (s.actors?.[id]) s.actors[id].fateStack ??= [];
  for (const [id, a] of Object.entries(s.actors ?? {})) {
    const curse = a.curse;
    if (!curse) continue;
    delete a.curse;
    const fate = canonicalFate(curse.fate);
    if (Object.hasOwn(curse, "landed")) (a.curses ??= {})[fate] ??= { by: curse.by, turn: curse.landed };
    else if (!a.fate && !heldFate(s, id, fate) && !fateComing(s, id, fate) && fateAvatarOf(s, fate) && id !== fateAvatarOf(s, fate))
      s.actors[fateAvatarOf(s, fate)].fateStack.push({ fate, for: id, by: curse.by, turn: Math.min(curse.turn, s.turn) });
  }
  for (const id of DRAWERS) if (s.actors?.[id]?.fateStack?.length === 0) drawFate(s, id);
}

export function settleFateCards(world, before) {
  for (const [id, actor] of Object.entries(world.actors)) {
    if (dormant(world, id) || (!packPeople[id]?.poses && !actor.curses && !actor.doom && !actor.fate)) continue;
    const priorId = wasOf(world, id).find((from) => from !== id && !before?.became?.[from]) ?? id;
    const prior = before?.actors[priorId];
    if (prior && actor.place !== prior.place) continue;
    const missing = activeFates(world, id).filter((fate) => !Object.hasOwn(actor.fateCards ?? {}, fate));
    if (!missing.length) continue;
    const previous = prior && (actor.metTurn ?? -1) <= (prior.metTurn ?? -1) ? activeFates(before, priorId) : [];
    for (const fate of missing) {
      if (!previous.includes(fate)) (actor.fateCards ??= {})[fate] = world.turn;
    }
  }
}

const turnOk = (world, turn) => Number.isSafeInteger(turn) && turn >= 0 && turn <= world.turn;
const plain = (v) => Boolean(v) && typeof v === "object" && !Array.isArray(v);

export function validFateCards(world, id) {
  const actor = world.actors[id];
  if (actor.curse !== undefined) return false;
  if (["scattered", "delivered"].some((key) => actor[key] !== undefined && !(Number.isSafeInteger(actor[key]) && actor[key] >= 0))) return false;
  if (actor.curses !== undefined && (!plain(actor.curses) || Object.entries(actor.curses).some(([fate, c]) =>
    !CURSES.includes(fate) || !plain(c) || typeof c.by !== "string" || !turnOk(world, c.turn))))
    return false;
  if (actor.fateStack !== undefined && (!Array.isArray(actor.fateStack) || actor.fateStack.some((card) =>
    !plain(card) || !CURSES.includes(card.fate) || !Object.hasOwn(world.actors, card.for) ||
    typeof card.by !== "string" || !turnOk(world, card.turn))))
    return false;
  const cards = actor.fateCards;
  if (cards === undefined) return true;
  if (!plain(cards)) return false;
  const active = activeFates(world, id);
  return Object.entries(cards).every(([fate, turn]) =>
    CURSES.includes(fate) && turnOk(world, turn) &&
    (active.includes(fate) || wasOf(world, id).some((source) =>
      packPeople[source]?.poses?.some((pose) => formFates(pose).includes(fate)),
    )),
  );
}

export const fateName = (fate) => FATE_NAMES[fate] ?? null;

export function fateCardIds(world, holder) {
  const a = world.actors?.[holder];
  if (!a) return [];
  const kept = Object.entries(a.fateCards ?? {})
    .filter(([fate]) => FATE_NAMES[fate])
    .sort(([x, tx], [y, ty]) => tx - ty || x.localeCompare(y))
    .map(([fate]) => `fate:${holder}:${fate}`);
  const carried = (a.fateStack ?? []).map((card, i) => `fate:${holder}:${card.fate}:${i}`);
  return [...kept, ...carried];
}

export function fateCardOf(world, id) {
  if (typeof id !== "string" || !id.startsWith("fate:")) return null;
  const [, holder, fate, index] = id.split(":");
  const a = world?.actors?.[holder];
  if (!a || !FATE_NAMES[fate]) return null;
  if (index === undefined) return Object.hasOwn(a.fateCards ?? {}, fate) ? { holder, fate, carried: false } : null;
  return a.fateStack?.[Number(index)]?.fate === fate ? { holder, fate, carried: true } : null;
}
