import { describe, expect, it } from "vitest";
import "./helpers/still-cast.mjs";
import { dispatchShared } from "../v2/card-game/shared-world.mjs";
import {
  createWorld,
  decodeSave,
  encodeSave,
  legalActions,
  play,
} from "../v2/card-game/world.mjs";
import { guardPost, settleGuards } from "../v2/card-game/resident-guard.mjs";
const guard = "greek-guard",
  beyond = guardPost(guard).to;
function learnedWait(commit = (world, action) => play(world, action)) {
  let world = createWorld({ seed: 2 });
  world.actors.vale.place = "greek-gate";
  world.packs["greek-drama"].met[guard] = 0;
  world.items["greek-creon-writ"].holder = guard;
  settleGuards(world);
  for (const pick of [
    (a) => a.kind === "ask" && a.item === "greek-creon-writ",
    (a) => a.kind === "wait" && !a.sleep && !a.guards,
  ]) {
    const action = legalActions(world).find(pick);
    expect(action).toBeDefined();
    const done = commit(world, action);
    expect(done.ok).toBe(true);
    world = done.state;
  }
  return world;
}
function legacyGuard() {
  const world = learnedWait();
  const trial = world.memories.vale.learning.at(-1);
  trial.action.target = beyond;
  world.log.find((e) => e.seq === trial.seq).guards = beyond;
  return world;
}
describe("learning while waiting at a gate", () => {
  it("records a plain Wait and reloads after the source log is trimmed", () => {
    const world = learnedWait();
    expect(legalActions(world).some((a) => a.guards)).toBe(false);
    const trial = world.memories.vale.learning.at(-1);
    expect(trial.action).toEqual({
      kind: "wait",
      target: null,
      item: null,
      receive: null,
      destination: null,
    });
    expect(world.log.find((e) => e.seq === trial.seq).guards).toBeUndefined();
    expect(decodeSave(encodeSave(world))).toEqual(world);
    world.log = [];
    expect(decodeSave(encodeSave(world))).toEqual(world);
  });
  it("commits the same Wait trial through the shared rules", () => {
    const world = learnedWait((world, action) => {
      const request = {
        op: "play",
        world,
        action,
        actor: "vale",
        claimed: ["vale"],
        present: ["vale"],
      };
      const result = dispatchShared(request);
      return { ok: result.ok, state: result.world };
    });
    expect(world.memories.vale.learning.at(-1).action.target).toBeNull();
  });
  it("keeps legacy Guard learning while removing its player marker", () => {
    const world = legacyGuard();
    world.actors.vale.guarding = beyond;
    const loaded = decodeSave(JSON.stringify(world));
    expect(loaded.actors.vale.guarding).toBeUndefined();
    expect(loaded.memories.vale.learning.at(-1).action.target).toBe(beyond);
    loaded.log = [];
    expect(decodeSave(encodeSave(loaded))).toEqual(loaded);
  });
  it("still checks the saved place against the committed legacy Guard action", () => {
    const world = legacyGuard();
    for (const target of ["unknown-place", "vale", "lamp", "pond"]) {
      const bad = structuredClone(world);
      bad.memories.vale.learning.at(-1).action.target = target;
      expect(() => encodeSave(bad), target).toThrow();
    }
    const plainWait = structuredClone(world);
    const trial = plainWait.memories.vale.learning.at(-1);
    delete plainWait.log.find((e) => e.seq === trial.seq).guards;
    expect(() => encodeSave(plainWait)).toThrow();
  });
});
