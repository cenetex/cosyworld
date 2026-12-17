import ritualContent from "../polynices.json" with { type: "json" };
import { conditionsMet, dormant, packPeople } from "../pack-registry.mjs";
import { actorLevel } from "../pack-rules.mjs";
import { levelTier } from "../level-tiers.mjs";
import { isForm } from "../pack-schema-forms.mjs";
import { bindSoul } from "./astrology.mjs";
import { curseForm, turnForm } from "./fates.mjs";
import { handOver, heldFate, layFate } from "./fate-cards.mjs";
import { crownFor, rivalries } from "./office.mjs";

const tierOf = (world, id) => levelTier(actorLevel(world.actors[id])).rank;
const holds = (world, id, person, pose, index) =>
  world.actors?.[id]?.primed?.[index] === -1 ||
  (pose.next
    ? world.actors?.[id]?.primed?.[index] < tierOf(world, id)
    : conditionsMet(world, person.packId, pose.requires, id));

export function residentForm(world, id) {
  const person = packPeople[id];
  if (!world?.packs?.[person?.packId] || !person.poses) return null;
  return person.poses.find((pose, index) => isForm(pose) && holds(world, id, person, pose, index)) || null;
}

function prime(s, id, a) {
  packPeople[id].poses.forEach((pose, index) => {
    if (pose.next && a.primed?.[index] === undefined && conditionsMet(s, packPeople[id].packId, pose.requires, id))
      (a.primed ??= {})[index] = tierOf(s, id);
  });
}

const swapped = (x, from, to) => (x === from ? to : x === to ? from : x);
function swapIds(v, from, to, seen = new WeakSet()) {
  if (!v || typeof v !== "object" || seen.has(v)) return;
  seen.add(v);
  for (const key of Object.keys(v)) {
    swapIds(v[key], from, to, seen);
    v[key] = swapped(v[key], from, to);
  }
  if (Array.isArray(v)) return;
  const [x, y] = [from, to].map((key) => Object.hasOwn(v, key) && [v[key]]);
  delete v[from];
  delete v[to];
  if (x) v[to] = x[0];
  if (y) v[from] = y[0];
}

const swapJson = (text, from, to) => {
  const value = JSON.parse(text);
  swapIds(value, from, to);
  return JSON.stringify(value);
};

const swapTerms = (text, from, to) =>
  text.replace(/"([\w-]+)"/gu, (_, id) => JSON.stringify(swapped(id, from, to)));

const swapQuestId = (id, from, to) =>
  typeof id === "string" && id.startsWith("quest:")
    ? id.split(":").map((part) => swapped(part, from, to)).join(":")
    : id;

const renameKeys = (obj, fn) => {
  if (!obj || typeof obj !== "object") return;
  const entries = Object.entries(obj);
  for (const [k] of entries) delete obj[k];
  for (const [k, v] of entries) obj[fn(k)] = v;
};

function swapActors(s, from, to) {
  swapIds(s, from, to);
  for (const row of s.conversations || []) row.actors.sort();
  if (s.knowledge) {
    renameKeys(s.knowledge.facts, (id) => swapQuestId(id, from, to));
    for (const fact of Object.values(s.knowledge.facts || {})) {
      fact.id = swapQuestId(fact.id, from, to);
      fact.source?.witnesses?.sort();
    }
    for (const known of Object.values(s.knowledge.known || {}))
      renameKeys(known, (id) => swapQuestId(id, from, to));
    for (const p of s.knowledge.pending || [])
      p.factId = swapQuestId(p.factId, from, to);
  }
  for (const a of Object.values(s.actors || {})) {
    if (a.recall) a.recall = a.recall.map((id) => swapQuestId(id, from, to));
    for (const arc of [a.levelQuest, a.lastArc, ...(a.pastArcs ?? [])]) {
      if (!arc) continue;
      for (const receipt of arc.receipts ?? []) {
        receipt.want.from = swapQuestId(receipt.want.from, from, to);
        receipt.terms = swapTerms(receipt.terms, from, to);
      }
      if (arc.assist) arc.assist.want.from = swapQuestId(arc.assist.want.from, from, to);
      if (arc.earned) arc.earned = arc.earned.map(terms => swapTerms(terms, from, to));
    }
    a.told?.sort();
    a.foreseen?.sort();
    a.sleeping?.present?.sort();
    for (const w of [a.want, ...(a.under || [])])
      if (w?.from) w.from = swapQuestId(w.from, from, to);
    renameKeys(a.closed, (k) => swapQuestId(k, from, to));
    for (const entry of Object.values(a.closed || {}))
      if (Array.isArray(entry) && typeof entry[1] === "string")
        entry[1] = entry[1].startsWith("[")
          ? swapJson(entry[1], from, to)
          : entry[1].split(":").map((part) => swapped(part, from, to)).join(":");
  }
  for (const who of Object.values(s.opened || {}))
    if (Array.isArray(who)) who.sort();
  for (const openers of Object.values(s.gateOpen || {}))
    if (Array.isArray(openers)) openers.sort();
  s.absent?.sort();
  for (const e of s.log || []) {
    if (typeof e.wantKey !== "string") continue;
    const [actor, kind, target, ...rest] = swapTerms(e.wantKey, from, to).split(":");
    e.wantKey = [swapped(actor, from, to), kind, swapped(target, from, to), ...rest].join(":");
  }
  for (const m of Object.values(s.memories || {}))
    for (const l of m?.learning || []) {
      if (typeof l.key === "string")
        l.key = l.key.split(":").map((part) => swapped(part, from, to)).join(":");
      if (typeof l.intent === "string") l.intent = swapJson(l.intent, from, to);
      for (const field of ["conditions", "afterConditions"]) {
        if (typeof l[field] !== "string") continue;
        const parsed = JSON.parse(l[field]);
        swapIds(parsed, from, to);
        if (typeof parsed[7] === "string") parsed[7] = swapJson(parsed[7], from, to);
        l[field] = JSON.stringify(parsed);
      }
    }
}

