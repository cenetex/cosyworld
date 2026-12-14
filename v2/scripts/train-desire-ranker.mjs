#!/usr/bin/env node
import { writeFileSync } from "node:fs";
import { cpus } from "node:os";
import { fileURLToPath, pathToFileURL } from "node:url";
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import { createWorld, currentActor, itemPlace, places, plan, play, things, validateWorld } from "../card-game/world.mjs";
import { packOf } from "../card-game/pack-registry.mjs";
import { actorEffectiveLevel, itemLevelOf, placeLevelOf } from "../card-game/world/ecosystem.mjs";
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
const METRICS = ["fitness", "avatarLevels", "itemLevels", "placeLevels", "wantsMet", "treasures", "itemDoneUnique", "placeDoneUnique", "itemCrossPack"];
const buildBundle = (paramMap) => {
  const brains = mapObj(DESIRE_BRAIN_KEYS, (k) => snapDesireParams(paramMap[k]));
  return { format: DESIRE_BUNDLE_FORMAT, brains, default: brains["avatar:natural"] };
};

function resolveHook(spec) {
  if (!spec || spec.kind === "baseline") return null;
  if (spec.kind === "shared") return createDesireRankerHook(buildBundle(mapObj(DESIRE_BRAIN_KEYS, (k) => spec.params[k.split(":")[0]])));
  const opts = spec.overrideBrain ? { overrideBrain: spec.overrideBrain, overrideWeights: snapDesireParams(spec.overrideParams) } : {};
  return createDesireRankerHook(deserializeDesireWeights(spec.bundle), opts);
}

function scoreTarget(targetBrain, m) {
  if (m.failedCheck) return -1e6;
  const eco = 80 * m.itemLevels + 80 * m.placeLevels + 20 * m.itemDoneUnique + 20 * m.placeDoneUnique + 35 * m.itemCrossPack;
  if (targetBrain === "all") return 40 * m.avatarLevels + eco + 30 * m.wantsMet + 50 * m.treasures;
  const [kind, role] = targetBrain.split(":"), rLv = m.roleLevels[role] || 0;
  if (kind === "avatar") return 120 * rLv + 30 * m.avatarLevels + 45 * m.wantsMet + 50 * m.treasures + 0.5 * eco;
  if (kind === "item") return 110 * m.itemLevels + 35 * m.itemDoneUnique + 50 * m.itemCrossPack + 50 * m.treasures + 30 * rLv + 25 * m.placeLevels;
  return 110 * m.placeLevels + 35 * m.placeDoneUnique + 50 * m.treasures + 50 * rLv + 25 * m.itemLevels;
}

