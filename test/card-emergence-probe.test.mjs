import { setImmediate as yieldToRunner } from "node:timers/promises";
import { describe, expect, it, vi } from "vitest";

vi.mock("../v2/card-game/packs.json", async (importOriginal) => {
  const real = await importOriginal();
  const { companyPacks } = await import("./helpers/company-world.mjs");
  return {
    default: { ...real.default, packs: [...real.default.packs, ...companyPacks] },
  };
});

const { probe, walker } = await import("./helpers/emergence-probe.mjs");
const { bondedWorld, RESIDENTS } = await import("./helpers/emergence-world.mjs");
const { dayOf, hear } = await import("../v2/card-game/world/rumours.mjs");

const run = (trust, extra = {}) =>
  probe({
    makeWorld: (seed) => {
      const state = bondedWorld({ seed, trust });
      // The key opens the yard, so it cannot change hands and seed trust here.
      state.items["co-key"].holder = "co-yard";
      hear(state, "co-ann", {
        subject: "co-b",
        kind: "place",
        at: "co-b",
        holder: null,
        teller: null,
        hops: 0,
        day: dayOf(state),
      });
      return state;
    },
    seeds: [1],
    turns: 150,
    include: (id) => RESIDENTS.includes(id),
    ...extra,
  });

describe("emergence probe on a made-up world", () => {
  it("sees wants spread and rumours retold between bonded residents", { timeout: 120000 }, async () => {
    // Spreading depends on who happens to cross paths, so take the first
    // of a few seeds whose run shows it, and fail if none does.
    let r;
    for (const seed of [1, 2, 3, 4]) {
      r = run(2, { seeds: [seed] });
      if (r.total.heardWants > 0 && r.total.retoldRumours > 0) break;
      await yieldToRunner();
    }
    expect(r.total.heardWants, "wants heard on seeds 1-4").toBeGreaterThan(0);
    expect(r.total.retoldRumours, "rumours retold on seeds 1-4").toBeGreaterThan(0);
  });

  it("moves no items and takes no heard wants from a zero-trust start", { timeout: 60000 }, () => {
    const r = run(0);
    expect(r.total.itemTransfers).toBe(0);
    expect(r.total.rumoursHeld).toBeGreaterThan(0);
    expect(r.total.heardWants).toBe(0);
  });

  it("is the same run twice and counts a walking player", { timeout: 60000 }, () => {
    const a = run(2, { script: walker() });
    expect(JSON.stringify(run(2, { script: walker() }))).toBe(JSON.stringify(a));
    expect(a.perSeed).toHaveLength(1);
  });
});
