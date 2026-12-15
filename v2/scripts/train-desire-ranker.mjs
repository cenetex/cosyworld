#!/usr/bin/env node
import { readFileSync, writeFileSync } from "node:fs";
import { cpus } from "node:os";
import { fileURLToPath, pathToFileURL } from "node:url";
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import { createWorld, currentActor, itemPlace, places, plan, play, things, validateWorld } from "../card-game/world.mjs";
import { dispatchShared } from "../card-game/shared-world.mjs";
import { packOf } from "../card-game/pack-registry.mjs";
import { actorEffectiveLevel, itemLevelOf, placeLevelOf } from "../card-game/world/ecosystem.mjs";
import { withOutcomeTelemetry } from "../card-game/world/outcome-telemetry.mjs";
import {
  DESIRE_BRAIN_KEYS, DESIRE_BUNDLE_FORMAT, DESIRE_PARAM_COUNT,
  actorRoleKey, createDesireRankerHook, desireBundleChecksum, deserializeDesireWeights,
  serializeDesireBundle, snapDesireParams, withDesireRanker,
} from "../card-game/world/desire-ranker.mjs";

const KINDS = ["avatar", "item", "place"];
const itemIds = Object.keys(things), placeIds = Object.keys(places);
const mapObj = (keys, fn) => Object.fromEntries(keys.map((k) => [k, fn(k)]));
const packIdOf = (id) => packOf(id)?.id ?? places[id]?.packId ?? things[id]?.packId ?? "core";
const roleOf = (k) => (k?.includes(":") ? k.split(":")[1] : k);
const defaultOut = fileURLToPath(new URL("../card-game/world/desire-ranker-weights.json", import.meta.url));
const METRICS = ["fitness", "avatarLevels", "itemLevels", "placeLevels", "wantsMet", "treasures", "itemDoneUnique", "placeDoneUnique", "itemCrossPack", "playerNear", "refusals", "mythicScore"];
const unsnapDesireParams = (w) => {
  const out = new Float64Array(DESIRE_PARAM_COUNT); let k = 0;
  for (let i = 0; i < w.w1.length; i++, k++) out[k] = w.w1[i] / 64;
  for (let j = 0; j < w.b1.length; j++, k++) out[k] = w.b1[j] / 512;
  for (let j = 0; j < w.w2.length; j++, k++) out[k] = w.w2[j] / 64;
  out[k] = (w.b2 || 0) / 512;
  return out;
};
const buildBundle = (paramMap) => {
  const brains = mapObj(DESIRE_BRAIN_KEYS, (k) => snapDesireParams(paramMap[k]));
  return { format: DESIRE_BUNDLE_FORMAT, brains, default: brains["avatar:natural"] };
};

function resolveHook(spec, overrideBrain, overrideParams) {
  if (!spec || spec.kind === "baseline") return null;
  if (spec.kind === "shared") return createDesireRankerHook(buildBundle(mapObj(DESIRE_BRAIN_KEYS, (k) => spec.params[k.split(":")[0]])));
  const b = spec.kind === "bundle" ? spec.bundle : spec, ob = spec.overrideBrain ?? overrideBrain, op = spec.overrideParams ?? overrideParams;
  return createDesireRankerHook(deserializeDesireWeights(b), ob ? { overrideBrain: ob, overrideWeights: snapDesireParams(op) } : {});
}

function scoreTarget(targetBrain, m) {
  if (m.failedCheck || (m.human && (!m.harbor || !m.caller))) return -1e6;
  const eco = 80 * m.itemLevels + 80 * m.placeLevels + 20 * m.itemDoneUnique + 20 * m.placeDoneUnique + 60 * m.itemCrossPack;
  const hAdj = m.human ? 25 * (m.playerNear || 0) - 15 * (m.refusals || 0) : 0;
  const myth = m.mythicScore || 0;
  if (targetBrain === "all") return 40 * m.avatarLevels + eco + 30 * m.wantsMet + 50 * m.treasures + hAdj + myth;
  const [kind, role] = targetBrain.split(":"), rLv = m.roleLevels[role] || 0;
  if (kind === "avatar") return 120 * rLv + 30 * m.avatarLevels + 45 * m.wantsMet + 50 * m.treasures + 0.5 * eco + hAdj + myth;
  if (kind === "item") return 110 * m.itemLevels + 35 * m.itemDoneUnique + 90 * m.itemCrossPack + 50 * m.treasures + 30 * rLv + 25 * m.placeLevels + hAdj + myth;
  return 110 * m.placeLevels + 35 * m.placeDoneUnique + 50 * m.treasures + 50 * rLv + 25 * m.itemLevels + hAdj + myth;
}

