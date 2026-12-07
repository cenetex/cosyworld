#!/usr/bin/env node
import { availableParallelism } from "node:os";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { dirname } from "node:path";
import { Worker } from "node:worker_threads";
import { fileURLToPath } from "node:url";
import {
  deserializeWeights,
  FEATURE_NAMES,
  PARAM_COUNT,
  serializeWeights,
  snapFloatParams,
  weightsChecksum,
} from "../card-game/world/ranker.mjs";

const WORKER_URL = new URL("./room-ranker-worker.mjs", import.meta.url);

class WorkerPool {
  constructor(size) {
    this.workers = Array.from({ length: size }, () => new Worker(WORKER_URL));
    this.nextId = 1;
  }

  async runBatch(tasks) {
    if (!tasks.length) return [];
    const out = new Array(tasks.length);
    let cursor = 0;
    const runWorker = (worker) =>
      new Promise((resolve, reject) => {
        const dispatch = () => {
          if (cursor >= tasks.length) return resolve();
          const index = cursor++;
          const id = this.nextId++;
          const onMsg = (msg) => {
            if (msg.id !== id) return;
            worker.off("message", onMsg);
            worker.off("error", onErr);
            out[index] = msg.results[0];
            dispatch();
          };
          const onErr = (err) => {
            worker.off("message", onMsg);
            worker.off("error", onErr);
            reject(err);
          };
          worker.on("message", onMsg);
          worker.on("error", onErr);
          worker.postMessage({ id, tasks: [tasks[index]] });
        };
        dispatch();
      });
    await Promise.all(
      this.workers.slice(0, Math.min(this.workers.length, tasks.length)).map(runWorker),
    );
    return out;
  }

  async close() {
    await Promise.all(this.workers.map((w) => w.terminate()));
  }
}

function makeRng(seed) {
  let s = (seed | 0) ^ 0x6d2b79f5;
  const nextU32 = () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return (t ^ (t >>> 14)) >>> 0;
  };
  const nextFloat = () => (nextU32() + 0.5) / 4294967296;
  const nextNormal = () => {
    const u1 = Math.max(1e-12, nextFloat());
    const u2 = nextFloat();
    return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
  };
  return { nextU32, nextFloat, nextNormal };
}

function aggregate(results) {
  const n = results.length || 1;
  const avg = (k) => results.reduce((s, r) => s + r[k], 0) / n;
  const verbs = {};
  for (const r of results) {
    for (const [k, v] of Object.entries(r.verbs || {})) {
      verbs[k] = (verbs[k] || 0) + v;
    }
  }
  const totalVerbs = Object.values(verbs).reduce((a, b) => a + b, 0) || 1;
  const verbPct = Object.fromEntries(
    Object.entries(verbs)
      .sort((a, b) => b[1] - a[1])
      .map(([k, v]) => [k, `${((100 * v) / totalVerbs).toFixed(1)}%`]),
  );
  const chalTotal = results.reduce((s, r) => s + r.chalLevels, 0);
  const ruleTotal = results.reduce((s, r) => s + r.ruleLevels, 0);
  const share =
    chalTotal + ruleTotal > 0 ? chalTotal / (chalTotal + ruleTotal) : 0.5;
  return {
    fitness: +avg("fitness").toFixed(1),
    chalLevels: +avg("chalLevels").toFixed(2),
    chalXp: +avg("chalXp").toFixed(2),
    chalHumanLevels: +avg("chalHumanLevels").toFixed(2),
    ruleLevels: +avg("ruleLevels").toFixed(2),
    ruleXp: +avg("ruleXp").toFixed(2),
    levelShare: +share.toFixed(3),
    wantsMet: +avg("wantsMet").toFixed(1),
    itemTransfers: +avg("itemTransfers").toFixed(1),
    trustDelta: +avg("trustDelta").toFixed(1),
    grievances: +avg("grievances").toFixed(1),
    actedActors: +avg("actedActors").toFixed(1),
    knockouts: +avg("knockouts").toFixed(1),
    gateKos: +avg("gateKos").toFixed(1),
    warKos: +avg("warKos").toFixed(1),
    friendlyKos: +avg("friendlyKos").toFixed(1),
    gateOpens: +avg("gateOpens").toFixed(1),
    threats: +avg("threats").toFixed(1),
    attacks: +avg("attacks").toFixed(1),
    intercepts: +avg("intercepts").toFixed(1),
    verbPct,
  };
}

function centeredRanks(values) {
  const indexed = values.map((v, i) => ({ v, i }));
  indexed.sort((a, b) => a.v - b.v || a.i - b.i);
  const ranks = new Float64Array(values.length);
  const denom = Math.max(1, values.length - 1);
  for (let r = 0; r < indexed.length; r++) {
    ranks[indexed[r].i] = r / denom - 0.5;
  }
  return ranks;
}

