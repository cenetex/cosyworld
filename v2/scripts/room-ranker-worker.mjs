import { parentPort } from "node:worker_threads";
import {
  createWorld,
  currentActor,
  places,
  plan,
  play,
  things,
} from "../card-game/world.mjs";
import { humanAvatarIds } from "../card-game/human-cast.mjs";
import { grievanceActive } from "../card-game/knowledge.mjs";
import { factions, factionMood, membersOf } from "../card-game/faction.mjs";
import { guardAuthority, guardReady, guardShields } from "../card-game/guard-shields.mjs";
import { gatePost } from "../card-game/gate-presence.mjs";
import { transportPlace } from "../card-game/pack-transport.mjs";
import { hostile } from "../card-game/world/factions.mjs";
import { levelTier } from "../card-game/level-tiers.mjs";
import {
  actorEffectiveLevel,
  entityTierOf,
  itemLevelOf,
  placeLevelOf,
} from "../card-game/world/ecosystem.mjs";
import {
  actorBrainKey,
  createRandomWeights,
  createZeroWeights,
  deserializeWeights,
  FACTION_BUNDLE_FORMAT,
  RANKER_H,
  snapFloatParams,
  splitCastIncludes,
  withPlanRanker,
} from "../card-game/world/ranker.mjs";

const humanSet = new Set(humanAvatarIds);
const itemIds = Object.keys(things);
const placeIds = Object.keys(places);
const TIER_LEVEL_PTS = [50, 150, 300, 500, 800, 1200];
const TIER_LIFT_PTS = [20, 60, 140, 260, 450, 700];

function tierScaledGain(startLv, endLv, table) {
  let pts = 0;
  for (let lv = startLv + 1; lv <= endLv; lv++) {
    pts += table[levelTier(lv).rank] ?? table[0];
  }
  return pts;
}

