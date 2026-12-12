import { startAttend } from "../v2/card-game/world/dwell.mjs";
import { describe, expect, it } from "vitest";
import { decodeSave, encodeSave } from "../v2/card-game/world.mjs";
import { makeSocialPrior, curriculumFeatures, CURRICULUM_FEATURES, CURRICULUM_FORMAT, socialChecksum } from "../v2/card-game/world/social-prior.mjs";
import { curriculum, curriculumFork, neutral } from "../v2/scripts/social-curriculum.mjs";
import { travelCases } from "../v2/scripts/social-travel.mjs";
import { advance } from "../v2/scripts/social-forks.mjs";
import old from "../v2/card-game/world/social-prior-weights.json" with {type:"json"};
import models from "../v2/card-game/world/social-curriculum-weights.json" with {type:"json"};

const socialPrior = makeSocialPrior(models.neural);
describe("expanded social curriculum", () => {
  it("uses disjoint cases and records the exact development split", () => {
    const seen = new Set();
    for (const split of ["train","selection","holdout"]) {
      const cases = curriculum(split);
      expect(new Set(cases.map(c => c.family))).toEqual(new Set(["request","travel","delivery","interruption"]));
      if (split !== "holdout") expect(cases.map(c => c.seed)).toEqual(models.neural.meta[split]);
      for (const c of cases) {
        expect(seen.has(c.seed), c.id).toBe(false);
        expect(c.progress(c.s), c.id).toBe(0);
        seen.add(c.seed);
      }
    }
  });

  it("rejects a relabeled legacy model even if the checksum is recomputed", () => {
    expect(makeSocialPrior(models.linear)).toBeTypeOf("function");
    const {checksum,...wrong} = old.neural;
    expect(checksum).toBe("53f0152e");
    wrong.format = CURRICULUM_FORMAT;
    expect(() => makeSocialPrior({...wrong, checksum:socialChecksum(wrong)})).toThrow();
  });

  it("links the measured return to joint arrival and leaves the source intact", () => {
    const c = travelCases("train")[1];
    const save = encodeSave(c.s);
    const rows = curriculumFork(c);
    expect(rows.find(r => r.x[CURRICULUM_FEATURES.indexOf("accompany")])).toMatchObject({reached:1, accepted:true});
    expect(rows.every(r => r.x.length === CURRICULUM_FEATURES.length && r.x.every(Number.isInteger))).toBe(true);
    expect(encodeSave(c.s)).toBe(save);
  });

  it("masks new trial inputs when history is disabled and ignores partner memory", () => {
    const c = travelCases("train")[0];
    let input;
    const w = advance(c.s, {...neutral, filter:(_,id) => id === c.actor,
      socialPrior:i => { input = i; return i.action.kind === "talk" ? 4 : 0; }});
    const resumed = {...input,world:w};
    const x = curriculumFeatures(resumed);
    expect(x[CURRICULUM_FEATURES.indexOf("priorAttempt")]).toBe(64);
    const masked = curriculumFeatures({...resumed, ignoreHistory:true});
    delete w.memories[c.target].learning;
    expect(curriculumFeatures(resumed)).toEqual(x);
    delete w.memories[c.actor].learning;
    expect(curriculumFeatures(resumed)).toEqual(masked);
  });

  it("keeps a courtesy hold when an invitation resumes with the experiment off", () => {
    const c = travelCases("train")[5];
    const w = advance(c.s, {...neutral, filter:(_,id) => id === c.actor,
      socialPrior:({action}) => action.kind === "talk" ? 4 : 0});
    expect(w.memories[c.actor].learning.at(-1).goal.kind).toBe("accompany");
    startAttend(w, c.actor);
    const next = advance(decodeSave(encodeSave(w)), null);
    expect(next.actors[c.actor].place).toBe(w.actors[c.actor].place);
    expect(next.memories[c.actor].learning.at(-1).action.kind).not.toBe("accompany");
  });

  it("keeps shadow saves identical and resumes deterministically under the new model", () => {
    const c = travelCases("holdout")[0], hook = {...neutral,socialPrior};
    expect(encodeSave(advance(c.s,{...hook,shadow:true}))).toBe(encodeSave(advance(c.s,null)));
    const w = advance(c.s,hook);
    expect(encodeSave(advance(decodeSave(encodeSave(w)),hook))).toBe(encodeSave(advance(w,hook)));
  });
});
