import { describe, expect, it } from "vitest";
import {
  createWorld,
  decodeSave,
  encodeSave,
  legalActions,
  play,
  rootHolder,
  validateWorld,
} from "../v2/card-game/world.mjs";
import { entityActive } from "../v2/card-game/pack-registry.mjs";
import { enableMotives } from "../v2/card-game/motives.mjs";

import { dispatchShared } from "../v2/card-game/shared-world.mjs";

const played = () => {
  const world = createWorld();
  return play(world, legalActions(world)[0]).state;
};

describe("save validation on the play path", () => {
  it("validates even the first save of a world the rules just validated", () => {
    const world = played();
    world.turn = -1;
    expect(() => encodeSave(world)).toThrow(/fresh start/);
    expect(() => encodeSave(world)).toThrow(/fresh start/);
  });
  it("rejects nested mutation after explicit validation", () => {
    const world = played();
    validateWorld(world);
    world.items.lamp.holder = "missing-holder";
    expect(() => encodeSave(world)).toThrow();
    expect(() => encodeSave(world)).toThrow();
  });
  it.each(["local", "shared"])(
    "round-trips valid %s state repeatedly",
    (mode) => {
      const world =
        mode === "shared"
          ? dispatchShared({ op: "create", seed: 17 }).world
          : played();
      for (let i = 0; i < 3; i++) {
        const text = encodeSave(world);
        expect(encodeSave(decodeSave(text))).toBe(text);
      }
    },
  );
  it("validates a world the rules did not return", () => {
    const world = structuredClone(played());
    world.turn = -1;
    expect(() => encodeSave(world)).toThrow(/fresh start/);
  });
  it("validates every decoded save", () => {
    const text = encodeSave(played());
    expect(() => decodeSave(text)).not.toThrow();
    const bad = JSON.parse(text);
    bad.turn = -1;
    expect(() => decodeSave(JSON.stringify(bad))).toThrow(/fresh start/);
    expect(validateWorld(decodeSave(text))).toBeTruthy();
  });
  it("accepts saves where a transiently item_near resident talked before the item left", () => {
    const s = createWorld({ seed: 11, packScopes: { "greek-drama": "full" } });
    s.turn = s.revision = 124;
    s.actors["greek-adrastus"].lastTalk = 123;
    s.items["greek-olive-branch"].holder = "greek-jocasta-rooms";
    expect(entityActive(s, "greek-adrastus")).toBe(false);
    expect(() => validateWorld(s)).not.toThrow();
  });
  it("validates learning trials when a shield-bearing guard carries four items", () => {
    const s = enableMotives(
      createWorld({ seed: 42, packScopes: { "greek-drama": "full" } }),
    );
    s.crossings["pond-greek-harbor"].discovered = true;
    s.actors.vale.place = "greek-gate";
    s.actors["greek-guard"].place = "greek-gate";
    s.actors["greek-baker"].place = "greek-gate";
    s.actors["greek-baker"].trust["greek-guard"] = 3;
    s.items["greek-household-token"].holder = "greek-guard";
    s.items["greek-guards-spear"].holder = "greek-guard";
    s.items["greek-shovel"].holder = "greek-baker";
    s.actors["greek-guard"].want = {
      kind: "item",
      target: "greek-shovel",
      since: 0,
      refusals: 0,
    };
    const wait = legalActions(s, "vale").find((a) => a.kind === "wait");
    const next = play(s, wait).state;
    expect(next.memories["greek-guard"].learning.at(-1).after.held).toBe(4);
    expect(() => validateWorld(next)).not.toThrow();
  });
  it("records learning trials against the action event when talk logs knowledge", () => {
    const s = createWorld({ seed: 42, packScopes: { "greek-drama": "full" } });
    s.crossings["pond-greek-harbor"].discovered = true;
    s.actors.vale.place = "greek-cadmea-street";
    s.actors["greek-ismene"].place = "greek-cadmea-street";
    s.actors["greek-ismene"].trust.vale = 0;
    s.items["greek-household-token"].holder = "greek-ismene";
    const ask = legalActions(s, "vale").find(
      (a) =>
        a.kind === "ask" &&
        a.target === "greek-ismene" &&
        a.item === "greek-household-token",
    );
    const afterAsk = play(s, ask).state;
    const talk = legalActions(afterAsk, "vale").find(
      (a) => a.kind === "talk" && a.target === "greek-ismene",
    );
    const next = play(afterAsk, talk).state;
    const trial = next.memories.vale.learning.at(-1);
    expect(trial.action.kind).toBe("talk");
    expect(next.log.at(-1).seq).toBeGreaterThan(trial.seq);
    expect(next.log.find(e => e.seq === trial.seq)).toMatchObject({
      kind: "action", verb: "talk", actorId: "vale", targetId: "greek-ismene",
    });
    expect(() => validateWorld(next)).not.toThrow();
  });
  it("keeps sorted actor lists valid when Ismene becomes Tiresias", () => {
    const s = createWorld({ seed: 42, packScopes: { "greek-drama": "full" } });
    s.crossings["pond-greek-harbor"].discovered = true;
    s.actors.vale.place = "greek-cadmea-street";
    s.actors["greek-ismene"].place = "greek-cadmea-street";
    s.actors["greek-creon"].place = "greek-oedipus-court";
    s.items["greek-household-token"].holder = "greek-ismene";
    s.actors["greek-ismene"].trust.vale = 2;
    s.actors["greek-ismene"].lastTalk = 0;
    s.actors.vale.told = ["greek-ismene", "greek-shipmaster"];
    s.actors.vale.closed = {
      "quest:from:greek-ismene": [
        0,
        '["person","greek-ismene",[["to","greek-creon"],["verb","bring"]],null]',
      ],
    };
    const talk = legalActions(s, "vale").find(
      (a) => a.kind === "talk" && a.target === "greek-ismene",
    );
    const afterTalk = play(s, talk).state;
    const escort = legalActions(afterTalk, "vale").find(
      (a) =>
        a.kind === "accompany" &&
        a.target === "greek-ismene" &&
        a.destination === "greek-oedipus-court",
    );
    const next = play(afterTalk, escort).state;
    expect(next.became).toEqual({ "greek-ismene": "greek-tiresias" });
    expect(next.actors.vale.told).toEqual([
      "greek-shipmaster",
      "greek-tiresias",
    ]);
    expect(next.actors.vale.closed["quest:from:greek-tiresias"][1]).toContain(
      "greek-tiresias",
    );
    expect(() => validateWorld(next)).not.toThrow();
  });
  it("migrates legacy uncrowned desire roles to crownless on load and shared upgrade", () => {
    const legacy = JSON.parse(encodeSave(played()));
    legacy.ecosystem = {
      itemDesire: {
        lamp: { kind: "visit", target: "pond", role: "uncrowned", since: 0 },
      },
      placeDesire: {
        attic: { kind: "item", target: "lamp", role: "uncrowned", since: 0 },
      },
    };
    const decoded = decodeSave(JSON.stringify(legacy));
    expect(decoded.ecosystem.itemDesire.lamp.role).toBe("crownless");
    expect(decoded.ecosystem.placeDesire.attic.role).toBe("crownless");

    const upgraded = dispatchShared({
      op: "upgrade",
      world: legacy,
      from: "full-card-world/test",
      seed: 17,
    });
    expect(upgraded.world.ecosystem.itemDesire.lamp.role).toBe("crownless");
    expect(upgraded.world.ecosystem.placeDesire.attic.role).toBe("crownless");

    legacy.ecosystem.itemDesire.lamp.role = "bogus";
    expect(() => decodeSave(JSON.stringify(legacy))).toThrow(
      expect.objectContaining({ check: "ecosystem" }),
    );
  });
});

describe("holder chains", () => {
  it("finds the root and rejects loops of any length", () => {
    const world = createWorld();
    world.items.cloth.holder = "lamp";
    world.items.lamp.holder = "vale";
    expect(rootHolder(world, "cloth")).toBe("vale");
    world.items.lamp.holder = "cloth";
    expect(() => rootHolder(world, "cloth")).toThrow(/holds itself/);
    world.items.cloth.holder = "bell";
    world.items.bell.holder = "lamp";
    world.items.lamp.holder = "bell";
    expect(() => rootHolder(world, "cloth")).toThrow(/holds itself/);
    expect(typeof entityActive(world, "cloth")).toBe("boolean");
  });
});
