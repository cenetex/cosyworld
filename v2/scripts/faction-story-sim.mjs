#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  createWorld,
  currentActor,
  nameOf,
  places,
  plan,
  play,
  things,
} from "../card-game/world.mjs";
import { factions, factionMood, membersOf } from "../card-game/faction.mjs";
import { gateGuardIds, gatePost } from "../card-game/gate-presence.mjs";
import { withOutcomeTelemetry } from "../card-game/world/outcome-telemetry.mjs";
import { levelTier } from "../card-game/level-tiers.mjs";
import { hostile } from "../card-game/world/factions.mjs";
import { fatesAwake } from "../card-game/world/fate-cards.mjs";
import { rootHolder } from "../card-game/world/items.mjs";
import { kingOf, rivalries } from "../card-game/world/office.mjs";
import {
  actorEffectiveLevel,
  itemDesireOf,
  itemLevelOf,
  placeDesireOf,
  placeLevelOf,
} from "../card-game/world/ecosystem.mjs";
import {
  actorBrainKey,
  bundleChecksum,
  deserializeWeights,
  FACTION_BUNDLE_FORMAT,
  weightsChecksum,
  withPlanRanker,
} from "../card-game/world/ranker.mjs";

const defaultWeights = fileURLToPath(
  new URL("../card-game/world/ranker-weights.json", import.meta.url),
);

const args = process.argv.slice(2);
const get = (flag, fallback) => {
  const i = args.indexOf(flag);
  return i >= 0 ? args[i + 1] : fallback;
};

const seed = Number(get("--seed", 3001));
const turns = Number(get("--turns", 144));
const weightsPath = get("--weights", defaultWeights);
const weights = deserializeWeights(JSON.parse(readFileSync(weightsPath, "utf8")));

let s = createWorld({ seed, packScopes: { "greek-drama": "full" } });
const actorIds = Object.keys(s.actors);
const itemIds = Object.keys(things);
const placeIds = Object.keys(places);
const guardSet = new Set(gateGuardIds());
const factionByActor = (state, id) =>
  factions().find((f) => membersOf(state, f).includes(id)) ?? null;

const initLevels = Object.fromEntries(actorIds.map((id) => [id, actorEffectiveLevel(s, id)]));
const initItemLevels = Object.fromEntries(itemIds.map((id) => [id, itemLevelOf(s, id)]));
const initPlaceLevels = Object.fromEntries(placeIds.map((id) => [id, placeLevelOf(s, id)]));
const initPlaces = Object.fromEntries(actorIds.map((id) => [id, s.actors[id].place]));
const prevLevels = { ...initLevels };
const prevItemLevels = { ...initItemLevels };
const prevPlaceLevels = { ...initPlaceLevels };
const prevBeaten = Object.fromEntries(actorIds.map((id) => [id, s.actors[id].beatenAt ?? null]));
const movedActors = new Set();

const events = [];
const verbs = {};
const verbsByBrain = {};
const forestPairFights = [];
const turnActions = [];
const voyages = [];
let totalKOs = 0;
let gateKOs = 0;
let warKOs = 0;
let friendlyKOs = 0;
let gateOpens = 0;
let intercepts = 0;