async function runGates(pool, { seeds, turns, mode }) {
  console.log(`\n=== Action-Economy Gates (mode=${mode}, seeds=${seeds.length}, turns=${turns}) ===`);
  const candidates = [
    { name: "rule (baseline)", spec: { kind: "rule" } },
    { name: "random-nn (seed 1)", spec: { kind: "random", seed: 1 } },
    { name: "random-nn (seed 2)", spec: { kind: "random", seed: 2 } },
    { name: "const:wait", spec: { kind: "constant", featureIndex: FEATURE_NAMES.indexOf("is_wait") } },
    { name: "const:move", spec: { kind: "constant", featureIndex: FEATURE_NAMES.indexOf("is_move") } },
    { name: "const:talk", spec: { kind: "constant", featureIndex: FEATURE_NAMES.indexOf("is_talk") } },
    { name: "const:take", spec: { kind: "constant", featureIndex: FEATURE_NAMES.indexOf("is_take") } },
    { name: "const:ask", spec: { kind: "constant", featureIndex: FEATURE_NAMES.indexOf("is_ask") } },
    { name: "const:trade", spec: { kind: "constant", featureIndex: FEATURE_NAMES.indexOf("is_trade") } },
    { name: "const:threaten", spec: { kind: "constant", featureIndex: FEATURE_NAMES.indexOf("is_threaten") } },
    { name: "const:attack", spec: { kind: "constant", featureIndex: FEATURE_NAMES.indexOf("is_attack") } },
  ];

  const tasks = [];
  for (const c of candidates) {
    for (let i = 0; i < seeds.length; i++) {
      tasks.push({ spec: c.spec, seed: seeds[i], turns, mode, salt: i });
    }
  }
  const all = await pool.runBatch(tasks);
  const rows = [];
  for (let i = 0; i < candidates.length; i++) {
    const slice = all.slice(i * seeds.length, (i + 1) * seeds.length);
    const agg = aggregate(slice);
    rows.push({ name: candidates[i].name, ...agg });
  }
  const ruleLvl = rows[0].chalLevels || 1;
  for (const r of rows) {
    const pctRule = mode === "split"
      ? `share=${(r.levelShare * 100).toFixed(1)}%`
      : `${((100 * r.chalLevels) / ruleLvl).toFixed(1)}% of rule`;
    console.log(
      `${r.name.padEnd(20)} | lvl=${String(r.chalLevels).padStart(5)} xp=${String(r.chalXp).padStart(5)} (${pctRule.padStart(13)}) | wants=${String(r.wantsMet).padStart(4)} xfer=${String(r.itemTransfers).padStart(5)} trust=${String(r.trustDelta).padStart(5)} griev=${String(r.grievances).padStart(4)}`,
    );
  }
  return rows;
}

async function evalSaved(pool, filePath, { seeds, turns }) {
  const raw = JSON.parse(await readFile(filePath, "utf8"));
  const weights = deserializeWeights(raw);
  const spec = {
    kind: "weights",
    weights: {
      w1: Array.from(weights.w1),
      b1: Array.from(weights.b1),
      w2: Array.from(weights.w2),
      b2: Array.from(weights.b2),
    },
  };

  console.log(`\n=== Evaluation of ${filePath} (checksum=${weightsChecksum(weights)}) ===`);
  for (const mode of ["full", "split"]) {
    const ruleTasks = seeds.map((seed, i) => ({ spec: { kind: "rule" }, seed, turns, mode, salt: i }));
    const nnTasks = seeds.map((seed, i) => ({ spec, seed, turns, mode, salt: i }));
    const [ruleRes, nnRes] = await Promise.all([pool.runBatch(ruleTasks), pool.runBatch(nnTasks)]);
    const ruleAgg = aggregate(ruleRes);
    const nnAgg = aggregate(nnRes);
    console.log(`\nMode: ${mode} (${seeds.length} unseen seeds x ${turns} turns)`);
    console.log("  Rule:", {
      levels: ruleAgg.chalLevels,
      xp: ruleAgg.chalXp,
      wantsMet: ruleAgg.wantsMet,
      transfers: ruleAgg.itemTransfers,
      trustDelta: ruleAgg.trustDelta,
      grievances: ruleAgg.grievances,
      actedActors: ruleAgg.actedActors,
    });
    console.log("  NN:  ", {
      levels: nnAgg.chalLevels,
      xp: nnAgg.chalXp,
      ...(mode === "split" ? { rulePeerLevels: nnAgg.ruleLevels, levelShare: nnAgg.levelShare } : {}),
      wantsMet: nnAgg.wantsMet,
      transfers: nnAgg.itemTransfers,
      trustDelta: nnAgg.trustDelta,
      grievances: nnAgg.grievances,
      knockouts: nnAgg.knockouts,
      gateKos: nnAgg.gateKos,
      warKos: nnAgg.warKos,
      friendlyKos: nnAgg.friendlyKos,
      gateOpens: nnAgg.gateOpens,
      intercepts: nnAgg.intercepts,
      actedActors: nnAgg.actedActors,
    });
    console.log("  NN Verbs:", nnAgg.verbPct);
  }
}

