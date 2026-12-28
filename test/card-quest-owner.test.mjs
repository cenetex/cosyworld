import { describe, expect, it } from "vitest";
import { createWorld } from "../v2/card-game/world.mjs";
import { recordOf } from "../v2/card-game/world/arcana-record.mjs";
import { newWant } from "../v2/card-game/want.mjs";
import { act as playOne, reload } from "./helpers/play.mjs";

const act = (s, pick) => reload(playOne(s, pick));
const talk = (s) => act(s, (a) => a.kind === "talk" && a.target === "moth");
const give = (s) =>
  act(s, (a) => a.kind === "give" && a.item === "lamp" && a.target === "moth");
const met = (s, turn = s.turn) =>
  s.log.filter((e) => e.verb === "want_met" && e.turn === turn);
function lampWanted() {
  const s = createWorld();
  for (const id of ["vale", "moth"]) s.actors[id].place = "station";
  s.items.lamp.holder = "vale";
  s.actors.moth.want = newWant("item", "lamp", s.turn);
  return s;
}

describe("a resident's card completed by a player", () => {
  it("names its owner and grants quest progress without Accept", () => {
    const s = give(talk(lampWanted()));
    expect(met(s)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ actorId: "moth", ownerId: "moth" }),
        expect.objectContaining({ actorId: "vale", ownerId: "moth" }),
      ]),
    );
    expect(recordOf(s, "vale")).toMatchObject({ questCount: 1 });
    expect(s.actors.moth.trust.vale).toBeGreaterThan(0);
  });

  it("credits the player who completes it, though they never learned it", () => {
    const s = give(lampWanted());
    expect(
      met(s)
        .filter((e) => e.ownerId === "moth")
        .map((e) => [e.actorId, e.ownerId]),
    ).toEqual([["vale", "moth"], ["moth", "moth"]]);
    expect(recordOf(s, "vale").questCount).toBe(1);
  });

  it("completes a told quest once, with its owner's card", () => {
    const s = give(talk(lampWanted()));
    expect(met(s).filter((e) => e.actorId === "vale")).toEqual([
      expect.objectContaining({ ownerId: "moth" }),
    ]);
    expect(recordOf(s, "vale")).toMatchObject({ questCount: 1 });
  });

  it("gives no credit to a player who only escorts the owner while it lights the lamp it took", () => {
    const s = createWorld();
    for (const id of ["vale", "moth"]) s.actors[id].place = "station";
    s.items.lamp.holder = "moth";
    s.actors.moth.heldItem = "lamp";
    s.actors.moth.trust.vale = 2;
    const next = act(
      s,
      (a) => a.kind === "accompany" && a.target === "moth" && a.destination === "pond",
    );
    expect(next.actors.moth.place).toBe("pond");
    expect(next.items.lamp).toMatchObject({ holder: "moth", lit: true });
    expect(met(next).filter((e) => e.ownerId === "moth").map((e) => e.actorId)).toEqual(["moth"]);
    expect(met(next).some((e) => e.actorId === "vale")).toBe(false);
    expect(recordOf(next, "vale").questCount ?? 0).toBe(0);
    expect(next.actors.vale.closed?.["quest:from:moth"]).toBeUndefined();
  });
});
