import { afterEach, describe, expect, it } from "vitest";
import { ESCORT_RULES } from "../v2/card-game/resident-home.mjs";
import { STALL_TURNS, heldOf, wantOf } from "../v2/card-game/want.mjs";
import { createWorld, plan, wantAPI } from "../v2/card-game/world.mjs";
import { escortWant, settleEscorts } from "../v2/card-game/world/escort.mjs";
import { rivalData } from "../v2/card-game/world/office.mjs";
import { withPlanRanker } from "../v2/card-game/world/ranker.mjs";
import { reviseStalledWants } from "../v2/card-game/want.mjs";
import { wantPlace } from "../v2/card-game/world/resident-life.mjs";
import { deserializeWeights } from "../v2/card-game/world/ranker.mjs";
import weightsJson from "../v2/card-game/world/ranker-weights.json" with { type: "json" };

const FAR = "greek-sanctuary", MID = "greek-palace", NEAR = "greek-courtyard";
const rivalry = {
  id: "test-house", office: "test-token", place: NEAR, guard: "test-guard",
  members: ["test-courier", "test-ally", "test-other", "test-guard", "test-a"],
  rivals: [["test-a"], ["test-b"]],
};
const stand = (s, id, place, extra = {}) => {
  s.actors[id] = { ...structuredClone(s.actors.vale), place, trust: {}, talked: [], want: null, ...extra };
};
function world() {
  rivalData.override = [rivalry];
  ESCORT_RULES["test-courier"] = true;
  const s = createWorld({ seed: 11, packScopes: { "greek-drama": "full" } });
  for (const id of Object.keys(s.actors)) if (id !== "vale") s.actors[id].place = "greek-gate";
  stand(s, "test-courier", MID, { trust: { "test-ally": 1 } });
  stand(s, "test-ally", FAR, { content: true });
  stand(s, "test-other", FAR, { content: true });
  stand(s, "test-guard", FAR, { content: true });
  stand(s, "test-a", NEAR);
  stand(s, "test-b", NEAR);
  s.items["test-token"] = { holder: "test-courier", history: [] };
  s.actors["test-courier"].want = { kind: "item", target: "test-token", since: s.turn, refusals: 0, step: { verb: "give", to: "test-b" } };
  return s;
}
afterEach(() => {
  rivalData.override = null;
  delete ESCORT_RULES["test-courier"];
});
const ranked = (fn) => withPlanRanker({ weights: deserializeWeights(weightsJson) }, fn);
const both = (name, fn) => {
  it(`${name} (no ranker)`, () => fn((run) => run()));
  it(`${name} (ranker)`, () => fn(ranked));
};

describe("the escort is a want", () => {
  it("is taken by an idle member of the courier's house, and by no one else", () => {
    const s = world();
    settleEscorts(s);
    expect(wantOf(s, "test-ally")).toMatchObject({ kind: "person", target: "test-courier", step: { verb: "bring", to: "test-b" } });
    expect(wantOf(s, "test-other")).toMatchObject({ kind: "person", target: "test-courier" });
    expect(wantOf(s, "test-guard")).toBeNull();
    expect(wantOf(s, "test-a")).toBeNull();
    expect(wantOf(s, "test-b")).toBeNull();
    expect(wantOf(s, "test-courier").target).toBe("test-token");
  });

  it("takes only a free slot and never replaces a want already held", () => {
    const s = world();
    const own = { kind: "place", target: "greek-well", since: s.turn, refusals: 0 };
    s.actors["test-ally"].want = own;
    delete s.actors["test-ally"].content;
    settleEscorts(s);
    expect(heldOf(s.actors["test-ally"])).toEqual([own]);
    expect(wantOf(s, "test-other").target).toBe("test-courier");
  });

  it("is not offered when the courier cannot reach where it is going", () => {
    const s = world();
    s.actors["test-b"].place = "attic";
    expect(escortWant(s, "test-ally")).toBeNull();
    s.actors["test-b"].place = NEAR;
    s.actors["test-ally"].place = "attic";
    expect(escortWant(s, "test-ally")).toBeNull();
  });

  it("ends when the courier no longer needs one, loses the token, or arrives", () => {
    for (const end of [
      (s) => delete ESCORT_RULES["test-courier"],
      (s) => (s.items["test-token"].holder = "test-b"),
      (s) => (s.actors["test-courier"].place = NEAR),
      (s) => (s.actors["test-courier"].want = null),
    ]) {
      const s = world();
      settleEscorts(s);
      expect(wantOf(s, "test-ally")).not.toBeNull();
      end(s);
      settleEscorts(s);
      expect(wantOf(s, "test-ally")).toBeNull();
      expect(s.actors["test-ally"].content).toBe(true);
    }
  });

  it("is set aside by the stalled-want rule and not taken again at once", () => {
    const s = world();
    settleEscorts(s);
    s.turn += STALL_TURNS;
    reviseStalledWants(s, Object.keys(s.actors), wantAPI(s));
    expect(wantOf(s, "test-ally")?.target).not.toBe("test-courier");
    settleEscorts(s);
    expect(wantOf(s, "test-ally")?.target).not.toBe("test-courier");
  });

  both("walks to the courier, then goes along with it", (run) => {
    const s = world();
    settleEscorts(s);
    expect(wantPlace(s, "test-ally")).toBe(MID);
    run(() => {
      expect(plan(s, "test-ally").action).toMatchObject({ kind: "move", target: MID });
      s.actors["test-ally"].place = MID;
      expect(plan(s, "test-ally").action).toMatchObject({ kind: "accompany", target: "test-courier", destination: "greek-road-theban-stair" });
    });
  });

  both("leaves a member busy with its own want alone", (run) => {
    const s = world();
    s.actors["test-other"].want = { kind: "place", target: "greek-well", since: s.turn, refusals: 0 };
    settleEscorts(s);
    run(() => {
      expect(wantOf(s, "test-other").target).toBe("greek-well");
      expect(plan(s, "test-other").action?.target).not.toBe("test-courier");
    });
  });
});
