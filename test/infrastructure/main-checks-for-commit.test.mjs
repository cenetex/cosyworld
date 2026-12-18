import { describe, expect, it } from "vitest";

import {
  PLAN_JOB,
  REQUIRED_JOBS,
  RUST_JOBS,
  commitVerdict,
  trainVerdict,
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
