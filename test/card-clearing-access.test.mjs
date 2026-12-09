import { atticOpening, selectLamp } from "./fixtures/card-attic-opening.mjs";
import { describe, expect, it } from "vitest";
import { play, legalActions, exits } from "../v2/card-game/world.mjs";
import { act } from "./helpers/play.mjs";
import { enableMotives } from "../v2/card-game/motives.mjs";

function pond() {
  let s = enableMotives(atticOpening());
  s = act(selectLamp(s), { kind: "move", target: "pond" });
  s.actors.moth.place = "attic";
  s.items.lamp.holder = "moth";
  s.items.bell.holder = "vale";
  return s;
}
const ring = (s) => act(s, "ring");
const open = () => ring(ring(pond()));

describe("the temporary ringing path to Forest Clearing", () => {
  it("keeps independent NPC crossing gated while a player can invite company", () => {
    let s = open();
    s.actors.moth.place = "pond";
    for (const actor of ["moth", "keeper", "badger"]) {
      expect(exits(s, "pond", actor)).not.toContain("clearing");
      expect(
        legalActions(s, actor).some(
          (a) => a.kind === "move" && a.target === "clearing",
        ),
      ).toBe(false);
    }
    const invitation = legalActions(s).find(
      (a) =>
        a.kind === "accompany" &&
        a.target === "moth" &&
        a.destination === "clearing",
    );
    expect(invitation).toBeDefined();
    for (let i = 0; i < 3; i++) s = act(s, "wait");
    expect(play(s, invitation).ok).toBe(false);
    expect(s.invitedPlaces).toBeUndefined();
  });
});
