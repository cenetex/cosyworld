import { expect, it } from "vitest";
import { addLog, createWorld, plan } from "../v2/card-game/world.mjs";
import { wantPlace } from "../v2/card-game/world/resident-life.mjs";
import { talkKnowledge } from "../v2/card-game/world/talk-knowledge.mjs";
import { newWant } from "../v2/card-game/want.mjs";

const seeker = "greek-ismene", baker = "greek-baker", jar = "greek-water-jar";
const well = "greek-well", gate = "greek-gate", court = "greek-courtyard", palace = "greek-palace";

function search() {
  const s = createWorld({ seed: 17 });
  s.actors[seeker].place = court;
  s.actors[seeker].want = newWant("item", jar, 0);
  s.items[jar].holder = gate;
  return s;
}

function meet(s, place) {
  s.actors[seeker].place = s.actors[baker].place = place;
  addLog(s, "World", "", { kind: "action", verb: "talk", actorId: seeker, targetId: baker, witnesses: [seeker, baker] });
  return s.log.at(-1);
}

it("uses the usual source until someone sees the jar change hands", () => {
  const s = search();
  expect(wantPlace(s, seeker)).toBe(well);
  expect(plan(s, seeker).action).toMatchObject({ kind: "move", target: well });
  s.items[jar].holder = baker;
  expect(meet(s, gate).items).toContainEqual({ id: jar, holder: baker });
  s.actors[seeker].place = court;
  s.actors[baker].place = palace;
  expect(wantPlace(s, seeker)).toBe(gate);
  expect(plan(s, seeker).action).toMatchObject({ kind: "move", target: gate });
  s.items[jar].holder = well;
  meet(s, palace);
  s.actors[seeker].place = court;
  expect(wantPlace(s, seeker)).toBe(palace);
});

it("updates a stale destination through Talk and checks home after an empty lead", () => {
  const s = search();
  const report = { kind: "item", subject: jar, at: gate, holder: null, teller: null, hops: 0, day: 0 };
  s.actors[seeker].rumours = [{ ...report, at: palace, teller: "greek-elder", hops: 1 }];
  s.actors[baker].rumours = [report];
  s.actors[baker].trust[seeker] = 2;
  expect(wantPlace(s, seeker)).toBe(palace);
  const event = meet(s, court);
  talkKnowledge(s, { actor: seeker, target: baker }, event);
  expect(wantPlace(s, seeker)).toBe(gate);
  s.items[jar].holder = palace;
  s.actors[seeker].place = gate;
  expect(wantPlace(s, seeker)).toBe(well);
});

it("follows a witnessed meeting, not a resident's unseen next move", () => {
  const s = search();
  s.actors[seeker].want = newWant("person", baker, 0);
  meet(s, gate);
  s.actors[seeker].place = court;
  s.actors[baker].place = palace;
  expect(wantPlace(s, seeker)).toBe(gate);
  expect(plan(s, seeker).action).toMatchObject({ kind: "move", target: gate });
});

it("sees a jar carried away but can't see items waiting at the destination", () => {
  const s = search();
  s.actors[baker].place = palace;
  const departure = { kind: "action", verb: "move", actorId: baker, fromLocationId: court };
  s.items[jar].holder = palace;
  addLog(s, "World", "", { ...departure, witnesses: [seeker, baker] });
  expect(wantPlace(s, seeker)).toBe(well);
  s.items[jar].holder = baker;
  addLog(s, "World", "", { ...departure, witnesses: [seeker, baker, jar] });
  expect(wantPlace(s, seeker)).toBe(palace);
  s.actors[baker].place = gate;
  expect(wantPlace(s, seeker)).toBe(palace);
});

it("returns home after an empty offstage lead instead of retracing the same road", () => {
  const s = search();
  s.items[jar].holder = "vale";
  s.actors.vale.place = well;
  addLog(s, "World", "", { kind: "action", verb: "move", actorId: "vale",
    fromLocationId: court, witnesses: [seeker, "vale", jar] });
  s.actors.vale.place = gate;
  expect(wantPlace(s, seeker)).toBe(well);
  const a = s.actors[seeker];
  a.place = well;
  a.stay = { at: well, until: 10 };
  expect(wantPlace(s, seeker)).toBe("greek-sanctuary");
  a.place = palace;
  expect(wantPlace(s, seeker)).toBe("greek-sanctuary");
  expect(plan(s, seeker).action).toMatchObject({ kind: "move", target: "greek-sanctuary" });
});
