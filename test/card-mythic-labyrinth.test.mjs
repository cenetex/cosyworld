import { availableCards, cardPlay, lockWords, shutBoxes } from "../v2/card-game/cards.mjs";
import { describe, expect, it } from "vitest";
import { narrativeContext } from "../v2/card-game/narrative.mjs";
import {
  beastTargetInLair, createWorld, decodeSave, encodeSave, exits, itemDesireOf,
  mazeBlocksExit, placeDesireOf, registerBeast, registerMaze, registerTribute,
  tributeDesireForPlace, validateWorld,
} from "../v2/card-game/rules.mjs";
import { guardPost } from "../v2/card-game/resident-guard.mjs";
import { plan } from "../v2/card-game/world/plan.mjs";
import { act } from "./helpers/play.mjs";

const factsOf = (world, id) => narrativeContext(world).entities.find((e) => e.id === id)?.facts ?? [];

describe("mythic labyrinth primitive", () => {
  it("surfaces predatory tribute desire, settles on arrival, and releases when beast falls", () => {
    let world = createWorld({ opening: false, seed: 7 });
    world.actors.vale.place = "station";
    world.actors.keeper.place = "behind-station";
    world.actors.moth.place = "pond";
    world.items.lamp.holder = "vale";
    world.actors.vale.heldItem = "lamp";
    world.items.lamp.lit = true;

    registerBeast(world, "keeper", "behind-station");
    registerTribute(world, "behind-station", { vassalPlace: "station", overlord: "moth", period: 3, lastTurn: 0 });
    expect(tributeDesireForPlace(world, "behind-station")).toBeNull();

    world.turn = 3;
    world.revision = 3;
    expect(placeDesireOf(world, "behind-station")).toMatchObject({ kind: "visitor", target: "vale", predatory: true });

    world.mythic.labyrinth.tributes["behind-station"].demanded = "vale";
    world = act(world, { kind: "move", target: "behind-station" }, "vale");
    expect(world.mythic.labyrinth.tributes["behind-station"].lastTurn).toBe(world.turn);
    expect(world.mythic.labyrinth.tributes["behind-station"].demanded).toBeUndefined();
    expect(tributeDesireForPlace(world, "behind-station")).toBeNull();

    world.actors.keeper.fate = { state: "shade", place: "behind-station", home: "station", turn: world.turn };
    world = act(world, "wait", "vale");
    expect(world.mythic.labyrinth.tributes["behind-station"]).toBeUndefined();
  });

  it("keeps Troy’s exit locked in hand until Vale carries Linen", () => {
    const s = createWorld({ seed: 7 });
    s.packs["greek-drama"].scope = "full";
    s.actors.vale.place = "greek-troy";
    const camp = "greek-trojan-camp";
    expect(availableCards(s)).toContain(camp);
    expect(shutBoxes(s).some((box) => box.id === camp)).toBe(true);
    expect(cardPlay(s, [camp]).action).toBeFalsy();
    expect(cardPlay(s, [camp]).hint).toBe("Passages shift without a thread.");
    expect(lockWords(s, camp, (id) => id === "greek-shelter-blanket")).toMatch(/thread.*Linen/);
    s.items["greek-shelter-blanket"].holder = "vale";
    expect(shutBoxes(s).some((box) => box.id === camp)).toBe(false);
    expect(cardPlay(s, [camp]).action).toMatchObject({ kind: "move", target: camp });
  });

  it("blocks maze exit and scrambles returnTrail without threadItem, and restores exit with thread guidance", () => {
    let world = createWorld({ opening: false, seed: 7 });
    world.actors.vale.place = "station";
    world.items.lamp.holder = "vale";
    world.actors.vale.heldItem = "lamp";
    world.items.lamp.lit = true;
    world.items.cloth.holder = "station";

    registerMaze(world, "pond", { threadItem: "cloth", exitTo: "station" });
    registerBeast(world, "keeper", "pond");

    world = act(world, { kind: "move", target: "pond" }, "vale");
    expect(world.actors.vale.place).toBe("pond");
    expect(world.actors.vale.returnTrail).toBeUndefined();
    expect(mazeBlocksExit(world, "pond", "station", "vale")).toBe(true);
    expect(mazeBlocksExit(world, "pond", "station", "keeper")).toBe(false);
    expect(exits(world, "pond", "vale")).not.toContain("station");

    world.items.cloth.holder = "vale";
    expect(mazeBlocksExit(world, "pond", "station", "vale")).toBe(false);
    expect(exits(world, "pond", "vale")).toContain("station");
    expect(itemDesireOf(world, "cloth")).toMatchObject({ kind: "visit", target: "station", guiding: true });
  });

  it("drives territorial beast threats, surfaces narrative facts, and validates save round-trips", () => {
    const world = createWorld({ opening: false, seed: 7 });
    world.actors.vale.place = "behind-station";
    world.actors.keeper.place = "behind-station";
    world.actors.moth.place = "behind-station";
    world.items.cloth.holder = "vale";
    world.items.lamp.holder = "vale";
    world.items.lamp.lit = true;

    registerBeast(world, "keeper", "behind-station");
    registerMaze(world, "behind-station", { threadItem: "cloth", exitTo: "station" });
    registerTribute(world, "behind-station", { vassalPlace: "station", overlord: "vale", period: 2, lastTurn: 0, demanded: "moth" });

    expect(beastTargetInLair(world, "keeper")).toBe("moth");
    expect(plan(world, "keeper").action).toMatchObject({ kind: "threaten", target: "moth" });
    const offerCopy = structuredClone(world);
    ((offerCopy.mythic ??= {}).odyssey ??= {}).holds = { "behind-station": { host: "keeper", guest: "vale", releaseItem: "cloth" } };
    offerCopy.items.cloth.holder = "moth";
    expect(beastTargetInLair(offerCopy, "keeper")).not.toBe("moth");
    const guardId = Object.keys(world.actors).find((id) => guardPost(id, world));
    if (guardId) {
      const lairCopy = structuredClone(world);
      registerBeast(lairCopy, guardId, "behind-station");
      lairCopy.actors[guardId].place = "behind-station";
      lairCopy.actors.moth.place = "station";
      lairCopy.actors.vale.place = "station";
      expect(guardPost(guardId, lairCopy)).toBeNull();
      expect(plan(lairCopy, guardId).action).toMatchObject({ kind: "wait" });
    }

    const roomFacts = factsOf(world, "behind-station").join(" ");
    expect(roomFacts).toContain("tribute");
    expect(roomFacts).toContain("labyrinth");
    expect(factsOf(world, "keeper").join(" ")).toContain("Territorial beast");
    expect(factsOf(world, "cloth").join(" ")).toContain("guiding thread");

    const reloaded = decodeSave(encodeSave(world));
    expect(reloaded.mythic.labyrinth).toEqual(world.mythic.labyrinth);
    expect(() => validateWorld(reloaded)).not.toThrow();

    const badPlace = structuredClone(world);
    badPlace.mythic.labyrinth.beasts.keeper.lair = "no-such-room";
    expect(() => validateWorld(badPlace)).toThrow();

    const badTurn = structuredClone(world);
    badTurn.mythic.labyrinth.tributes["behind-station"].lastTurn = 99;
    expect(() => validateWorld(badTurn)).toThrow();

    const badKey = structuredClone(world);
    badKey.mythic.unknown = {};
    expect(() => validateWorld(badKey)).toThrow();
  });
});
