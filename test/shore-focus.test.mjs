import { expect, it } from "vitest";
import { portraitHeads, writeShoreFocus } from "../v2/card-game/shore-focus.mjs";
import { lightAt, scenePalette } from "../v2/card-game/stage-light.mjs";
import { stageColors } from "../v2/card-game/stage-palette.mjs";
import { placement } from "../v2/card-game/shore-route.mjs";

const rect = { left: 50, top: 25, width: 800, height: 400 };
const data = new Float32Array(704);
const actors = ["vale", "keeper", "moth"].map((id, slot) => {
  const figure = {};
  placement.set(figure, { ray: [slot * .2, 0, .25], projection: [.5, 1, .3],
    metres: 1.8, head: [0, 1.5, .25] });
  return { id, slot, figure };
});
function poolAt(id, sky) {
  const paint = stageColors(id);
  paint.colorAt({ sky });
  return paint.pool;
}
const pool = poolAt("forest-cottage", 0);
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
  const night = poolAt("forest-cottage", 1);
  const cyan = poolAt("elysium-observatory", 1);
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
  expect(poolAt("greek-harbor", 0)).not.toEqual(poolAt("greek-athens", 0));
  const lab = sky => poolAt("ruby-high-science-lab", sky);
  const noon = lab(0), dusk = lab(.5), midnight = lab(1);
  expect(noon).not.toEqual(poolAt("ruby-high-cafeteria", 0));
  for (let i = 0; i < 3; i++) {
    expect(dusk[i]).toBeGreaterThan(Math.min(noon[i], midnight[i]));
    expect(dusk[i]).toBeLessThan(Math.max(noon[i], midnight[i]));
  }
});

it("follows the eased hour without replacing the town palette or changing brightness cues", () => {
  const paint = stageColors("greek-athens");
  const subject = { ...state, ...paint, frame: { kind: "pair", subject: "vale", partner: "keeper" } };
  const at = hour => {
    paint.colorAt(scenePalette(lightAt(hour)), hour);
    writeShoreFocus(data, subject, rect, false, null, 0);
    expect(data[703]).toBe(1);
    return data.slice(700, 703);
  };
  const noon = at(12), gold = at(16.25), dusk = at(17.9), night = at(0);
  expect(gold[2]).toBeLessThan(noon[2]);
  expect(dusk[2]).toBeCloseTo(at(18.1)[2], 2);
  expect(night[2]).toBeGreaterThan(night[0]);
  expect(subject.pool).toBe(paint.pool);
});

it("keeps a warm hearth and diner at midnight and cool Elysium through sunset", () => {
  for (const id of ["forest-cottage", "ruby-high-cafeteria", "ratiradio-broadcast-booth"]) {
    const paint = stageColors(id);
    paint.colorAt(scenePalette(lightAt(0)), 0);
    expect(paint.pool[0]).toBeGreaterThan(paint.pool[2]);
  }
  const glade = stageColors("elysium-observatory");
  for (const hour of [0, 5, 12, 16.25, 17.5]) {
    glade.colorAt(scenePalette(lightAt(hour)), hour);
    expect(glade.pool[2]).toBeGreaterThan(glade.pool[0]);
  }
});
