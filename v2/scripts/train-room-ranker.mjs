#!/usr/bin/env node
import { writeFileSync } from "node:fs";
import { cpus } from "node:os";
import { Worker } from "node:worker_threads";
import { fileURLToPath } from "node:url";
import {
  bundleChecksum,
  FACTION_BRAIN_IDS,
  FACTION_BUNDLE_FORMAT,
  PARAM_COUNT,
  RANKER_FORMAT,
  RANKER_H,
  RANKER_IN,
  SCHEMA_HASH,
  serializeFactionBundle,
  snapFloatParams,
} from "../card-game/world/ranker.mjs";

const workerUrl = new URL("./room-ranker-worker.mjs", import.meta.url);
const defaultOut = fileURLToPath(
  new URL("../card-game/world/ranker-weights.json", import.meta.url),
);

const args = process.argv.slice(2);
const numArg = (flag, fallback) => {
  const i = args.indexOf(flag);
  return i >= 0 ? Number(args[i + 1]) : fallback;
};
const strArg = (flag, fallback) => {
  const i = args.indexOf(flag);
  return i >= 0 ? args[i + 1] : fallback;
};

const baseGens = numArg("--base-gens", 8);
const coevRounds = numArg("--coev-rounds", 3);
const pop = numArg("--pop", 10);
const coevPop = numArg("--coev-pop", 10);
const turns = numArg("--turns", 96);
const sigma = numArg("--sigma", 0.25);
const lr = numArg("--lr", 0.14);
const workersCount = Math.max(1, Math.min(numArg("--workers", Math.min(12, cpus().length)), 16));
const outPath = strArg("--out", defaultOut);
const trainSeeds = [101, 202, 303, 404, 505, 606, 707, 808];
const valSeeds = [1001, 1002, 1003, 1004, 1005, 1006];

const testSeeds = [41011, 41012, 41013, 41014, 41015, 41016];
const expandedSchedule = args.includes("--expanded-schedule");

function createPool(count) {
  const workers = Array.from({ length: count }, () => new Worker(workerUrl));
  let nextId = 1;
  const runBatch = (jobs) =>
    new Promise((resolve, reject) => {
      const results = new Array(jobs.length);
      let cursor = 0;
      let done = 0;
      const onError = (err) => reject(err);
      const dispatch = (w, wi) => {
        if (cursor >= jobs.length) return;
        const jobIndex = cursor++;
        const id = nextId++;
        const handler = (msg) => {
          if (msg.id !== id) return;
          w.off("message", handler);
          results[jobIndex] = msg.summary;
          done++;
          if (done === jobs.length) {
            for (const worker of workers) worker.off("error", onError);
            resolve(results);
          } else {
            dispatch(w, wi);
          }
        };
        w.on("message", handler);
        w.postMessage({ id, expandedSchedule, ...jobs[jobIndex] });
      };
      for (let i = 0; i < workers.length; i++) {
        workers[i].on("error", onError);
        dispatch(workers[i], i);
      }
    });
  const close = () => Promise.all(workers.map((w) => w.terminate()));
  return { runBatch, close };
}

function makeRng(seed) {
  let state = (seed | 0) ^ 0x6d2b79f5;
  const next = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return (state + 0.5) / 4294967296;
  };
  const gaussian = () => {
    const u1 = Math.max(1e-7, next());
    const u2 = next();
    return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
  };
  return { next, gaussian };
}

function fmtVerbs(verbs) {
  const total = Object.values(verbs).reduce((a, b) => a + b, 0) || 1;
  return Object.entries(verbs)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 7)
    .map(([k, v]) => `${k}:${((100 * v) / total).toFixed(0)}%`)
    .join(" ");
}

