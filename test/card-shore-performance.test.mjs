import { expect, it } from "vitest";
import { advanceCompany, companyCast, meeting, holdsConversation, releaseMeeting } from "../v2/card-game/shore-company.mjs";
import { BEAT_MS } from "../v2/card-game/combat-beats.mjs";
import { liveCue } from "../v2/card-game/greek-stage.mjs";
import { expressionOf } from "../v2/card-game/shore-actors.mjs";
import { scenes } from "../v2/card-game/shore-scenes.mjs";
import { placement, shoreFloor } from "../v2/card-game/shore-route.mjs";

const guard = "greek-guard";

function castAt(id, ids) {
  const site = scenes.get(id), region = site.region;
  const rect = { left: 0, top: 0, width: 1100, height: 700 };
  const floor = shoreFloor(rect.height);
  const cast = { getBoundingClientRect: () => rect };
  const actors = ids.map(id => ({
    id, figure: { dataset: { shoreModel: id }, style: { setProperty() {} },
      hasAttribute: name => name === "data-shore-leaving" },
  }));
  const state = { company: true, site, region, traveler: "vale",
    actors: companyCast(null, actors, site, "vale", false, false) };
  const frame = now => {
    const eye = region.camera(site, rect.width, rect.height, floor);
    advanceCompany(state, false, eye, floor, 1, rect, cast, now);
    return actors.map(a => placement.get(a.figure));
  };
  return { state, frame };
}

it("releases the pair on a silent beat while keeping spoken lines in frame", () => {
  for (const phase of ["approach", "speaking", "hold"])
    expect(holdsConversation({ phase, silent: false })).toBe(true);
  expect(holdsConversation({ phase: "hold", silent: true })).toBe(false);
  expect(holdsConversation({ phase: "idle" })).toBe(false);
  expect(holdsConversation(null)).toBe(false);
});

it("holds a talk at the marks until the exchange is released", () => {
  const { state, frame } = castAt("greek-gate", ["vale", "greek-antigone", guard]);
  const initial = frame(0);
  const cue = state.meeting = meeting(state.actors, "vale", guard, "talk", 0);
  expect(cue.back).toBe(Infinity);
  const held = frame(cue.duration + 60000);
  expect(held[0].walking).toBe(false);
  expect(held[0].point.x).toBeGreaterThan(initial[0].point.x);
  releaseMeeting(cue, cue.duration + 60000, 900);
  expect(cue.back).toBe(cue.duration + 60900);
  expect(releaseMeeting({ ...cue, back: 5 }, 0).back).toBe(5);
  expect(frame(cue.back + cue.duration / 2)[2].walking).toBe(true);
  expect(frame(cue.back + cue.duration).map(a => a.point)).toEqual(initial.map(a => a.point));
});

it("keeps still while the reply is pending and nods only while the line types", () => {
  const { state, frame } = castAt("greek-gate", ["vale", guard]);
  frame(0);
  const cue = state.meeting = meeting(state.actors, "vale", guard, "talk", 0);
  state.performance = { phase: "approach", speaker: guard, listener: "vale", typing: false, silent: false, mood: "calm" };
  expect(frame(cue.duration + 900).map(p => p.nod)).toEqual([0, 0]);
  state.performance = { ...state.performance, phase: "speaking", typing: true };
  const [listener, speaker] = frame(cue.duration + 1300);
  expect(speaker.nod).toBeGreaterThan(0);
  expect(speaker.nod).toBeLessThanOrEqual(.35);
  expect(listener.nod).toBeGreaterThan(0);
  expect(listener.nod).toBeLessThanOrEqual(.18);
});

it("turns a selected pair toward each other before anyone walks", () => {
  const { state, frame } = castAt("greek-gate", ["vale", "greek-antigone", guard]);
  state.frame = { kind: "pair", subject: "vale", partner: guard };
  const [vale, , other] = frame(0);
  expect(vale.restTurn).toBeCloseTo(1.18 - .34);
  expect(other.restTurn).toBeCloseTo(-1.18 - .34);
});

it("only animates speech while a line is typing", () => {
  const actor = (id, extra = {}) => ({ id, pose: "speak", figure: { dataset: {} }, ...extra });
  const base = { phase: "speaking", speaker: guard, listener: "vale", typing: false, silent: true, mood: "sad" };
  for (const perf of [base, { ...base, phase: "hold" }, { ...base, phase: "idle" }])
    for (const id of [guard, "vale"]) {
      expect(liveCue(perf, id, false, false).expression).not.toBe("speak");
      expect(expressionOf(actor(id), perf).expression).not.toBe("speak");
    }
  expect(expressionOf(actor(guard), { ...base, typing: true })).toEqual({ expression: "speak", typing: true, mood: "sad" });
  expect(liveCue({ ...base, typing: true }, "vale", false, false).expression).toBe("react");
  expect(liveCue({ ...base, phase: "hold" }, guard, false, false).expression).toBe("focus");
  expect(liveCue({ ...base, phase: "approach" }, "greek-antigone", true, false).expression).toBe("anticipate");
  expect(expressionOf(actor(guard), null).expression).toBe("speak");
});

it.each([
  ["spear", "hit", 2.25, 2.04], ["bow", "hit", 2.6, 2.6],
  ["spear", "guarded", 2.54, 2.33], [undefined, "hit", 1.06, .82],
])("sets the reach for %s against a %s", (weapon, outcome, ready, contact) => {
  const { state, frame } = castAt("greek-gate", ["vale", guard]);
  frame(0);
  const cue = state.meeting = meeting(state.actors, "vale", guard, "fight", 0, 1, {weapon, outcome});
  const gap = ms => {
    const [a, b] = frame(cue.duration + ms);
    expect(a.point.z).toBeCloseTo(b.point.z);
    return Math.abs(a.point.x - b.point.x);
  };
  expect(gap(0)).toBeCloseTo(ready);
  cue.strike = { actor: "vale", timing: BEAT_MS, start: cue.duration, scale: 1 };
  expect(gap(BEAT_MS.recoil)).toBeCloseTo(contact);
  expect(gap(1000)).toBeCloseTo(ready);
});
