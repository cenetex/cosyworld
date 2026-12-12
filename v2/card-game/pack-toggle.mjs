// A world's packs switch off and on mid-world by the hub's `switchable`
// groups; `disabledPacks` names the groups off, and one stays on. A pack
// off sleeps with its state kept (`entityEnabled`), and everyone and
// everything from elsewhere in it comes out at its declared entries.
import {
  crossings,
  entityActive,
  entityEnabled,
  GROUPS,
  groupAwake,
  hub,
  packDefinition,
  packGroup,
  packIdOf,
  packOn,
  transports,
} from "./pack-registry.mjs";
import { sendShipHome } from "./pack-transport.mjs";
import { restStep } from "./want.mjs";
import { relocateActor } from "./world/stops.mjs";
import { clearPackExpeditions, scatterWildernessLoot } from "./world/wilderness.mjs";

const ORDER = Object.keys(GROUPS);
const rank = (id) => (ORDER.indexOf(packGroup(id)) + 1 || 99) - 1;
// Each pack's entries, by the group order of the side they join; the hub's
// are its packs' hub entries seen from the other side.
const sides = Object.entries(hub.packEntries);
const mirror = sides.flatMap(([id, list]) =>
  list
    .filter((e) => e.joins === "hub")
    .map((e) => ({ joins: id, at: e.arrive })),
);
const ENTRIES = Object.fromEntries(
  [...sides, ["hub", mirror]].map(([id, list]) => [
    id,
    [...list].sort((a, b) => rank(a.joins) - rank(b.joins)),
  ]),
);
const startOf = (packId) =>
  packId === "hub" ? hub.start : packDefinition(packId).entry;

export const validDisabledPacks = (list) =>
  list === undefined ||
  (Array.isArray(list) &&
    list.length > 0 &&
    ORDER.some((g) => groupAwake(list, g)) &&
    list.every((g, i) => ORDER.includes(g) && (!i || list[i - 1] < g)));
export const groupOn = (s, g) => groupAwake(s.disabledPacks, g);

// Where arrivals land with nowhere declared: the start of the first pack on.
export function firstStart(s) {
  for (const g of ORDER)
    for (const p of GROUPS[g].packs)
      if (packOn(s, p) && entityActive(s, startOf(p))) return startOf(p);
  return null;
}

// Why `actor` may not switch the group `id` now (the button's reason).
export function packToggleBlock(s, id, actor) {
  if (s.sharedVersion) return "Shared worlds keep every pack for now";
  if (!GROUPS[id]) return "Only a world pack switches off";
  // Anyone in a fight's `resolve` is in it, joiners too (as standoffFor).
  if ((s.standoffs || []).some((c) => Object.hasOwn(c.resolve || {}, actor)))
    return "Not during a fight";
  const off = s.disabledPacks || [];
  const parents = [].concat(GROUPS[id].reachedBy ?? []);
  if (parents.length && !parents.some(parent => groupAwake(off, parent)))
    return `Reached by ${parents.map(parent => GROUPS[parent].name).join(" or ")}`;
  if (off.includes(id)) return null;
  if (!ORDER.some((g) => groupAwake([...off, id], g)))
    return "One world pack stays on";
  if (GROUPS[id].packs.includes("hub") && s.opening && !s.opening.crossed)
    return "Not before the first crossing";
  return null;
}

// The play: { kind: "pack", pack: group, enable }. `api` lends the world's
// rules: closeStandoff, want (the want rules' api) and hash.
export function togglePack(s, action, actor, api) {
  if (typeof action?.enable !== "boolean")
    return { error: "Say whether to switch it on or off." };
  const id = action?.pack,
    block = packToggleBlock(s, id, actor);
  if (block) return { error: `${block}.` };
  const off = s.disabledPacks || [],
    name = GROUPS[id].name;
  if (action.enable === !off.includes(id))
    return { error: `${name} is ${action.enable ? "on" : "off"} already.` };
  const next = action.enable
    ? off.filter((g) => g !== id)
    : [...off, id].sort();
  if (next.length) s.disabledPacks = next;
  else delete s.disabledPacks;
  if (action.enable) {
    scatterWildernessLoot(s);
    return { text: `${name} returns as it was.` };
  }
  // It, and any group reached only by it, goes quiet.
  for (const g of ORDER)
    if (groupAwake(off, g) && !groupAwake(next, g))
      for (const pack of GROUPS[g].packs) scatter(s, pack, api);
  setDownFromQuiet(s);
  scatterWildernessLoot(s);
  return {
    text: `${name} goes quiet. Everyone and everything from elsewhere there is scattered.`,
  };
}

