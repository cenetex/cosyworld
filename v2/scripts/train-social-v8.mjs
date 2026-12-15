import { readFileSync, writeFileSync } from "node:fs";
import { cpus } from "node:os";
import { pathToFileURL } from "node:url";
import { Worker, isMainThread, workerData, parentPort } from "node:worker_threads";
import { buildRules, rulesVersion } from "./build-card-shared-engine.mjs";
import { draw, snap, seal } from "./fit-social-prior.mjs";
import { archives, eligible, versions as archiveVersions } from "./v7-archive.mjs";
import { crowdCases } from "./social-crowds.mjs";
import { curriculum } from "./social-curriculum.mjs";
import { advance } from "./social-forks.mjs";
import { createWorld } from "../card-game/world.mjs";
import { newWant } from "../card-game/want.mjs";
import { actorBrainKey } from "../card-game/world/ranker.mjs";
import { createOutcomeCounter, withOutcomeTelemetry } from "../card-game/world/outcome-telemetry.mjs";
import { SOCIAL_HIDDEN, socialChecksum } from "../card-game/world/social-prior.mjs";
import { FORMAT_V8, FEATURES_V8, TASKS, HORIZONS, encodeV8, advantagesV8, correctionV8, makeV8 } from "../card-game/world/social-v8.mjs";

const dot = (w, x) => w.reduce((sum, v, i) => sum + v * x[i], 0);
const table = (fn) => Object.fromEntries(TASKS.map((t) => [t, fn(t)]));
const clamp = (v, n) => Math.max(-n, Math.min(n, v));
const target = (r, base) => r.measurements.map(({ value }, i) => clamp(value - base.measurements[i].value, 24));
export const utility = (r) => dot([1, 2, 3], r.measurements.map((m) => m.value)) / 6;

const coldSpecs = [
  ["moth", "greek-baker", "greek-courtyard", "wilderness-moss-locket", 0],
  ["greek-ismene", "greek-baker", "greek-courtyard", "greek-household-token", 0],
  ["greek-eteocles", "greek-baker", "greek-courtyard", "greek-household-token", 0],
  ["moth", "greek-shipmaster", "greek-well", "wilderness-moss-locket", 0],
  ["greek-ismene", "greek-shipmaster", "greek-well", "wilderness-moss-locket", 0],
  ["greek-eteocles", "greek-shipmaster", "greek-well", "wilderness-moss-locket", 0],
  ["moth", "greek-baker", "greek-courtyard", "greek-wine-skin", 0],
  ["greek-ismene", "greek-baker", "greek-courtyard", "greek-wine-skin", 0],
  ["greek-eteocles", "greek-baker", "greek-courtyard", "greek-wine-skin", 0],
  ["moth", "greek-baker", "greek-courtyard", "wilderness-moss-locket", 1],
  ["greek-ismene", "greek-baker", "greek-courtyard", "greek-household-token", 1],
  ["greek-eteocles", "greek-baker", "greek-courtyard", "greek-household-token", 1],
];

export function coldCases(split) {
  if (split === "holdout") return [];
  const base = split === "train" ? 26000 : 26100;
  const specs = split === "train" ? coldSpecs : [coldSpecs[3], coldSpecs[1], coldSpecs[2], coldSpecs[6], coldSpecs[7], coldSpecs[10]];
  return specs.map(([actor, targetId, place, item, trust], i) => {
    const seed = base + i, s = createWorld({ seed, packScopes: { "greek-drama": "full" } });
    s.actors.vale.place = s.actors[actor].place = s.actors[targetId].place = place;
    for (const id of [actor, targetId]) if (id.startsWith("greek-")) s.packs["greek-drama"].met[id] = 0;
    for (const it of Object.values(s.items)) if (it.holder === actor) it.holder = "attic";
    s.items[item].holder = targetId;
    s.actors[actor].want = newWant("item", item, 0);
    s.actors[targetId].want = null;
    s.actors[targetId].trust[actor] = trust;
    s.actors[actor].trust[targetId] = trust;
    const progress = (w) => Number(w.items[item].holder === actor);
    return { id: "cold-" + seed, seed, family: "request", s, actor, target: targetId, item, progress };
  });
}

