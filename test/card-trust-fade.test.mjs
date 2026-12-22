import { describe, expect, it } from "vitest";
import { createWorld, decodeSave, encodeSave, wantAPI } from "../v2/card-game/world.mjs";
import { act, lifeFor } from "./helpers/play.mjs";
import { guardAuthority, guardShields, settleGuardShields } from "../v2/card-game/guard-shields.mjs";
import { routeBetween } from "../v2/card-game/world/routing.mjs";
import { openGateOnTalk } from "../v2/card-game/gate-presence.mjs";
import { newWant, settleWants } from "../v2/card-game/want.mjs";
import { TRUST_FADE_TURNS, fadeTrust, gainTrust } from "../v2/card-game/world/company.mjs";

function met() {
  const s = createWorld();
  s.turn = s.revision = 10;
  s.actors.moth.place = s.actors.keeper.place = "station";
  s.actors.moth.want = newWant("person", "keeper", 0);
  settleWants(s, ["moth", "keeper"], wantAPI(s), {
    kind: "talk",
    actor: "moth",
    target: "keeper",
  });
  return s;
}

describe("trust from met wants", () => {
  it("raises a resident's trust in the resident who met its want", () => {
    const s = met();
    expect(s.actors.moth.trust.keeper).toBe(1);
    expect(s.actors.moth.contact).toEqual({ keeper: [10, 0] });
    expect(decodeSave(encodeSave(s))).toEqual(s);
  });

  it("keeps it while they share a place, and lets it fade apart", () => {
    const s = met();
    s.turn += TRUST_FADE_TURNS * 2;
    fadeTrust(s);
    expect(s.actors.moth.trust.keeper).toBe(1);
    s.actors.keeper.place = "pond";
    const seen = s.turn;
    s.turn = seen + TRUST_FADE_TURNS - 1;
    fadeTrust(s);
    expect(s.actors.moth.trust.keeper).toBe(1);
    s.turn = seen + TRUST_FADE_TURNS;
    fadeTrust(s);
    expect(s.actors.moth.trust.keeper).toBe(0);
    expect(s.actors.moth.contact).toBeUndefined();
  });

  it("fades back to where it stood, never below", () => {
    const s = createWorld();
    s.actors.moth.place = "station";
    s.actors.keeper.place = "pond";
    s.actors.moth.trust.keeper = 1;
    gainTrust(s, "moth", "keeper");
    gainTrust(s, "moth", "keeper");
    expect(s.actors.moth.trust.keeper).toBe(3);
    for (let i = 1; i <= 4; i++) {
      s.turn = i * TRUST_FADE_TURNS;
      fadeTrust(s);
    }
    expect(s.actors.moth.trust.keeper).toBe(1);
    expect(s.actors.moth.contact).toBeUndefined();
    gainTrust(s, "moth", "keeper");
    s.actors.moth.trust.keeper = 0;
    s.turn += TRUST_FADE_TURNS;
    fadeTrust(s);
    expect(s.actors.moth.trust.keeper).toBe(0);
  });
});

it("renews the ruler's existing trust only on a successful traveler audience", () => {
  lifeFor(false);
  const gate = "greek-north-gate", guard = "greek-theban-guard", road = "greek-city-road-fork";
  let s = createWorld({ seed: 11, packScopes: { "greek-drama": "full" } });
  for (const f of guardShields()) s.items[f.shield].holder = f.guard;
  settleGuardShields(s);
  s.actors[guard].place = gate;
  s.actors.vale.place = road;
  const ruler = guardAuthority(s, guard);
  s.turn = s.revision = 3;
  gainTrust(s, ruler, "vale");
  gainTrust(s, ruler, "greek-baker");
  s.turn = s.revision = TRUST_FADE_TURNS;
  s.actors["greek-baker"].place = gate;
  expect(openGateOnTalk(s, "greek-baker", guard)).toBe(true);
  expect(s.actors[ruler].contact["greek-baker"]).toEqual([3, 0]);
  s.actors["greek-baker"].place = "greek-courtyard";
  const move = target => { s = act(s, { kind: "move", target }); };
  move(gate);
  const preview = { ...s, gateOpen: { ...s.gateOpen } };
  expect(openGateOnTalk(preview, "vale", guard)).toBe(true);
  routeBetween(s, gate, "greek-assembly", "vale");
  expect(s.actors[ruler].contact.vale).toEqual([3, 0]);
  expect(s.gateOpen?.[gate]).toBeUndefined();
  s = act(s, { kind: "talk", target: guard });
  expect(s.actors[ruler].contact.vale).toEqual([s.turn, 0]);
  expect(s.actors.vale.talked).not.toContain(ruler);
  move("greek-road-assembly-stair");
  move("greek-assembly");
  s = decodeSave(encodeSave(s));
  move("greek-road-assembly-stair");
  move(gate);
  expect(s.gateOpen?.[gate]).toBeUndefined();
  expect(s.actors[ruler].trust.vale).toBe(1);
  s = act(s, { kind: "talk", target: guard });
  move(road);
  expect(s.actors.vale.place).toBe(road);
  s.turn += TRUST_FADE_TURNS;
  fadeTrust(s);
  expect(s.actors[ruler].trust.vale).toBe(0);
});
