import { describe, expect, it } from "vitest";
import { lockWords, cardPlay } from "../v2/card-game/cards.mjs";
import {
  ACADEMY,
  academyHomes,
} from "../v2/card-game/world/academy-layout.mjs";
import {
  createWorld,
  decodeSave,
  exits,
  legalActions,
  play,
  validateWorld,
} from "../v2/card-game/world.mjs";
import { stagedNext } from "../v2/card-game/want.mjs";
import { act, lifeIn, reload } from "./helpers/play.mjs";

lifeIn(false);
const roomIds = ["porch", "court", "walk", "workshop", "gallery"].map(
  (room) => `${ACADEMY}-${room}`,
);
const walk = (world, target, actor = "vale") =>
  act(world, { kind: "move", target }, actor);
const accompany = (world, target, destination) =>
  act(world, { kind: "accompany", target, destination });
const enter = (seed) => {
  const world = createWorld({ seed });
  world.actors.vale.place = "greek-colonus";
  return walk(walk(world, "greek-road-academy-walk"), ACADEMY);
};
const wait = (world) =>
  act(world, (a) => a.kind === "wait" && !a.sleep && !a.guards);

describe("the Academy's locked quest cards", () => {
  it("deals on arrival, varies with the seed, and shows the same offer after reloading", () => {
    const world = enter(3);
    const [first, later] = roomIds;
    expect(world.academy).toEqual([{ quest: "pip-to-station" }]);
    expect(lockWords(world, first)).toMatch(/^Accompany Pip/);
    expect(cardPlay(world, [first]).hint).toMatch(/^Accompany Pip/);
    expect(lockWords(world, later)).toBeNull();
    expect(exits(world, ACADEMY, "vale")).toEqual(["greek-road-academy-walk"]);
    expect(reload(wait(world)).academy).toEqual(world.academy);
    expect(
      new Set([1, 2, 3, 4, 5, 15].map((seed) => enter(seed).academy[0].quest))
        .size,
    ).toBeGreaterThan(1);
  });

  it("opens only on a successful Accompany and lets a second traveler use the door", () => {
    let world = enter(3);
    world.actors.vale.place = world.actors.moth.place = "pond";
    world.items.lamp.holder = "vale";
    world.actors.vale.heldItem = "lamp";
    world = walk(world, "station");
    expect(world.academy[0].opened).toBeUndefined();

    world = walk(world, "pond");
    world.actors.moth.place = "pond";
    world.actors.moth.want = {
      kind: "place",
      target: "pond",
      since: 0,
      refusals: 0,
    };
    world = accompany(world, "moth", "station");
    expect(
      world.log.findLast((event) => event.verb === "accompany").accepted,
    ).toBe(false);
    expect(world.academy[0].opened).toBeUndefined();

    world.actors.moth.trust.vale = 2;
    world = accompany(world, "moth", "station");
    expect(world.actors.moth.place).toBe("station");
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
    world.academy[0] = { quest: "rati-to-garden" };
    const toggle = play(world, {
      kind: "pack",
      pack: "cottage",
      enable: false,
    });
    expect(toggle.ok, toggle.error).toBe(true);
    world = toggle.state;
    expect(world.academy[0].quest).not.toBe("rati-to-garden");
    world.academy[0].opened = world.turn;
    expect(exits(reload(world), ACADEMY, "vale")).toContain(roomIds[0]);
  });

  it("credits Glim's walk to tea once he has agreed to go", () => {
    const glim = "hoppycat-glim-twice";
    const plan = "hoppycat-table-plan";
    const agreement = "hoppycat-table-glim-agree";
    const garden = "hoppycat-halfway-tea-garden";
    let world = wait(wait(enter(3)));
    world.academy = [
      { quest: "pip-to-station", opened: 1 },
      { quest: "neighbor-to-avenue", opened: 2 },
      { quest: "glim-to-tea" },
    ];
    world.actors.vale.place = world.actors[glim].place =
      "hoppycat-signal-jetty";
    const archive = world.packs["hoppycat-archive"];
    archive.receipts[plan] = 1;
    archive.receipts[agreement] = 2;
    archive.flags[plan] = archive.flags[agreement] = true;
    archive.met[glim] = 1;
    world.actors[glim].want = stagedNext(world, glim);
    expect(world.actors[glim].want).toMatchObject({ target: garden });
    world = accompany(reload(world), glim, garden);
    expect(world.actors[glim].place).toBe(garden);
    expect(world.academy[2]).toEqual({
      quest: "glim-to-tea",
      opened: world.turn,
    });
  });

  it("walks the full sequence through all five rooms with a seeded set of deeds", () => {
    let world = enter(3);
    const pass = (index, quest, finish) => {
      expect(world.academy[index]).toEqual({ quest });
      const from = index ? roomIds[index - 1] : ACADEMY;
      const lane = index === 3 ? "greek-road-academy-passage" : null;
      expect(lockWords(world, lane ?? roomIds[index])).toMatch(/^(Accompany|Share|Use|Bring)/);
      world = reload(finish(world));
      expect(world.academy[index].opened).toBe(world.turn);
      world.actors.vale.place = from;
      if (lane) world = walk(world, lane);
      world = walk(world, roomIds[index]);
      expect(exits(world, roomIds[index], "vale")).toContain(lane ?? from);
    };
    const neighbor = "greek-market-neighbor";
    const meet = (s, person, at) => {
      s.actors.vale.place = s.actors[person].place = at;
      s.actors[person].trust.vale = 2;
      if (person.startsWith("greek-"))
        s.packs["greek-drama"].met[person] = s.turn;
    };
    pass(0, "pip-to-station", (s) => {
      meet(s, "moth", "pond");
      return accompany(s, "moth", "station");
    });
    pass(1, "neighbor-to-avenue", (s) => {
      meet(s, neighbor, "greek-athens");
      s = accompany(s, neighbor, "greek-road-potters-lane");
      expect(s.academy[1].opened).toBeUndefined();
      return accompany(s, neighbor, "greek-civic-avenue");
    });
    pass(2, "cover-at-agora", (s) => {
      meet(s, "keeper", "greek-athens");
      s.actors.moth.place = "greek-athens";
      s = act(s, { kind: "threaten", target: "moth" });
      expect(act(s, "guard").academy[2].opened).toBeUndefined();
      return act(s, { kind: "intercept", target: "keeper" });
    });
    pass(3, "meal-at-marathon", (s) => {
      meet(s, neighbor, "greek-marathon");
      s.items["greek-figs"].holder = "vale";
      s = act(s, { kind: "eat", item: "greek-figs", target: null });
      expect(s.academy[3].opened).toBeUndefined();
      s.items["greek-wine-skin"].holder = "vale";
      return act(s, { kind: "eat", item: "greek-wine-skin", target: neighbor });
    });
    pass(4, "neighbor-to-academy", (s) => {
      meet(s, neighbor, "greek-athens");
      for (const destination of [
        "greek-road-athens-eleusis",
        "greek-eleusis",
        "greek-eleusis-lower-precinct",
        "greek-road-barley-track",
        "greek-attic-farm",
        "greek-colonus",
        "greek-road-academy-walk",
      ]) {
        s = accompany(s, neighbor, destination);
        expect(s.academy[4].opened).toBeUndefined();
      }
      s = accompany(s, neighbor, ACADEMY);
      expect(s.actors[neighbor].place).toBe(ACADEMY);
      return s;
    });
    expect(world.academy).toHaveLength(5);
    expect(legalActions(world)).toContainEqual(
      expect.objectContaining({ kind: "talk", target: "baudrillard" }),
    );
  });

  it("rejects skipped doors and invalid quest ids on save", () => {
    const world = enter(15);
    world.academy.push({ quest: "neighbor-to-avenue" });
    expect(() => validateWorld(world)).toThrow();
    world.academy = [{ quest: "unwritten-quest" }];
    expect(() => validateWorld(world)).toThrow();
  });

  it("redraws a pending quest from older saves and preserves earned doors", () => {
    const old = enter(3);
    old.packs["greek-drama"].revision = 56;
    old.actors.vale.place = roomIds[0];
    old.academy = [
      { quest: "pip-to-pond", opened: old.turn },
      { quest: "agora-to-avenue" },
    ];
    const world = decodeSave(JSON.stringify(old));
    expect(world.academy[0]).toEqual(old.academy[0]);
    expect(world.academy[1].quest).not.toBe("agora-to-avenue");
    expect(lockWords(world, roomIds[1])).toMatch(/^Accompany/);
    expect(reload(world).academy).toEqual(world.academy);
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
