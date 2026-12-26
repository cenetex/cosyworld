import { describe, expect, it } from "vitest";

import {
  PLAN_JOB,
  REQUIRED_JOBS,
  RUST_JOBS,
  commitVerdict,
  trainVerdict,
  scheduledProof,
} from "../../scripts/main-checks-for-commit.mjs";

const done = (name, conclusion = "success") => ({
  name,
  status: "completed",
  conclusion,
});
const green = () => [
  done(PLAN_JOB),
  ...REQUIRED_JOBS.map((name) => done(name)),
  ...RUST_JOBS.map((name) => done(name)),
];
const run = (status = "completed", id = 1) => ({
  id,
  status,
  html_url: `https://example.test/runs/${id}`,
});

describe("main checks for a production commit", () => {
  it("reuses a train whose checks all passed", () => {
    expect(trainVerdict(run(), green())).toBe("passed");
  });

  it("accepts skipped Rust jobs only when the plan passed", () => {
    const skipped = (plan) => [
      done(PLAN_JOB, plan),
      ...REQUIRED_JOBS.map((name) => done(name)),
      ...RUST_JOBS.map((name) => done(name, "skipped")),
    ];
    expect(trainVerdict(run(), skipped("success"))).toBe("passed");
    expect(trainVerdict(run(), skipped("failure"))).toBe("failed");
  });

  it("fails on any failed or cancelled check", () => {
    const jobs = green();
    jobs[3] = done(jobs[3].name, "failure");
    expect(trainVerdict(run(), jobs)).toBe("failed");
    jobs[3] = done(jobs[3].name, "cancelled");
    expect(trainVerdict(run(), jobs)).toBe("failed");
  });

  it("waits while a train's checks still run", () => {
    const jobs = green();
    jobs[2] = { name: jobs[2].name, status: "in_progress", conclusion: null };
    expect(trainVerdict(run("in_progress"), jobs)).toBe("pending");
    expect(trainVerdict(run("in_progress"), [])).toBe("pending");
    expect(trainVerdict(run(), [])).toBe("failed");
  });

  it("prefers any passing train, then a running one", () => {
    const failed = green();
    failed[1] = done(failed[1].name, "failure");
    const pass = { run: run("completed", 2), jobs: green() };
    const bad = { run: run("completed", 1), jobs: failed };
    const open = { run: run("in_progress", 3), jobs: [] };
    expect(commitVerdict([bad, pass]).verdict).toBe("passed");
    expect(commitVerdict([bad, pass]).run.id).toBe(2);
    expect(commitVerdict([bad, open]).verdict).toBe("pending");
    expect(commitVerdict([bad]).verdict).toBe("failed");
    expect(commitVerdict([]).verdict).toBe("missing");
  });
});

describe("scheduled checks", () => {
  const sha = "a".repeat(40);
  const train = (jobs, fields = {}) => ({
    run: { ...run(), conclusion: "success", head_branch: "main", head_sha: sha, event: "push", ...fields },
    jobs,
  });
  const browser = "Check main / Browser smokes (smoke-card-boot)";
  const all = "Check main / All checks";
  const passed = train([...green(), done(browser), done(all)]);

  it("uses the same main commit even after another scheduled no-op", () => {
    const noop = train([], { event: "schedule" });
    expect(scheduledProof([noop, passed], sha)).toBe(passed.run);
    expect(scheduledProof([passed], "b".repeat(40))).toBeNull();
    expect(scheduledProof([train(passed.jobs, { head_branch: "other" })], sha)).toBeNull();
  });

  it("requires complete evidence and never masks a newer failure", () => {
    for (const bad of [
      train([done(all)]),
      train([...green(), done(all)]),
      train([...green(), done(browser), done(all, "failure")]),
      train(passed.jobs, { status: "in_progress" }),
      train(passed.jobs, { conclusion: "failure" }),
    ]) expect(scheduledProof([bad, passed], sha)).toBeNull();
    expect(scheduledProof([], sha)).toBeNull();
  });
});