function buildBundle(paramMap) {
  const map = {};
  for (const id of FACTION_BRAIN_IDS) {
    if (id !== "natural" && id !== "default") map[id] = snapFloatParams(paramMap[id]);
  }
  return {
    format: FACTION_BUNDLE_FORMAT,
    inDim: RANKER_IN,
    hidden: RANKER_H,
    shift: 9,
    schemaHash: SCHEMA_HASH,
    default: snapFloatParams(paramMap.natural),
    factions: map,
  };
}

function makeAdam() {
  return {
    m: new Float64Array(PARAM_COUNT),
    v: new Float64Array(PARAM_COUNT),
    step: 0,
  };
}

function adamUpdate(theta, adam, grad, stepLr) {
  adam.step++;
  const b1 = 0.85;
  const b2 = 0.99;
  const eps = 1e-8;
  const mCorr = 1 - Math.pow(b1, adam.step);
  const vCorr = 1 - Math.pow(b2, adam.step);
  for (let i = 0; i < PARAM_COUNT; i++) {
    const g = grad[i] - 0.002 * theta[i];
    adam.m[i] = b1 * adam.m[i] + (1 - b1) * g;
    adam.v[i] = b2 * adam.v[i] + (1 - b2) * g * g;
    const mHat = adam.m[i] / mCorr;
    const vHat = adam.v[i] / vCorr;
    theta[i] += (stepLr * mHat) / (Math.sqrt(vHat) + eps);
    if (theta[i] > 2.2) theta[i] = 2.2;
    if (theta[i] < -2.2) theta[i] = -2.2;
  }
}

