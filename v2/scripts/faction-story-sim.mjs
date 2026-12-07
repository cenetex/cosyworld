#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  createWorld,
  currentActor,
  nameOf,
  plan,
  play,
} from "../card-game/world.mjs";
import { factions, factionMood, membersOf } from "../card-game/faction.mjs";
import { gateGuardIds, gatePost } from "../card-game/gate-presence.mjs";
import { hostile } from "../card-game/world/factions.mjs";
import { rootHolder } from "../card-game/world/items.mjs";
import { levelOf } from "../card-game/want.mjs";
import {
  deserializeWeights,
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
const guardSet = new Set(gateGuardIds());
const factionByActor = (state, id) =>
  factions().find((f) => membersOf(state, f).includes(id)) ?? null;

const initLevels = Object.fromEntries(actorIds.map((id) => [id, levelOf(s, id)]));
const initXp = Object.fromEntries(actorIds.map((id) => [id, s.actors[id].xp || 0]));
const prevLevels = { ...initLevels };
const prevBeaten = Object.fromEntries(actorIds.map((id) => [id, s.actors[id].beatenAt ?? null]));

const events = [];
const verbs = {};
const forestPairFights = [];
const turnActions = [];
let totalKOs = 0;
let gateKOs = 0;
let warKOs = 0;
let friendlyKOs = 0;
let gateOpens = 0;
let intercepts = 0;

withPlanRanker(
  {
    weights,
    onChoice: ({ actor, turn, action }) => {
      verbs[action.kind] = (verbs[action.kind] || 0) + 1;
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
  },
  () => {
    let steps = 0;
    while (s.turn < turns && steps++ < turns * 2) {
      turnActions.length = 0;
      const actor = currentActor(s);
      const action = plan(s, actor).action;
      if (!action) break;
      const before = s;
      const res = play(s, action, s.revision, actor);
      if (!res.ok) break;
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
        const b = s.actors[id]?.beatenAt ?? null;
        if (b !== prevBeaten[id]) {
          totalKOs++;
          const prevPlace = before.actors[id]?.place;
          const nowPlace = s.actors[id]?.place;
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

        const nowLvl = levelOf(s, id);
        if (nowLvl > prevLevels[id]) {
          const af = factionByActor(s, id);
          events.push({
            turn: s.turn,
            kind: "level_up",
            text: `${nameOf(id)}${af ? ` (${af.name})` : ""} reaches Level ${nowLvl} at ${nameOf(s.actors[id].place)} (xp=${s.actors[id].xp})`,
          });
          prevLevels[id] = nowLvl;
        }
      }
    }
  },
);

const topLevelers = actorIds
  .map((id) => ({
    id,
    name: nameOf(id),
    faction: factionByActor(s, id)?.name ?? (guardSet.has(id) ? "Gate Guard" : "Unaligned"),
    startLvl: initLevels[id],
    endLvl: levelOf(s, id),
    dLvl: levelOf(s, id) - initLevels[id],
    dXp: (s.actors[id].xp || 0) - initXp[id],
    place: nameOf(s.actors[id].place),
  }))
  .filter((r) => r.dLvl > 0 || r.dXp > 0)
  .sort((a, b) => b.dLvl - a.dLvl || b.dXp - a.dXp);

const factionSummary = factions().map((f) => {
  const members = membersOf(s, f);
  const dLvl = members.reduce((n, id) => n + Math.max(0, levelOf(s, id) - initLevels[id]), 0);
  const dXp = members.reduce((n, id) => n + Math.max(0, (s.actors[id].xp || 0) - initXp[id]), 0);
  const mood = factionMood(s, f);
  const guard = s.actors[f.guard];
  return {
    faction: f.name,
    guard: nameOf(f.guard),
    guardAt: nameOf(guard.place),
    guarding: guard.guarding ? nameOf(guard.guarding) : null,
    dLvl,
    dXp,
    atEase: mood.atEase,
    wantHolder: s.items[f.want] ? nameOf(rootHolder(s, f.want)) : null,
    forbidsHolder: s.items[f.forbids] ? nameOf(rootHolder(s, f.forbids)) : null,
  };
});

console.log(`=== Faction & Gate-Guard Story Sim (seed=${seed}, turns=${s.turn}, weights=${weightsChecksum(weights)}) ===`);
console.log("Summary:", {
  totalLevelsGained: topLevelers.reduce((n, r) => n + r.dLvl, 0),
  totalXpGained: topLevelers.reduce((n, r) => n + r.dXp, 0),
  totalKOs,
  gateKOs,
  warKOs,
  friendlyKOs,
  gateOpens,
  intercepts,
  forestMothKeeperFights: forestPairFights.length,
  verbs,
});
console.log("\n=== Faction Standings ===");
for (const row of factionSummary) console.log(row);
console.log("\n=== Top 15 Levelers ===");
for (const row of topLevelers.slice(0, 15)) console.log(row);
console.log("\n=== Key Story Beats (chronological) ===");
const keyEvents = events.filter((e) => e.kind !== "level_up" || e.turn <= 144);
for (const e of keyEvents.slice(0, 80)) {
  console.log(`T${String(e.turn).padStart(3)} [${e.kind.padEnd(10)}] ${e.text}`);
}
if (keyEvents.length > 80) {
  console.log(`... (${keyEvents.length - 80} more events) ...`);
  for (const e of keyEvents.slice(-20)) {
    console.log(`T${String(e.turn).padStart(3)} [${e.kind.padEnd(10)}] ${e.text}`);
  }
}