const snapInit = (s, skip, actorIds = Object.keys(s.actors).filter((id) => id !== skip)) =>
  ({ actorIds, actorLv: mapObj(actorIds, (id) => actorEffectiveLevel(s, id)), itemLv: mapObj(itemIds, (id) => itemLevelOf(s, id)), placeLv: mapObj(placeIds, (id) => placeLevelOf(s, id)), itemPack: mapObj(itemIds, (id) => packIdOf(itemPlace(s, id) ?? id)), anchors: Object.keys(s.mythic?.odyssey?.anchors || {}).length, holds: Object.keys(s.mythic?.odyssey?.holds || {}).length });

function scoreRollout(s, init, targetBrain, extra) {
  let avatarLevels = 0, itemLevels = 0, itemCrossPack = 0, placeLevels = 0, nearLv = 0;
  const roleLevels = { natural: 0, crowned: 0, uncrowned: 0 }, { visits, nearWants = 0, wantsMet = 0, refusals = 0, harbor = true, caller = true, human = false, failedCheck = null } = extra;
  for (const id of init.actorIds) { const dl = Math.max(0, actorEffectiveLevel(s, id) - init.actorLv[id]); if (dl > 0) { avatarLevels += dl; const r = roleOf(actorRoleKey(s, id)); if (Object.hasOwn(roleLevels, r)) roleLevels[r] += dl; } }
  for (const id of itemIds) { const dl = Math.max(0, itemLevelOf(s, id) - init.itemLv[id]), cur = itemPlace(s, id); itemLevels += dl; if (cur && packIdOf(cur) !== init.itemPack[id]) itemCrossPack++; if (dl > 0 && visits?.[cur]) nearLv += dl; }
  for (const id of placeIds) { const dl = Math.max(0, placeLevelOf(s, id) - init.placeLv[id]); placeLevels += dl; if (dl > 0 && visits?.[id]) nearLv += dl; }
  const itemDoneUnique = new Set(Object.values(s.ecosystem?.itemDone || {}).flat()).size, placeDoneUnique = new Set(Object.values(s.ecosystem?.placeDone || {}).flat()).size;
  const anchorsCleared = Math.max(0, (init.anchors || 0) - Object.keys(s.mythic?.odyssey?.anchors || {}).length);
  const holdsReleased = Math.max(0, (init.holds || 0) - Object.keys(s.mythic?.odyssey?.holds || {}).length);
  const oathHits = s.mythic?.oaths?.grievances?.length ?? 0;
  const wrathHits = Object.keys(s.mythic?.wrath?.withdrawn || {}).length + Object.keys(s.mythic?.wrath?.vengeance || {}).length + Object.keys(s.mythic?.wrath?.ransom || {}).length;
  const tributeHits = Object.values(s.mythic?.labyrinth?.tributes || {}).filter((t) => t.lastTurn > 0).length;
  const mythicScore = 100 * (anchorsCleared + holdsReleased) + 40 * (oathHits + wrathHits + tributeHits);
  const m = { avatarLevels, itemLevels, placeLevels, wantsMet, treasures: s.ecosystem?.treasures?.length ?? 0, itemDoneUnique, placeDoneUnique, itemCrossPack, roleLevels, playerNear: nearWants + nearLv, refusals, mythicScore, harbor, caller, human, failedCheck };
  return { ...m, fitness: scoreTarget(targetBrain, m) };
}

function evalRollout({ spec, seed, turns, targetBrain = "all" }) {
  let s = createWorld({ seed, packScopes: { "greek-drama": "full" } });
  const init = snapInit(s, currentActor(s));
  let wantsMet = 0, lastSeq = s.eventSeq ?? 0, failedCheck = null, steps = 0;
  withDesireRanker(resolveHook(spec), () => {
    while (s.turn < turns && steps++ < turns * 2) {
      const actor = currentActor(s), act = plan(s, actor).action;
      if (!act) { failedCheck = "missing action"; break; }
      try {
        const res = play(s, act, s.revision, actor);
        if (!res.ok) { failedCheck = res.error || "play rejected"; break; }
        s = res.state;
      } catch (err) { failedCheck = err?.check || err?.message || "play error"; break; }
      for (const e of s.log || []) if (e.seq > lastSeq && e.verb === "want_met") wantsMet++;
      lastSeq = s.eventSeq ?? lastSeq;
    }
  });
  if (!failedCheck) { try { validateWorld(s); } catch (err) { failedCheck = err?.message || "validate failed"; } }
  if (s.turn !== turns) failedCheck ??= `incomplete:${s.turn}/${turns}`;
  return scoreRollout(s, init, targetBrain, { wantsMet, failedCheck });
}

