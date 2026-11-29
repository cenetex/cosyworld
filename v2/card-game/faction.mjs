import {
  entityActive,
  packDefinitions,
  packPeople,
  packPlaces,
  packThings,
} from "./pack-registry.mjs";
import { DAYLIGHT_TURNS, runHash } from "./pack-rules.mjs";
import { controlledByHuman } from "./human-cast.mjs";
import { grievanceActive } from "./knowledge.mjs";
import { usedUp } from "./item-use.mjs";
import { hasSpace, rootHolder } from "./world/items.mjs";

export const SERVE_STANDING = 1;

let table = null;
function load() {
  if (table) return table;
  const list = packDefinitions.flatMap((pack) =>
    Object.entries(pack.factions || {}).map(([id, f]) => ({
      id,
      packId: pack.id,
      name: f.name,
      members: [...f.members],
      holds: [...f.holds],
      claims: [...(f.claims || [])],
      want: f.want,
      forbids: f.forbids,
    })),
  );
  const roads = new Set();
  for (const [from, place] of Object.entries(packPlaces))
    for (const to of place.exits || []) roads.add(`${from}>${to}`);
  for (const pack of packDefinitions)
    for (const r of pack.routes || []) roads.add(`${r.from}>${r.to}`);
  table = {
    list,
    byId: new Map(list.map((f) => [f.id, f])),
    roads,
    nodes: new Set(list.flatMap((f) => [...f.holds, ...f.claims])),
  };
  return table;
}
export const factionIds = () => load().list.map((f) => f.id);
export const factionOf = (id) => load().byId.get(id) ?? null;
export const memberOf = (actor) =>
  load().list.find((f) => f.members.includes(actor))?.id ?? null;


const start = (f) => ({ holds: [...f.holds].sort(), bar: null, hoard: null });
export const factionState = (s, id) =>
  s.factions?.[id] ?? start(load().byId.get(id));
function own(s, id) {
  s.factions ??= {};
  return (s.factions[id] ??= start(load().byId.get(id)));
}
const mounted = (s, f) => Boolean(s.packs?.[f.packId]);
export const holderOf = (s, node) =>
  load().nodes.has(node)
    ? (load().list.find(
        (f) => mounted(s, f) && factionState(s, f.id).holds.includes(node),
      )?.id ?? null)
    : null;


const carries = (s, actor, item) =>
  Boolean(s.items[item]) && !usedUp(s, item) && rootHolder(s, item) === actor;
export function standing(s, id, actor) {
  const f = load().byId.get(id);
  if (!f || !s.actors[actor]) return 0;
  if (f.members.includes(actor)) return 3;
  let best = 0;
  for (const member of f.members) {
    if (!s.actors[member]) continue;
    if (
      (s.motives?.grievances?.[member] || []).some(
        (g) => g.other === actor && grievanceActive(s, g),
      )
    )
      return 0;
    best = Math.max(best, s.actors[member].trust?.[actor] || 0);
  }
  return best;
}
export const breaches = (s, id, actor) =>
  !load().byId.get(id).members.includes(actor) &&
  carries(s, actor, load().byId.get(id).forbids);
export const serves = (s, id, actor) =>
  Boolean(s.actors[actor]) &&
  (load().byId.get(id).members.includes(actor) ||
    (!breaches(s, id, actor) && standing(s, id, actor) >= SERVE_STANDING));
const nodePlace = (s, node) =>
  packPlaces[node]
    ? node
    : s.items[node]
      ? packPlaces[s.items[node].holder]
        ? s.items[node].holder
        : null
      : (s.actors[node]?.place ?? null);
export function wantMet(s, id) {
  const f = load().byId.get(id);
  if (!s.items[f.want] || usedUp(s, f.want)) return false;
  const root = rootHolder(s, f.want),
    holds = factionState(s, id).holds;
  return (
    f.members.includes(root) ||
    holds.includes(root) ||
    holds.some((node) => !s.items[node] && nodePlace(s, node) === root)
  );
}


export function barredWay(s, from, to, actor = null) {
  if (!s.factions || from === to || !load().roads.has(`${from}>${to}`))
    return null;
  const f = load().list.find(
    (f) => mounted(s, f) && s.factions[f.id]?.bar === to,
  );
  if (!f) return null;
  if (
    actor &&
    s.actors[actor] &&
    (serves(s, f.id, actor) ||
      packPeople[actor]?.home === to ||
      (!breaches(s, f.id, actor) && carries(s, actor, f.want)))
  )
    return null;
  return f.id;
}
export const barredFrom = (s, here) =>
  s.factions
    ? load()
        .list.map((f) => mounted(s, f) && s.factions[f.id]?.bar)
        .filter((to) => to && to !== here && load().roads.has(`${here}>${to}`))
    : [];
