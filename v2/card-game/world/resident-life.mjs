import forest from "../forest.json" with { type: "json" };
import {
  carriesCurse,
  controlledByHuman,
  currentActor,
  humanAvatar,
  humanAvatarIds,
  humanPresent,
  residentAvatar,
  unplayedAvatar,
} from "../human-cast.mjs";
import { storeDream } from "../memory.mjs";
import { residentDreamEntry } from "./arcana-record.mjs";
import {
  becameOf,
  entityActive,
  isPackActor,
  packActorIds,
  transports,
} from "../pack-registry.mjs";
import { DAYLIGHT_TURNS } from "../pack-rules.mjs";
import { transportPlace } from "../pack-transport.mjs";
import { factions, membersOf } from "../faction.mjs";
import { shieldlessGuardId, unclaimedShields, wearsShield } from "../guard-shields.mjs";
import { gateGuardIds, gateOpenBy, gatePost, kingTrusts } from "../gate-presence.mjs";
import { openGateOnTalk } from "../resident-guard.mjs";
import {
  OFFSTAGE_STEPS,
  escortBlocksMove,
  inRange,
  keepsHome,
  needsEscort,
  onDuty,
  rangeOf,
  scheduledVisit,
  walksHome,
  wanders,
  worldLife,
} from "../resident-home.mjs";
import { bedtime, residentAsleep } from "../resident-sleep.mjs";
import {
  levelReturnHome,
  renewWant,
  resting,
  settleWants,
  wake,
  wantOf,
} from "../want.mjs";
import { nameOf } from "./catalog.mjs";
import { held, settleStay, startStay } from "./dwell.mjs";
import { exits, sailingHome } from "./geography.mjs";
import { homeOf, restsAt } from "./home.mjs";
import { itemPlace, rootHolder } from "./items.mjs";
import { knownActors, setOffstage } from "./legal-actions.mjs";
import { dueOffstageResidents } from "./offstage.mjs";
import {
  dwelling,
  plan,
  plannedActions,
  prepareResidentLamp,
  routeBetween,
  stepToward,
} from "./plan.mjs";
import { getPlanRanker, rankerFor } from "./ranker.mjs";
import { settleEcosystem } from "./ecosystem.mjs";
import { fatesAwake } from "./fate-cards.mjs";
import { OFFICES, heldCrown, rivalries } from "./office-authority.mjs";
import { homeRoute } from "./routing.mjs";
import { expects } from "./social.mjs";
import { standoffFor } from "./standoffs.mjs";
import { SLEEP_TURNS } from "./validate.mjs";
import {
  keptByOffice,
  localWatchExchanges,
  watchExchange,
} from "./watch.mjs";

const actorIds = [...Object.keys(forest.people), ...packActorIds];

// Wait clears losses at a sanctuary. Sleep lasts until something changes.
export function rest(s, actor, here, sleep = false) {
  if (standoffFor(s, actor)) return;
  if (restsAt(actor, here) && s.defeats?.[actor]) delete s.defeats[actor];
  if (sleep && !s.actors[actor].sleeping)
    s.actors[actor].sleeping = {
      since: s.turn,
      place: here,
      present: bodiesAt(s, here),
    };
}
// Who is physically in the world here: being met is not arriving; appearing is.
export const bodiesAt = (s, place) =>
  actorIds
    .filter(
      (id) =>
        s.actors[id].place === place &&
        (controlledByHuman(s, id) ? humanPresent(s, id) : entityActive(s, id)),
    )
    .sort();
export const witnessesAt = (s, place) =>
  knownActors(s, place)
    .filter((id) => !controlledByHuman(s, id) || humanPresent(s, id))
    .sort();