function runHumanEpisode(seed, turns = 96, bundle = null, overrideBrain = null, overrideParams = null, targetBrain = "all") {
  let r, init = null, failedCheck = null, wantsMet = 0, refusals = 0, lastSeq = 0;
  const seat = { actor: "vale", claimed: ["vale"], present: ["vale"] }, seen = new Set(), visits = {}, wantPlaces = [];
  const send = (op, args = {}) => { const next = dispatchShared({ ...seat, world: r.world, op, ...args }); if (!next.ok) throw new Error(`${seed} ${op} ${next.error}`); if (op === "view") r.actions = next.actions; else if (op !== "validate") r = next; };
  const hold = (item) => { send("hold", { choice: { item, revision: r.world.revision } }); send("view"); };
  const observe = (ev) => { if (ev.actor && ev.actor !== "vale" && ev.accepted === false) refusals++; };
  withDesireRanker(resolveHook(bundle, overrideBrain, overrideParams), () => {
    try {
      r = dispatchShared({ op: "create", history: true, seed }); if (!r.ok) throw new Error(r.error || "create failed");
      init = snapInit(r.world, "vale"); lastSeq = r.world.eventSeq ?? 0; const start = r.world.turn; hold(null);
      for (let i = 0; i < turns; i++) {
        const here = r.world.actors.vale.place, find = (k) => r.actions.find((a) => a.key === k);
        visits[here] = (visits[here] || 0) + 1;
        let action = r.actions.find((a) => a.kind === "talk" && !seen.has(a.target)) || r.actions.filter((a) => a.kind === "move" && !a.item).sort((a, b) => (visits[a.target] || 0) - (visits[b.target] || 0))[0] || r.actions.find((a) => a.kind === "wait" && !a.sleep && !a.guards);
        if (i === 0) action = find("move:vale::pond");
        else if (i === 1) action = find("talk:vale::moth");
        else if (i === 2 && find("ask:vale:cloth:moth")) action = find("ask:vale:cloth:moth");
        else if (i <= 3 && here === "pond" && r.world.items.lamp.holder === "vale") { hold("lamp"); action = find("drop:vale:lamp:pond"); }
        else if (i <= 10 && here === "pond") action = find("move:vale::greek-ship") || action;
        else if (i <= 10 && here === "greek-ship") action = find("move:vale::greek-harbor") || find("course:vale::greek-harbor") || find("wait:vale::");
        if (!action) throw new Error(`missing action ${seed}/${i}`);
        if (action.kind === "talk") seen.add(action.target);
        withOutcomeTelemetry(observe, () => send("play", { action }));
        if (r.world.turn !== start + i + 1) throw new Error(`incomplete:${r.world.turn - start}/${turns}`);
        for (const e of r.world.log || []) if (e.seq > lastSeq && e.verb === "want_met") { wantsMet++; if (e.locationId) wantPlaces.push(e.locationId); }
        lastSeq = r.world.eventSeq ?? lastSeq;
        if (i === 1) {
          const p = r.world.knowledge.pending.find((x) => x.speaker === "moth" && x.listener === "vale" && x.factId === "quest:keeper:pond");
          if (!p) throw new Error("missing moth disclosure");
          send("speech", { lines: [{ actorId: p.speaker, text: r.world.knowledge.facts[p.factId].text, disclosed: { speaker: p.speaker, listener: p.listener, factId: p.factId, eventSeq: p.eventSeq } }] }); send("view");
        }
      }
      send("validate");
    } catch (err) { failedCheck = err?.check || err?.message || "human error"; }
  });
  if (r?.world?.actors?.vale?.place) visits[r.world.actors.vale.place] = (visits[r.world.actors.vale.place] || 0) + 1;
  const harbor = Boolean(visits["greek-harbor"]), caller = r?.world?.actors?.keeper?.completedQuest?.by ?? null;
  if (!harbor) failedCheck ??= "no harbor"; if (!caller) failedCheck ??= "no caller";
  return init ? scoreRollout(r.world, init, targetBrain, { wantsMet, failedCheck, visits, nearWants: wantPlaces.filter((p) => visits[p]).length, refusals, harbor, caller, human: true }) : { ...mapObj(METRICS, () => 0), roleLevels: { natural: 0, crowned: 0, uncrowned: 0 }, harbor: false, caller: null, human: true, failedCheck, fitness: -1e6 };
}