withOutcomeTelemetry(
    (action, state) => {
      const { actor, turn } = action;
      if (action.kind === "voyage") {
        const text = `T${turn}: ${action.ship} arrived`;
        voyages.push(text);
        events.push({ turn, kind: "voyage", text });
        return;
      }
      verbs[action.kind] = (verbs[action.kind] || 0) + 1;
      const bk = actorBrainKey(state, actor);
      verbsByBrain[bk] ??= {};
      verbsByBrain[bk][action.kind] = (verbsByBrain[bk][action.kind] || 0) + 1;
      turnActions.push({ actor, kind: action.kind, target: action.target, place: s.actors[actor]?.place });
      if (action.kind === "intercept") {
        intercepts++;
        const af = factionByActor(s, actor);
        events.push({
          turn,
          kind: "intercept",
          text: `${nameOf(actor)}${af ? ` (${af.name})` : ""} covers ${nameOf(action.target)} at ${nameOf(s.actors[actor].place)}`,
        });
      }
      if (action.kind === "threaten" && ["moth", "keeper"].includes(actor) && ["moth", "keeper"].includes(action.target)) {
        forestPairFights.push(`T${turn}: ${nameOf(actor)} threatened ${nameOf(action.target)}`);
      }
    },
  () => withPlanRanker({
    weights, expandedSchedule: args.includes("--expanded-schedule"),
    filter: (state, id) => id !== currentActor(state),
  }, () => {
    let steps = 0;
    while (s.turn < turns && steps++ < turns * 2) {
      turnActions.length = 0;
      const actor = currentActor(s);
      const action = plan(s, actor).action;
      if (!action) throw new Error("Missing action");
      const before = s;
      const res = play(s, action, s.revision, actor);
      if (!res.ok) throw new Error(res.error);
      s = res.state;

      for (const [place, openers] of Object.entries(s.gateOpen || {})) {
        for (const opener of openers) {
          if (!before.gateOpen?.[place]?.includes(opener)) {
            gateOpens++;
            events.push({
              turn: s.turn,
              kind: "gate_open",
              text: `${nameOf(opener)} opens ${nameOf(place)} peacefully`,
            });
          }
        }
      }

      for (const id of actorIds) {
        const prevPlace = before.actors[id]?.place;
        const nowPlace = s.actors[id]?.place;
        if (nowPlace !== initPlaces[id]) movedActors.add(id);
        const a = s.actors[id], bActor = before.actors[id];
        if (bActor && JSON.stringify(bActor.curses || {}) !== JSON.stringify(a.curses || {})) {
          events.push({
            turn: s.turn,
            kind: "curse",
            text: `${nameOf(id)} receives Fate (${Object.keys(a.curses || {}).join(", ")}) at ${nameOf(nowPlace)}`,
          });
        }
        if (bActor && bActor.fate?.state !== a.fate?.state && a.fate?.state) {
          events.push({
            turn: s.turn,
            kind: "shade",
            text: `${nameOf(id)} becomes ${a.fate.state} at ${nameOf(nowPlace)}`,
          });
        }

        const b = s.actors[id]?.beatenAt ?? null;
        if (b !== prevBeaten[id]) {
          totalKOs++;
          const fight = (before.standoffs || []).find((c) => Object.hasOwn(c.resolve || {}, id));
          const winner =
            turnActions.find((a) => a.kind === "attack" && a.target === id)?.actor ??
            fight?.hitBy?.[id] ??
            (fight?.challenger !== id ? fight?.challenger : fight?.defender) ??
            null;
          const atGate = Boolean(gatePost(prevPlace));
          const isWar = Boolean(winner && hostile(before, winner, id));
          const wf = winner ? factionByActor(before, winner) : null;
          const lf = factionByActor(before, id);
          const isFriendly = Boolean(wf && lf && wf.id === lf.id);
          if (atGate) gateKOs++;
          if (isWar) warKOs++;
          if (isFriendly) friendlyKOs++;
          const tag = isWar
            ? "WAR KO"
            : atGate && (guardSet.has(winner) || guardSet.has(id))
              ? "GATE KO"
              : isFriendly
                ? "FRIENDLY KO"
                : "KO";
          events.push({
            turn: s.turn,
            kind: tag,
            text: `${winner ? nameOf(winner) : "Someone"}${wf ? ` (${wf.name})` : ""} defeats ${nameOf(id)}${lf ? ` (${lf.name})` : ""} at ${nameOf(prevPlace)} -> retreated to ${nameOf(nowPlace)}`,
          });
          prevBeaten[id] = b;
        }

        const nowLvl = actorEffectiveLevel(s, id);
        if (nowLvl > prevLevels[id]) {
          const af = factionByActor(s, id);
          events.push({
            turn: s.turn,
            kind: "level_up",
            text: `${nameOf(id)}${af ? ` (${af.name})` : ""} reaches Lv ${nowLvl} (${levelTier(nowLvl).label}) at ${nameOf(s.actors[id].place)}`,
          });
          prevLevels[id] = nowLvl;
        }
      }

      if (!before.became?.["greek-ismene"] && s.became?.["greek-ismene"]) {
        events.push({
          turn: s.turn,
          kind: "became",
          text: `Ismene becomes ${nameOf(s.became["greek-ismene"])} at ${nameOf(s.actors[s.became["greek-ismene"]].place)}`,
        });
      }
      if (!fatesAwake(before) && fatesAwake(s)) {
        events.push({
          turn: s.turn,
          kind: "fates",
          text: `Tiresias reaches The Fates' Terrace; the six Fates awake`,
        });
      }
      for (const iid of itemIds) {
        const lv = itemLevelOf(s, iid);
        if (lv > prevItemLevels[iid]) {
          events.push({
            turn: s.turn,
            kind: "item_lv",
            text: `${nameOf(iid)} rises to Lv ${lv} (${levelTier(lv).label}) with ${nameOf(rootHolder(s, iid))}`,
          });
          prevItemLevels[iid] = lv;
        }
      }
      for (const pid of placeIds) {
        const lv = placeLevelOf(s, pid);
        if (lv > prevPlaceLevels[pid]) {
          events.push({
            turn: s.turn,
            kind: "place_lv",
            text: `${nameOf(pid)} rises to Lv ${lv} (${levelTier(lv).label})`,
          });
          prevPlaceLevels[pid] = lv;
        }
      }
    }
    if (s.turn !== turns) throw new Error("Incomplete simulation");
  }),
);

