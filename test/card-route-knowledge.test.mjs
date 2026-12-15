import { describe, expect, it } from "vitest";
import { legalActions, play } from "../v2/card-game/world.mjs";
import { stepToward } from "../v2/card-game/world/plan.mjs";
import { learnLane } from "../v2/card-game/pack-transport.mjs";
import { knownRoute, visibleRouteEdges } from "../v2/card-game/roaming-routes.mjs";
import { heardWant, restless } from "../v2/card-game/world/rumours.mjs";
import { openDoorStart } from "./helpers/open-door.mjs";

const COURTYARD = "greek-courtyard",
  WELL = "greek-well",
  PALACE = "greek-palace",
  HARBOR = "greek-harbor";
const firstStep = (s, to) => stepToward(s, "vale", to).action?.target;

describe("route knowledge", () => {
  it("keeps land routing after learning a sea lane", () => {
    const s = openDoorStart();
    const before = [PALACE, HARBOR].map((to) => firstStep(s, to));
    expect(before).toEqual([WELL, "greek-road-thebes"]);
    expect(learnLane(s, "vale", "greek-piraeus", HARBOR)).toBe(true);
    expect([PALACE, HARBOR].map((to) => firstStep(s, to))).toEqual(before);
    expect(knownRoute(s, "vale", COURTYARD, PALACE)).toEqual([COURTYARD, WELL, PALACE]);
  });

  it("remembers the road walked and the exits seen on arrival", () => {
    const s = openDoorStart();
    learnLane(s, "vale", "greek-piraeus", HARBOR);
    const move = legalActions(s).find((a) => a.kind === "move" && a.target === WELL);
    const { ok, state } = play(s, move);
    expect(ok).toBe(true);
    const known = state.routeKnowledge.vale;
    expect(known).toContainEqual([COURTYARD, WELL]);
    for (const edge of visibleRouteEdges(WELL)) expect(known).toContainEqual(edge);
    expect(known).toContainEqual(["sea:greek-piraeus", `sea:${HARBOR}`]);
  });

  it("only catches a want from someone met in the room or talked to", () => {
    const resident = (extra) => ({ trust: {}, xp: 0, want: null, ...extra });
    const s = {
      turn: 0,
      run: { seed: 7 },
      log: [],
      items: { cup: { holder: "x" } },
      actors: {
        x: resident({ place: "hill" }),
        a: resident({ place: "glade", trust: { b: 3 } }),
        b: resident({ place: "shore", want: { kind: "item", target: "cup" } }),
      },
    };
    while (restless(s, "a")) s.turn += 48;
    const api = {
      player: () => false,
      active: () => true,
      gone: () => false,
      worldOf: () => "w1",
      kindOf: () => "item",
      thick: () => null,
    };
    expect(heardWant(structuredClone(s), "a", api)).toBeNull();
    s.conversations = [{ actors: ["a", "b"], seq: 1, turn: 0 }];
    expect(heardWant(structuredClone(s), "a", api)).toMatchObject({ kind: "item", target: "cup" });
    delete s.conversations;
    s.actors.b.place = "glade";
    expect(heardWant(s, "a", api)).toMatchObject({ kind: "item", target: "cup" });
  });
});
