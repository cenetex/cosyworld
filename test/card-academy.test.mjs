import { describe, expect, it } from "vitest";
import { lockWords, cardPlay } from "../v2/card-game/cards.mjs";
import { fillLampFuel } from "../v2/card-game/lamp-state.mjs";
import { summonTransport } from "../v2/card-game/pack-transport.mjs";
import { ACADEMY, academyHomes } from "../v2/card-game/world/academy-layout.mjs";
import {
  createWorld,
  decodeSave,
  exits,
  legalActions,
  play,
  validateWorld,
} from "../v2/card-game/world.mjs";
import { act, lifeIn, reload } from "./helpers/play.mjs";

lifeIn(false);
const roomIds = ["porch", "court", "walk", "workshop", "gallery"].map(
  (room) => `${ACADEMY}-${room}`,
);
const walk = (world, target, actor = "vale") =>
  act(world, { kind: "move", target }, actor);
const enter = (seed) => {
  const world = createWorld({ seed });
  world.actors.vale.place = "greek-colonus";
  return walk(world, ACADEMY);
};
const wait = (world) =>
  act(world, (a) => a.kind === "wait" && !a.sleep && !a.guards);

describe("the Academy's locked quest cards", () => {
  it("deals on arrival, varies with the seed, and shows the same offer after reloading", () => {
    const world = enter(15);
    const [first, later] = roomIds;
    expect(world.academy).toEqual([{ quest: "pip-to-pond" }]);
    expect(lockWords(world, first)).toMatch(/^Accompany Pip/);
    expect(cardPlay(world, [first]).hint).toMatch(/^Accompany Pip/);
    expect(lockWords(world, later)).toBeNull();
    expect(exits(world, ACADEMY, "vale")).toEqual(["greek-colonus"]);
    expect(reload(wait(world)).academy).toEqual(world.academy);
    expect(
      new Set([1, 2, 3, 4, 5, 15].map((seed) => enter(seed).academy[0].quest))
        .size,
    ).toBeGreaterThan(1);
  });

  it("opens only on a successful Accompany and lets a second traveler use the door", () => {
    let world = enter(15);
    world.actors.vale.place = "station";
    world.actors.moth.place = "station";
    world.actors.moth.want = {
      kind: "item",
      target: "lamp",
      lit: true,
      since: 0,
      refusals: 0,
    };
    world.items.lamp.holder = "vale";
    world = walk(world, "pond");
    expect(world.academy[0].opened).toBeUndefined();
    world = walk(world, "station");
    world.actors.moth.place = "station";
    fillLampFuel(world);
    world.items.lamp.lit = true;
    world = act(world, {
      kind: "accompany",
      target: "moth",
      destination: "pond",
    });
    expect(world.academy[0].opened).toBe(world.turn);
    expect(world.academy).toHaveLength(1);

    world = reload(world);
    world.sharedVersion = 1;
    world.controlledActors = ["vale", "mara"];
    world.presentActors = ["vale", "mara"];
    world.actors.mara.place = ACADEMY;
    expect(exits(world, ACADEMY, "mara")).toContain(roomIds[0]);
    world = walk(world, roomIds[0], "mara");
    expect(world.academy).toHaveLength(2);
    expect(new Set(world.academy.map(({ quest }) => quest)).size).toBe(2);
    expect(legalActions(world, "mara")).toContainEqual(
      expect.objectContaining({
        kind: "talk",
        target: "greek-academy-socrates",
      }),
    );
    expect(exits(world, roomIds[0], "mara")).toEqual([ACADEMY]);
  });

  it("replaces a quest when its pack is unavailable without closing earned doors", () => {
    let world = enter(15);
    world.academy[0] = { quest: "oak-to-trail" };
    const toggle = play(world, {
      kind: "pack",
      pack: "cottage",
      enable: false,
    });
    expect(toggle.ok, toggle.error).toBe(true);
    world = toggle.state;
    expect(world.academy[0].quest).not.toBe("oak-to-trail");
    world.academy[0].opened = world.turn;
    expect(exits(reload(world), ACADEMY, "vale")).toContain(roomIds[0]);
  });

  it("walks the full sequence through all five rooms with a seeded set of deeds", () => {
    let world = enter(10);
    const pass = (index, quest, finish) => {
      expect(world.academy[index]).toEqual({ quest });
      const from = index ? roomIds[index - 1] : ACADEMY;
      expect(lockWords(world, roomIds[index])).toBeTruthy();
      world = reload(finish(world));
      expect(world.academy[index].opened).toBe(world.turn);
      world.actors.vale.place = from;
      world = walk(world, roomIds[index]);
      expect(exits(world, roomIds[index], "vale")).toContain(from);
    };
    pass(0, "agora-to-avenue", (s) => {
      s.actors.vale.place = "greek-athens";
      return walk(s, "greek-civic-avenue");
    });
    pass(1, "attic-farm-to-market", (s) => {
      s.actors.vale.place = "greek-attic-farm";
      return walk(s, "greek-acharnae");
    });
    pass(2, "guard-in-standoff", (s) => {
      s.actors.vale.place = s.actors.moth.place = "station";
      s.actors.moth.want = null;
      s = act(s, { kind: "threaten", target: "moth" });
      return act(s, "guard");
    });
    pass(3, "course-to-piraeus", (s) => {
      const ship = "greek-ship";
      s.actors.vale.place = ship;
      s.crossings["pond-greek-harbor"].discovered = true;
      summonTransport(s, ship, "greek-harbor");
      s.items["greek-provisions"].holder = ship;
      s.usedUp = s.usedUp.filter((id) => id !== "greek-provisions");
      return act(s, { kind: "course", target: "greek-piraeus" });
    });
    pass(4, "elysium-return", (s) => {
      s.actors.vale.place = "elysium-void-002";
      return walk(s, "station");
    });
    expect(world.academy).toHaveLength(5);
    expect(legalActions(world)).toContainEqual(
      expect.objectContaining({ kind: "talk", target: "baudrillard" }),
    );
  });

  it("rejects skipped doors and invalid quest ids on save", () => {
    const world = enter(15);
    world.academy.push({ quest: "agora-to-avenue" });
    expect(() => validateWorld(world)).toThrow();
    world.academy = [{ quest: "unwritten-quest" }];
    expect(() => validateWorld(world)).toThrow();
  });

  it("moves the existing philosophers from a previous rules save and keeps their history", () => {
    const old = createWorld({ seed: 5 });
    old.packs["greek-drama"].revision = 52;
    old.actors.wittgenstein.place = "behind-station";
    old.actors.baudrillard.place = "station";
    old.actors.baudrillard.trust.vale = 2;
    old.items.bell.holder = "wittgenstein";
    const world = decodeSave(JSON.stringify(old));
    for (const [id, home] of Object.entries(academyHomes)) {
      expect(world.actors[id].place).toBe(home);
      expect(world.memories[id]).toEqual(old.memories[id]);
      expect(world.actors[id].trust).toEqual(old.actors[id].trust);
    }
    expect(world.items.bell.holder).toBe("behind-station");
    expect(world.log).toEqual(old.log);
  });
});
