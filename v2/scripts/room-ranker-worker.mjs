import { parentPort } from "node:worker_threads";
import {
  createWorld,
  currentActor,
  plan,
  play,
} from "../card-game/world.mjs";
import { humanAvatarIds } from "../card-game/human-cast.mjs";
import { grievanceActive } from "../card-game/knowledge.mjs";
import { factions, membersOf } from "../card-game/faction.mjs";
import { gatePost } from "../card-game/gate-presence.mjs";
import { hostile } from "../card-game/world/factions.mjs";
import { levelOf } from "../card-game/want.mjs";
import {
  createRandomWeights,
  createZeroWeights,
  RANKER_H,
  snapFloatParams,
  splitCastIncludes,
  withPlanRanker,
} from "../card-game/world/ranker.mjs";

const humanSet = new Set(humanAvatarIds);

function makeConstantWeights(verbFeatureIndex) {
  const w = createZeroWeights();
  w.w1[verbFeatureIndex * RANKER_H + 0] = 127;
  w.w2[0] = 127;
  return w;
}

function resolveWeights(spec) {
  if (!spec || spec.kind === "rule") return null;
  if (spec.kind === "params") return snapFloatParams(spec.params);
  if (spec.kind === "random") return createRandomWeights(spec.seed ?? 1, spec.scale ?? 48);
  if (spec.kind === "constant") return makeConstantWeights(spec.featureIndex);
  if (spec.kind === "weights") {
    return {
      ...spec.weights,
      w1: Int8Array.from(spec.weights.w1),
      b1: Int32Array.from(spec.weights.b1),
      w2: Int8Array.from(spec.weights.w2),
      b2: Int32Array.from(spec.weights.b2),
    };
  }
  return null;
}

function countActiveGrievances(s, predicate = () => true) {
  let n = 0;
  for (const [id, list] of Object.entries(s.motives?.grievances || {})) {
    if (!predicate(id)) continue;
    for (const g of list) {
      if (grievanceActive(s, g)) n += g.weight || 1;
    }
  }
  return n;
}