function createPool(count) {
  const workers = Array.from({ length: count }, () => new Worker(new URL(import.meta.url), { workerData: { desireWorker: true } }));
  let nextId = 1;
  const runBatch = (jobs) => !jobs.length ? Promise.resolve([]) : new Promise((resolve, reject) => {
    const results = new Array(jobs.length);
    let cursor = 0, done = 0;
    const cleanup = () => workers.forEach((w) => w.off("error", onError));
    const onError = (err) => { cleanup(); reject(err); };
    const dispatch = (w) => {
      if (cursor >= jobs.length) return;
      const idx = cursor++, id = nextId++;
      const onMsg = (msg) => {
        if (msg.id !== id) return;
        w.off("message", onMsg);
        results[idx] = msg.summary;
        if (++done === jobs.length) { cleanup(); resolve(results); } else dispatch(w);
      };
      w.on("message", onMsg);
      w.postMessage({ id, ...jobs[idx] });
    };
    workers.forEach((w) => { w.on("error", onError); dispatch(w); });
  });
  return { runBatch, close: () => Promise.all(workers.map((w) => w.terminate())) };
}

function makeRng(seed) {
  let state = (seed | 0) ^ 0x6d2b79f5;
  const next = () => ((state = (Math.imul(state, 1664525) + 1013904223) >>> 0) + 0.5) / 4294967296;
  const g = () => Math.sqrt(-2 * Math.log(Math.max(1e-7, next()))) * Math.cos(2 * Math.PI * next());
  return { vec: (scale = 1) => Float64Array.from({ length: DESIRE_PARAM_COUNT }, () => g() * scale) };
}

const makeAdam = () => ({ m: new Float64Array(DESIRE_PARAM_COUNT), v: new Float64Array(DESIRE_PARAM_COUNT), step: 0 });
const shiftVec = (v, eps, s) => v.map((x, i) => x + s * eps[i]);
function applyEsStep(theta, adam, fits, noises, pop, stepSigma, stepLr) {
  const mean = fits.reduce((a, b) => a + b, 0) / fits.length;
  const std = Math.sqrt(fits.reduce((a, f) => a + (f - mean) ** 2, 0) / fits.length) || 0;
  if (std <= 1e-6) return mean;
  const grad = new Float64Array(DESIRE_PARAM_COUNT);
  for (let k = 0; k < pop; k++) {
    const diff = ((fits[2 * k] - fits[2 * k + 1]) / std) / (2 * pop * stepSigma);
    for (let i = 0; i < DESIRE_PARAM_COUNT; i++) grad[i] += diff * noises[k][i];
  }
  adam.step++;
  const mCorr = 1 - Math.pow(0.85, adam.step), vCorr = 1 - Math.pow(0.99, adam.step);
  for (let i = 0; i < DESIRE_PARAM_COUNT; i++) {
    const g = grad[i] - 0.002 * theta[i];
    adam.m[i] = 0.85 * adam.m[i] + 0.15 * g;
    adam.v[i] = 0.99 * adam.v[i] + 0.01 * g * g;
    theta[i] = Math.max(-2.2, Math.min(2.2, theta[i] + (stepLr * (adam.m[i] / mCorr)) / (Math.sqrt(adam.v[i] / vCorr) + 1e-8)));
  }
  return mean;
}

const fmtRow = (label, r) =>
  `${label.padEnd(9)} fit=${r.fitness.toFixed(1).padStart(7)} avLv=${r.avatarLevels.toFixed(2)} itLv=${r.itemLevels.toFixed(2)} plLv=${r.placeLevels.toFixed(2)} want=${r.wantsMet.toFixed(2)} treas=${r.treasures.toFixed(2)} myth=${(r.mythicScore || 0).toFixed(1)} itUniq=${r.itemDoneUnique.toFixed(1)} plUniq=${r.placeDoneUnique.toFixed(1)} xPack=${r.itemCrossPack.toFixed(2)}${r.playerNear || r.refusals ? ` near=${r.playerNear.toFixed(1)} ref=${r.refusals.toFixed(1)}` : ""}`;

