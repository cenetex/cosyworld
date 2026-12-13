import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { Worker, isMainThread, workerData, parentPort } from "node:worker_threads";
import { buildRules, rulesVersion } from "./build-card-shared-engine.mjs";
import { draw, snap, seal } from "./fit-social-prior.mjs";
import { archives, eligible, versions as archiveVersions } from "./v7-archive.mjs";
import { crowdCases } from "./social-crowds.mjs";
import { curriculum } from "./social-curriculum.mjs";
import { advance } from "./social-forks.mjs";
import { replay as replayV7 } from "./v7-replays.mjs";
import { SOCIAL_HIDDEN, socialChecksum } from "../card-game/world/social-prior.mjs";
import { FORMAT_V8, FEATURES_V8, TASKS, HORIZONS, encodeV8, advantagesV8, correctionV8, makeV8 } from "../card-game/world/social-v8.mjs";

const dot = (w, x) => w.reduce((sum, v, i) => sum + v * x[i], 0);
const table = (fn) => Object.fromEntries(TASKS.map((t) => [t, fn(t)]));
const clamp = (v, n) => Math.max(-n, Math.min(n, v));
const target = (r, base) => r.measurements.map(({ value }, i) => clamp(value - base.measurements[i].value, 24));
export const utility = (r) => dot([1, 2, 3], r.measurements.map((m) => m.value)) / 6;

export function encodeReplayV8(f, group) {
  const map = new Map();
  advance(f.s, { ...eligible, filter: (_, id) => id === f.actor,
    socialPrior(input) { map.set(input.action.key, encodeV8(input)); return 0; }, selectSocialAction() {} });
  return { ...group, rows: group.rows.map((r) => ({ ...r, ...map.get(r.key) })) };
}

function collectBatch({ split, index, count }) {
  const cases = [...curriculum(split), ...crowdCases(split)];
  return cases.flatMap((f, i) => {
    const rivals = f.family === "allocation" ? Object.keys(archives) : [split === "train" ? Object.keys(archives)[i % 3] : "rules"];
    return rivals.flatMap((r, j) => (i + j * cases.length) % count === index ? [encodeReplayV8(f, replayV7(f, r, split))] : []);
  });
}

export function pickV8(rows, model) {
  if (!model) return rows[0];
  return rows.map((row) => ({ row, score: row.baseScore + clamp(row.prior + correctionV8(model, row), 4) / (1 + row.local) }))
    .sort((a, b) => b.score - a.score || a.row.tie - b.row.tie)[0].row;
}

function fit(groups, variant, seed) {
  const rng = draw(seed), wH = [1 / 6, 2 / 6, 3 / 6];
  const matrix = (n, k) => Array.from({ length: n }, () => Array.from({ length: k }, () => (rng() - 0.5) / 3));
  const hidden = matrix(variant === "linear" ? 0 : SOCIAL_HIDDEN, FEATURES_V8.length);
  const heads = table(() => matrix(HORIZONS.length, hidden.length ? hidden.length + 1 : FEATURES_V8.length));
  const batches = groups.map(({ rows }) => {
    const best = rows.reduce((a, b) => (utility(a) >= utility(b) ? a : b));
    return rows.map((r) => ({ x: r.x.map((v) => v / 64), task: r.task, y: target(r, rows[0]).map((v) => v / 24), util: utility(r), best: r.key === best.key }));
  });
  for (let epoch = 0; epoch < 120; epoch++) {
    for (let i = batches.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [batches[i], batches[j]] = [batches[j], batches[i]]; }
    for (const batch of batches) {
      const rate = 0.04 / batch.length, head = heads[batch[0].task];
      const records = batch.map(({ x, y, util, best }) => {
        const h = hidden.length ? [...hidden.map((w) => Math.max(0, Math.min(1, dot(w, x)))), 1] : x;
        const pred = head.map((w) => dot(w, h));
        return { x, h, pred, util, best, errors: pred.map((p, i) => p - y[i]) };
      });
      const mean = HORIZONS.map((_, i) => records.reduce((s, r) => s + r.errors[i], 0) / batch.length);
      const top = records.find((r) => r.best), topScore = dot(wH, top.pred);
      for (const rec of records) {
        const step = rec.errors.map((e, i) => rate * (2 * e - mean[i]));
        if (!rec.best && top.util - rec.util > 0.25) {
          const diff = dot(wH, rec.pred) - topScore + 0.25 + (top.util - rec.util) / 48;
          if (diff > 0) for (let k = 0; k < HORIZONS.length; k++) {
            const g = 0.03 * Math.min(2, diff) * wH[k];
            step[k] += g;
            for (let i = 0; i < top.h.length; i++) head[k][i] += g * top.h[i];
          }
        }
        hidden.forEach((w, j) => {
          if (rec.h[j] <= 0 || rec.h[j] >= 1) return;
          const grad = head.reduce((s, row, k) => s + step[k] * row[j], 0);
          for (let i = 0; i < rec.x.length; i++) w[i] -= grad * rec.x[i];
        });
        head.forEach((w, k) => { for (let i = 0; i < rec.h.length; i++) w[i] -= step[k] * rec.h[i]; });
      }
    }
  }
  const quantize = (weights, task) => {
    const used = FEATURES_V8.map((_, i) => batches.flat().some((r) => (!task || r.task === task) && r.x[i]));
    return weights.map((row) => row.map((v, i) => (used[i] ? snap(v) : 0)));
  };
  return { format: FORMAT_V8, variant, base: archiveVersions.v5, features: FEATURES_V8, horizons: HORIZONS,
    hidden: quantize(hidden), heads: table((t) => (hidden.length ? heads[t].map((w) => w.map(snap)) : quantize(heads[t], t))),
    thresholds: table(() => 24) };
}