// A thing still in play whose carrier went quiet with another group (a
// visitor standing in a place that group reaches) is set down where the
// carrier stood, or at the first start when that place is quiet too.
function setDownFromQuiet(s) {
  for (const [id, item] of byId(s.items)) {
    const carrier = s.actors[item.holder];
    if (!carrier || !entityActive(s, id) || entityActive(s, item.holder)) continue;
    item.holder = entityActive(s, carrier.place) ? carrier.place : firstStart(s);
  }
}

const byId = (o) => Object.entries(o).sort(([x], [y]) => (x < y ? -1 : 1));

function scatter(s, pack, api) {
  const mine = (x) => packIdOf(x) === pack;
  // Out at the entries joining packs still on, else the first pack's start.
  const at = ENTRIES[pack]
    .filter((e) => packOn(s, e.joins) && entityActive(s, e.at))
    .map((e) => e.at);
  const spots = at.length ? [...new Set(at)] : [firstStart(s)];
  let next = api.hash(`scatter:${pack}:${s.revision}`) % spots.length;
  const spot = () => spots[next++ % spots.length];
  const root = (id) => {
    let top = s.items[id].holder;
    for (let i = 0; i < 32 && s.items[top]; i++) top = s.items[top].holder;
    return top;
  };
  // Its things carried by people from elsewhere are set down where they
  // stand, to sleep there and take no carry slot (F6).
  for (const [id, item] of byId(s.items)) {
    const top = root(id);
    if (mine(id) && s.actors[top] && !mine(top))
      item.holder = s.actors[top].place;
  }
  const trailExits = new Map();
  const recordTrailExit = (id, room, origin) => {
    if (!room || s.actors[id]?.place !== room) return;
    let exit = null;
    if (mine(origin)) exit = spots[0];
    else if (mine(room) && spots.includes(origin)) exit = origin;
    trailExits.set(id, exit);
    if (exit) trailExits.set(room, exit);
  };
  for (const [id, trip] of Object.entries(s.wilderness?.active ?? {}))
    recordTrailExit(id, trip.stops[trip.depth - 1]?.room, trip.from);
  for (const [id, visit] of Object.entries(s.wilderness?.rescuing ?? {}))
    recordTrailExit(id, visit.room, visit.from);
  for (const [id, a] of byId(s.actors)) {
    const exit = trailExits.get(trailExits.has(id) ? id : a.place);
    if (mine(id) || !entityEnabled(s, id, true) || !(mine(a.place) || exit)) continue;
    if (!mine(a.place) && packIdOf(id) === packIdOf(a.place) && !s.invitedPlaces?.[id]?.includes(a.place)) continue;
    const withOffer = id === "listener" && Object.values(s.actors).some(
      (traveler) => traveler.arcana?.offer === a.place,
    );
    relocateActor(s, id, exit ?? (api.want.player(id) || withOffer ? spots[0] : spot()));
    delete a.sleeping;
  }
  // Things from elsewhere held in the pack: to whoever from elsewhere
  // carries the holder, or where its person stands outside it (F10), else
  // spread.
  for (const [id, item] of byId(s.items)) {
    if (mine(id) || !mine(item.holder)) continue;
    const top = root(id),
      place = s.actors[top]?.place;
    item.holder =
      s.actors[top] && !mine(top)
        ? top
        : place && !mine(place) && entityActive(s, place)
          ? place
          : spot();
  }
  // Fights there, or with its people, end; everyone keeps the peace a while.
  clearPackExpeditions(s, pack);
  for (const c of [...(s.standoffs || [])])
    if (mine(c.location) || mine(c.challenger) || mine(c.defender))
      api.closeStandoff(s, c);
  // Its own ships lie still, keeping their own crew (F9); another ship at
  // or bound for one of its docks puts in at home, everyone ashore (rules 95).
  for (const [ship, t] of Object.entries(transports)) {
    const state = s.transports[ship];
    if (t.packId === pack) {
      const crew = state.riders.filter(mine);
      Object.assign(state, {
        phase: crew.length ? "arrived" : "docked",
        ...{ destination: null, riders: crew, recall: null, since: s.turn },
      });
    } else if ((mine(state.dock) || mine(state.destination)) && !mine(t.at))
      sendShipHome(s, ship);
  }
  // A sanctuary in it is forgotten, and a rest step there turns to an awake
  // one (F5). A want naming it is kept as it is: it waits for the pack.
  for (const [id, a] of byId(s.actors)) {
    if (mine(id)) continue;
    if (mine(a.sanctuary)) delete a.sanctuary;
    const turned = (w) =>
      w.step?.verb === "rest" && mine(w.target)
        ? {
            ...restStep(s, id, api.want),
            ...(w.from ? { from: w.from } : {}),
          }
        : w;
    if (a.want) a.want = turned(a.want);
    if (a.under) a.under = a.under.map(turned);
  }
}
