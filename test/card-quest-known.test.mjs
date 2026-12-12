import { beforeAll, describe, expect, it } from "vitest";
import "./helpers/still-cast.mjs";
import { decodeSave, encodeSave } from "../v2/card-game/world.mjs";
import { learnTold } from "../v2/card-game/quest-learn.mjs";
import { newWant } from "../v2/card-game/want.mjs";
import { gateGuardIds } from "../v2/card-game/gate-presence.mjs";
import { settleGuards } from "../v2/card-game/resident-guard.mjs";
import { homeOf } from "../v2/card-game/resident-home.mjs";
import { becameOf } from "../v2/card-game/pack-registry.mjs";
import { recordOf } from "../v2/card-game/world/arcana-record.mjs";
import { openDoorStart, traveler } from "./helpers/open-door.mjs";

let start;
beforeAll(() => {
  start = openDoorStart();
});
const met = (s) => s.log.filter((e) => e.verb === "want_met" && e.turn === s.turn);
const byVale = (s) => met(s).filter((e) => e.actorId === "vale").map((e) => e.ownerId);
function knowing(owner, { at, with: asked, want, pass }, to) {
  const s = structuredClone(start);
  const other = asked && becameOf(s, asked);
  if (want) want = { ...want, target: becameOf(s, want.target) };
  for (const id of [owner, other].filter(Boolean)) s.packs["greek-drama"].met[id] ??= s.turn;
  if (want) s.actors[owner].want = newWant(want.kind, want.target, s.turn);
  s.actors[owner].place = homeOf(owner, s);
  s.actors.vale.place = at;
  if (pass) s.items[pass].holder = "vale";
  if (other) Object.assign(s.actors[other], { place: at, trust: { ...s.actors[other].trust, vale: 3 } });
  if (other && to) s.actors[other].want = newWant("place", `greek-${to}`, s.turn);
  for (const id of gateGuardIds()) {
    s.actors[id].place = "greek-courtyard";
    s.packs["greek-drama"].met[id] = 0;
  }
  settleGuards(s);
  learnTold(s, owner, "vale");
  return traveler(decodeSave(encodeSave(s)));
}

describe("a known card that asks for someone else completes without a taken copy", () => {
  it.each([
    ["greek-aethra", { at: "greek-road-athens-eleusis", with: "greek-theseus", pass: "greek-shovel" }, "eleusis"],
    ["greek-quay-host", { at: "greek-road-athens-piraeus", with: "greek-household-witness" }, "piraeus"],
    [
      "greek-colonus-keeper",
      { at: "greek-cadmea-street", with: "greek-ismene", want: { kind: "person", target: "greek-ismene" } },
      "oedipus-court",
    ],
  ])("%s's, when the one it asks for is brought", (owner, setup, to) => {
    const t = knowing(owner, setup, to);
    const before = recordOf(t.s, "vale").questCount;
    t.walkWith(becameOf(t.s, setup.with), to);
    const paid = byVale(t.s);
    expect(paid).toContain(owner);
    // These unselected requests still resolve for their owners but do not open a level lock.
    expect(recordOf(t.s, "vale").questCount).toBe(before);
    t.act("wait");
    expect(byVale(t.s)).toEqual([]);
  });

  it("a quest pushed out of the three remembered ones still pays when completed", () => {
    const t = knowing("greek-aethra", { at: "greek-road-athens-eleusis", with: "greek-theseus", pass: "greek-shovel" }, "eleusis");
    for (const other of ["moth", "keeper", "badger"]) learnTold(t.s, other, "vale");
    expect(t.s.actors.vale.recall.some((id) => id.startsWith("quest:greek-aethra:"))).toBe(false);
    t.walkWith(becameOf(t.s, "greek-theseus"), "eleusis");
    expect(byVale(t.s)).toContain("greek-aethra");
  });

  it("the shipmaster's, when the provisions are eaten at Piraeus", () => {
    const t = knowing("greek-shipmaster", { at: "greek-piraeus" });
    t.s.items["greek-provisions"].holder = "vale";
    t.s.usedUp = t.s.usedUp.filter((id) => id !== "greek-provisions");
    t.act("eat", { item: "greek-provisions" });
    expect(byVale(t.s)).toEqual(["greek-shipmaster"]);
  });

  it("pays nobody for a card already met before the play", () => {
    const t = knowing("greek-aethra", { at: "greek-eleusis", with: "greek-theseus" });
    t.act("wait");
    expect(byVale(t.s)).toEqual([]);
  });
});