function calibrate(model, selection) {
  let gain = 0, mse = 0, count = 0;
  for (const task of TASKS) {
    const cases = selection.filter((g) => g.rows[0].task === task);
    let best = 0, cutoff = 24;
    for (const threshold of [4, 2, 0]) {
      model.thresholds[task] = threshold;
      let score = 0, safe = true;
      for (const { rows } of cases) {
        const choice = pickV8(rows, model), goals = choice.measurements.at(-1).goals;
        if (rows[0].measurements.at(-1).goals.some((v, i) => v === 1 && goals[i] !== 1)) safe = false;
        score += utility(choice) - utility(rows[0]);
      }
      if (safe && score > best + 1e-8) { best = score; cutoff = threshold; }
    }
    model.thresholds[task] = cutoff; gain += best;
    for (const { rows } of cases) for (const r of rows) {
      const y = target(r, rows[0]);
      advantagesV8(model, r).forEach((v, i) => { mse += (v - y[i]) ** 2; count++; });
    }
  }
  return { gain, rmse: Math.sqrt(mse / count) };
}

export function trainV8({ train, selection, versions }, variant) {
  if (!train?.length || !selection?.length || versions?.v5 !== archiveVersions.v5) throw Error("Missing data or archive mismatch");
  const seeds = new Set(train.map((g) => g.seed));
  if (selection.some((g) => seeds.has(g.seed))) throw Error("Overlapping selection");
  const { seed, model, gain, rmse } = [509, 1021, 2053]
    .map((s) => { const m = fit(train, variant, s); return { seed: s, model: m, ...calibrate(m, selection) }; })
    .sort((a, b) => b.gain - a.gain || a.rmse - b.rmse)[0];
  const artifact = seal({ ...model, meta: { versions, seed, gain, rmse, reward: "shared-goals-v2",
    train: train.length, selection: selection.length, data: socialChecksum({ train, selection }) } });
  makeV8(artifact, archives.v5, archiveVersions.v5);
  return artifact;
}

if (!isMainThread && workerData?.collectV8) parentPort.postMessage(collectBatch(workerData));
else if (isMainThread && process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [, , cmd, out, arg, ...splits] = process.argv;
  if (cmd === "collect") {
    const workers = Number(arg), data = { versions: { ...archiveVersions, rules: rulesVersion(await buildRules()) } };
    for (const split of splits) {
      const batches = await Promise.all(Array.from({ length: workers }, (_, index) => new Promise((resolve, reject) => {
        const w = new Worker(new URL(import.meta.url), { workerData: { collectV8: true, index, count: workers, split } });
        w.once("message", resolve).once("error", reject).once("exit", (c) => { if (c) reject(Error("Worker " + c)); });
      })));
      data[split] = batches.flat().sort((a, b) => a.seed - b.seed || a.opponent.localeCompare(b.opponent));
      console.error(split, data[split].length, "decisions");
    }
    writeFileSync(out, JSON.stringify(data) + "\n");
  } else if (cmd === "train") {
    const data = JSON.parse(readFileSync(out, "utf8"));
    if (data.holdout) throw Error("Refusing to train on holdout file");
    writeFileSync(arg, JSON.stringify(Object.fromEntries(["linear", "neural"].map((v) => {
      const m = trainV8(data, v); console.log(v, m.checksum, m.thresholds, m.meta); return [v, m];
    }))) + "\n");
  } else throw Error("Usage: collect <out> <workers> <splits...> | train <data> <out>");
}