export const barrableWays = () =>
  [...load().roads]
    .map((road) => road.split(">"))
    .filter(([, to]) => load().nodes.has(to))
    .map(([from, to]) => ({ from, to }));
export function barGoal(s, from, to, actor) {
  const id = barredWay(s, from, to, actor) ?? holderOf(s, to);
  if (!id) return null;
  const f = load().byId.get(id);
  if (actor && s.actors[actor] && breaches(s, id, actor))
    return { kind: "place", target: from, step: { verb: "lay", items: [f.forbids] } };
  if (s.items[f.want] && entityActive(s, f.want))
    return { kind: "item", target: f.want };
  const member = f.members.find((m) => s.actors[m] && entityActive(s, m));
  return member ? { kind: "person", target: member } : null;
}


export function hoardOf(s, item) {
  if (!s.factions || usedUp(s, item)) return null;
  const holder = s.items[item]?.holder;
  return (
    load().list.find(
      (f) => s.factions[f.id]?.hoard === item && f.members.includes(holder),
    )?.id ?? null
  );
}
export const hoardGift = (s, item, recipient) => {
  const id = hoardOf(s, item);
  return id ? serves(s, id, recipient) : null;
};
export function hoardTrade(s, requester, give, receive) {
  const id = hoardOf(s, receive);
  if (!id) return null;
  if (breaches(s, id, requester)) return false;
  return give === load().byId.get(id).want ? true : null;
}


const inPlay = (s, id) => Boolean(s.actors[id]) && entityActive(s, id);
const standsAt = (s, f, place) =>
  f.members.filter(
    (m) =>
      inPlay(s, m) &&
      s.actors[m].place === place &&
      !s.actors[m].sleeping &&
      !controlledByHuman(s, m),
  );
function goods(s, f, state) {
  const yields = (id) => {
    const thing = packThings[id],
      at = s.items[id].holder;
    if (state.holds.includes(id)) return Boolean(packPlaces[at]);
    return Boolean(
      thing &&
        ((thing.home === at && state.holds.includes(at)) ||
          (state.holds.includes(thing.locked?.by) &&
            s.actors[thing.locked.by]?.place === at)),
    );
  };
  return [...new Set([...Object.keys(packThings), ...state.holds])]
    .filter(
      (id) =>
        s.items[id] &&
        id !== f.want &&
        !usedUp(s, id) &&
        entityActive(s, id) &&
        yields(id),
    )
    .sort();
}
export function factionMoves(s, id) {
  const f = load().byId.get(id),
    state = factionState(s, id);
  if (!f || !mounted(s, f) || !f.members.some((m) => inPlay(s, m))) return [];
  if (wantMet(s, id)) {
    const keeper = hoardOf(s, state.hoard) && s.items[state.hoard].holder;
    return keeper ? [{ kind: "release", item: state.hoard, keeper }] : [];
  }
  const moves = [];
  for (const node of [...new Set([...f.holds, ...f.claims])].sort()) {
    const place = nodePlace(s, node),
      from = holderOf(s, node);
    if (
      from !== id &&
      place &&
      entityActive(s, node) &&
      standsAt(s, f, place).length &&
      !(from && standsAt(s, load().byId.get(from), place).length)
    )
      moves.push({ kind: "claim", node, from });
  }
  for (const node of state.holds)
    if (
      packPlaces[node] &&
      node !== state.bar &&
      entityActive(s, node) &&
      standsAt(s, f, node).length
    )
      moves.push({ kind: "bar", node });
  if (!hoardOf(s, state.hoard))
    for (const item of goods(s, f, state)) {
      const keeper = standsAt(s, f, s.items[item].holder).find((m) =>
        hasSpace(s, m, item),
      );
      if (keeper) moves.push({ kind: "hoard", item, keeper });
    }
  return moves;
}

const the = (name) => (/^(the|a|an) /iu.test(name) ? name : `the ${name}`);
const within = (name) => name.replace(/^The /u, "the ");
const dawn = (s) => s.turn > 0 && s.turn % (2 * DAYLIGHT_TURNS) === 0;

