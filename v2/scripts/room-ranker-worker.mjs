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
import { createOutcomeCounter, withOutcomeTelemetry } from "../card-game/world/outcome-telemetry.mjs";
import { fatesAwake } from "../card-game/world/fate-cards.mjs";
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
  balancedSplit,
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
  fullGreek = true, expandedSchedule = false, swap = false,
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
  const initTrust = {};
  for (const id of actorIds) {
    brainOf[id] = actorBrainKey(s, id);
    initLevels[id] = actorEffectiveLevel(s, id);
    initXp[id] = s.actors[id].xp || 0;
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
  const player = currentActor(s);
  const split = mode === "split" ? balancedSplit(s, salt, swap) : null;
  const eligible = split ? new Set([...split, ...balancedSplit(s, salt, !swap)]) : null;
  const isChallenger = id => id !== player && (!split || split.has(id));
  const inTargetAt = (state, id) =>
    id !== player && (targetBrain === "all" ? isChallenger(id) : actorBrainKey(state, id) === targetBrain);
  const inTarget = (id) => id !== player && (
    targetBrain === "all"
      ? isChallenger(id)
      : brainOf[id] === targetBrain || actorBrainKey(s, id) === targetBrain);

  const hook = { weights, filter: (_s, id) => isChallenger(id), expandedSchedule };
  const acted = new Set();
  const all = createOutcomeCounter(id => id !== player);
  const target = createOutcomeCounter((id, state) => inTargetAt(state, id));
  const observe = (event, state) => {
    if (event.actor && event.actor !== player) acted.add(event.actor);
    all.observe(event);
    target.observe(event, state);
  };

  let itemTransfers = 0;
  let knockouts = 0;
  let gateKos = 0;
  let warKos = 0;
  let friendlyKos = 0;
  let gateOpens = 0;
  let targetCombatWins = 0;
  let targetGateOpens = 0;
  let prevHolders = initHolders;
  const seenGateOpen = new Set();

  let failedCheck = null;
  let loopSteps = 0;
  withOutcomeTelemetry(observe, () => withPlanRanker(hook, () => {
    while (s.turn < turns && loopSteps++ < turns * 2) {
      const actor = currentActor(s);
      const act = plan(s, actor).action;
      if (!act) { failedCheck = "missing action"; break; }
      let res;
      try {
        res = play(s, act, s.revision, actor);
      } catch (err) {
        failedCheck = err?.check || err?.message || "unknown";
        break;
      }
      if (!res.ok) { failedCheck = res.error || "play rejected"; break; }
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
        const prevPlace = before.actors[id]?.place;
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
  }));
  if (s.turn !== turns) failedCheck ??= `incomplete rollout: ${s.turn}/${turns}`;
  const { verbs, acceptedDeals, usefulDeals, reversals, voyages } = all.summary();
  const { verbs: targetVerbs, usefulDeals: targetDeals, reversals: targetReversals } = target.summary();
  const targetTotalActs = Object.values(targetVerbs).reduce((sum, n) => sum + n, 0);
  const targetNonWait = targetTotalActs - (targetVerbs.wait || 0) - (targetVerbs.sleep || 0);
  const targetIntercepts = targetVerbs.intercept || 0;

  let chalLevels = 0;
  let chalXp = 0;
  let oppLevels = 0;
  let oppXp = 0;
  let wantsMet = 0;
  let targetWantsMet = 0;
  let trustDelta = 0;
  let actedActors = 0;
  let targetActedActors = 0;
  let fatesDelivered = 0;
  let targetLevels = 0;
  let targetLevelPts = 0;
  for (const id of actorIds) {
    const endLv = actorEffectiveLevel(s, id);
    const dl = Math.max(0, endLv - initLevels[id]);
    const dx = Math.max(0, (s.actors[id].xp || 0) - initXp[id]);
    if (isChallenger(id)) {
      chalLevels += dl;
      chalXp += dx;
    } else if (eligible?.has(id)) {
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
    if (acted.has(id)) {
      actedActors++;
      if (inTarget(id)) targetActedActors++;
    }
    const a = s.actors[id];
    if (a.curses && Object.keys(a.curses).length) fatesDelivered += Object.keys(a.curses).length;
    if (a.fate) fatesDelivered++;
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
      if (mood.wantHeld) factionObjective += 1.5;
      if (!mood.troubleAt) factionObjective += 1.5;
      if (guardReady(s, f.guard)) factionObjective += 1.5;
    }
    factionObjective += targetCombatWins * 2 + targetGateOpens * 2 + targetIntercepts * 2;
  } else if (targetBrain === "uncrowned") {
    for (const f of factions()) {
      if (initCrowned.has(f.id) && guardAuthority(s, f.guard)) continue;
      const mood = factionMood(s, f);
      if (mood.wantHeld) factionObjective += 2;
      if (guardAuthority(s, f.guard)) factionObjective += 3;
    }
    factionObjective += targetCombatWins * 2.5 + targetGateOpens * 3 + targetIntercepts;
  } else if (targetBrain === "all") {
    for (const f of factions()) {
      const mood = factionMood(s, f);
      if (mood.wantHeld) factionObjective += 0.75;
      if (!mood.troubleAt) factionObjective += 0.75;
    }
  }

  const grievances = countActiveGrievances(s, (id) => !humanSet.has(id));
  const turnScale = s.turn > turns ? turns / s.turn : 1;

  const totalActions = Object.values(verbs).reduce((a, b) => a + b, 0);
  const nonWait = totalActions - (verbs.wait || 0) - (verbs.sleep || 0);
  const nonWaitFrac = totalActions > 0 ? nonWait / totalActions : 0;
  const targetActShare = nonWait > 0 ? targetNonWait / nonWait : 0;
  const liftPtsAttributed =
    targetBrain === "all" ? liftPts : liftPts * Math.max(0.15, targetActShare);

  const crownedDelta = guardShields().filter(
    (f) => !initReadyGuards.has(f.guard) && guardReady(s, f.guard),
  ).length;
  const maxTargetVerb = Object.values(targetVerbs).reduce((a, b) => Math.max(a, b), 0);
  const collapsePenalty =
    targetTotalActs >= 12 && maxTargetVerb / targetTotalActs > 0.72 ? 250 : 0;
  const friendlyPenalty = 400 * friendlyKos;
  const ecoScale = targetBrain === "crowned" || targetBrain === "uncrowned" ? 0.65 : 1;
  const factionWeight =
    targetBrain === "uncrowned" ? 450 : targetBrain === "crowned" ? 400 : 180;
  const warBonus =
    (targetBrain === "uncrowned" ? 350 : 250) * warKos +
    (targetBrain === "uncrowned" ? 350 : 180) * targetCombatWins +
    (targetBrain === "uncrowned" ? 2500 : targetBrain === "crowned" ? 900 : 800) * crownedDelta +
    (targetBrain === "uncrowned" ? 600 : targetBrain === "crowned" ? 350 : 250) *
      (targetBrain === "all" ? gateOpens : targetGateOpens);
  const wantBonus =
    (targetBrain === "all" ? 50 : 40) * (targetBrain === "all" ? wantsMet : targetWantsMet);
  const breadthBonus =
    (targetBrain === "all" ? 80 : 110) * (targetBrain === "all" ? actedActors : targetActedActors);
  const dealBonus =
    (targetBrain === "all" ? 80 : 130) *
    (targetBrain === "all" ? usefulDeals : targetDeals);
  const reversalPenalty =
    (targetBrain === "all" ? 120 : 160) *
    (targetBrain === "all" ? reversals : targetReversals);
  const voyageBonus = targetBrain === "natural" || targetBrain === "all" ? 90 * voyages : 0;
  const dramaBonus = (fatesAwake(s) ? 600 : 0) + 120 * fatesDelivered;
  const netTransfers = Math.max(0, itemTransfers - reversals * 2);
  const askChurnPenalty =
    6 * Math.max(0, ((targetBrain === "all" ? verbs : targetVerbs).ask || 0) - netTransfers * 1.5);

  const fitness =
    failedCheck
      ? -1e6
      : (targetLevelPts +
          ecoScale * (liftPtsAttributed + treasurePts) +
          factionWeight * factionObjective +
          warBonus +
          wantBonus +
          breadthBonus +
          dealBonus +
          voyageBonus +
          dramaBonus -
          askChurnPenalty -
          reversalPenalty -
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
    voyages, acceptedDeals, usefulDeals, reversals,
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
  const { id, seeds, mode } = msg;
  const results = [];
  for (const seed of seeds) {
    results.push(evalRollout({ ...msg, seed }));
    if (mode === "split") results.push(evalRollout({ ...msg, seed, swap: true }));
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
      usefulDeals: avg(r => r.usefulDeals),
      acceptedDeals: avg(r => r.acceptedDeals),
      reversals: avg(r => r.reversals),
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
