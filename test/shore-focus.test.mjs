import { expect, it } from "vitest";
import { portraitHeads, writeShoreFocus } from "../v2/card-game/shore-focus.mjs";
import { stageTint } from "../v2/card-game/stage-palette.mjs";
import { placement } from "../v2/card-game/shore-route.mjs";

const rect = { left: 50, top: 25, width: 800, height: 400 };
const data = new Float32Array(704);
const actors = ["vale", "keeper", "moth"].map((id, slot) => {
  const figure = {};
  placement.set(figure, { ray: [slot * .2, 0, .25], projection: [.5, 1, .3],
    metres: 1.8, head: [0, 1.5, .25] });
  return { id, slot, figure };
});
const pool = stageTint("forest-cottage", false, true);
const state = { actors, traveler: "vale", company: true, pool };

it("projects moving heads for the camera pair and releases the listener on a solo line", () => {
  const frame = { kind: "reaction", subject: "keeper" };
  writeShoreFocus(data, { ...state, frame }, rect, false, null, 0);
  expect(data[688]).toBeCloseTo(.5 + .4 / 3.75);
  expect(data[689]).toBeCloseTo(.7);
  expect(data[690]).toBe(3.75);
  expect(data[691]).toBeCloseTo(.48);
  expect(data[692]).toBe(.5);
  expect(data[699]).toBe(1);
  expect(data[703]).toBe(1);
  writeShoreFocus(data, { ...state, line: { subject: "vale", kind: "line" } }, rect, false, null, 0);
  expect(data[695]).toBe(0);
  expect(data[703]).toBe(1);
  writeShoreFocus(data, state, rect, false, .5, 0);
  expect(data[699]).toBeCloseTo(.09);
});

it("tracks both combat overlays relative to the zoomed canvas", () => {
  const fighters = actors.map(({ id }, i) => {
    const layer = { getBoundingClientRect: () => ({ left: 50 + i * 200, top: 45, width: 100, height: 200 }) };
    portraitHeads.set(layer, [.5, .1, .7]);
    return { id, figure: { querySelector: () => layer } };
  });
  writeShoreFocus(data, { actors: fighters, pool, beat: { actorId: "moth", targetId: "keeper" } }, rect, true, null, 0);
  expect(data[688]).toBeCloseTo(450 / 800);
  expect(data[689]).toBeCloseTo(.9);
  expect(data[692]).toBeCloseTo(250 / 800);
  expect(data[695]).toBeCloseTo(.35);
  expect(data[699]).toBe(1);
  expect(data[703]).toBe(1);
});

it("blends hearth amber into luminous cyan while travelling and leaves soul lights intact", () => {
  const night = stageTint("forest-cottage", true, true);
  const cyan = stageTint("elysium-observatory", true, true);
  expect(night[0]).toBeGreaterThan(night[1]);
  expect(night[1]).toBeGreaterThan(night[2]);
  expect(cyan[1]).toBeGreaterThan(cyan[0]);
  expect(cyan[2]).toBe(1);
  expect(night).not.toEqual(pool);
  data[687] = 512;
  writeShoreFocus(data, { ...state, pool: cyan }, rect, false, .5, 0, night);
  for (let i = 0; i < 3; i++) expect(data[700 + i]).toBeCloseTo((night[i] + cyan[i]) / 2);
  expect(data[703]).toBeCloseTo(.03);
  expect(data[687]).toBe(512);
});

it("dims pools in a vista and clears stale light when the cast or gaze leaves the shot", () => {
  writeShoreFocus(data, state, rect, false, null, 0);
  expect(data[703]).toBeCloseTo(.16);
  writeShoreFocus(data, { ...state, frame: { kind: "vista" } }, rect, false, null, 0);
  expect(data[703]).toBeCloseTo(.03);
  writeShoreFocus(data, state, rect, false, null, 1);
  expect(data.slice(700).every(n => n === 0)).toBe(true);
  writeShoreFocus(data, { ...state, meeting: { first: "moth", second: "vale", kind: "trade" } }, rect, false, null, 0);
  expect(data[703]).toBe(1);
  writeShoreFocus(data, { ...state, actors: [] }, rect, false, null, 0);
  expect(data.slice(700).every(n => n === 0)).toBe(true);
});

it("lights the harbor differently from Athens and interpolates the Ruby science lab at dusk", () => {
  expect(stageTint("greek-harbor", false, true)).not.toEqual(stageTint("greek-athens", false, true));
  const lab = night => stageTint("ruby-high-science-lab", night, true);
  const noon = lab(false), dusk = lab(.5), midnight = lab(true);
  expect(noon).not.toEqual(stageTint("ruby-high-cafeteria", false, true));
  for (let i = 0; i < 3; i++) expect(dusk[i]).toBeCloseTo((noon[i] + midnight[i]) / 2);
});
