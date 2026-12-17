import { expect, it } from "vitest";
import { portraitHeads, writeShoreFocus } from "../v2/card-game/shore-focus.mjs";
import { placement } from "../v2/card-game/shore-route.mjs";

const rect = { left: 50, top: 25, width: 800, height: 400 };
const data = new Float32Array(188);
const actors = ["vale", "keeper", "moth"].map((id, slot) => {
  const figure = {};
  placement.set(figure, { ray: [slot * .2, 0, .25], projection: [.5, 1, .3],
    metres: 1.8, head: [0, 1.5, .25] });
  return { id, slot, figure };
});
const state = { actors, traveler: "vale", company: true };

it("projects moving heads for the camera pair and releases the listener on a solo line", () => {
  const frame = { kind: "reaction", subject: "keeper" };
  writeShoreFocus(data, { ...state, frame }, rect, false, null, 0);
  expect(data[176]).toBeCloseTo(.5 + .4 / 3.75);
  expect(data[177]).toBeCloseTo(.7);
  expect(data[178]).toBe(3.75);
  expect(data[179]).toBeCloseTo(.48);
  expect(data[180]).toBe(.5);
  expect(data[187]).toBe(1);
  writeShoreFocus(data, { ...state, line: { subject: "vale", kind: "line" } }, rect, false, null, 0);
  expect(data[183]).toBe(0);
  writeShoreFocus(data, state, rect, false, .5, 0);
  expect(data[187]).toBeCloseTo(.09);
});

it("tracks both combat overlays relative to the zoomed canvas", () => {
  const fighters = actors.map(({ id }, i) => {
    const layer = { getBoundingClientRect: () => ({ left: 50 + i * 200, top: 45, width: 100, height: 200 }) };
    portraitHeads.set(layer, [.5, .1, .7]);
    return { id, figure: { querySelector: () => layer } };
  });
  writeShoreFocus(data, { actors: fighters, beat: { actorId: "moth", targetId: "keeper" } }, rect, true, null, 0);
  expect(data[176]).toBeCloseTo(450 / 800);
  expect(data[177]).toBeCloseTo(.9);
  expect(data[180]).toBeCloseTo(250 / 800);
  expect(data[183]).toBeCloseTo(.35);
  expect(data[187]).toBe(1);
});
