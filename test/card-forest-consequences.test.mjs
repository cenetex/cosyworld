import { expect, it } from "vitest";
import { createLandingWorld } from "../v2/card-game/pack-landing.mjs";
import { packDefinition } from "../v2/card-game/pack-registry.mjs";
import {
  encodeSave,
  exits,
  legalActions,
  play,
  validateWorld,
} from "../v2/card-game/world.mjs";
import { dispatchShared } from "../v2/card-game/shared-world.mjs";
import { reload } from "./helpers/world-life.mjs";
import { beside } from "./helpers/find-person.mjs";
import { stepToward } from "./helpers/c-find.mjs";

const charm = "forest-wolfprint-charm",
  cottage = "forest-cottage";
const garden = "forest-garden",
  trail = "forest-trail",
  oak = "forest-oak";
const pack = (world) => world.packs["lonely-forest"];
const endingReceipts = (world) =>
  ["forest-keep-charm", "forest-leave-charm"].map(
    (id) => pack(world).receipts[id],
  );
const fresh = () => createLandingWorld(packDefinition("lonely-forest"), 17);
const seat = { actor: "vale", claimed: ["vale", "mara"], present: ["vale"] };
for (const shared of [false, true])
  for (const ending of ["keep", "give"])
    it(`preserves Forest ${ending} through return and reload (shared ${shared})`, () => {
      const view = (world) =>
        shared
          ? dispatchShared({ ...seat, op: "view", world }).actions
          : legalActions(world);
      const step = (world, kind, target, recipient) => {
        const before = structuredClone(world);
        const action = view(world).find(
          (a) =>
            a.kind === kind &&
            !a.sleep &&
            !a.guards &&
            (!target ||
              a[kind === "take" || kind === "give" ? "item" : "target"] ===
                target) &&
            (!recipient || a.target === recipient),
        );
        expect(action, `${kind} ${target}`).toBeTruthy();
        const request = { ...seat, op: "play", world, action };
        const result = shared
          ? dispatchShared(request)
          : play(world, action, world.revision);
        expect(result.ok, result.error).toBe(true);
        expect(world).toEqual(before);
        const next = result.world || result.state;
        validateWorld(structuredClone(next));
        for (const [id, turn] of Object.entries(pack(before).met))
          expect(pack(next).met[id]).toBe(turn);
        const loaded = reload(next);
        expect(view(loaded)).toEqual(view(next));
        return loaded;
      };
      const goPlace = (world, place) => {
        for (let i = 0; i < 24 && world.actors.vale.place !== place; i++)
          world = step(world, "move", stepToward(world, place));
        expect(world.actors.vale.place).toBe(place);
        return world;
      };
      const reach = (world, id) => {
        for (let i = 0; i < 96 && !beside(world, id); i++) {
          const to = stepToward(world, world.actors[id].place);
          world = to ? step(world, "move", to) : step(world, "wait");
        }
        expect(beside(world, id)).toBe(true);
        return world;
      };
      const talkTo = (world, id) => step(reach(world, id), "talk", id);
      const clearDrain = (world) => {
        const ready = () =>
          world.actors.whiskerwind.place === oak &&
          view(world).some((a) => a.kind === "talk" && a.target === "oak");
        for (let i = 0; i < 96 && !pack(world).flags["forest-path-cleared"]; i++)
          world = ready() ? step(world, "talk", "oak") : step(world, "wait");
        expect(pack(world).flags["forest-path-cleared"]).toBe(true);
        return world;
      };
      let world = shared
        ? dispatchShared({ op: "create", seed: 17, save: encodeSave(fresh()) }).world
        : fresh();
      world = talkTo(talkTo(world, "rati"), "rati");
      world = goPlace(clearDrain(goPlace(world, oak)), garden);
      world = talkTo(world, "skull");
      world = step(goPlace(world, trail), "take", charm);
      world = talkTo(goPlace(world, oak), "oak");
      world = reach(goPlace(world, cottage), "rati");
      const met = { ...pack(world).met };
      expect(Object.keys(met)).toEqual(expect.arrayContaining(["rati", "skull", "oak"]));
      // Leaving before choosing an ending preserves progress without completing it.
      const retreat = step(world, "move");
      expect(pack(retreat).flags["forest-homecoming-shared"]).toBeUndefined();
      expect(endingReceipts(retreat)).toEqual([undefined, undefined]);
      expect(pack(retreat).receipts).toEqual(pack(world).receipts);
      expect(retreat.items[charm].holder).toBe("vale");
      world =
        ending === "keep"
          ? step(world, "wait")
          : step(world, "give", charm, "rati");
      const receipts =
        ending === "keep" ? [world.turn, undefined] : [undefined, world.turn];
      const holder = ending === "keep" ? "vale" : world.actors.vale.place;
      const check = (state) => {
        expect(endingReceipts(state)).toEqual(receipts);
        expect(pack(state).flags["forest-homecoming-shared"]).toBe(true);
        expect(pack(state).met).toMatchObject(met);
      };
      check(world);
      expect(world.items[charm].holder).toBe(holder);
      const unchanged = encodeSave(world);
      view(world);
      view(world);
      expect(encodeSave(world)).toBe(unchanged);
      const stale = shared
        ? dispatchShared({
            ...seat,
            op: "play",
            world,
            action: view(world)[0],
            revision: world.revision - 1,
          })
        : play(world, view(world)[0], world.revision - 1);
      expect(stale.ok).toBe(false);
      expect(encodeSave(world)).toBe(unchanged);
      if (ending === "keep") {
        const gifted = step(world, "give", charm, "rati");
        check(gifted); // The legal offer commits, but RATi declines this gift.
        expect(gifted.items[charm].holder).toBe("vale");
        expect(gifted.log.at(-1).accepted).toBe(false);
      } else {
        const action = { kind: "give", item: charm, target: "rati" };
        const rejected = shared
          ? dispatchShared({ ...seat, op: "play", world, action })
          : play(world, action, world.revision);
        expect(rejected.ok).toBe(false);
        expect(encodeSave(world)).toBe(unchanged);
      }
      world = goPlace(world, garden);
      check(world);
      expect(world.items[charm].holder).toBe(holder);
      expect(exits(world, garden, "vale")).toContain(trail);
      world = talkTo(talkTo(world, "rati"), "rati");
      check(world);
      expect(world.items[charm].holder).toBe(holder);
      world = goPlace(world, oak);
      check(world);
      expect(world.items[charm].holder).toBe(holder);
      expect(exits(world, oak, "vale").includes(trail)).toBe(ending === "keep");
      if (ending === "keep") {
        const gifted = step(world, "give", charm, "oak");
        check(gifted);
        expect(gifted.items[charm].holder).toBe("oak");
        expect(gifted.log.at(-1).accepted).toBe(true);
      }
      if (shared) {
        const before = structuredClone(world);
        const mara = dispatchShared({
          ...seat,
          actor: "mara",
          present: ["vale", "mara"],
          op: "view",
          world,
        });
        expect(mara.room).toBe("theatre"); // Projection, not fabricated travel to the cottage.
        check(mara.world);
        expect(mara.world.items[charm].holder).toBe(holder);
        expect(world).toEqual(before);
      }
    });
