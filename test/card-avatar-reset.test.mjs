import { describe, expect, it } from "vitest";
import { dispatchShared } from "../v2/card-game/shared-world.mjs";
import { humanAvatarIds } from "../v2/card-game/human-cast.mjs";
import { newWant, levelOf } from "../v2/card-game/want.mjs";
import { validateWorld } from "../v2/card-game/world.mjs";

// A world some turns along, so the experience below is reachable.
const along = () => {
  const world = dispatchShared({ op: "create" }).world;
  world.turn = 10;
  world.revision = 10;
  return world;
};
const ask = (world, op, actor, claimed = humanAvatarIds, extra = {}) =>
  dispatchShared({ world, op, actor, claimed, present: claimed, ...extra });

describe("an owner deletes an avatar from a shared world (#1825)", () => {
  it("starts the avatar over at level 0 and drops what it held where it stood", () => {
    const start = along();
    const world = structuredClone(start);
    const mara = world.actors.mara;
    mara.place = "pond";
    mara.xp = 6;
    mara.level = 4;
    mara.want = {
      ...newWant("place", "attic", 0),
      step: { verb: "rest" },
      from: "quest:dream",
    };
    mara.trust.vale = 2;
    world.actors.vale.trust.mara = 3;
    world.items.lamp.holder = "mara";
    world.items.mask.holder = "mara";
    const result = ask(world, "reset", "mara");
    expect(result.ok).toBe(true);
    const after = result.world;
    expect(after.actors.mara).toEqual(start.actors.mara);
    expect(levelOf(after, "mara")).toBe(0);
    expect(after.items.lamp.holder).toBe("pond");
    expect(after.items.mask.holder).toBe("pond");
    // A traveler meets the newcomer again as a stranger, at trust 1.
    expect(after.actors.vale.trust.mara).toBe(1);
    expect(after.memories.mara).toEqual(start.memories.mara);
    expect(after.revision).toBe(world.revision + 1);
    // Nobody else changes.
    expect(after.actors.vale.place).toBe(world.actors.vale.place);
    expect(() => validateWorld(after)).not.toThrow();
  });

  it("ends a standoff the avatar was in", () => {
    const world = along();
    world.actors.mara.place = world.actors.vale.place;
    world.standoffs = [
      {
        challenger: "vale",
        defender: "mara",
        location: world.actors.vale.place,
        item: null,
        answered: false,
        opened: 1,
        resolve: { vale: 4, mara: 4 },
        guarding: { vale: false, mara: false },
        struck: { vale: false, mara: false },
        steppedBack: { vale: false, mara: false },
      },
    ];
    const after = ask(world, "reset", "mara").world;
    expect(after.standoffs).toEqual([]);
  });

  // A Talk reserves a telling for its speaker. Resetting that speaker left
  // the reservation behind, so the reset failed validation and the seat
  // could neither be freed nor reused (#1903, #1913; 2026-11-01).
  it("drops a telling the avatar's last Talk reserved", () => {
    const claimed = ["mara", "ash", "rue"];
    let world = dispatchShared({ op: "create" }).world;
    world.actors.ash.place = world.actors.mara.place;
    const playAs = (actor, test) => {
      const { actions } = ask(world, "view", actor, claimed);
      const action = actions.find(test);
      expect(action).toBeDefined();
      const played = ask(world, "play", actor, claimed, { action });
      expect(played.ok, played.error).toBe(true);
      world = played.world;
    };
    playAs("mara", (a) => a.kind === "take");
    playAs("mara", (a) => a.kind === "give" && a.target === "ash");
    world.actors.rue.place = world.actors.mara.place;
    playAs("mara", (a) => a.kind === "talk" && a.target === "rue");
    expect(world.knowledge.pending.map((p) => p.speaker)).toContain("mara");
    const after = ask(world, "reset", "mara", claimed).world;
    expect(after.knowledge.pending).toEqual([]);
    expect(() => validateWorld(after)).not.toThrow();
  });

  it("is deterministic for replay", () => {
    const world = along();
    world.actors.ash.xp = 3;
    expect(ask(world, "reset", "ash")).toEqual(ask(world, "reset", "ash"));
  });
});

describe("an avatar's level travels with it (#1846)", () => {
  it("joins with the experience it had in its last seat, its level read from cards", () => {
    const world = along();
    const joined = ask(world, "join", "ash", ["vale"], {
      progress: { level: 3, xp: 7 },
    }).world;
    expect(joined.actors.ash.xp).toBe(7);
    expect(levelOf(joined, "ash")).toBe(0);
    const plain = ask(world, "join", "ash", ["vale"]).world;
    expect(plain.actors.ash.xp).toBe(world.actors.ash.xp);
    for (const progress of [{ xp: -1 }, { xp: 2, level: 0 }, { level: 2 }])
      expect(() => ask(world, "join", "ash", ["vale"], { progress })).toThrow(
        "Choose the avatar's level.",
      );
  });
});