function evalRollout({ spec, seed, turns, targetBrain = "all" }) {
  let s = createWorld({ seed, packScopes: { "greek-drama": "full" } });
  const actorIds = Object.keys(s.actors).filter((id) => id !== currentActor(s));
  const initActorLv = mapObj(actorIds, (id) => actorEffectiveLevel(s, id));
  const initItemLv = mapObj(itemIds, (id) => itemLevelOf(s, id));
  const initPlaceLv = mapObj(placeIds, (id) => placeLevelOf(s, id));
  const initItemPack = mapObj(itemIds, (id) => packIdOf(itemPlace(s, id) ?? id));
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
  let avatarLevels = 0, itemLevels = 0, itemCrossPack = 0, placeLevels = 0;
  const roleLevels = { natural: 0, crowned: 0, uncrowned: 0 };
  for (const id of actorIds) {
    const dl = Math.max(0, actorEffectiveLevel(s, id) - initActorLv[id]);
    if (dl > 0) { avatarLevels += dl; const r = roleOf(actorRoleKey(s, id)); if (Object.hasOwn(roleLevels, r)) roleLevels[r] += dl; }
  }
  for (const id of itemIds) {
    itemLevels += Math.max(0, itemLevelOf(s, id) - initItemLv[id]);
    const cur = itemPlace(s, id);
    if (cur && packIdOf(cur) !== initItemPack[id]) itemCrossPack++;
  }
  for (const id of placeIds) placeLevels += Math.max(0, placeLevelOf(s, id) - initPlaceLv[id]);
  const itemDoneUnique = new Set(Object.values(s.ecosystem?.itemDone || {}).flat()).size;
  const placeDoneUnique = new Set(Object.values(s.ecosystem?.placeDone || {}).flat()).size;
  const m = { avatarLevels, itemLevels, placeLevels, wantsMet, treasures: s.ecosystem?.treasures?.length ?? 0, itemDoneUnique, placeDoneUnique, itemCrossPack, roleLevels, failedCheck };
  return { ...m, fitness: scoreTarget(targetBrain, m) };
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
  `${label.padEnd(9)} fit=${r.fitness.toFixed(1).padStart(7)} avLv=${r.avatarLevels.toFixed(2)} itLv=${r.itemLevels.toFixed(2)} plLv=${r.placeLevels.toFixed(2)} want=${r.wantsMet.toFixed(2)} treas=${r.treasures.toFixed(2)} itUniq=${r.itemDoneUnique.toFixed(1)} plUniq=${r.placeDoneUnique.toFixed(1)} xPack=${r.itemCrossPack.toFixed(2)}`;

async function main() {
  const args = process.argv.slice(2), arg = (f, d) => (args.includes(f) ? args[args.indexOf(f) + 1] : d);
  const gens = Number(arg("--gens", 6)), rounds = Number(arg("--rounds", 2)), pop = Number(arg("--pop", 10));
  const turns = Number(arg("--turns", 96)), sigma = Number(arg("--sigma", 0.3)), lr = Number(arg("--lr", 0.16));
  const workers = Math.max(1, Number(arg("--workers", Math.min(14, cpus().length)))), outPath = arg("--out", defaultOut);
  const trainSeeds = [101, 202, 303, 404, 505, 606, 707, 808], valSeeds = [1001, 1002, 1003, 1004, 1005, 1006], holdoutSeeds = [41011, 41012, 41013, 41014, 41015, 41016];
  const pairSeeds = (i) => [trainSeeds[(i * 2 - 2) % trainSeeds.length], trainSeeds[(i * 2 - 1) % trainSeeds.length]];
  const started = Date.now(), rng = makeRng(20261214), pool = createPool(workers);
  console.log(`[desire-train] format=${DESIRE_BUNDLE_FORMAT} params=${DESIRE_PARAM_COUNT} brains=${DESIRE_BRAIN_KEYS.length} gens=${gens} rounds=${rounds} pop=${pop} turns=${turns} workers=${workers}`);
  try {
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
      console.log(`[stage-1 ${gen}/${gens}] mean=${mean.toFixed(1)} ${fmtRow("best", res[fits.indexOf(Math.max(...fits))])}`);
      if (gen % 2 === 0 || gen === gens) {
        const [val] = await pool.runBatch([{ spec: { kind: "shared", params: base }, seeds: valSeeds, turns, targetBrain: "all" }]);
        console.log(`  [val] ${fmtRow("base", val)}${val.failedCheck ? ` FAIL=${val.failedCheck}` : ""}`);
        if (!val.failedCheck && val.fitness > bestBaseFit) { bestBaseFit = val.fitness; bestBase = mapObj(KINDS, (k) => new Float64Array(base[k])); }
      }
    }
    const paramMap = mapObj(DESIRE_BRAIN_KEYS, (k) => new Float64Array(bestBase[k.split(":")[0]])), adamMap = mapObj(DESIRE_BRAIN_KEYS, makeAdam);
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
    const [baseVal, trainedVal] = await pool.runBatch([
      { spec: { kind: "baseline" }, seeds: holdoutSeeds, turns, targetBrain: "all" },
      { spec: { kind: "bundle", bundle: preview }, seeds: holdoutSeeds, turns, targetBrain: "all" },
    ]);
    for (const r of [baseVal, trainedVal]) if (r.failedCheck || !Number.isFinite(r.fitness)) throw new Error(r.failedCheck || "Invalid holdout");
    const elapsedSec = Number(((Date.now() - started) / 1000).toFixed(1));
    const artifact = serializeDesireBundle(finalBundle, { trainedAt: new Date().toISOString(), elapsedSec, gens, rounds, pop, turns, trainSeeds, valSeeds, holdoutSeeds, validation: { baseline: baseVal, trained: trainedVal } });
    writeFileSync(outPath, `${JSON.stringify(artifact)}\n`);
    console.log(`\n=== Holdout Summary (${holdoutSeeds.length} seeds, ${turns} turns) ===\n${fmtRow("baseline", baseVal)}\n${fmtRow("trained", trainedVal)}`);
    console.log(`[done] saved ${DESIRE_BRAIN_KEYS.length}-brain desire bundle to ${outPath} (checksum=${desireBundleChecksum(finalBundle)}) in ${elapsedSec}s`);
  } finally { await pool.close(); }
}

if (!isMainThread && workerData?.desireWorker) {
  parentPort.on("message", (msg) => {
    const results = msg.seeds.map((seed) => evalRollout({ ...msg, seed })), n = results.length || 1;
    const summary = mapObj(METRICS, (k) => results.reduce((sum, r) => sum + r[k], 0) / n);
    summary.failedCheck = results.find((r) => r.failedCheck)?.failedCheck || null;
    parentPort.postMessage({ id: msg.id, summary });
  });
} else if (isMainThread && process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => { console.error(err); process.exit(1); });
}