// Sleep always ends by the next light change, so no sleep is longer than one
// light period. A long rest needs half of one: two cannot both begin and end
// within one light period, so a sanctuary dreams at most once per period.
export const LONG_SLEEP_TURNS = DAYLIGHT_TURNS / 2;
// A sleeper wakes in the place it now stands. A sleep of LONG_SLEEP_TURNS or
// more in the sanctuary where it fell asleep is a long rest; a shorter one
// there is a short rest that only clears losses.
export function wakeUp(s, id, woke, text, { addLog, wantAPI }) {
  const actor = s.actors[id], z = actor.sleeping, here = actor.place;
  delete actor.sleeping;
  const sanctuary = here === z.place && restsAt(id, here),
    long = sanctuary && s.turn - z.since >= LONG_SLEEP_TURNS;
  if (sanctuary && s.defeats?.[id]) delete s.defeats[id];
  renewWant(s, id, wantAPI(s));
  const dream = long ? wake(s, id, wantAPI(s)) : null;
  if (dream === "glimpse") storeDream(s, id, s.turn, { card: actor.glimpse.id, text: null });
  addLog(s, "World", text, {
    kind: "action",
    actorId: id,
    verb: "wait",
    locationId: here,
    witnesses: witnessesAt(s, here),
    woke,
    ...(long ? { rest: "long" } : {}),
    ...(dream ? { dream } : {}),
  });
}
// After the lamp burns, compare with the prior round to wake sleepers whose scene changed.
export function wakeSleepers(s, before, voyages, deps) {
  for (const id of actorIds) {
    const z = s.actors[id].sleeping;
    // A resident's sleep keeps its schedule (residentRound).
    if (!z || z.until !== undefined) continue;
    // A traveller arriving or leaving is named before a resident.
    const first = (list) =>
      list.find((x) => controlledByHuman(s, x)) ?? list[0];
    const who = nameOf(id),
      here = s.actors[id].place,
      now = bodiesAt(s, z.place).filter((x) => x !== id),
      came = first(now.filter((x) => !z.present.includes(x))),
      left = first(z.present.filter((x) => x !== id && !now.includes(x))),
      dock = voyages.find((v) => v.kind === "arrive" && v.dock === z.place),
      was = exits(before, z.place, id),
      ways = exits(s, z.place, id);
    const light = s.turn > z.since && s.turn % DAYLIGHT_TURNS === 0,
      dusk = Math.floor(s.turn / DAYLIGHT_TURNS) % 2;
    const [, woke, text] =
      [
        [here !== z.place, "moved", `wakes in ${nameOf(here)}`],
        [came, "arrival", `wakes as ${came && nameOf(came)} arrives`],
        [left, "departure", `wakes as ${left && nameOf(left)} leaves`],
        [
          ways.some((to) => !was.includes(to)),
          "crossing",
          "wakes as a way opens here",
        ],
        [
          was.some((to) => !ways.includes(to)),
          "crossing",
          "wakes as a way here closes",
        ],
        [standoffFor(s, id), "threat", "wakes to a threat"],
        [
          dock,
          "dock",
          `wakes as ${dock && nameOf(transports[dock.id].place)} docks`,
        ],
        [light && dusk, "dusk", "wakes at dusk"],
        [light, "dawn", "wakes at dawn"],
        [s.turn - z.since >= SLEEP_TURNS, "rested", "wakes, rested"],
      ].find(([hit]) => hit) ?? [];
    if (woke) wakeUp(s, id, woke, `${who} ${text}.`, deps);
  }
}
// --- Rules 100: world life (resident-home, -sleep, -guard) ---------------
// Talk, threats, a bell in the room, and movement wake a resident until its next bedtime.
export function logResidentDream(s, seen, event, addLog) {
  if (event.kind === "dream" && s.memories?.[event.id])
    storeDream(s, event.id, s.turn, { card: event.taken.picked, text: null });
  if (!seen(event.place)) return;
  const { text, detail } = residentDreamEntry(event, nameOf, witnessesAt(s, event.place));
  addLog(s, "World", text, detail);
}
export function residentDreamLogger(s, addLog) {
  const seen = new Set(humanAvatarIds.filter((id) => humanPresent(s, id)).map((id) => s.actors[id].place));
  return (event) => logResidentDream(s, (place) => seen.has(place), event, addLog);
}
export function wakeResident(s, id) {
  if (!residentAsleep(s, id)) return false;
  delete s.actors[id].sleeping;
  return true;
}
const fateWakeHome = (s, id) =>
  getPlanRanker() && id === "greek-tiresias" && !fatesAwake(s) && s.actors[id]?.fateQueue?.length
    ? homeOf(id, s)
    : null;