async function main() {
  const args = process.argv.slice(2), arg = (f, d) => (args.includes(f) ? args[args.indexOf(f) + 1] : d);
  const gens = Number(arg("--gens", 8)), rounds = Number(arg("--rounds", 3)), pop = Number(arg("--pop", 10));
  const turns = Number(arg("--turns", 96)), sigma = Number(arg("--sigma", 0.3)), lr = Number(arg("--lr", 0.16));
  const human = !args.includes("--no-human") && arg("--human", "true") !== "false", asH = (seed) => ({ human: true, seed });
  const workers = Math.max(1, Number(arg("--workers", Math.min(14, cpus().length)))), outPath = arg("--out", defaultOut);
  const warmPath = arg("--warm-start", null);
  const trainSeeds = [101, 202, 303, 404, 505, 606, 707, 808], valSeeds = [1001, 1002, 1003, 1004, 1005, 1006], holdoutSeeds = [41011, 41012, 41013, 41014, 41015, 41016];
  const humanTrainSeeds = [32010, 32011, 32012, 32013, 32014, 32015, 32016, 32017], humanValSeeds = [32004, 32005, 32006, 32007], humanHoldoutSeeds = [32000, 32001, 32002, 32003];
  const pairSeeds = (i) => human ? [trainSeeds[(i - 1) % trainSeeds.length], asH(humanTrainSeeds[(i - 1) % humanTrainSeeds.length])] : [trainSeeds[(i * 2 - 2) % trainSeeds.length], trainSeeds[(i * 2 - 1) % trainSeeds.length]];
  const started = Date.now(), rng = makeRng(20261215), pool = createPool(workers);
  console.log(`[desire-train] format=${DESIRE_BUNDLE_FORMAT} params=${DESIRE_PARAM_COUNT} brains=${DESIRE_BRAIN_KEYS.length} gens=${gens} rounds=${rounds} pop=${pop} turns=${turns} human=${human} warm=${Boolean(warmPath)} workers=${workers}`);
  try {
    let paramMap;
    if (warmPath) {
      const loaded = deserializeDesireWeights(JSON.parse(readFileSync(warmPath, "utf8")));
      paramMap = mapObj(DESIRE_BRAIN_KEYS, (k) => unsnapDesireParams(loaded.brains[k] || loaded.default));
    } else {
      const base = mapObj(KINDS, () => rng.vec(0.08)), baseAdam = mapObj(KINDS, makeAdam);
      let bestBase = mapObj(KINDS, (k) => new Float64Array(base[k])), bestBaseFit = -Infinity;
      for (let gen = 1; gen <= gens; gen++) {
        const seeds = pairSeeds(gen), noises = mapObj(KINDS, () => []), jobs = [];
        for (let k = 0; k < pop; k++) {
          const plus = {}, minus = {};
          for (const kind of KINDS) { const eps = rng.vec(1); noises[kind].push(eps); plus[kind] = shiftVec(base[kind], eps, sigma); minus[kind] = shiftVec(base[kind], eps, -sigma); }
          jobs.push({ spec: { kind: "shared", params: plus }, seeds, turns, targetBrain: "all" }, { spec: { kind: "shared", params: minus }, seeds, turns, targetBrain: "all" });
        }
        const res = await pool.runBatch(jobs), fits = res.map((r) => r.fitness);
        const mean = KINDS.reduce((_, kind) => applyEsStep(base[kind], baseAdam[kind], fits, noises[kind], pop, sigma, lr), 0);
        const fails = res.filter((r) => r.failedCheck).map((r) => r.failedCheck);
        console.log(`[stage-1 ${gen}/${gens}] mean=${mean.toFixed(1)} ${fmtRow("best", res[fits.indexOf(Math.max(...fits))])}${fails.length ? ` fails=${fails.length}(${fails[0]})` : ""}`);
        if (gen % 2 === 0 || gen === gens) {
          const [val] = await pool.runBatch([{ spec: { kind: "shared", params: base }, seeds: human ? [...valSeeds, ...humanValSeeds.map(asH)] : valSeeds, turns, targetBrain: "all" }]);
          console.log(`  [val] ${fmtRow("base", val)}${val.failedCheck ? ` FAIL=${val.failedCheck}` : ""}`);
          if (!val.failedCheck && val.fitness > bestBaseFit) { bestBaseFit = val.fitness; bestBase = mapObj(KINDS, (k) => new Float64Array(base[k])); }
        }
      }
      paramMap = mapObj(DESIRE_BRAIN_KEYS, (k) => new Float64Array(bestBase[k.split(":")[0]]));
    }
    const adamMap = mapObj(DESIRE_BRAIN_KEYS, makeAdam);
    const coevSigma = sigma * 0.7, coevLr = lr * 0.65;
    for (let round = 1; round <= rounds; round++) {
      const seeds = pairSeeds(round);
      for (const brainKey of DESIRE_BRAIN_KEYS) {
        const curBundle = serializeDesireBundle(buildBundle(paramMap)), theta = paramMap[brainKey], noises = [], jobs = [];
        for (let k = 0; k < pop; k++) {
          const eps = rng.vec(1); noises.push(eps);
          jobs.push(
            { spec: { kind: "bundle", bundle: curBundle, overrideBrain: brainKey, overrideParams: shiftVec(theta, eps, coevSigma) }, seeds, turns, targetBrain: brainKey },
            { spec: { kind: "bundle", bundle: curBundle, overrideBrain: brainKey, overrideParams: shiftVec(theta, eps, -coevSigma) }, seeds, turns, targetBrain: brainKey },
          );
        }
        const res = await pool.runBatch(jobs), fits = res.map((r) => r.fitness);
        const mean = applyEsStep(theta, adamMap[brainKey], fits, noises, pop, coevSigma, coevLr);
        const top = res[fits.indexOf(Math.max(...fits))];
        console.log(`[coev r${round}/${rounds} ${brainKey.padEnd(16)}] mean=${mean.toFixed(1)} best=${top.fitness.toFixed(1)} itLv=${top.itemLevels.toFixed(1)} plLv=${top.placeLevels.toFixed(1)} xPack=${top.itemCrossPack.toFixed(1)}`);
      }
    }
    const finalBundle = buildBundle(paramMap), preview = serializeDesireBundle(finalBundle);
    const holdoutRes = await pool.runBatch([
      { spec: { kind: "baseline" }, seeds: holdoutSeeds, turns, targetBrain: "all" },
      { spec: { kind: "bundle", bundle: preview }, seeds: holdoutSeeds, turns, targetBrain: "all" },
      ...(human ? [{ spec: { kind: "baseline" }, seeds: humanHoldoutSeeds.map(asH), turns, targetBrain: "all" }, { spec: { kind: "bundle", bundle: preview }, seeds: humanHoldoutSeeds.map(asH), turns, targetBrain: "all" }] : []),
    ]);
    const [baseVal, trainedVal, baseHuman, trainedHuman] = holdoutRes;
    for (const r of holdoutRes) if (r.failedCheck || !Number.isFinite(r.fitness)) throw new Error(r.failedCheck || "Invalid holdout");
    const elapsedSec = Number(((Date.now() - started) / 1000).toFixed(1));
    const artifact = serializeDesireBundle(finalBundle, { trainedAt: new Date().toISOString(), elapsedSec, gens, rounds, pop, turns, human, trainSeeds, valSeeds, holdoutSeeds, ...(human ? { humanTrainSeeds, humanValSeeds, humanHoldoutSeeds } : {}), validation: { baseline: baseVal, trained: trainedVal, ...(human ? { humanBaseline: baseHuman, humanTrained: trainedHuman } : {}) } });
    writeFileSync(outPath, `${JSON.stringify(artifact)}\n`);
    console.log(`\n=== Holdout Summary (${holdoutSeeds.length} full-world${human ? ` + ${humanHoldoutSeeds.length} human` : ""} seeds, ${turns} turns) ===\n${fmtRow("baseline", baseVal)}\n${fmtRow("trained", trainedVal)}${human ? `\n${fmtRow("base-hum", baseHuman)}\n${fmtRow("trn-hum", trainedHuman)}` : ""}`);
    console.log(`[done] saved ${DESIRE_BRAIN_KEYS.length}-brain desire bundle to ${outPath} (checksum=${desireBundleChecksum(finalBundle)}) in ${elapsedSec}s`);
  } finally { await pool.close(); }
}

if (!isMainThread && workerData?.desireWorker) {
  parentPort.on("message", (msg) => {
    const results = msg.seeds.map((x) => (x?.human ? runHumanEpisode(x.seed, msg.turns, msg.spec, null, null, msg.targetBrain) : evalRollout({ ...msg, seed: x }))), n = results.length || 1;
    const summary = mapObj(METRICS, (k) => results.reduce((sum, r) => sum + r[k], 0) / n);
    summary.failedCheck = results.find((r) => r.failedCheck)?.failedCheck || null;
    parentPort.postMessage({ id: msg.id, summary });
  });
} else if (isMainThread && process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => { console.error(err); process.exit(1); });
}