function become(s, from, to) {
  swapActors(s, from, to);
  s.actors[from].place = packPeople[from].place;
  for (const item of Object.values(s.items)) if (item.holder === from) item.holder = to;
  if (s.actors[from].heldItem) s.actors[from].heldItem = null;
  delete s.actors[to].primed;
  delete s.actors[to].form;
  s.became = { ...s.became, [from]: to };
}

export function unbecome(world) {
  const s = structuredClone(world);
  for (const [from, to] of Object.entries(world.became ?? {})) {
    swapActors(s, from, to);
    const index = packPeople[from].poses.findIndex((pose) => pose.becomes === to);
    s.actors[from].primed = { ...s.actors[from].primed, [index]: -1 };
  }
  delete s.became;
  return s;
}
export const fateOf = (world, id) => world?.actors?.[id]?.fate?.state ?? "alive";
export const formHome = (world, id) => {
  const a = world?.actors?.[id];
  if (a?.fate?.place) return a.fate.place;
  return a && Object.hasOwn(a, "exile") ? a.exile : residentForm(world, id)?.home ?? null;
};
export const homeless = (world, id) => world?.actors?.[id]?.exile === null && !world.actors[id].fate;
export function fateTraits(world, id) {
  const traits = { ...curseForm(world, id), ...residentForm(world, id) };
  if (traits.unbelieved) traits.expression ??= "emoji";
  const grave = id === ritualContent?.ajax?.actor && world?.ajaxGrave;
  if (grave && !grave.waterBy) traits.expression = "movement";
  return traits;
}
export const voiced = (world, id, profile) => {
  const expression = fateTraits(world, id).expression;
  return expression && profile ? { ...profile, expression } : profile;
};
export const unbelieved = (world, id) => fateTraits(world, id).unbelieved === true;
export const formSenses = (world, id) => fateTraits(world, id).senses ?? [];

const laidOf = (form, gift) =>
  Array.isArray(form?.lays)
    ? form.lays.map(({ fate, on }) => [fate, on ?? gift]).filter(([, to]) => to)
    : form?.lays && (form.laysOn || gift) ? [[form.lays, form.laysOn ?? gift]] : [];

export function settleForms(s, nextWant) {
  const changes = [];
  for (const [id, a] of Object.entries(s.actors)) {
    if (!packPeople[id]?.poses || a.fate || dormant(s, id)) continue;
    prime(s, id, a);
    const form = residentForm(s, id);
    if (form?.becomes) {
      if (dormant(s, form.becomes)) changes.push([id, form.becomes, form.lays, form.laysOn]);
      continue;
    }
    const index = form ? packPeople[id].poses.indexOf(form) : -1;
    if ((a.form ?? -1) !== index) {
      if (index < 0) delete a.form;
      else a.form = index;
      if (form?.want) nextWant(a, id);
      if (form) turnForm(s, id, a, form);
      for (const [fate, to] of laidOf(form, a.gift)) layFate(s, to, id, fate);
      for (const fate of form?.curses ?? [])
        if (!heldFate(s, id, fate)) handOver(s, { fate, for: id, by: id }, (w, x) => actorLevel(w.actors[x]));
    }
    if (form?.fate === "shade" && a.place === form.home) {
      a.fate = { state: "shade", place: a.place, turn: s.turn };
      bindSoul(s, id);
      a.want = null;
      delete a.homeward;
    }
  }
  for (const [from, to, lays, laysOn] of changes) {
    become(s, from, to);
    const entries = Array.isArray(lays) ? lays : lays ? [{ fate: lays, on: laysOn }] : [];
    for (const { fate, on } of entries) {
      const house = !on && !s.actors[to].gift && rivalries().find((r) => r.members.some((m) => m === from || m === to));
      const target = on || s.actors[to].gift || (house && crownFor(s, to, house)?.to);
      if (target) layFate(s, target, to, fate);
    }
  }
}