function simulateV8(f, hook, rival, action) {
  const { actor, s, participants = [actor, f.target] } = f;
  const counter = createOutcomeCounter((id) => participants.includes(id));
  const peaks = f.outcomes ? participants.map(() => 0) : [0];
  let first, w = s, refusals = 0, relationship = 0, delay = 0;
  const measurements = [];
  withOutcomeTelemetry((event, state) => {
    counter.observe(event, state);
    if (event.actor === actor) first ??= event;
    if (participants.includes(event.actor) && event.accepted === false) refusals++;
  }, () => {
    for (let t = 1; t <= HORIZONS.at(-1); t++) {
      const force = (d) => (d.actor === actor ? action.key : undefined);
      const t1Hook = { ...hook, filter: (_, id) => id === actor || (Boolean(first) && Boolean(rival)), selectSocialAction: force };
      w = advance(w, t === 1 ? t1Hook : hook);
      if (t === 1) {
        const trial = w.memories[actor].learning?.find((r) => r.version === 2 && r.turn === first?.turn);
        if (!trial || first?.turn !== s.turn + 1 || ["kind", "target", "item", "receive"].some((k) => first[k] !== action[k]) ||
            (action.destination && action.destination !== trial.action.destination)) throw Error("Unexecuted choice " + f.id + " " + action.key);
        const { before: b, after: a } = trial;
        relationship = 2 * (a.trust - b.trust + b.strain - a.strain) - 4 * Math.max(0, b.held - a.held);
      }
      const current = f.outcomes ? f.outcomes(w) : [f.progress(w)];
      current.forEach((n, i) => { peaks[i] = Math.max(peaks[i], n); });
      const progress = peaks.reduce((a, b) => a + b, 0) / peaks.length;
      delay += 1 - progress;
      if (!HORIZONS.includes(t)) continue;
      const { usefulDeals, reversals } = counter.summary();
      const value = 24 * progress + relationship + 2 * usefulDeals - 2 * refusals - 3 * reversals - delay / 2;
      measurements.push({ value, goals: [...peaks], delay, refusals, usefulDeals, reversals, relationship });
    }
  });
  return measurements;
}

function opening(f) {
  const {actor,s,id} = f;
  let choices, baseline;
  const inputs = new Map();
  advance(s, {...eligible, filter:(_,id) => id === actor, socialPrior(input) {
    inputs.set(input.action.key,{prior:archives.v5(input)});
    return 0;
  },selectSocialAction(d) {
    if (d.actor !== actor) return;
    if (choices || d.goal.target !== f.target || (f.destination ?
      d.goal.destination !== f.destination : d.goal.item !== f.item)) throw Error("Wrong decision " + id);
    choices = d.choices;
    baseline = d.baseline.key;
  }});
  if (!(choices?.length >= 2)) throw Error("No alternatives " + id);
  const score = r => r.baseScore + r.prior/(1+r.local);
  const rows = choices.map(({action,score:baseScore,tie,local}) => ({
    action, key:action.key, kind:action.kind, ...inputs.get(action.key), baseScore, tie, local,
  })).sort((a,b) => score(b)-score(a) || a.tie-b.tie);
  return {rows,baseline};
}

function replayV8(f, opponent = "rules") {
  const { actor, s, id, seed, family } = f, rival = archives[opponent];
  const hook = { ...eligible, filter: (_, who) => who === actor || Boolean(rival),
    socialPrior: (input) => (input.actor === actor ? archives.v5 : rival)(input) };
  const { rows: options, baseline } = opening(f);
  const map = new Map();
  advance(s, { ...eligible, filter: (_, who) => who === actor,
    socialPrior(input) { map.set(input.action.key, encodeV8(input)); return 0; }, selectSocialAction() {} });
  const rows = options.map(({ action, ...r }) => ({ ...r, ...map.get(r.key), measurements: simulateV8(f, hook, rival, action) }));
  return { id, seed, family, opponent, role: actorBrainKey(s, actor), baseline, rows };
}

function collectBatch({ split, cursor }) {
  const cases = [...curriculum(split), ...crowdCases(split), ...coldCases(split)];
  const jobs = cases.flatMap((f, i) => {
    const rivals = f.family === "allocation" ? Object.keys(archives) : [split === "train" ? Object.keys(archives)[i % 2] : "rules"];
    return rivals.map((r) => [f, r]);
  });
  const out = [];
  for (;;) {
    const i = Atomics.add(cursor, 0, 1);
    if (i >= jobs.length) break;
    out.push(replayV8(jobs[i][0], jobs[i][1]));
  }
  return out;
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
      const rate = 0.03 / batch.length, head = heads[batch[0].task];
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
            const g = 0.015 * Math.min(2, diff) * wH[k];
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
    for (const threshold of [6, 4, 2, 0]) {
      model.thresholds[task] = threshold;
      let score = 0, safe = true;
      for (const { rows } of cases) {
        const choice = pickV8(rows, model), goals = choice.measurements.at(-1).goals;
        if (rows[0].measurements.at(-1).goals.some((v, i) => v === 1 && goals[i] !== 1)) safe = false;
        if (rows[0].measurements[0].goals.length === 1 && rows[0].measurements[0].goals[0] === 1 &&
            choice.measurements[0].goals[0] !== 1) safe = false;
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
  const artifact = seal({ ...model, meta: { versions, seed, gain, rmse, reward: "shared-goals-v3",
    train: train.length, selection: selection.length, data: socialChecksum({ train, selection }) } });
  makeV8(artifact, archives.v5, archiveVersions.v5);
  return artifact;
}

if (!isMainThread && workerData?.collectV8) parentPort.postMessage(collectBatch(workerData));
else if (isMainThread && process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [, , cmd, out, arg, ...splits] = process.argv;
  if (cmd === "collect") {
    const workers = Math.min(Number(arg) || cpus().length, cpus().length);
    const data = { versions: { ...archiveVersions, rules: rulesVersion(await buildRules()) } };
    for (const split of splits) {
      const cursor = new Int32Array(new SharedArrayBuffer(4));
      const batches = await Promise.all(Array.from({ length: workers }, () => new Promise((resolve, reject) => {
        const w = new Worker(new URL(import.meta.url), { workerData: { collectV8: true, split, cursor } });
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