export function settleFactions(s, nameOf, log) {
  if (!dawn(s) || !load().list.length) return [];
  const made = [];
  const day = s.turn / (2 * DAYLIGHT_TURNS);
  for (const f of [...load().list].sort((a, b) => (a.id < b.id ? -1 : 1))) {
    if (!mounted(s, f)) continue;
    const state = factionState(s, f.id);
    if (state.hoard && !hoardOf(s, state.hoard)) own(s, f.id).hoard = null;
    const moves = factionMoves(s, f.id);
    const move = moves.length
      ? moves[runHash(s, `faction:${f.id}:${day}`) % moves.length]
      : null;
    if (state.bar) {
      log(`${f.name} opens ${the(nameOf(state.bar))}.`, state.bar);
      own(s, f.id).bar = null;
    }
    if (!move) continue;
    const mine = own(s, f.id);
    if (move.kind === "claim") {
      const place = nodePlace(s, move.node);
      if (move.from) {
        const theirs = own(s, move.from);
        theirs.holds = theirs.holds.filter((node) => node !== move.node);
        if (theirs.bar === move.node) theirs.bar = null;
      }
      mine.holds = [...mine.holds, move.node].sort();
      log(
        `${f.name} claims ${the(nameOf(move.node))}${
          move.from ? ` from ${within(load().byId.get(move.from).name)}` : ""
        }.`,
        place,
      );
    } else if (move.kind === "bar") {
      mine.bar = move.node;
      log(`${f.name} bars ${the(nameOf(move.node))}.`, move.node);
    } else {
      const place = s.actors[move.keeper].place;
      const text =
        move.kind === "hoard"
          ? `${nameOf(move.keeper)} keeps ${the(nameOf(move.item))} for ${within(f.name)}.`
          : `${nameOf(move.keeper)} sets out ${the(nameOf(move.item))} for ${within(f.name)}.`;
      s.items[move.item].holder = move.kind === "hoard" ? move.keeper : place;
      mine.hoard = move.kind === "hoard" ? move.item : null;
      s.items[move.item].history = [
        ...(s.items[move.item].history || []),
        `Turn ${s.turn}: ${text}`,
      ].slice(-12);
      log(text, place);
    }
    made.push({ faction: f.id, ...move });
  }
  return made;
}


export const factionTable = (s) =>
  load()
    .list.filter((f) => mounted(s, f))
    .map((f) => {
      const state = factionState(s, f.id);
      return {
        id: f.id,
        name: f.name,
        members: [...f.members],
        holds: [...state.holds],
        bars: state.bar,
        keeps: hoardOf(s, state.hoard) ? state.hoard : null,
        want: f.want,
        forbids: f.forbids,
        atEase: wantMet(s, f.id),
      };
    });
export function factionLines(s, place, nameOf) {
  const lines = [];
  for (const f of load().list) {
    if (!mounted(s, f)) continue;
    const state = factionState(s, f.id);
    for (const node of state.holds) {
      if (node === place)
        lines.push(
          `${f.name} ${state.bar === place ? "bars" : "holds"} ${the(nameOf(place))}.`,
        );
      else if (
        s.actors[node]?.place === place &&
        !state.holds.includes(place) &&
        entityActive(s, node)
      )
        lines.push(`${f.name} holds ${within(nameOf(node))}.`);
    }
    if (
      hoardOf(s, state.hoard) &&
      s.actors[s.items[state.hoard].holder]?.place === place
    )
      lines.push(`${f.name} keeps ${the(nameOf(state.hoard))}.`);
  }
  return lines;
}


export function validFactions(s) {
  if (s.factions === undefined) return true;
  if (!s.factions || typeof s.factions !== "object" || Array.isArray(s.factions))
    return false;
  const held = new Set();
  for (const [id, state] of Object.entries(s.factions)) {
    const f = load().byId.get(id);
    if (
      !f ||
      !state ||
      Object.keys(state).sort().join() !== "bar,hoard,holds" ||
      !Array.isArray(state.holds) ||
      state.holds.some(
        (node, i, all) =>
          ![...f.holds, ...f.claims].includes(node) ||
          (i && all[i - 1] >= node) ||
          held.has(node),
      ) ||
      (state.bar !== null &&
        !(state.holds.includes(state.bar) && packPlaces[state.bar])) ||
      (state.hoard !== null && !Object.hasOwn(s.items, state.hoard))
    )
      return false;
    for (const node of state.holds) held.add(node);
  }
  return load().list.every(
    (f) => s.factions[f.id] || !f.holds.some((node) => held.has(node)),
  );
}
