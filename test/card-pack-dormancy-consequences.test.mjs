import { expect, it } from "vitest";
import { createLandingWorld } from "../v2/card-game/pack-landing.mjs";
import {
  entityActive,
  packDefinition,
  packRouteOpen,
} from "../v2/card-game/pack-registry.mjs";
import {
  encodeSave,
  exits,
  legalActions,
  play,
  validateWorld,
} from "../v2/card-game/world.mjs";
import { dispatchShared } from "../v2/card-game/shared-world.mjs";
import { beside } from "./helpers/find-person.mjs";
import { stepToward } from "./helpers/c-find.mjs";

const cottage = "forest-cottage",
  garden = "forest-garden",
  trail = "forest-trail",
  oak = "forest-oak";
const charm = "forest-wolfprint-charm",
  button = "forest-button-vale",
  scarf = "forest-scarf-vale";
const forest = (w) => w.packs["lonely-forest"];
const toggle = (enable) => ({ kind: "pack", pack: "cottage", enable });

function journey() {
  let world = createLandingWorld(packDefinition("lonely-forest"), 17);
  expect(forest(world).receipts).toEqual({});
  const commit = (action) => {
    const before = structuredClone(world);
    const result = play(world, action, world.revision);
    expect(result.ok, result.error).toBe(true);
    expect(world).toEqual(before);
    const next = result.state;
    expect(next.revision).toBe(before.revision + 1);
    expect(next.turn).toBe(before.turn + Number(action.kind !== "pack"));
    const clone = structuredClone(next);
    expect(validateWorld(clone)).toBe(clone);
    for (const key of ["met", "receipts"])
      for (const [id, turn] of Object.entries(forest(before)[key]))
        expect(forest(next)[key][id]).toBe(turn);
    world = next;
    return world;
  };
  const step = (kind, fields = {}) => {
    const action = legalActions(world).find(
      (a) =>
        a.kind === kind &&
        !a.sleep &&
        !a.guards &&
        Object.entries(fields).every(([key, value]) => a[key] === value),
    );
    expect(action, `${kind} ${JSON.stringify(fields)}`).toBeTruthy();
    return commit(action);
  };
  const reject = (action, stale = false) => {
    const before = structuredClone(world);
    expect(play(world, action, world.revision - Number(stale)).ok).toBe(false);
    expect(world).toEqual(before);
  };
  const goPlace = (place) => {
    for (let i = 0; i < 24 && world.actors.vale.place !== place; i++)
      step("move", { target: stepToward(world, place) });
    expect(world.actors.vale.place).toBe(place);
  };
  const reach = (id, done = () => beside(world, id)) => {
    for (let i = 0; i < 192 && !done(); i++) {
      const to = stepToward(world, world.actors[id].place);
      if (to) step("move", { target: to });
      else step("wait");
    }
    expect(done()).toBe(true);
  };
  return {
    step,
    commit,
    reject,
    goPlace,
    reach,
    get world() {
      return world;
    },
  };
}