function escortSeekPlace(s, id) {
  if (!getPlanRanker() || needsEscort(id) || keepsHome(s, id) || !wanders(s, id) || gateGuardIds().includes(id)) return null;
  const here = s.actors[id]?.place;
  if (!here) return null;
  if (humanAvatarIds.some((h) => humanPresent(s, h) && s.actors[h]?.place === here)) return null;
  const ownWant = wantOf(s, id);
  if (ownWant?.step?.verb === "lay" && ownWant.target === here) return null;
  for (const r of rivalries()) {
    if (!r.members.some((m) => becameOf(s, m) === id)) continue;
    for (const m of r.members) {
      const courier = becameOf(s, m);
      if (courier === id || !needsEscort(courier) || !entityActive(s, courier)) continue;
      const w = wantOf(s, courier);
      if (w?.kind !== "item" || w.step?.verb !== "give" || w.target !== r.office || rootHolder(s, r.office) !== courier) continue;
      const dest = s.actors[w.step.to]?.place;
      if (!entityActive(s, w.step.to) || !dest || !entityActive(s, dest)) continue;
      const at = s.actors[courier]?.place;
      if (at && at !== here && routeBetween(s, here, at, id)) return at;
    }
  }
  return null;
}
function openableGate(s, id, here) {
  const guards = gateGuardIds();
  const posts = [...new Set(guards.map((gid) => s.actors[gid]?.place).filter(Boolean))].sort();
  let best = null;
  for (const place of posts) {
    const g = gatePost(place);
    if (!g || !entityActive(s, place) || gateOpenBy(s, place)) continue;
    const present = guards.filter(
      (gid) => s.actors[gid]?.place === place && entityActive(s, gid) && !s.actors[gid].fate && !s.actors[gid].sleeping,
    );
    if (!present.length || !present.every((gid) => kingTrusts(s, gid, id))) continue;
    if (here === place) return { place, guards: present, len: 0 };
    const p = routeBetween(s, here, place, id);
    if (p && (!best || p.length < best.len || (p.length === best.len && place < best.place)))
      best = { place, guards: present, len: p.length };
  }
  return best;
}
// Where a resident's want would take it, or null.
export function wantPlace(s, id) {
  const home = levelReturnHome(s, id) || fateWakeHome(s, id);
  if (home) return home;
  const want = wantOf(s, id);
  if (!want || resting(s, id)) return null;
  if (want.kind === "place") return want.target;
  if (!entityActive(s, want.target)) return null;
  if (want.kind === "person") return s.actors[want.target]?.place ?? null;
  if (want.kind === "item") {
    if (rootHolder(s, want.target) === id)
      return want.step?.verb === "give" ? (s.actors[want.step.to]?.place ?? null) : null;
    const holder = rootHolder(s, want.target);
    return keptByOffice(s, holder, want.target) || heldCrown(s, holder, want.target) ? null : itemPlace(s, want.target);
  }
  return null;
}
function reachableShieldTarget(s, id) {
  if (id !== shieldlessGuardId) return null;
  const here = s.actors[id]?.place;
  if (!here) return null;
  let best = null;
  for (const f of unclaimedShields(s)) {
    const at = itemPlace(s, f.shield);
    if (!at || !entityActive(s, at)) continue;
    if (at === here) return at;
    const path = routeBetween(s, here, at, id);
    if (path && (!best || path.length < best.len || (path.length === best.len && f.shield < best.shield)))
      best = { at, len: path.length, shield: f.shield };
  }
  return best?.at ?? null;
}
function seeks(s, id) {
  const goal = wantPlace(s, id);
  return Boolean(goal) && wanders(s, id) && inRange(s, id, goal);
}
const OFFSTAGE_PLAYS = ["talk", "ask", "trade", "give", "take", "drop", "eat"];
const OFFSTAGE_COMBAT_PLAYS = [...OFFSTAGE_PLAYS, "threaten", "attack", "guard", "intercept", "course", "accompany"];
export function lightPlays(s, round, acted, { perform, trimLog }) {
  if (!worldLife.on) {
    delete s.offstageSchedule;
    return [];
  }
  const seen = new Set(humanAvatarIds
    .filter((id) => humanPresent(s, id)).map((id) => s.actors[id].place));
  const eligible = (id) =>
    !acted.includes(id) && !controlledByHuman(s, id) &&
    (isPackActor(id) || unplayedAvatar(s, id)) && entityActive(s, id) &&
    !seen.has(s.actors[id].place) && !residentAsleep(s, id) &&
    (!standoffFor(s, id) || Boolean(getPlanRanker()));
  const boundary = s.turn % DAYLIGHT_TURNS === 0;
  const watch = new Set(localWatchExchanges(s));
  const fighting = actorIds.filter((id) => eligible(id) && Boolean(standoffFor(s, id)));
  const aboard = getPlanRanker()
    ? actorIds.filter((id) => eligible(id) && transportPlace(s.actors[id].place))
    : [];
  const factionPulse = [];
  if (getPlanRanker()) {
    for (const f of factions()) {
      const pool = membersOf(s, f).filter(eligible).sort();
      if (pool.length) factionPulse.push(pool[s.turn % pool.length]);
    }
  }
  const crownDeliveries = actorIds.filter((id) => {
    if (!eligible(id)) return false;
    const w = wantOf(s, id);
    return Boolean(
      w?.kind === "item" &&
        w.step?.verb === "give" &&
        OFFICES().includes(w.target) &&
        rootHolder(s, w.target) === id &&
        entityActive(s, w.step.to) &&
        s.actors[w.step.to]?.place === s.actors[id].place,
    );
  });
  const escortedPlaces = getPlanRanker()
    ? new Set(
        actorIds
          .filter((id) => {
            if (!needsEscort(id) || !entityActive(s, id)) return false;
            const w = wantOf(s, id);
            const dest = w?.step?.to ? s.actors[w.step.to]?.place : null;
            return Boolean(
              w?.kind === "item" &&
                w.step?.verb === "give" &&
                OFFICES().includes(w.target) &&
                rootHolder(s, w.target) === id &&
                entityActive(s, w.step.to) &&
                dest &&
                entityActive(s, dest) &&
                dest !== s.actors[id].place,
            );
          })
          .map((id) => s.actors[id].place),
      )
    : new Set();
  const crownEscorts = escortedPlaces.size
    ? actorIds.filter((id) => eligible(id) && !needsEscort(id) && escortedPlaces.has(s.actors[id].place))
    : [];
  const due = new Set([
    ...dueOffstageResidents(s, () => actorIds.filter((id) => !watch.has(id) && eligible(id)).sort()),
    ...fighting,
    ...aboard,
    ...crownDeliveries,
    ...crownEscorts,
    ...factionPulse,
  ]);
  const played = [];
  for (const id of [...new Set([...due, ...watch])].sort()) {
    if (!eligible(id)) continue;
    const seq = s.eventSeq ?? s.log.length;
    setOffstage(true);
    try {
      const ranked = Boolean(rankerFor(s, id));
      const exchange = !boundary && watch.has(id) && !ranked
        ? watchExchange(s, id, plannedActions(s, id), expects, standoffFor) : null;
      const action = exchange ?? (boundary || due.has(id) ? plan(s, id).action : null);
      const allowed = getPlanRanker() ? OFFSTAGE_COMBAT_PLAYS : OFFSTAGE_PLAYS;
      const freeTraveler = id !== shieldlessGuardId && !Number.isFinite(rangeOf(s, id)) && !keepsHome(s, id);
      const shipMove =
        Boolean(getPlanRanker()) &&
        freeTraveler &&
        action?.kind === "move" &&
        (transportPlace(s.actors[id].place) || transportPlace(action.target));
      if (
        action?.kind === "accompany" &&
        action.destination &&
        transportPlace(action.destination) &&
        (!freeTraveler || Number.isFinite(rangeOf(s, action.target)) || keepsHome(s, action.target))
      )
        continue;
      if (!allowed.includes(action?.kind) && !shipMove) continue;
      prepareResidentLamp(s, id);
      perform(s, action, round, [id, action.target].filter(Boolean));
      played.push(id);
    } finally {
      setOffstage(false);
      s.log = s.log.filter(
        (e) =>
          e.seq <= seq || seen.has(e.locationId) || seen.has(e.fromLocationId),
      );
      trimLog(s);
    }
  }
  return played;
}
// After the cast has acted: who falls asleep or rises, then the walk home
// and, by day, one step toward a want for each resident where no player is.
// Sorted ids, at most OFFSTAGE_STEPS steps, starting further on each turn.
export function residentRound(s, acted, { addLog, meetCast, travel, wantAPI }) {
  if (!worldLife.on) return;
  const occupied = new Set(
    actorIds
      .filter((id) => controlledByHuman(s, id) && humanPresent(s, id))
      .map((id) => s.actors[id].place),
  );
  const seen = (place) => occupied.has(place);
  const life = actorIds
    .filter(
      (id) =>
        !controlledByHuman(s, id) &&
        (!humanAvatar(id) || residentAvatar(s, id)) &&
        entityActive(s, id),
    )
    .sort();
  for (const id of life) {
    const a = s.actors[id],
      z = a.sleeping;
    if (a.homeward && a.place === homeOf(id, s)) delete a.homeward;
    if (z?.until !== undefined) {
      if (s.turn >= z.until || a.place !== z.place || standoffFor(s, id)) {
        wakeResident(s, id);
        if (seen(a.place))
          addLog(s, "World", `${nameOf(id)} wakes.`, {
            kind: "narration",
            actorId: id,
            locationId: a.place,
          });
      }
      continue;
    }
    const w = bedtime(s, id);
    if (
      z ||
      !w ||
      a.slept === w.start ||
      standoffFor(s, id) ||
      transportPlace(a.place)
    )
      continue;
    // A resident with a home sleeps there only (rules 133), and a roamer where
    // it stays: away, it walks home at its own pace (dwell holds each step), then sleeps
    // if the window is still open. An avatar with no range sleeps where it
    // stands, as before.
    const home = homeOf(id, s);
    prepareResidentLamp(s, id, home);
    if (rangeOf(s, id) !== null && !wanders(s, id) && home && a.place !== home) {
      if (
        entityActive(s, home) &&
        stepToward(s, id, home).action?.kind === "move"
      )
        a.homeward = true;
      continue;
    }
    a.slept = w.start;
    a.sleeping = { since: s.turn, place: a.place, until: w.end };
    if (seen(a.place))
      addLog(s, "World", `${nameOf(id)} falls asleep.`, {
        kind: "narration",
        actorId: id,
        locationId: a.place,
      });
  }
  const daytime = Math.floor(s.turn / DAYLIGHT_TURNS) % 2 === 0;
  const walkers = life.filter(
    (id) =>
      !acted.includes(id) &&
      !s.actors[id].sleeping &&
      !seen(s.actors[id].place) &&
      !standoffFor(s, id) &&
      s.peaceUntil[id] <= s.turn &&
      (rangeOf(s, id) !== null || s.actors[id].homeward || onDuty(s, id)),
  );
  const start = walkers.length ? s.turn % walkers.length : 0;
  const rotated = [...walkers.slice(start), ...walkers.slice(0, start)];
  const ordered = [];
  const picked = new Set();
  const walkerSet = new Set(walkers);
  for (const id of walkers) {
    if (id === shieldlessGuardId ? unclaimedShields(s).length : carriesCurse(s, id)) {
      picked.add(id);
      ordered.push(id);
    }
  }
  if (getPlanRanker()) {
    for (const f of factions()) {
      const pool = membersOf(s, f).filter((id) => walkerSet.has(id)).sort();
      if (pool.length) {
        const pick = pool[s.turn % pool.length];
        if (!picked.has(pick)) {
          picked.add(pick);
          ordered.push(pick);
        }
      }
    }
  }
  for (const id of rotated) if (!picked.has(id)) ordered.push(id);
  const stepLimit = getPlanRanker() ? OFFSTAGE_STEPS + factions().length : OFFSTAGE_STEPS;
  const moved = [];
  let steps = 0;
  for (const id of ordered) {
    if (steps >= stepLimit) break;
    const a = s.actors[id],
      here = a.place,
      home = homeOf(id, s),
      open = Boolean(home) && entityActive(s, home);
    const sailsHome = transportPlace(here) && open && walksHome(s, id) && Boolean(homeRoute(s, here, home, id));
    const ashore = transportPlace(here) && !sailsHome && exits(s, here, id).find((p) => !transportPlace(p));
    if (transportPlace(here) && !ashore && !sailsHome) continue;
    if (!open) delete a.homeward;
    const goal = wantPlace(s, id), settled = dwelling(s, id), roams = wanders(s, id);
    const shieldGoal = reachableShieldTarget(s, id);
    const want = wantOf(s, id);
    const crownErrand = Boolean(
      want?.kind === "item" &&
        OFFICES().includes(want.target) &&
        want.step?.verb === "give" &&
        rootHolder(s, want.target) === id &&
        entityActive(s, want.step.to) &&
        entityActive(s, s.actors[want.step.to]?.place),
    );
    const escortGoal = crownErrand ? null : escortSeekPlace(s, id);
    const curseErrand = carriesCurse(s, id);
    const homeDream = Boolean(levelReturnHome(s, id) || fateWakeHome(s, id));
    const guardReturn = Boolean(wearsShield(s, id) && a.homeward);
    if (roams && open) settleStay(s, id, home, shieldGoal ?? goal);
    if (rankerFor(s, id) && !shieldGoal && !curseErrand && !crownErrand && !escortGoal && !homeDream && !guardReturn) {
      if (settled || (held(s, id) && (!goal || goal === here))) continue;
      if (!roams && !walksHome(s, id)) continue;
      steps += 1;
      const chosen = plan(s, id).action;
      const to = chosen?.kind === "move" ? chosen.target : null;
      const canBoard = id !== shieldlessGuardId && !Number.isFinite(rangeOf(s, id)) && !keepsHome(s, id);
      if (!to || escortBlocksMove(s, id, to) || (transportPlace(to) && to !== home && !canBoard)) continue;
      if (to !== home && (!roams || !inRange(s, id, to))) continue;
      travel(s, id, to);
      settleEcosystem(s, { kind: "move", actor: id, target: to }, here);
      if (to === home) delete a.homeward;
      if (roams && (to === goal || to === home)) startStay(s, id, to === home);
      moved.push(id);
      if (seen(to) || seen(here))
        addLog(
          s,
          "World",
          seen(to)
            ? `${nameOf(id)} arrives.`
            : `${nameOf(id)} leaves for ${nameOf(to)}.`,
          {
            kind: "narration",
            actorId: id,
            locationId: seen(to) ? to : here,
            fromLocationId: here,
          },
        );
      continue;
    }
    const visit = !a.homeward && scheduledVisit(s, id);
    const stop = visit && (levelReturnHome(s, id) || visit);
    let target = ashore || stop;
    if (!target && open && (!settled || bedtime(s, id)) && here !== home && walksHome(s, id))
      target = home;
    if (!target && !settled && !held(s, id) && shieldGoal)
      target = shieldGoal;
    if (!target && !held(s, id) && escortGoal)
      target = escortGoal;
    if (!target && (!settled || curseErrand || crownErrand || Boolean(fateWakeHome(s, id))) && !held(s, id) && (daytime || curseErrand || crownErrand || homeDream || (id === shieldlessGuardId && unclaimedShields(s).length)) && seeks(s, id))
      target = goal;
    if (!target || target === here) continue;
    steps += 1;
    prepareResidentLamp(s, id, target);
    let step = (target === home ? sailingHome(() => stepToward(s, id, target, null)) : stepToward(s, id, target)).action;
    if ((!step || step.kind !== "move") && crownErrand && getPlanRanker()) {
      const gate = openableGate(s, id, here);
      if (gate) {
        if (gate.place === here && openGateOnTalk(s, id, gate.guards[0]))
          step = stepToward(s, id, target).action;
        else if (gate.place !== here) step = stepToward(s, id, gate.place).action;
      }
    }
    const to = step?.kind === "move" ? step.target : null;
    if (!to || escortBlocksMove(s, id, to) || (transportPlace(to) && target !== home)) { if (!to && roams) delete a.homeward; continue; }
    travel(s, id, to);
    settleEcosystem(s, { kind: "move", actor: id, target: to }, here);
    if (to === home) delete a.homeward;
    if (roams && (to === goal || to === home)) startStay(s, id, to === home);
    moved.push(id);
    if (seen(to) || seen(here))
      addLog(
        s,
        "World",
        seen(to)
          ? `${nameOf(id)} arrives.`
          : `${nameOf(id)} leaves for ${nameOf(to)}.`,
        {
          kind: "narration",
          actorId: id,
          locationId: seen(to) ? to : here,
          fromLocationId: here,
        },
      );
  }
  if (!moved.length) return;
  // Walking in where the player is, a resident is met there and then, as a
  // player's own arrival meets who is there (rules 101, #2248).
  const by = s.actors[currentActor(s)].place;
  if (moved.some((id) => s.actors[id].place === by)) meetCast(s);
  // Arriving meets a want for a place; two who meet off-stage meet a want
  // to talk, as a rules fact without speech.
  const api = wantAPI(s);
  settleWants(s, moved, api);
  for (const id of moved.sort()) {
    const want = wantOf(s, id),
      other = want?.kind === "person" ? want.target : null;
    if (other && s.actors[other]?.place === s.actors[id].place && !s.actors[other].sleeping && entityActive(s, other)) {
      openGateOnTalk(s, id, other);
      settleWants(s, [id, other], api, { kind: "talk", actor: id, target: other });
    }
  }
}
