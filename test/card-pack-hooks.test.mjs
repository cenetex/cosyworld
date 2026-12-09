import { afterEach, describe, expect, it } from "vitest";
import { createWorld, legalActions, play } from "../v2/card-game/world.mjs";
import {
  packHooks,
  registerPackHook,
  unregisterPackHook,
} from "../v2/card-game/world/pack-hooks.mjs";

const TEST_HOOK_ID = "test-synthetic-pack";

describe("pack lifecycle hooks", () => {
  afterEach(() => {
    unregisterPackHook(TEST_HOOK_ID);
  });

  it("registers the built-in pack hooks in deterministic order", () => {
    expect(packHooks().map((hook) => hook.id)).toEqual([
      "radio",
      "stranded-wayfinder",
      "houses-and-academy",
      "expedition",
    ]);
  });

  it("rejects hooks without a non-empty id", () => {
    expect(() => registerPackHook({})).toThrow(/non-empty id/);
    expect(() => registerPackHook({ id: "" })).toThrow(/non-empty id/);
  });

  it("wires custom pack actions, move blocks, talk hooks, and settlement phases through play()", () => {
    const world = createWorld();
    const here = world.actors.vale.place;
    const baseMoves = legalActions(world, "vale").filter((a) => a.kind === "move");
    expect(baseMoves.length).toBeGreaterThan(0);
    const blockedTarget = baseMoves[0].target;

    const phases = [];
    let chimed = false;
    registerPackHook({
      id: TEST_HOOK_ID,
      verbs: ["custom-chime"],
      roomLockedVerbs: ["custom-chime"],
      blocksMove(_s, from, to) {
        return from === here && to === blockedTarget;
      },
      humanActions(s, actor, { offer }) {
        if (s.actors[actor].place !== here) return [];
        return [{
          ...offer("custom-chime", actor, null, null, "Vale chimes softly.", []),
          key: `custom-chime:${actor}`,
          label: "Chime",
        }];
      },
      applyAction(_s, action) {
        if (action.kind !== "custom-chime") return null;
        chimed = true;
        return { text: "Vale chimes softly at the water." };
      },
      onTalk(_s, actor, target) {
        phases.push(`talk:${actor}:${target}`);
      },
      settleBeforeGuards() {
        phases.push("beforeGuards");
      },
      settleBeforeHeld() {
        phases.push("beforeHeld");
      },
      settleAfterExits() {
        phases.push("afterExits");
      },
    });

    const actions = legalActions(world, "vale");
    expect(actions.some((a) => a.kind === "move" && a.target === blockedTarget)).toBe(false);
    const chime = actions.find((a) => a.kind === "custom-chime");
    expect(chime).toBeDefined();

    const played = play(world, chime, world.revision, "vale");
    expect(played.ok).toBe(true);
    expect(chimed).toBe(true);
    expect(
      played.state.log.some(
        (entry) =>
          entry.verb === "custom-chime" &&
          entry.text.includes("Vale chimes softly at the water."),
      ),
    ).toBe(true);
    expect(phases).toEqual(["beforeGuards", "beforeHeld", "afterExits"]);

    phases.length = 0;
    const talk = legalActions(played.state, "vale").find((a) => a.kind === "talk");
    expect(talk).toBeDefined();
    const talked = play(played.state, talk, played.state.revision, "vale");
    expect(talked.ok).toBe(true);
    expect(phases[0]).toBe(`talk:vale:${talk.target}`);

    unregisterPackHook(TEST_HOOK_ID);
    expect(legalActions(world, "vale").some((a) => a.kind === "custom-chime")).toBe(false);
    expect(legalActions(world, "vale").some((a) => a.kind === "move" && a.target === blockedTarget)).toBe(true);
  });
});
