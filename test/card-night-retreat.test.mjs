import { describe, expect, it } from "vitest";
import { gateGuardIds } from "../v2/card-game/gate-presence.mjs";
import { settleGuards } from "../v2/card-game/resident-guard.mjs";
import { cardActions } from "../v2/card-game/cards.mjs";
import { dispatchShared } from "../v2/card-game/shared-world.mjs";
import { createWorld, exits, holdChoice, shutBoxesAt } from "../v2/card-game/world.mjs";
import { lampNeeded } from "../v2/card-game/world/trail-light.mjs";
import { restPlace } from "../v2/card-game/world/wild-sanctuaries.mjs";
import { clearGreekGates } from "./helpers/greek-gate.mjs";
import { act, legal, reload } from "./helpers/play.mjs";

const gate = "greek-gate", field = "greek-battlefield", road = "greek-cithaeron";
const shrine = "greek-cithaeron-shrine", seventh = "greek-seven-gates", grave = "greek-polynices-hollow";
const walk = (s, target) => act(s, { kind: "move", target });
const ways = (s, actor = "vale") => exits(s, s.actors[actor].place, actor);
const sharedMove = (world, action) => dispatchShared({
  op: "play", actor: "vale", claimed: ["vale"], present: ["vale"], world, action: action.key,
});

function leave(from, turn = 35) {
  const s = createWorld({ seed: 23, packScopes: { "greek-drama": "full" } });
  s.crossings["pond-greek-harbor"].discovered = true;
  s.turn = s.revision = turn;
  s.actors.vale.place = from;
  for (const id of gateGuardIds()) {
    if ([gate, seventh].includes(s.actors[id]?.place))
      s.actors[id].place = "greek-courtyard";
  }
  s.items["greek-creon-writ"].holder = "greek-guard";
  settleGuards(s);
  Object.assign(s.items.lamp, { holder: "vale", fuelRooms: 3, fuel: 12, fuelPlace: from, fuelVisit: true });
  holdChoice(s, "vale", { item: "lamp", revision: s.revision });
  return s;
}