for (const ending of ["keep", "give"])
  it(`keeps earned Forest ${ending} evidence through two Cottage dormancies`, () => {
    const run = journey();
    const talk = (id) => {
      run.reach(id);
      run.step("talk", { target: id });
    };
    talk("rati");
    talk("rati");
    run.goPlace(oak);
    for (let i = 0; i < 96 && !forest(run.world).flags["forest-path-cleared"]; i++) {
      const ready = run.world.actors.whiskerwind.place === oak &&
        legalActions(run.world).some((a) => a.kind === "talk" && a.target === "oak");
      if (ready) run.step("talk", { target: "oak" });
      else run.step("wait");
    }
    expect(forest(run.world).flags["forest-path-cleared"]).toBe(true);
    run.goPlace(garden);
    talk("skull");
    run.goPlace(trail);
    run.step("take", { item: charm });
    run.goPlace(oak);
    expect(exits(run.world, oak, "vale")).toContain(trail);
    talk("oak");
    run.goPlace(cottage);
    run.reach("rati");
    if (ending === "keep") run.step("wait");
    else run.step("give", { item: charm, target: "rati" });
    const { turn, revision } = run.world;
    const earned = structuredClone(forest(run.world));
    expect(Object.keys(earned.met)).toEqual(
      expect.arrayContaining(["rati", "skull", "oak"]),
    );
    expect(earned.flags["forest-homecoming-shared"]).toBe(true);
    expect([
      earned.receipts["forest-keep-charm"],
      earned.receipts["forest-leave-charm"],
    ]).toEqual(ending === "keep" ? [turn, undefined] : [undefined, turn]);
    expect(packRouteOpen(run.world, garden, trail)).toBe(true);
    expect(run.world.items[charm].holder).toBe(
      ending === "keep" ? "vale" : cottage,
    );
    expect(packRouteOpen(run.world, oak, trail)).toBe(false);

    // Shared packs deliberately do not toggle, even with legally earned progress.
    const shared = dispatchShared({
      op: "create",
      save: encodeSave(run.world),
    }).world;
    const before = structuredClone(shared);
    for (const enable of [false, true]) {
      const request = {
        op: "play",
        actor: "vale",
        world: shared,
        action: toggle(enable),
      };
      const result = dispatchShared(request);
      expect(result.ok).toBe(false);
      expect(result.error).toMatch(/Shared worlds keep every pack/);
      expect(shared).toEqual(before);
    }

    for (let cycle = 0; cycle < 2; cycle++) {
      run.reject(toggle(false), true);
      run.commit(toggle(false));
      expect(run.world.disabledPacks).toContain("cottage");
      expect(run.world.actors.vale.place).toBe("attic");
      for (const id of [cottage, "rati", charm])
        expect(entityActive(run.world, id)).toBe(false);
      expect(run.world.items[charm].holder).toBe(cottage);
      expect(legalActions(run.world).some((a) => a.target === cottage)).toBe(
        false,
      );
      expect(forest(run.world)).toEqual(earned);
      run.reject(toggle(false));
      // Re-enabling retains the receipt, but does not return the charm to Vale.
      run.commit(toggle(true));
      expect(run.world.disabledPacks).toBeUndefined();
      expect(entityActive(run.world, charm)).toBe(true);
      expect(run.world.items[charm].holder).toBe(cottage);
      expect(forest(run.world)).toEqual(earned);
      run.reject(toggle(true));
      // The garden gate stays open; the Oak's shortcut needs the charm nearby.
      expect(packRouteOpen(run.world, garden, trail)).toBe(true);
      expect(packRouteOpen(run.world, oak, trail)).toBe(false);
      const saved = encodeSave(run.world);
      legalActions(run.world);
      legalActions(run.world);
      expect(encodeSave(run.world)).toBe(saved);
    }
    expect([run.world.turn, run.world.revision]).toEqual([turn, revision + 4]);
  });

it("keeps an earned scarf upgrade without waking its consumed items", () => {
  const run = journey();
  run.step("move", { target: garden });
  run.reach("rati", () => forest(run.world).receipts["forest-hide-button-vale"] !== undefined);
  // The hash hides the button in any active place, so it moves with every
  // world change; this test is about the scarf, not where it hides.
  expect(entityActive(run.world, run.world.items[button].holder)).toBe(true);
  run.world.items[button].holder = garden;
  const hidden = forest(run.world).receipts["forest-hide-button-vale"];
  run.goPlace(garden);
  run.step("take", { item: button });
  run.reach("rati");
  run.step("give", { item: button, target: "rati" });
  const sewn = run.world.turn;
  run.goPlace(cottage);
  run.step("take", { item: scarf });
  const { turn, revision } = run.world;
  const earned = structuredClone(forest(run.world));
  expect(earned.receipts).toMatchObject({
    "forest-hide-button-vale": hidden,
    "forest-sew-scarf-vale": sewn,
    "forest-wear-scarf-vale": turn,
  });
  const check = () => {
    expect(forest(run.world)).toEqual(earned);
    expect(run.world.actors.vale.upgrades).toEqual(["scarf"]);
    expect(run.world.actors.mara.upgrades || []).toEqual([]);
    expect(forest(run.world).flags["forest-scarf-vale-worn"]).toBe(true);
    expect(
      forest(run.world).receipts["forest-wear-scarf-mara"],
    ).toBeUndefined();
    for (const item of [button, scarf]) {
      expect(run.world.items[item]).toEqual({ holder: cottage, history: [] });
      expect(entityActive(run.world, item)).toBe(false);
      expect(legalActions(run.world).some((a) => a.item === item)).toBe(false);
    }
  };
  check();
  for (let cycle = 0; cycle < 2; cycle++) {
    for (const enable of [false, true]) {
      run.commit(toggle(enable));
      check();
    }
  }
  expect([run.world.turn, run.world.revision]).toEqual([turn, revision + 4]);
});