async function main() {
  if (![turns, baseGens, pop, coevPop].every(n => Number.isInteger(n) && n > 0))
    throw new Error("Positive integer turns, generations and populations required");
  const started = Date.now();
  const pool = createPool(workersCount);
  const rng = makeRng(20261206);
  console.log(
    `[train-v2] format=${FACTION_BUNDLE_FORMAT} (${RANKER_FORMAT}) in=${RANKER_IN} H=${RANKER_H} params=${PARAM_COUNT}/faction brains=${FACTION_BRAIN_IDS.length} baseGens=${baseGens} coevRounds=${coevRounds} turns=${turns} workers=${workersCount}`,
  );

  try {
    const baseTheta = new Float64Array(PARAM_COUNT);
    for (let i = 0; i < PARAM_COUNT; i++) baseTheta[i] = rng.gaussian() * 0.08;
    const baseAdam = makeAdam();

    let bestBase = new Float64Array(baseTheta);
    let bestBaseFit = -Infinity;

    console.log("[stage-1] Evolving shared v2 ecosystem base brain...");
    for (let gen = 1; gen <= baseGens; gen++) {
      const genSeeds = [
        trainSeeds[(gen * 2 - 2) % trainSeeds.length],
        trainSeeds[(gen * 2 - 1) % trainSeeds.length],
      ];
      const noises = [];
      const jobs = [];
      for (let k = 0; k < pop; k++) {
        const eps = new Float64Array(PARAM_COUNT);
        for (let i = 0; i < PARAM_COUNT; i++) eps[i] = rng.gaussian();
        noises.push(eps);
        const plus = new Float64Array(PARAM_COUNT);
        const minus = new Float64Array(PARAM_COUNT);
        for (let i = 0; i < PARAM_COUNT; i++) {
          plus[i] = baseTheta[i] + sigma * eps[i];
          minus[i] = baseTheta[i] - sigma * eps[i];
        }
        jobs.push({ spec: { kind: "params", params: plus }, seeds: genSeeds, turns, mode: "full", targetBrain: "all" });
        jobs.push({ spec: { kind: "params", params: minus }, seeds: genSeeds, turns, mode: "full", targetBrain: "all" });
      }
      const res = await pool.runBatch(jobs);
      const fits = res.map((r) => r.fitness);
      const meanFit = fits.reduce((a, b) => a + b, 0) / fits.length;
      const variance = fits.reduce((a, f) => a + (f - meanFit) ** 2, 0) / fits.length;
      const stdFit = Math.sqrt(variance) || 1;

      const grad = new Float64Array(PARAM_COUNT);
      for (let k = 0; k < pop; k++) {
        const fp = (fits[2 * k] - meanFit) / stdFit;
        const fm = (fits[2 * k + 1] - meanFit) / stdFit;
        const diff = (fp - fm) / (2 * pop * sigma);
        const eps = noises[k];
        for (let i = 0; i < PARAM_COUNT; i++) grad[i] += diff * eps[i];
      }
      adamUpdate(baseTheta, baseAdam, grad, lr);

      let bestIdx = 0;
      for (let i = 1; i < fits.length; i++) if (fits[i] > fits[bestIdx]) bestIdx = i;
      const top = res[bestIdx];
      console.log(
        `[base gen ${String(gen).padStart(2)}/${baseGens}] mean=${meanFit.toFixed(0)} best=${top.fitness.toFixed(0)} lv=${top.chalLevels.toFixed(1)} items=${top.itemLifts.toFixed(1)} places=${top.placeLifts.toFixed(1)} treas=${top.treasures.toFixed(1)} voy=${top.voyages.toFixed(1)} [${fmtVerbs(top.verbs)}]`,
      );

      if (gen % 2 === 0 || gen === baseGens) {
        const [val] = await pool.runBatch([
          { spec: { kind: "params", params: baseTheta }, seeds: valSeeds, turns, mode: "full", targetBrain: "all" },
        ]);
        console.log(
          `  [val-base] fit=${val.fitness.toFixed(1)} lv=${val.chalLevels.toFixed(2)} items=${val.itemLifts.toFixed(2)} places=${val.placeLifts.toFixed(2)} treas=${val.treasures.toFixed(2)} voy=${val.voyages.toFixed(2)} kos=${val.knockouts.toFixed(1)}${val.failedCheck ? ` FAILED=${val.failedCheck}` : ""}`,
        );
        if (!val.failedCheck && val.fitness > bestBaseFit) {
          bestBaseFit = val.fitness;
          bestBase = new Float64Array(baseTheta);
        }
      }
    }

    if (!Number.isFinite(bestBaseFit)) throw new Error("No complete validation candidate");
    const paramMap = {};
    const adamMap = {};
    for (const id of FACTION_BRAIN_IDS) {
      paramMap[id] = new Float64Array(bestBase);
      adamMap[id] = makeAdam();
    }

    console.log(`[stage-2] Co-evolving ${FACTION_BRAIN_IDS.length} role brains (${FACTION_BRAIN_IDS.join(", ")}) in the shared world...`);
    const coevSigma = sigma * 0.7;
    const coevLr = lr * 0.65;
    for (let round = 1; round <= coevRounds; round++) {
      const roundSeeds = [
        trainSeeds[(round * 2 - 2) % trainSeeds.length],
        trainSeeds[(round * 2 - 1) % trainSeeds.length],
      ];
      for (const brainId of FACTION_BRAIN_IDS) {
        const curBundle = serializeFactionBundle(buildBundle(paramMap));
        const theta = paramMap[brainId];
        const noises = [];
        const jobs = [];
        for (let k = 0; k < coevPop; k++) {
          const eps = new Float64Array(PARAM_COUNT);
          for (let i = 0; i < PARAM_COUNT; i++) eps[i] = rng.gaussian();
          noises.push(eps);
          const plus = new Float64Array(PARAM_COUNT);
          const minus = new Float64Array(PARAM_COUNT);
          for (let i = 0; i < PARAM_COUNT; i++) {
            plus[i] = theta[i] + coevSigma * eps[i];
            minus[i] = theta[i] - coevSigma * eps[i];
          }
          jobs.push({
            spec: { kind: "bundle", bundle: curBundle, overrideBrain: brainId, overrideParams: plus },
            seeds: roundSeeds,
            turns,
            mode: "full",
            targetBrain: brainId,
          });
          jobs.push({
            spec: { kind: "bundle", bundle: curBundle, overrideBrain: brainId, overrideParams: minus },
            seeds: roundSeeds,
            turns,
            mode: "full",
            targetBrain: brainId,
          });
        }
        const res = await pool.runBatch(jobs);
        const fits = res.map((r) => r.fitness);
        const meanFit = fits.reduce((a, b) => a + b, 0) / fits.length;
        const variance = fits.reduce((a, f) => a + (f - meanFit) ** 2, 0) / fits.length;
        const stdFit = Math.sqrt(variance) || 1;
        if (stdFit > 1e-6) {
          const grad = new Float64Array(PARAM_COUNT);
          for (let k = 0; k < coevPop; k++) {
            const fp = (fits[2 * k] - meanFit) / stdFit;
            const fm = (fits[2 * k + 1] - meanFit) / stdFit;
            const diff = (fp - fm) / (2 * coevPop * coevSigma);
            const eps = noises[k];
            for (let i = 0; i < PARAM_COUNT; i++) grad[i] += diff * eps[i];
          }
          adamUpdate(theta, adamMap[brainId], grad, coevLr);
        }
        const maxFit = Math.max(...fits);
        const bestRes = res[fits.indexOf(maxFit)];
        console.log(
          `[coev r${round}/${coevRounds} ${brainId.padEnd(23)}] mean=${meanFit.toFixed(0)} best=${maxFit.toFixed(0)} fLv=${bestRes.targetLevels.toFixed(1)} fTreas=${bestRes.targetTreasures.toFixed(1)} fObj=${bestRes.factionObjective.toFixed(1)}`,
        );
      }
    }

    const finalBundle = buildBundle(paramMap);
    const serializedPreview = serializeFactionBundle(finalBundle);
    const [ruleVal] = await pool.runBatch([
      { spec: { kind: "rule" }, seeds: testSeeds, turns, mode: "full", targetBrain: "all" },
    ]);
    console.log(
      `[rule-baseline] fitness=${ruleVal.fitness.toFixed(1)} levels=${ruleVal.chalLevels.toFixed(2)} itemLifts=${ruleVal.itemLifts.toFixed(2)} placeLifts=${ruleVal.placeLifts.toFixed(2)} treasures=${ruleVal.treasures.toFixed(2)} voyages=${ruleVal.voyages.toFixed(2)} trust=${ruleVal.trustDelta.toFixed(1)}`,
    );

    const [fullVal, splitVal] = await pool.runBatch([
      { spec: { kind: "bundle", bundle: serializedPreview }, seeds: testSeeds, turns, mode: "full", targetBrain: "all" },
      { spec: { kind: "bundle", bundle: serializedPreview }, seeds: testSeeds, turns, mode: "split", salt: 7, targetBrain: "all" },
    ]);

    for (const result of [ruleVal, fullVal, splitVal]) {
      if (result.failedCheck || !Number.isFinite(result.fitness))
        throw new Error(result.failedCheck || "Invalid final fitness");
    }
    const elapsedSec = ((Date.now() - started) / 1000).toFixed(1);
    const artifact = serializeFactionBundle(finalBundle, {
      trainedAt: new Date().toISOString(),
      elapsedSec: Number(elapsedSec),
      baseGens,
      coevRounds,
      turns,
      brains: FACTION_BRAIN_IDS,
      reward: "resolved-outcomes-v2",
      expandedSchedule, trainSeeds, valSeeds, testSeeds,
      validation: {
        ruleBaseline: {
          fitness: Number(ruleVal.fitness.toFixed(2)),
          levels: Number(ruleVal.chalLevels.toFixed(2)),
          itemLifts: Number(ruleVal.itemLifts.toFixed(2)),
          placeLifts: Number(ruleVal.placeLifts.toFixed(2)),
          treasures: Number(ruleVal.treasures.toFixed(2)),
          voyages: Number(ruleVal.voyages.toFixed(2)),
          usefulDeals: ruleVal.usefulDeals, acceptedDeals: ruleVal.acceptedDeals, reversals: ruleVal.reversals,
          trustDelta: Number(ruleVal.trustDelta.toFixed(2)),
          wantsMet: Number(ruleVal.wantsMet.toFixed(2)),
          transfers: Number(ruleVal.itemTransfers.toFixed(2)),
          grievances: Number(ruleVal.grievances.toFixed(2)),
          knockouts: Number(ruleVal.knockouts.toFixed(2)),
          gateKos: Number(ruleVal.gateKos.toFixed(2)),
          warKos: Number(ruleVal.warKos.toFixed(2)),
          actedActors: Number(ruleVal.actedActors.toFixed(2)),
          verbs: ruleVal.verbs,
        },
        fullWorld: {
          fitness: Number(fullVal.fitness.toFixed(2)),
          levels: Number(fullVal.chalLevels.toFixed(2)),
          itemLifts: Number(fullVal.itemLifts.toFixed(2)),
          placeLifts: Number(fullVal.placeLifts.toFixed(2)),
          treasures: Number(fullVal.treasures.toFixed(2)),
          voyages: Number(fullVal.voyages.toFixed(2)),
          usefulDeals: fullVal.usefulDeals, acceptedDeals: fullVal.acceptedDeals, reversals: fullVal.reversals,
          wantsMet: Number(fullVal.wantsMet.toFixed(2)),
          transfers: Number(fullVal.itemTransfers.toFixed(2)),
          trustDelta: Number(fullVal.trustDelta.toFixed(2)),
          grievances: Number(fullVal.grievances.toFixed(2)),
          knockouts: Number(fullVal.knockouts.toFixed(2)),
          gateKos: Number(fullVal.gateKos.toFixed(2)),
          warKos: Number(fullVal.warKos.toFixed(2)),
          actedActors: Number(fullVal.actedActors.toFixed(2)),
          verbs: fullVal.verbs,
        },
        splitInvasion: {
          challengerLevels: Number(splitVal.chalLevels.toFixed(2)),
          ruleLevels: Number(splitVal.oppLevels.toFixed(2)),
          itemLifts: Number(splitVal.itemLifts.toFixed(2)),
          placeLifts: Number(splitVal.placeLifts.toFixed(2)),
          treasures: Number(splitVal.treasures.toFixed(2)),
        },
      },
    });
    writeFileSync(outPath, `${JSON.stringify(artifact)}\n`);
    console.log(`\n[done] saved ${FACTION_BRAIN_IDS.length}-brain bundle (${FACTION_BRAIN_IDS.join(", ")}) to ${outPath} (checksum=${bundleChecksum(finalBundle)}) in ${elapsedSec}s`);
    console.log(
      `[full-val]  fit=${fullVal.fitness.toFixed(1)} (rule ${ruleVal.fitness.toFixed(1)}) lv=${fullVal.chalLevels.toFixed(2)} (rule ${ruleVal.chalLevels.toFixed(2)}) items=${fullVal.itemLifts.toFixed(2)} places=${fullVal.placeLifts.toFixed(2)} treas=${fullVal.treasures.toFixed(2)} voy=${fullVal.voyages.toFixed(2)} deals=${fullVal.usefulDeals.toFixed(2)}/${fullVal.acceptedDeals.toFixed(1)} rev=${fullVal.reversals.toFixed(2)} wants=${fullVal.wantsMet.toFixed(2)} kos=${fullVal.knockouts.toFixed(1)}`,
    );
    console.log(
      `[split-val] NN lv=${splitVal.chalLevels.toFixed(2)} vs Rule lv=${splitVal.oppLevels.toFixed(2)} | items=${splitVal.itemLifts.toFixed(2)} places=${splitVal.placeLifts.toFixed(2)} treas=${splitVal.treasures.toFixed(2)}`,
    );
    console.log(`[verbs]     ${fmtVerbs(fullVal.verbs)}`);
  } finally {
    await pool.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