const topLevelers = actorIds
  .map((id) => ({
    id,
    name: nameOf(id),
    faction: factionByActor(s, id)?.name ?? (guardSet.has(id) ? "Gate Guard" : "Unaligned"),
    startLvl: initLevels[id],
    endLvl: actorEffectiveLevel(s, id),
    dLvl: actorEffectiveLevel(s, id) - initLevels[id],
    tier: levelTier(actorEffectiveLevel(s, id)).label,
    place: nameOf(s.actors[id].place),
  }))
  .filter((r) => r.dLvl > 0)
  .sort((a, b) => b.endLvl - a.endLvl || b.dLvl - a.dLvl);

const raisedItems = itemIds
  .map((id) => ({
    id,
    name: nameOf(id),
    startLvl: initItemLevels[id],
    endLvl: itemLevelOf(s, id),
    tier: levelTier(itemLevelOf(s, id)).label,
    holder: nameOf(rootHolder(s, id)),
    nextDesire: itemDesireOf(s, id),
  }))
  .filter((r) => r.endLvl > r.startLvl)
  .sort((a, b) => b.endLvl - a.endLvl);

const raisedPlaces = placeIds
  .map((id) => ({
    id,
    name: nameOf(id),
    startLvl: initPlaceLevels[id],
    endLvl: placeLevelOf(s, id),
    tier: levelTier(placeLevelOf(s, id)).label,
    nextDesire: placeDesireOf(s, id),
  }))
  .filter((r) => r.endLvl > r.startLvl)
  .sort((a, b) => b.endLvl - a.endLvl);

const factionSummary = factions().map((f) => {
  const members = membersOf(s, f);
  const dLvl = members.reduce((n, id) => n + Math.max(0, actorEffectiveLevel(s, id) - initLevels[id]), 0);
  const mood = factionMood(s, f);
  const guard = s.actors[f.guard];
  return {
    faction: f.name,
    guard: nameOf(f.guard),
    guardAt: nameOf(guard.place),
    guarding: guard.guarding ? nameOf(guard.guarding) : null,
    dLvl,
    atEase: mood.atEase,
    wantHolder: s.items[f.want] ? nameOf(rootHolder(s, f.want)) : null,
    forbidsHolder: s.items[f.forbids] ? nameOf(rootHolder(s, f.forbids)) : null,
    topVerbs: Object.entries(verbsByBrain[f.id] || {})
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([k, v]) => `${k}:${v}`)
      .join(" "),
  };
});