async function trainES(pool, opts) {
  const {
    gens,
    pairs,
    turns,
    trainSeeds,
    valSeeds,
    sigma,
    lr,
    mode,
    guardGrievance,
    outPath,
    seed,
  } = opts;

  console.log(
    `\n=== Antithetic ES Training (mode=${mode}, gens=${gens}, pairs=${pairs} [${pairs * 2} evals/gen], turns=${turns}, trainSeeds=${trainSeeds.length}, valSeeds=${valSeeds.length}, sigma=${sigma}, lr=${lr}, guardGrievance=${guardGrievance}) ===`,
  );

  const ruleValRes = await pool.runBatch(
    valSeeds.map((s, i) => ({ spec: { kind: "rule" }, seed: s, turns, mode, salt: i, guardGrievance })),
  );
  const ruleVal = aggregate(ruleValRes);
  console.log(
    `Rule baseline (val): fit=${ruleVal.fitness} lvl=${ruleVal.chalLevels} xp=${ruleVal.chalXp} wants=${ruleVal.wantsMet} griev=${ruleVal.grievances} trust=${ruleVal.trustDelta}`,
  );

  const rng = makeRng(seed);
  const theta = new Float64Array(PARAM_COUNT);
  for (let i = 0; i < PARAM_COUNT; i++) theta[i] = rng.nextNormal() * 0.15;

  const m = new Float64Array(PARAM_COUNT);
  const v = new Float64Array(PARAM_COUNT);
  const beta1 = 0.9;
  const beta2 = 0.999;
  const epsAdam = 1e-8;
  const weightDecay = 0.005;

  let bestValFit = -Infinity;
  let bestValAgg = null;
  let bestParams = new Float64Array(theta);
  const history = [];

  const tStart = performance.now();
  for (let gen = 1; gen <= gens; gen++) {
    const tGen = performance.now();
    const spg = opts.seedsPerGen || 2;
    const genSeeds = trainSeeds.length <= spg
      ? trainSeeds
      : Array.from({ length: spg }, (_, k) => trainSeeds[(gen * spg + k) % trainSeeds.length]);

    const epsilons = [];
    const tasks = [];
    for (let p = 0; p < pairs; p++) {
      const eps = new Float64Array(PARAM_COUNT);
      const plus = new Float64Array(PARAM_COUNT);
      const minus = new Float64Array(PARAM_COUNT);
      for (let i = 0; i < PARAM_COUNT; i++) {
        const z = rng.nextNormal();
        eps[i] = z;
        plus[i] = theta[i] + sigma * z;
        minus[i] = theta[i] - sigma * z;
      }
      epsilons.push(eps);
      for (let si = 0; si < genSeeds.length; si++) {
        tasks.push({ spec: { kind: "params", params: plus }, seed: genSeeds[si], turns, mode, salt: si, guardGrievance });
      }
      for (let si = 0; si < genSeeds.length; si++) {
        tasks.push({ spec: { kind: "params", params: minus }, seed: genSeeds[si], turns, mode, salt: si, guardGrievance });
      }
    }

    const res = await pool.runBatch(tasks);
    const nSeeds = genSeeds.length;
    const candFits = new Float64Array(pairs * 2);
    for (let c = 0; c < pairs * 2; c++) {
      let sum = 0;
      for (let si = 0; si < nSeeds; si++) sum += res[c * nSeeds + si].fitness;
      candFits[c] = sum / nSeeds;
    }

    const ranks = centeredRanks(Array.from(candFits));
    const grad = new Float64Array(PARAM_COUNT);
    const scale = 1 / (pairs * sigma);
    for (let p = 0; p < pairs; p++) {
      const diff = ranks[2 * p] - ranks[2 * p + 1];
      const eps = epsilons[p];
      for (let i = 0; i < PARAM_COUNT; i++) grad[i] += diff * eps[i];
    }

    const b1c = 1 - beta1 ** gen;
    const b2c = 1 - beta2 ** gen;
    for (let i = 0; i < PARAM_COUNT; i++) {
      const g = grad[i] * scale - weightDecay * theta[i];
      m[i] = beta1 * m[i] + (1 - beta1) * g;
      v[i] = beta2 * v[i] + (1 - beta2) * g * g;
      const mHat = m[i] / b1c;
      const vHat = v[i] / b2c;
      theta[i] += (lr * mHat) / (Math.sqrt(vHat) + epsAdam);
      if (theta[i] > 2.5) theta[i] = 2.5;
      if (theta[i] < -2.5) theta[i] = -2.5;
    }

    const shouldVal = gen === 1 || gen % 2 === 0 || gen === gens;
    let valAgg = null;
    if (shouldVal) {
      const valRes = await pool.runBatch(
        valSeeds.map((s, i) => ({
          spec: { kind: "params", params: theta },
          seed: s,
          turns,
          mode,
          salt: i,
          guardGrievance,
        })),
      );
      valAgg = aggregate(valRes);
      if (valAgg.fitness > bestValFit) {
        bestValFit = valAgg.fitness;
        bestValAgg = valAgg;
        bestParams = new Float64Array(theta);
      }
    }

    const maxCand = Math.max(...candFits);
    const meanCand = candFits.reduce((a, b) => a + b, 0) / candFits.length;
    const sec = ((performance.now() - tGen) / 1000).toFixed(1);
    const valStr = valAgg
      ? ` | val fit=${valAgg.fitness} lvl=${valAgg.chalLevels} xp=${valAgg.chalXp} ko=${valAgg.knockouts} (gate=${valAgg.gateKos} war=${valAgg.warKos} ff=${valAgg.friendlyKos}) open=${valAgg.gateOpens} int=${valAgg.intercepts}${mode === "split" ? ` share=${(valAgg.levelShare * 100).toFixed(1)}%` : ""}`
      : "";
    console.log(
      `gen ${String(gen).padStart(2)}/${gens} (${sec}s) | train mean=${meanCand.toFixed(0)} max=${maxCand.toFixed(0)}${valStr}`,
    );
    if (valAgg) history.push({ gen, trainMean: +meanCand.toFixed(1), val: valAgg });
  }

  const deployed = snapFloatParams(bestParams);
  const artifact = serializeWeights(deployed, {
    trainedAt: new Date().toISOString(),
    mode,
    gens,
    pairs,
    turns,
    sigma,
    lr,
    guardGrievance,
    trainSeeds,
    valSeeds,
    elapsedSeconds: +((performance.now() - tStart) / 1000).toFixed(1),
    ruleValBaseline: ruleVal,
    bestVal: bestValAgg,
  });

  if (outPath) {
    await mkdir(dirname(outPath), { recursive: true });
    await writeFile(outPath, JSON.stringify(artifact, null, 2) + "\n", "utf8");
    console.log(`\nSaved best integer weights (${artifact.checksum}) -> ${outPath}`);
  }
  console.log("Best validation verbs:", bestValAgg?.verbPct);
  return artifact;
}

