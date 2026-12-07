#!/usr/bin/env node

// Print the commit the primary Fly app last rolled out, from earlier Deploy
// runs, or nothing when none is found; with --checked, the newest train whose
// checks passed. A main push compares with the rollout rather than the
// previous push: a superseded run cancels itself, and the commit after it may
// change only docs, so the previous push may never have reached .dev.
// Printing nothing makes the impact check deploy.

import { fileURLToPath } from "node:url";
import path from "node:path";

// A run rolled out the primary app when one of these steps succeeded, even if
// a later verification step failed: that commit is what the app now runs.
export const ROLLOUT_STEPS = [
  { job: "Deploy main to .dev", step: "Roll out .dev" },
  { job: "Deploy primary to Fly", step: "Deploy primary Fly app" },
];
export const RESTORE_JOB = "Return .dev to the main commit it ran";
export const RESTORE_STEP = "Roll .dev forward";

export function rolledOut(jobs) {
  return jobs.some((job) =>
    ROLLOUT_STEPS.some(
      (rollout) =>
        job.name === rollout.job &&
        (job.steps ?? []).some(
          (step) => step.name === rollout.step && step.conclusion === "success",
        ),
    ),
  );
}

function legacyTarget(history, index, step) {
  const at = step.started_at ?? step.completed_at;
  if (!at) return "";
  for (const { run, jobs } of history.slice(index + 1)) {
    const rolloutJobs = jobs.filter((job) => rolledOut([job]));
    const before = rolloutJobs.filter((job) =>
      (job.steps ?? []).some(
        (s) =>
          ROLLOUT_STEPS.some((r) => r.job === job.name && r.step === s.name) &&
          s.conclusion === "success" &&
          s.completed_at &&
          s.completed_at <= at,
      ),
    );
    if (!before.length) {
      if (
        rolloutJobs.some((job) =>
          job.steps.some((s) => s.conclusion === "success" && !s.completed_at),
        )
      )
        return "";
      continue;
    }
    const finished =
      run.status === "completed" && run.updated_at && run.updated_at <= at;
    const trainFinished = before.some(
      (job) =>
        job.name === ROLLOUT_STEPS[0].job &&
        job.completed_at &&
        job.completed_at <= at,
    );
    // A later rerun or unfinished production run makes the old choice unclear.
    return finished || trainFinished ? run.head_sha : "";
  }
  return "";
}

// A restore or a failed .dev rollout's return records its exact commit in its
// name. Its completion time orders it with the other rollouts, including
// reruns of older runs. A running train counts once its rollout job is done.
export async function lastRollout({ runs, jobsFor, currentRunId }) {
  const eligible = runs.filter(
    (run) =>
      String(run.id) !== String(currentRunId) &&
      /^[0-9a-f]{40}$/.test(run.head_sha ?? ""),
  );
  const history = await Promise.all(
    eligible.map(async (run) => {
      let jobs = (await jobsFor(run.id)) ?? [];
      if (run.status !== "completed") {
        jobs = jobs.filter((job) => job.status === "completed");
      }
      return { run, jobs };
    }),
  );
  const events = history.flatMap(({ run, jobs }, index) =>
    jobs.flatMap((job) =>
      (job.steps ?? []).flatMap((step, order) => {
        if (step.conclusion !== "success") return [];
        let sha;
        if (
          ROLLOUT_STEPS.some(
            (rollout) => job.name === rollout.job && step.name === rollout.step,
          )
        ) {
          sha = run.head_sha;
        } else if (
          job.name === RESTORE_JOB ||
          job.name === ROLLOUT_STEPS[0].job
        ) {
          sha = step.name?.match(
            /^Roll \.dev (?:forward|back) to ([0-9a-f]{40})$/,
          )?.[1];
          if (job.name === RESTORE_JOB && step.name === RESTORE_STEP) {
            // Older workflows restored the first earlier rollout's head SHA.
            // Preserve that recorded behavior while their runs remain in view.
            sha = legacyTarget(history, index, step);
          }
        }
        if (sha === undefined) return [];
        return [
          {
            sha,
            at: step.completed_at ?? "",
            index,
            order,
            restore: job.name === RESTORE_JOB,
          },
        ];
      }),
    ),
  );
  events.sort(
    (a, b) =>
      b.at.localeCompare(a.at) ||
      a.index - b.index ||
      Number(b.restore) - Number(a.restore) ||
      b.order - a.order,
  );
  return events[0]?.sha ?? "";
}

export const CHECKS_JOB = "Check main / All checks";
export const HEALTHY_IMAGE_PAIRS = [
  { image: "Build the .dev image", deploy: "Deploy main to .dev" },
  { image: "Prepare primary image", deploy: "Deploy primary to Fly" },
];

export async function lastHealthyImage({ runs, jobsFor, currentRunId }) {
  for (const run of runs) {
    if (
      String(run.id) === String(currentRunId) ||
      run.status !== "completed" ||
      !/^[0-9a-f]{40}$/.test(run.head_sha ?? "")
    )
      continue;
    const jobs = (await jobsFor(run.id)) ?? [];
    const ok = (name) =>
      jobs.some((job) => job.name === name && job.conclusion === "success");
    if (HEALTHY_IMAGE_PAIRS.some(({ image, deploy }) => ok(image) && ok(deploy)))
      return run.head_sha;
  }
  return "";
}

export async function lastChecked({ runs, jobsFor, currentRunId }) {
  for (const run of runs) {
    if (
      String(run.id) === String(currentRunId) ||
      !/^[0-9a-f]{40}$/.test(run.head_sha ?? "") ||
      !String(run.display_title ?? "").startsWith(".dev train ")
    )
      continue;
    const jobs = (await jobsFor(run.id)) ?? [];
    if (
      jobs.some(
        (job) => job.name === CHECKS_JOB && job.conclusion === "success",
      )
    )
      return run.head_sha;
  }
  return "";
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

async function main() {
  const repo = process.env.GH_REPO;
  if (!repo || !process.env.GH_TOKEN)
    throw new Error("GH_REPO and GH_TOKEN are required");
  const { workflow_runs: runs } = await api(
    `/repos/${repo}/actions/workflows/deploy.yml/runs?per_page=40&exclude_pull_requests=true`,
  );
  const checked = process.argv.includes("--checked");
  const healthyImage = process.argv.includes("--healthy-image");
  const finder = checked
    ? lastChecked
    : healthyImage
      ? lastHealthyImage
      : lastRollout;
  const sha = await finder({
    runs,
    currentRunId: process.env.GITHUB_RUN_ID,
    jobsFor: async (id) => {
      const jobs = [];
      for (let page = 1; ; page += 1) {
        const batch = (
          await api(
            `/repos/${repo}/actions/runs/${id}/jobs?per_page=100&filter=all&page=${page}`,
          )
        ).jobs;
        jobs.push(...batch);
        if (batch.length < 100) return jobs;
      }
    },
  });
  if (sha) console.log(sha);
  else if (!checked && !healthyImage)
    console.error("[last-dev-rollout] no earlier rollout found; deploying");
}

const invokedPath = process.argv[1] ? path.resolve(process.argv[1]) : "";
if (invokedPath === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    // Without a known base the impact check deploys, which is the safe side.
    console.error(`[last-dev-rollout] ${error.message}; deploying`);
  });
}