function treasureValue(s, key) {
  if (key.startsWith("raised:")) return 400;
  const idx = key.indexOf(":");
  const kind = key.slice(0, idx);
  const id = key.slice(idx + 1);
  if (kind === "place" && Array.isArray(places[id]?.exits) && places[id].exits.length === 0) {
    return 450;
  }
  return 150 * (entityTierOf(s, id) + 1);
}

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
  if (spec.kind === "weights") return deserializeWeights(spec.weights);
  if (spec.kind === "bundle") {
    const bundle = deserializeWeights(spec.bundle);
    if (spec.overrideBrain && spec.overrideParams) {
      const snapped = snapFloatParams(spec.overrideParams);
      if (spec.overrideBrain === "natural" || spec.overrideBrain === "default") bundle.default = snapped;
      else bundle.factions[spec.overrideBrain] = snapped;
    }
    return bundle;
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

function evalRollout({
  spec,
  seed,
  turns,
  mode = "full",
  salt = 0,
  targetBrain = "all",
  fullGreek = true,
}) {
  let s = createWorld({
    seed,
    ...(fullGreek ? { packScopes: { "greek-drama": "full" } } : {}),
  });
  const weights = resolveWeights(spec);
  const actorIds = Object.keys(s.actors);

  const brainOf = {};
  const initLevels = {};
  const initXp = {};
  const initPlaces = {};
  const initTrust = {};
  for (const id of actorIds) {
    brainOf[id] = actorBrainKey(s, id);
    initLevels[id] = actorEffectiveLevel(s, id);
    initXp[id] = s.actors[id].xp || 0;
    initPlaces[id] = s.actors[id].place;
    initTrust[id] = Object.values(s.actors[id].trust || {}).reduce((a, b) => a + b, 0);
  }
  const initItemLevels = {};
  for (const id of itemIds) initItemLevels[id] = itemLevelOf(s, id);
  const initPlaceLevels = {};
  for (const id of placeIds) initPlaceLevels[id] = placeLevelOf(s, id);
  const initHolders = Object.fromEntries(
    Object.entries(s.items).map(([id, item]) => [id, item.holder]),
  );
  const prevBeaten = Object.fromEntries(
    actorIds.map((id) => [id, s.actors[id].beatenAt ?? null]),
  );

  const initReadyGuards = new Set(
    guardShields().filter((f) => guardReady(s, f.guard)).map((f) => f.guard),
  );
  const initCrowned = new Set(
    factions().filter((f) => Boolean(guardAuthority(s, f.guard))).map((f) => f.id),
  );
  const verbs = {};
  const targetVerbs = {};
  const movedActors = new Set();
  const isChallenger =
    mode === "split" ? (actor) => splitCastIncludes(actor, salt) : () => true;
  const inTargetAt = (state, id) =>
    targetBrain === "all" ? isChallenger(id) : actorBrainKey(state, id) === targetBrain;
  const inTarget = (id) =>
    targetBrain === "all"
      ? isChallenger(id)
      : brainOf[id] === targetBrain || actorBrainKey(s, id) === targetBrain;

  let targetNonWait = 0;
  let targetTotalActs = 0;
  let allNonWait = 0;

  const hook = weights
    ? {
        weights,
        filter: mode === "split" ? (_s, actor) => isChallenger(actor) : null,
        onChoice: ({ actor, action }) => {
          verbs[action.kind] = (verbs[action.kind] || 0) + 1;
          if (action.kind !== "wait" && action.kind !== "sleep") allNonWait++;
          if (inTargetAt(s, actor)) {
            targetTotalActs++;
            targetVerbs[action.kind] = (targetVerbs[action.kind] || 0) + 1;
            if (action.kind !== "wait" && action.kind !== "sleep") targetNonWait++;
          }
        },
      }
    : null;

  let itemTransfers = 0;
  let knockouts = 0;
  let gateKos = 0;
  let warKos = 0;
  let friendlyKos = 0;
  let gateOpens = 0;
  let voyages = 0;
  let targetCombatWins = 0;
  let targetGateOpens = 0;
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
            if (inTargetAt(s, opener)) targetGateOpens++;
          }
        }
      }
      for (const id of actorIds) {
        const nowPlace = s.actors[id]?.place;
        const prevPlace = before.actors[id]?.place;
        if (nowPlace !== initPlaces[id]) movedActors.add(id);
        if (nowPlace !== prevPlace && (transportPlace(nowPlace) || transportPlace(prevPlace))) {
          voyages++;
        }
        const b = s.actors[id]?.beatenAt ?? null;
        if (b !== prevBeaten[id]) {
          knockouts++;
          if (gatePost(prevPlace)) gateKos++;
          const fight = (before.standoffs || []).find((c) => Object.hasOwn(c.resolve || {}, id));
          const hitter = fight?.hitBy?.[id] ?? fight?.challenger;
          if (hitter && hitter !== id) {
            const isWar = hostile(before, hitter, id);
            if (isWar) warKos++;
            const hf = factions().find((f) => membersOf(before, f).includes(hitter));
            const lf = factions().find((f) => membersOf(before, f).includes(id));
            const sameFac = Boolean(hf && lf && hf.id === lf.id);
            if (sameFac) friendlyKos++;
            else if (inTargetAt(before, hitter) && (isWar || gatePost(prevPlace))) targetCombatWins++;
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
  let oppLevels = 0;
  let oppXp = 0;
  let wantsMet = 0;
  let targetWantsMet = 0;
  let trustDelta = 0;
  let actedActors = 0;
  let targetLevels = 0;
  let targetLevelPts = 0;
  for (const id of actorIds) {
    const endLv = actorEffectiveLevel(s, id);
    const dl = Math.max(0, endLv - initLevels[id]);
    const dx = Math.max(0, (s.actors[id].xp || 0) - initXp[id]);
    if (isChallenger(id)) {
      chalLevels += dl;
      chalXp += dx;
    } else {
      oppLevels += dl;
      oppXp += dx;
    }
    if (inTarget(id)) {
      targetLevels += dl;
      targetLevelPts += tierScaledGain(initLevels[id], endLv, TIER_LEVEL_PTS);
      if (s.actors[id].metTurn > 0) targetWantsMet++;
    }
    if (s.actors[id].metTurn > 0) wantsMet++;
    const nowTrust = Object.values(s.actors[id].trust || {}).reduce((a, b) => a + b, 0);
    trustDelta += nowTrust - initTrust[id];
    if (movedActors.has(id) || s.actors[id].metTurn > 0 || (s.actors[id].talked?.length || 0) > 0)
      actedActors++;
  }

  let itemLifts = 0;
  let raisedRareItems = 0;
  let liftPts = 0;
  for (const id of itemIds) {
    const lv = itemLevelOf(s, id);
    const dl = Math.max(0, lv - initItemLevels[id]);
    itemLifts += dl;
    if (dl > 0) liftPts += tierScaledGain(initItemLevels[id], lv, TIER_LIFT_PTS);
    if (lv >= 11 && initItemLevels[id] < 11) raisedRareItems++;
  }
  let placeLifts = 0;
  let raisedRarePlaces = 0;
  for (const id of placeIds) {
    const lv = placeLevelOf(s, id);
    const dl = Math.max(0, lv - initPlaceLevels[id]);
    placeLifts += dl;
    if (dl > 0) liftPts += tierScaledGain(initPlaceLevels[id], lv, TIER_LIFT_PTS);
    if (lv >= 11 && initPlaceLevels[id] < 11) raisedRarePlaces++;
  }
  const worldLifts = itemLifts + placeLifts;

  const finders = s.ecosystem?.finders || {};
  const allTreasureKeys = s.ecosystem?.treasures || [];
  const allTreasures = allTreasureKeys.length;
  let targetTreasures = 0;
  let treasurePts = 0;
  for (const key of allTreasureKeys) {
    const finder = finders[key];
    if (targetBrain === "all" || (finder && inTarget(finder))) {
      if (finder && inTarget(finder)) targetTreasures++;
      treasurePts += treasureValue(s, key);
    }
  }

  let factionObjective = 0;
  if (targetBrain === "crowned") {
    for (const f of factions()) {
      if (!guardAuthority(s, f.guard)) continue;
      const mood = factionMood(s, f);
      if (mood.wantHeld) factionObjective += 1;
      if (!mood.troubleAt) factionObjective += 1;
      if (guardReady(s, f.guard)) factionObjective += 1;
    }
    factionObjective += targetCombatWins * 2 + targetGateOpens;
  } else if (targetBrain === "uncrowned") {
    for (const f of factions()) {
      if (initCrowned.has(f.id) && guardAuthority(s, f.guard)) continue;
      const mood = factionMood(s, f);
      if (mood.wantHeld) factionObjective += 1.5;
      if (guardAuthority(s, f.guard)) factionObjective += 2;
    }
    factionObjective += targetCombatWins * 2 + targetGateOpens;
  } else if (targetBrain === "all") {
    for (const f of factions()) {
      const mood = factionMood(s, f);
      if (mood.wantHeld) factionObjective += 0.5;
      if (!mood.troubleAt) factionObjective += 0.5;
    }
  }

  const grievances = countActiveGrievances(s, (id) => !humanSet.has(id));
  const turnScale = s.turn > turns ? turns / s.turn : 1;

  const totalActions = Object.values(verbs).reduce((a, b) => a + b, 0);
  const nonWait = totalActions - (verbs.wait || 0) - (verbs.sleep || 0);
  const nonWaitFrac = totalActions > 0 ? nonWait / totalActions : 0;
  const targetActShare = allNonWait > 0 ? targetNonWait / allNonWait : 0;
  const liftPtsAttributed =
    targetBrain === "all" ? liftPts : liftPts * Math.max(0.15, targetActShare);

  const crownedDelta = guardShields().filter(
    (f) => !initReadyGuards.has(f.guard) && guardReady(s, f.guard),
  ).length;
  const maxTargetVerb = Object.values(targetVerbs).reduce((a, b) => Math.max(a, b), 0);
  const collapsePenalty =
    targetTotalActs >= 12 && maxTargetVerb / targetTotalActs > 0.72 ? 250 : 0;
  const friendlyPenalty = 400 * friendlyKos;
  const warBonus =
    250 * warKos +
    120 * targetCombatWins +
    (targetBrain === "uncrowned" ? 400 : 250) * crownedDelta;
  const wantBonus = targetBrain !== "all" ? 40 * targetWantsMet : 0;

  const fitness =
    failedCheck
      ? -1e6
      : (targetLevelPts +
          liftPtsAttributed +
          treasurePts +
          60 * factionObjective +
          warBonus +
          wantBonus -
          friendlyPenalty) *
          turnScale -
        collapsePenalty -
        (targetTotalActs > 4 && targetNonWait / targetTotalActs < 0.12 ? 150 : 0);

  return {
    seed,
    turns: s.turn,
    failedCheck,
    fitness,
    chalLevels,
    chalXp,
    oppLevels,
    oppXp,
    targetLevels,
    itemLifts,
    placeLifts,
    worldLifts,
    raisedRareItems,
    raisedRarePlaces,
    treasures: allTreasures,
    targetTreasures,
    factionObjective,
    voyages,
    wantsMet,
    itemTransfers,
    trustDelta,
    grievances,
    knockouts,
    gateKos,
    warKos,
    friendlyKos,
    gateOpens,
    actedActors,
    nonWaitFrac,
    verbs,
  };
}

parentPort.on("message", (msg) => {
  const { id, spec, seeds, turns, mode, salt, targetBrain, fullGreek } = msg;
  const results = [];
  for (const seed of seeds) {
    results.push(evalRollout({ spec, seed, turns, mode, salt, targetBrain, fullGreek }));
  }
  const n = results.length || 1;
  const avg = (fn) => results.reduce((sum, r) => sum + fn(r), 0) / n;
  const verbs = {};
  for (const r of results) {
    for (const [k, v] of Object.entries(r.verbs)) verbs[k] = (verbs[k] || 0) + v;
  }
  parentPort.postMessage({
    id,
    summary: {
      fitness: avg((r) => r.fitness),
      chalLevels: avg((r) => r.chalLevels),
      chalXp: avg((r) => r.chalXp),
      oppLevels: avg((r) => r.oppLevels),
      oppXp: avg((r) => r.oppXp),
      targetLevels: avg((r) => r.targetLevels),
      itemLifts: avg((r) => r.itemLifts),
      placeLifts: avg((r) => r.placeLifts),
      worldLifts: avg((r) => r.worldLifts),
      treasures: avg((r) => r.treasures),
      targetTreasures: avg((r) => r.targetTreasures),
      factionObjective: avg((r) => r.factionObjective),
      voyages: avg((r) => r.voyages),
      wantsMet: avg((r) => r.wantsMet),
      itemTransfers: avg((r) => r.itemTransfers),
      trustDelta: avg((r) => r.trustDelta),
      grievances: avg((r) => r.grievances),
      knockouts: avg((r) => r.knockouts),
      gateKos: avg((r) => r.gateKos),
      warKos: avg((r) => r.warKos),
      friendlyKos: avg((r) => r.friendlyKos),
      gateOpens: avg((r) => r.gateOpens),
      actedActors: avg((r) => r.actedActors),
      nonWaitFrac: avg((r) => r.nonWaitFrac),
      failedCheck: results.find((r) => r.failedCheck)?.failedCheck || null,
      verbs,
      format: FACTION_BUNDLE_FORMAT,
    },
  });
});