function evalRollout({ spec, seed, turns, mode = "full", salt = 0, guardGrievance = 0, fullGreek = true }) {
  let s = createWorld({
    seed,
    ...(fullGreek ? { packScopes: { "greek-drama": "full" } } : {}),
  });
  const weights = resolveWeights(spec);
  const actorIds = Object.keys(s.actors);

  const initLevels = {};
  const initXp = {};
  const initPlaces = {};
  const initTrust = {};
  for (const id of actorIds) {
    initLevels[id] = levelOf(s, id);
    initXp[id] = s.actors[id].xp || 0;
    initPlaces[id] = s.actors[id].place;
    initTrust[id] = Object.values(s.actors[id].trust || {}).reduce((a, b) => a + b, 0);
  }
  const initHolders = Object.fromEntries(
    Object.entries(s.items).map(([id, item]) => [id, item.holder]),
  );
  const prevBeaten = Object.fromEntries(
    actorIds.map((id) => [id, s.actors[id].beatenAt ?? null]),
  );

  const verbs = {};
  const movedActors = new Set();
  const isChallenger =
    mode === "split" ? (actor) => splitCastIncludes(actor, salt) : () => true;

  const hook = weights
    ? {
        weights,
        filter: mode === "split" ? (_s, actor) => isChallenger(actor) : null,
        onChoice: ({ action }) => {
          verbs[action.kind] = (verbs[action.kind] || 0) + 1;
        },
      }
    : null;

  let itemTransfers = 0;
  let knockouts = 0;
  let gateKos = 0;
  let warKos = 0;
  let friendlyKos = 0;
  let gateOpens = 0;
  let prevHolders = initHolders;
  const seenGateOpen = new Set();

  let failedCheck = null;
  let loopSteps = 0;
  withPlanRanker(hook, () => {
    while (s.turn < turns && loopSteps++ < turns * 2) {
      const actor = currentActor(s);
      const act = plan(s, actor).action;
      if (!act) break;
      let res;
      try {
        res = play(s, act, s.revision, actor);
      } catch (err) {
        failedCheck = err?.check || err?.message || "unknown";
        break;
      }
      if (!res.ok) break;
      const before = s;
      s = res.state;
      for (const [place, openers] of Object.entries(s.gateOpen || {})) {
        for (const opener of openers) {
          const k = `${place}:${opener}:${s.turn}`;
          if (!before.gateOpen?.[place]?.includes(opener) && !seenGateOpen.has(k)) {
            seenGateOpen.add(k);
            gateOpens++;
          }
        }
      }
      for (const id of actorIds) {
        if (s.actors[id]?.place !== initPlaces[id]) movedActors.add(id);
        const b = s.actors[id]?.beatenAt ?? null;
        if (b !== prevBeaten[id]) {
          knockouts++;
          const prevPlace = before.actors[id]?.place;
          if (gatePost(prevPlace)) gateKos++;
          const fight = (before.standoffs || []).find((c) => Object.hasOwn(c.resolve || {}, id));
          const hitter = fight?.hitBy?.[id] ?? fight?.challenger;
          if (hitter && hitter !== id) {
            if (hostile(before, hitter, id)) warKos++;
            const hf = factions().find((f) => membersOf(before, f).includes(hitter));
            const lf = factions().find((f) => membersOf(before, f).includes(id));
            if (hf && lf && hf.id === lf.id) friendlyKos++;
          }
          prevBeaten[id] = b;
        }
      }
      for (const [id, item] of Object.entries(s.items)) {
        if (item.holder !== prevHolders[id] && s.actors[item.holder]) itemTransfers++;
        prevHolders[id] = item.holder;
      }
    }
  });

  let chalLevels = 0;
  let chalXp = 0;
  let chalHumanLevels = 0;
  let ruleLevels = 0;
  let ruleXp = 0;
  let trustDelta = 0;

  for (const id of actorIds) {
    const dLvl = Math.max(0, levelOf(s, id) - initLevels[id]);
    const dXp = Math.max(0, (s.actors[id].xp || 0) - initXp[id]);
    const curTrust = Object.values(s.actors[id].trust || {}).reduce((a, b) => a + b, 0);
    trustDelta += curTrust - initTrust[id];
    if (isChallenger(id)) {
      chalLevels += dLvl;
      chalXp += dXp;
      if (humanSet.has(id)) chalHumanLevels += dLvl;
    } else {
      ruleLevels += dLvl;
      ruleXp += dXp;
    }
  }

  const grievances = countActiveGrievances(s);
  const wantsMet = s.log.filter((e) => e.verb === "want_met").length;
  const threats = verbs.threaten || 0;
  const attacks = verbs.attack || 0;
  const guards = verbs.guard || 0;
  const intercepts = verbs.intercept || 0;
  const trades = verbs.trade || 0;
  const gifts = verbs.give || 0;
  const talks = verbs.talk || 0;
  const takes = verbs.take || 0;

  let fitness;
  if (mode === "split") {
    fitness = 100 * (chalLevels - ruleLevels) + 15 * (chalXp - ruleXp);
  } else {
    fitness = 100 * chalLevels + 15 * chalXp;
  }
  if (s.turn > turns) {
    fitness *= turns / s.turn;
  }
  if (guardGrievance > 0) {
    fitness -= guardGrievance * grievances;
  }
  if (failedCheck) {
    fitness = -10000;
  }

  return {
    fitness,
    failedCheck,
    chalLevels,
    chalXp,
    chalHumanLevels,
    ruleLevels,
    ruleXp,
    wantsMet,
    itemTransfers,
    trustDelta,
    grievances,
    actedActors: movedActors.size,
    knockouts,
    gateKos,
    warKos,
    friendlyKos,
    gateOpens,
    threats,
    attacks,
    guards,
    intercepts,
    trades,
    gifts,
    talks,
    takes,
    verbs,
    turnsCompleted: s.turn,
  };
}

parentPort.on("message", (msg) => {
  const { id, tasks } = msg;
  const results = tasks.map((task) => evalRollout(task));
  parentPort.postMessage({ id, results });
});