describe("retracing the road at night", () => {
  it("uses two oil from the Theban gate and turns back before the hillside shrine", () => {
    let s = leave(gate);
    Object.assign(s.items.lamp, { fuelRooms: 2, fuel: 8 });
    holdChoice(s, "vale", { item: "lamp", revision: s.revision });
    for (const [to, fuel] of [[field, 1], [road, 0]]) {
      s = walk(s, to);
      expect(s.items.lamp.fuelRooms).toBe(fuel);
    }
    expect(ways(s)).toEqual([field]);
    expect(cardActions(s, [shrine]).hint).toBe("carry a lamp");
    const illuminated = structuredClone(s);
    Object.assign(illuminated.items.lamp, { fuelRooms: 1, fuel: 4 });
    holdChoice(illuminated, "vale", { item: "lamp", revision: s.revision });
    const forward = legal(illuminated, { kind: "move", target: shrine });
    const denied = sharedMove(s, forward);
    expect(denied.ok).toBe(false);
    expect(denied.world.revision).toBe(s.revision);
    for (const to of [field, gate]) {
      const back = legal(s, { kind: "move", target: to });
      const walked = sharedMove(s, back);
      expect(walked.ok, walked.error).toBe(true);
      s = reload(walked.world);
      expect(s.items.lamp.fuelRooms).toBe(0);
    }
    expect(s.actors.vale.place).toBe(gate);
  });

  it("lights the hillside shrine once reached, so the last oil carries on to the Seventh Gate", () => {
    let s = leave(gate);
    expect(lampNeeded(s, shrine)).toBe(true);
    expect(restPlace(s, "vale", shrine)).toBe(false);
    for (const to of [field, road, shrine]) s = walk(s, to);
    expect(s.items.lamp.fuelRooms).toBe(0);
    expect(s.wilderness.foundSanctuaries).toContain(shrine);
    expect(lampNeeded(s, shrine)).toBe(false);
    expect(restPlace(s, "vale", shrine)).toBe(true);
    expect(shutBoxesAt(s, shrine, "vale").find(box => box.id === "oil")).toMatchObject({ kind: "dawn" });
    expect(ways(s)).toEqual([seventh]);
    expect(walk(s, seventh).actors.vale.place).toBe(seventh);
  });

  it("follows the other approach when the traveler started at the Seventh Gate", () => {
    let s = leave(seventh);
    for (const to of [shrine, road, field]) s = walk(s, to);
    expect(s.items.lamp.fuelRooms).toBe(0);
    expect(ways(s)).toEqual([road]);
    const old = structuredClone(s);
    delete old.actors.vale.returnTrail;
    expect(ways(reload(old))).toEqual([road]);
    const persistent = reload(s);
    persistent.log = persistent.log.slice(-1);
    expect(ways(persistent)).toEqual([road]);
    for (const to of [road, shrine, seventh]) s = walk(s, to);
    expect(s.actors.vale.place).toBe(seventh);
  });

  it("keeps the return toward the gate when the last oil runs out on the grave round trip", () => {
    let s = walk(leave(gate), field);
    s = act(s, { kind: "talk", target: "greek-polynices-shade" });
    s = walk(walk(s, grave), field);
    expect(s.items.lamp.fuelRooms).toBe(0);
    expect(ways(s)).toEqual([gate]);
    expect(walk(s, gate).actors.vale.place).toBe(gate);
  });

  it("recovers a distant visited gate and waits when an old hillside save has no evidence", () => {
    let s = leave(gate);
    for (const to of [field, road, shrine]) s = walk(s, to);
    delete s.actors.vale.returnTrail;
    // A save from before the hillside shrine could be found.
    delete s.wilderness.foundSanctuaries;
    s.log = [];
    s.actors.vale.visited = [gate, field, road, shrine];
    expect(ways(reload(s))).toEqual([road]);
    s.actors.vale.visited = [shrine];
    expect(ways(reload(s))).toEqual([]);
    expect(cardActions(s, [seventh])).toMatchObject({ actions: [], hint: "carry a lamp" });
    s.turn = s.revision = 48;
    expect(ways(s)).toContain(seventh);
  });

  it("uses the old gate arrival after receipts disappear and only through a present exit", () => {
    const walls = "greek-road-athens-piraeus", port = "greek-piraeus", fork = "greek-city-road-fork";
    let s = walk(clearGreekGates(leave(port)), walls);
    holdChoice(s, "vale", { item: null, revision: s.revision });
    delete s.actors.vale.returnTrail;
    s.actors.vale.cameFrom = fork;
    expect(ways(reload(s))).toEqual([port]);
    s.log = [];
    s.actors.vale.visited = [port, walls];
    expect(ways(reload(s))).toEqual([fork]);
    s.actors.vale.cameFrom = gate;
    expect(ways(reload(s))).toEqual([]);
  });

  it("uses each traveler's own approach when dusk finds them on the same battlefield", () => {
    const local = leave(gate, 20);
    holdChoice(local, "vale", { item: null, revision: local.revision });
    const players = ["vale", "mara"];
    let s = dispatchShared({ op: "create", save: JSON.stringify(local) }).world;
    s.actors.mara.place = seventh;
    const request = (actor, op, extra) => dispatchShared({
      world: s, actor, op, claimed: players, present: players, ...extra,
    });
    for (const [actor, to] of [["vale", field], ["mara", shrine], ["mara", road], ["mara", field]]) {
      const move = request(actor, "view").actions.find(a => a.kind === "move" && a.target === to);
      expect(move).toBeDefined();
      const walked = request(actor, "play", { action: move.key });
      expect(walked.ok, walked.error).toBe(true);
      s = walked.world;
    }
    const moves = actor => new Set(request(actor, "view").actions.filter(a => a.kind === "move").map(a => a.target));
    expect(s.turn).toBe(24);
    expect(moves("vale")).toEqual(new Set([gate]));
    expect(moves("mara")).toEqual(new Set([road]));
    s.turn = s.revision = 48;
    expect(ways(s)).toContain(road);
    expect(ways(s, "mara")).toContain(gate);
  });
});