function parseArgs(argv) {
  const get = (flag, fallback) => {
    const idx = argv.indexOf(flag);
    return idx >= 0 ? argv[idx + 1] : fallback;
  };
  return {
    gates: argv.includes("--gates"),
    train: argv.includes("--train"),
    evalPath: get("--eval", null),
    mode: get("--mode", "full"),
    workers: Number(get("--workers", Math.max(1, availableParallelism() - 2))),
    gens: Number(get("--gens", 18)),
    pairs: Number(get("--pairs", 14)),
    turns: Number(get("--turns", 120)),
    sigma: Number(get("--sigma", 0.25)),
    lr: Number(get("--lr", 0.08)),
    guardGrievance: Number(get("--guard-grievance", 0)),
    seedsPerGen: Number(get("--seeds-per-gen", 2)),
    seed: Number(get("--seed", 42)),
    outPath: get(
      "--out",
      fileURLToPath(new URL("../card-game/world/ranker-weights.json", import.meta.url)),
    ),
  };
}

const opts = parseArgs(process.argv.slice(2));
const pool = new WorkerPool(opts.workers);
try {
  const trainSeeds = [11, 23, 37, 53, 71, 89, 101, 131, 151];
  const valSeeds = [2001, 2002, 2003, 2004];
  const evalSeeds = [3001, 3002, 3003, 3004, 3005, 3006];

  if (opts.gates) {
    await runGates(pool, { seeds: valSeeds, turns: opts.turns, mode: opts.mode });
  }
  if (opts.train) {
    await trainES(pool, { ...opts, trainSeeds, valSeeds });
  }
  if (opts.evalPath) {
    await evalSaved(pool, opts.evalPath, { seeds: evalSeeds, turns: opts.turns });
  }
  if (!opts.gates && !opts.train && !opts.evalPath) {
    console.log("Usage: node v2/scripts/train-room-ranker.mjs [--gates] [--train] [--eval path] [--mode full|split] [--gens 18] [--pairs 14] [--turns 120] [--guard-grievance 0]");
  }
} finally {
  await pool.close();
}
