import { expect, it } from "vitest";
import { createLandingWorld } from "../v2/card-game/pack-landing.mjs";
import {
  entityActive,
  packDefinition,
} from "../v2/card-game/pack-registry.mjs";
import {
  encodeSave,
  humanAvatarIds,
  legalActions,
  play,
  validateWorld,
} from "../v2/card-game/world.mjs";
import { dispatchShared } from "../v2/card-game/shared-world.mjs";
import { reload } from "./helpers/world-life.mjs";
import { beside } from "./helpers/find-person.mjs";
import { stepToward } from "./helpers/c-find.mjs";
const cottage = "forest-cottage",
  garden = "forest-garden";
const button = "forest-button-vale",
  scarf = "forest-scarf-vale";
const forest = (w) => w.packs["lonely-forest"];
const fresh = () => createLandingWorld(packDefinition("lonely-forest"), 17);
// Match serde_json's request-world key order, without changing any state.
const sorted = (v) =>
  Array.isArray(v)
    ? v.map(sorted)
    : v && typeof v === "object"
      ? Object.fromEntries(
          Object.keys(v)
            .sort()
            .map((k) => [k, sorted(v[k])]),
        )
      : v;
// Mirror host session operations; native tests exercise the shared seat guard.
function session(reduce) {
  let present = [];
  return (world, command) => {
    const { op, actor } = command;
    if (op === "enter") present = [...present, actor];
    if (op === "leave") present = present.filter((id) => id !== actor);
    const request = {
      ...command,
      world,
      claimed: humanAvatarIds,
      present,
      op:
        op === "claim"
          ? "join"
          : ["enter", "leave"].includes(op)
            ? "presence"
            : op,
    };
    return reduce(request);
  };
}
const worn = (world, turns) => {
  expect(world.actors.vale.upgrades).toEqual(["scarf"]);
  expect(world.actors.mara.upgrades || []).toEqual([]);
  for (const [choice, at] of Object.entries(turns))
    expect(forest(world).receipts[`forest-${choice}-vale`]).toBe(at);
  for (const item of [button, scarf]) {
    expect(world.items[item]).toEqual({ holder: cottage, history: [] });
    expect(entityActive(world, item)).toBe(false);
  }
  expect(forest(world).flags["forest-scarf-vale-worn"]).toBe(true);
  expect(forest(world).receipts["forest-wear-scarf-mara"]).toBeUndefined();
};
for (const shared of [false, true])
  it(
    `earns the Forest scarf, retreats and returns without shortcuts (shared ${shared})`,
    () => {
      const hosted = session(dispatchShared);
      let world = fresh();
      expect(world.turn).toBe(0);
      expect(forest(world).receipts).toEqual({});
      if (shared) {
        world = sorted(
          dispatchShared({ op: "create", seed: 17, save: encodeSave(world) })
            .world,
        );
        for (const op of ["claim", "enter"])
          world = sorted(hosted(world, { op, actor: "vale" }).world);
      }
      const view = (w) =>
        shared
          ? hosted(w, { op: "view", actor: "vale" }).actions
          : legalActions(w);
      const step = (kind, fields = {}) => {
        const before = structuredClone(world);
        const action = view(world).find(
          (a) =>
            a.kind === kind &&
            !a.sleep &&
            !a.guards &&
            Object.entries(fields).every(([k, v]) => a[k] === v),
        );
        expect(action, `${kind} ${JSON.stringify(fields)}`).toBeTruthy();
        const result = shared
          ? hosted(world, { op: "play", actor: "vale", action })
          : play(world, action, world.revision);
        expect(result.ok, result.error).toBe(true);
        expect(world).toEqual(before);
        const next = result.world || result.state;
        validateWorld(structuredClone(next));
        for (const [id, at] of Object.entries(forest(before).met))
          expect(forest(next).met[id]).toBe(at);
        world = reload(next);
        expect(view(world)).toEqual(view(next));
        if (shared) world = sorted(world);
        return action;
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
      const reject = (action, stale = false) => {
        const before = encodeSave(world);
        const revision = world.revision - Number(stale);
        const result = shared
          ? hosted(world, { op: "play", actor: "vale", action, revision })
          : play(world, action, revision);
        expect(result.ok).toBe(false);
        expect(encodeSave(world)).toBe(before);
      };
      step("move", { target: garden });
      reach("rati", () => forest(world).receipts["forest-hide-button-vale"] !== undefined);
      const hidden = world.turn;
      // The hash hides the button in any active place, so it moves with every
      // world change; this test is about the scarf, not where it hides.
      expect(entityActive(world, world.items[button].holder)).toBe(true);
      world.items[button].holder = garden;
      expect(forest(world).receipts["forest-hide-button-vale"]).toBe(hidden);
      goPlace(garden);
      step("take", { item: button });
      reach("rati");
      const give = step("give", { item: button, target: "rati" });
      const sewn = world.turn;
      reject(give);
      // Leave the sewn scarf unresolved, reload outside, then return for it.
      for (const target of [garden, cottage]) {
        goPlace(target);
        expect(world.actors.vale.upgrades || []).toEqual([]);
        expect(world.items[scarf].holder).toBe(cottage);
        expect(entityActive(world, scarf)).toBe(true);
        expect(entityActive(world, button)).toBe(false);
        expect(forest(world).receipts["forest-sew-scarf-vale"]).toBe(sewn);
        expect(
          forest(world).receipts["forest-wear-scarf-vale"],
        ).toBeUndefined();
      }
      const take = step("take", { item: scarf });
      const turns = {
        "hide-button": hidden,
        "sew-scarf": sewn,
        "wear-scarf": world.turn,
      };
      reject(take);
      reject(view(world)[0], true);
      for (const target of [garden, cottage]) {
        goPlace(target);
        worn(world, turns);
      }
      expect(turns["hide-button"]).toBeLessThan(turns["sew-scarf"]);
      expect(turns["sew-scarf"]).toBeLessThan(turns["wear-scarf"]);
      if (shared) {
        for (const op of ["claim", "enter", "leave", "enter"])
          world = sorted(hosted(world, { op, actor: "mara" }).world);
        const before = structuredClone(world);
        const mara = hosted(world, { op: "view", actor: "mara" });
        expect(mara.room).toBe("theatre");
        worn(mara.world, turns);
        expect(world).toEqual(before);
      }
    },
    shared ? 60_000 : undefined,
  );
