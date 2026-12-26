#!/usr/bin/env node

import { fileURLToPath } from "node:url";
import path from "node:path";

export const CHECKS_PREFIX = "Check main / ";
export const PLAN_JOB = `${CHECKS_PREFIX}Change budget, comment ratchet, version, engine gate, and smoke plan`;
export const REQUIRED_JOBS = [
  `${CHECKS_PREFIX}Lint and guides`,
  `${CHECKS_PREFIX}World pack sources`,
  `${CHECKS_PREFIX}Rust formatting`,
  ...[1, 2, 3, 4, 5, 6, 7, 8].map(
    (shard) => `${CHECKS_PREFIX}JavaScript unit tests (${shard}/8)`,
  ),
];
export const RUST_JOBS = [
  `${CHECKS_PREFIX}Rust tests`,
  `${CHECKS_PREFIX}Rust clippy ceiling`,
];

function latest(jobs, name) {
  return jobs
    .filter((job) => job.name === name)
    .sort((a, b) => (b.run_attempt ?? 0) - (a.run_attempt ?? 0))[0];
}

export function trainVerdict(run, jobs) {
  const checks = jobs.filter((job) => job.name?.startsWith(CHECKS_PREFIX));
  const runOpen = run.status !== "completed";
  if (!checks.length) return runOpen ? "pending" : "failed";
  const plan = latest(jobs, PLAN_JOB);
  let pending = false;
  for (const name of [...REQUIRED_JOBS, ...RUST_JOBS]) {
    const job = latest(jobs, name);
    if (!job || job.status !== "completed") {
      if (!runOpen) return "failed";
      pending = true;
      continue;
    }
    if (job.conclusion === "success") continue;
    const rustSkipped =
      RUST_JOBS.includes(name) &&
      job.conclusion === "skipped" &&
      plan?.conclusion === "success";
    if (!rustSkipped) return "failed";
  }
  return pending ? "pending" : "passed";
}

export function commitVerdict(trains) {
  const verdicts = trains.map(({ run, jobs }) => ({
    run,
    verdict: trainVerdict(run, jobs),
  }));
  for (const wanted of ["passed", "pending", "failed"]) {
    const hit = verdicts.find((v) => v.verdict === wanted);
    if (hit) return { verdict: wanted, run: hit.run };
  }
  return { verdict: "missing", run: null };
}

export function scheduledProof(trains, sha) {
  for (const { run, jobs } of trains) {
    if (run.head_branch !== "main" || run.head_sha !== sha) continue;
    if (run.status !== "completed" || run.conclusion !== "success") return null;
    const checks = jobs.filter((job) => job.name?.startsWith(CHECKS_PREFIX));
    if (!checks.length && run.event === "schedule") continue;
    if (
      latest(checks, `${CHECKS_PREFIX}All checks`)?.conclusion === "success" &&
      latest(checks, PLAN_JOB)?.conclusion === "success" &&
      checks.some((job) => job.name.startsWith(`${CHECKS_PREFIX}Browser smokes (`) && job.conclusion === "success") &&
      trainVerdict(run, checks) === "passed"
    ) return run;
    return null;
  }
  return null;
}

async function api(route) {
  const base = process.env.GITHUB_API_URL || "https://api.github.com";
  const response = await fetch(`${base}${route}`, {
    headers: {
      accept: "application/vnd.github+json",
      authorization: `Bearer ${process.env.GH_TOKEN}`,
      "x-github-api-version": "2022-11-28",
    },
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) throw new Error(`${route}: HTTP ${response.status}`);
  return response.json();
}

async function trainsFor(repo, sha) {
  const { workflow_runs: runs } = await api(
    `/repos/${repo}/actions/workflows/deploy.yml/runs?head_sha=${sha}&per_page=20&exclude_pull_requests=true`,
  );
  const trains = [];
  for (const run of runs) {
    if (
      String(run.id) === String(process.env.GITHUB_RUN_ID) ||
      !String(run.display_title ?? "").startsWith(".dev train ")
    )
      continue;
    const jobs = [];
    for (let page = 1; ; page += 1) {
      const batch = (
        await api(
          `/repos/${repo}/actions/runs/${run.id}/jobs?per_page=100&filter=latest&page=${page}`,
        )
      ).jobs;
      jobs.push(...batch);
      if (batch.length < 100) break;
    }
    trains.push({ run, jobs });
  }
  return trains;
}

async function main() {
  const repo = process.env.GH_REPO;
  const sha = process.env.GITHUB_SHA;
  if (!repo || !process.env.GH_TOKEN || !sha)
    throw new Error("GH_REPO, GH_TOKEN and GITHUB_SHA are required");
  if (process.argv.includes("--scheduled")) {
    const proof = scheduledProof(await trainsFor(repo, sha), sha);
    console.log(proof ? `reuse=true\nrun=${proof.html_url}` : "reuse=false");
    return;
  }
  const waitMs = Number(process.env.MAIN_CHECKS_WAIT_SECS ?? 2700) * 1000;
  const until = Date.now() + waitMs;
  for (;;) {
    const { verdict, run } = commitVerdict(await trainsFor(repo, sha));
    if (verdict === "passed") {
      console.log(`reuse=true\nrun=${run.html_url}`);
      return;
    }
    if (verdict !== "pending" || Date.now() > until) {
      const reason =
        verdict === "pending"
          ? "main's checks were still running"
          : verdict === "missing"
            ? "main never checked this commit"
            : "main's checks did not all pass on this commit";
      console.log(`reuse=false\nreason=${reason}`);
      if (run) console.log(`run=${run.html_url}`);
      return;
    }
    console.error(`[main-checks] waiting for ${run.html_url}`);
    await new Promise((resolve) => setTimeout(resolve, 60_000));
  }
}

const invokedPath = process.argv[1] ? path.resolve(process.argv[1]) : "";
if (invokedPath === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(`[main-checks] ${error.message}`);
    console.log("reuse=false\nreason=could not read main's checks");
  });
}
