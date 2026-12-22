import { describe, expect, it } from "vitest";
import { legalActions, play } from "../v2/card-game/world.mjs";
import { stepToward } from "../v2/card-game/world/plan.mjs";
import { learnLane } from "../v2/card-game/pack-transport.mjs";
import { knownRoute, visibleRouteEdges } from "../v2/card-game/roaming-routes.mjs";
import { HEARD_FROM, heardWant, restless } from "../v2/card-game/world/rumours.mjs";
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
    expect(knownRoute(s, "vale", COURTYARD, PALACE)).toEqual([COURTYARD, WELL, "greek-road-theban-stair", PALACE]);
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

  it("keeps a distant friend's last report separate from their current want", () => {
    const resident = (extra) => ({ trust: {}, xp: 0, want: null, ...extra });
    const s = {
      turn: 0,
      run: { seed: 7 },
      log: [],
      items: { cup: { holder: "x" }, lamp: { holder: "x" } },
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
    s.turn += 10 * 48;
    while (restless(s, "a")) s.turn += 48;
    expect(heardWant(structuredClone(s), "a", api)).toBeNull();
    s.actors.a.rumours = [{ teller: "b", subject: "cup", kind: "item", at: "hill", holder: "x", day: s.turn / 48, hops: 1 }];
    s.actors.b.want.target = "lamp";
    expect(heardWant(structuredClone(s), "a", api)).toMatchObject({ kind: "item", target: "cup" });
    s.actors.b.want = { kind: "item", target: "cup", from: HEARD_FROM };
    expect(heardWant(structuredClone(s), "a", api)).toMatchObject({ target: "cup" });
    s.actors.b.want = { kind: "item", target: "lamp" };
    delete s.actors.a.rumours;
    s.motives = { seen: { a: [{ other: "b", item: "cup", turn: s.turn - 1 }] } };
    expect(heardWant(structuredClone(s), "a", api)).toMatchObject({ kind: "item", target: "cup" });
    s.actors.b.place = "glade";
    expect(heardWant(s, "a", api)).toMatchObject({ kind: "item", target: "lamp" });
  });
});