const activeActors = actorIds.filter(
  (id) => movedActors.has(id) || s.actors[id].metTurn > 0 || (s.actors[id].talked?.length || 0) > 0,
).length;
const fatesDelivered = actorIds.reduce(
  (n, id) => n + Object.keys(s.actors[id].curses || {}).length + (s.actors[id].fate ? 1 : 0),
  0,
);
const officesHeld = Object.fromEntries(
  rivalries().map((r) => [r.id, kingOf(s, r) ? nameOf(kingOf(s, r)) : null]),
);
const brainSignatures = Object.fromEntries(
  Object.entries(verbsByBrain).map(([bk, map]) => [
    bk,
    Object.entries(map)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([k, v]) => `${k}:${v}`)
      .join(" "),
  ]),
);
const storyHealth = {
  tiresiasBorn: Boolean(s.became?.["greek-ismene"] === "greek-tiresias"),
  fatesAwake: fatesAwake(s),
  fatesDelivered,
  fatesQueued: (s.actors["greek-tiresias"]?.fateQueue || []).length,
  officesHeld,
  gateOpens,
  trades: verbs.trade || 0,
  gives: verbs.give || 0,
  asks: verbs.ask || 0,
  activeActors: `${activeActors}/${actorIds.length} (${((100 * activeActors) / actorIds.length).toFixed(0)}%)`,
  brainSignatures,
};
const csum =
  weights.format === FACTION_BUNDLE_FORMAT ? bundleChecksum(weights) : weightsChecksum(weights);
console.log(`=== v2 Ecosystem & Faction Story Sim (seed=${seed}, turns=${s.turn}, checksum=${csum}) ===`);
console.log("Story Health:", storyHealth);
console.log("Summary:", {
  totalLevelsGained: topLevelers.reduce((n, r) => n + r.dLvl, 0),
  itemsRaised: raisedItems.length,
  itemLevelsGained: raisedItems.reduce((n, r) => n + (r.endLvl - r.startLvl), 0),
  placesRaised: raisedPlaces.length,
  placeLevelsGained: raisedPlaces.reduce((n, r) => n + (r.endLvl - r.startLvl), 0),
  treasuresFound: s.ecosystem?.treasures?.length || 0,
  voyages: voyages.length,
  totalKOs,
  gateKOs,
  warKOs,
  friendlyKOs,
  gateOpens,
  intercepts,
  forestMothKeeperFights: forestPairFights.length,
  verbs,
});
console.log("\n=== Odysseus Status ===");
console.log({
  place: nameOf(s.actors["greek-odysseus"].place),
  level: actorEffectiveLevel(s, "greek-odysseus"),
  want: s.actors["greek-odysseus"].want,
  visited: (s.actors["greek-odysseus"].visited || []).map(nameOf),
  talked: (s.actors["greek-odysseus"].talked || []).map(nameOf),
  scyllaDock: nameOf(s.transports?.["greek-scylla"]?.dock),
  scyllaRiders: (s.transports?.["greek-scylla"]?.riders || []).map(nameOf),
});
console.log("\n=== Faction Standings & Brain Signatures ===");
for (const row of factionSummary) console.log(row);
console.log("\n=== Top 15 Leveled Avatars ===");
for (const row of topLevelers.slice(0, 15)) console.log(row);
console.log("\n=== Top 15 Leveled Items ===");
for (const row of raisedItems.slice(0, 15)) console.log(row);
console.log("\n=== Top 15 Leveled Places ===");
for (const row of raisedPlaces.slice(0, 15)) console.log(row);
console.log("\n=== Treasures Discovered ===");
for (const k of (s.ecosystem?.treasures || []).slice(0, 25)) {
  console.log(`- ${k} (by ${nameOf(s.ecosystem?.finders?.[k])})`);
}
console.log("\n=== Ship Voyages ===");
for (const v of voyages.slice(0, 20)) console.log(v);
console.log("\n=== Key Story Beats ===");
for (const e of events.filter((x) => x.kind !== "level_up").slice(0, 60)) {
  console.log(`T${String(e.turn).padStart(3)} [${e.kind.padEnd(10)}] ${e.text}`);
}
