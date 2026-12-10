import { describe, expect, it } from "vitest";
import { gateGuardIds } from "../v2/card-game/gate-presence.mjs";
import { settleGuards } from "../v2/card-game/resident-guard.mjs";
import { cardActions } from "../v2/card-game/cards.mjs";
import { dispatchShared } from "../v2/card-game/shared-world.mjs";
import { createWorld, exits, holdChoice } from "../v2/card-game/world.mjs";
import { act, reload } from "./helpers/play.mjs";

const gate = "greek-gate", field = "greek-battlefield", road = "greek-cithaeron";
const shrine = "greek-cithaeron-shrine", seventh = "greek-seven-gates", grave = "greek-polynices-hollow";
const walk = (s, target) => act(s, { kind: "move", target });
const ways = (s) => exits(s, s.actors.vale.place, "vale");

function leave(from, fuel = 3) {
  const s = createWorld({ seed: 23, packScopes: { "greek-drama": "full" } });
  s.crossings["pond-greek-harbor"].discovered = true;
  s.turn = s.revision = 35;
  s.actors.vale.place = from;
  for (const id of gateGuardIds()) {
    if ([gate, seventh].includes(s.actors[id]?.place))
      s.actors[id].place = "greek-courtyard";
  }
  s.items["greek-creon-writ"].holder = "greek-guard";
  settleGuards(s);
  Object.assign(s.items.lamp, { holder: "vale", fuelRooms: fuel, fuel: fuel * 4, fuelPlace: from, fuelVisit: true });
  holdChoice(s, "vale", { item: "lamp", revision: s.revision });
  return s;
}

describe("retracing the road at night", () => {
  it("uses three oil from the Theban gate and turns back before the Seventh Gate", () => {
    let s = leave(gate);
    for (const [to, fuel] of [[field, 2], [road, 1], [shrine, 0]]) {
      s = walk(s, to);
      expect(s.items.lamp.fuelRooms).toBe(fuel);
    }
    expect(ways(s)).toEqual([road]);
    expect(cardActions(s, [seventh]).hint).toBe("carry a lamp");
    const rejected = dispatchShared({ op: "play", actor: "vale", claimed: ["vale"], present: ["vale"],
      world: s, action: `move:vale::${seventh}` });
    expect(rejected.ok).toBe(false);
    for (const to of [road, field, gate]) {
      s = reload(walk(s, to));
      expect(s.items.lamp.fuelRooms).toBe(0);
    }
    expect(s.actors.vale.place).toBe(gate);
  });

  it("follows the other approach when the traveler started at the Seventh Gate", () => {
    let s = leave(seventh);
    for (const to of [shrine, road, field]) s = walk(s, to);
    expect(s.items.lamp.fuelRooms).toBe(0);
    expect(ways(s)).toEqual([road]);
    for (const to of [road, shrine, seventh]) s = walk(s, to);
    expect(s.actors.vale.place).toBe(seventh);
  });

  it("keeps the return toward the gate when the last oil runs out on the grave round trip", () => {
    let s = walk(leave(gate), field);
    s = act(s, {kind:"talk",target:"greek-polynices-shade"});
    s = walk(walk(s, grave), field);
    expect(s.items.lamp.fuelRooms).toBe(0);
    expect(ways(s)).toEqual([gate]);
    expect(walk(s, gate).actors.vale.place).toBe(gate);
  });
});
