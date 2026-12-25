import { describe, expect, it } from "vitest";
import { beastBody, beastHull, beastLimbs, beastMotion, beastStance, fallingLeaves } from "../v2/card-game/beast-combat.mjs";
import { frameFight } from "../v2/card-game/combat-shots.mjs";
import { companyCast, companyHome, fightMarks } from "../v2/card-game/shore-company.mjs";
import { packPeople } from "../v2/card-game/pack-registry.mjs";
import { combatRange, strikeMark, strikeStep } from "../v2/card-game/shore-combat.mjs";
import { sculpted } from "../v2/card-game/render/figure-views.mjs";
import { sculpture } from "../v2/card-game/render/stage-figures.mjs";
import { projectFoot, shoreFloor } from "../v2/card-game/shore-route.mjs";

const styles = ["wolf", "cat", "stand", "rooted"];
const stances = ["ready", "threaten", "attack", "guard", "hit", "beaten"];
const long = { style: "wolf", front: .5, back: 1.4, reach: .98, flung: .25 };
const place = (m, [x, y, z]) => [0, 1, 2].map(i => m[i] * x + m[4 + i] * y + m[8 + i] * z + m[12 + i]);

describe("beast poses", () => {
  it.each(styles)("keeps every %s pose finite and ends it still", style => {
    for (const pose of stances) {
      const cue = { start: 0, duration: 400, hold: .2, pose, from: beastStance(style, "ready") };
      for (const now of [0, 80, 200, 399]) expect(Object.values(beastMotion(style, cue, now)).every(Number.isFinite)).toBe(true);
      expect(beastMotion(style, cue, 400)).toEqual(beastStance(style, pose));
      expect(beastMotion(style, { ...cue, duration: 0 }, 0)).toEqual(beastStance(style, pose));
    }
  });

  it("goes forward to strike and back when struck, and keeps a rooted one in place", () => {
    for (const turn of [0, Math.PI / 2, -2]) for (const style of styles) {
      const at = { x: 3, y: 1, z: -2 };
      const ahead = pose => {
        const [x, , z] = place(beastHull(at, turn, beastStance(style, pose)), [3, 1, -2]);
        return (x - 3) * Math.sin(turn) + (z + 2) * Math.cos(turn);
      };
      expect(ahead("attack")).toBeGreaterThan(0);
      if (style === "rooted") expect(ahead("hit")).toBeCloseTo(0);
      else expect(ahead("hit")).toBeLessThan(-.1);
    }
  });

  it("bends the legs as far as the body drops", () => {
    for (const pose of stances) {
      const stance = beastStance("wolf", pose), { fore } = beastLimbs(stance, true);
      expect(beastLimbs(stance, false).fore).toBe(stance.fore);
      expect(.8 * (1 - Math.cos(fore - stance.fore))).toBeCloseTo(stance.low, 5);
    }
  });

  it("drops leaves that fall, stay above the ground and stop", () => {
    const point = { x: 0, y: 2, z: 0 };
    const mean = ms => fallingLeaves(point, ms, true).reduce((sum, p, _, all) => sum + p[1] / all.length, 0);
    expect(mean(1200)).toBeLessThan(mean(400));
    for (let ms = 0; ms <= 3100; ms += 100) for (const [, y] of fallingLeaves(point, ms, true)) expect(y).toBeGreaterThan(2);
    expect(fallingLeaves(point, -1)).toEqual([]);
    expect(fallingLeaves(point, 3100, true)).toEqual([]);
  });
});

it("stands further from a deep body and meets its front", () => {
  const blow = { weapon: "unarmed", outcome: "hit" }, person = beastBody("nobody", false);
  const plain = combatRange(blow, false, person, person), deep = combatRange(blow, false, person, long);
  expect(plain).toBe(combatRange(blow));
  expect(deep).toBeGreaterThan(plain);
  const gap = deep - strikeStep("unarmed");
  expect(gap - strikeMark(gap, 1.5, 1.4, "hit", false, long.front)[1]).toBeCloseTo(long.front);
  expect(combatRange(blow, false, long, person) - strikeStep("unarmed")).toBeGreaterThan(long.reach);
});

it("describes each sculpted body as it is built", () => {
  const ids = [...new Set(Object.values(packPeople).flatMap(person => person.id ?? []).concat(Object.keys(packPeople)))].filter(sculpted);
  expect(ids.length).toBeGreaterThan(5);
  for (const id of ids) {
    const { vertices, flesh, life } = sculpture(id, false), { front, back, high } = beastBody(id, true);
    const size = { front: 0, back: 0, high: 0 };
    for (let i = 0; i < vertices.length; i += 7) {
      if (life && flesh?.[i / 7 * 4 + 3] === 3) continue;
      size.high = Math.max(size.high, vertices[i + 1]);
      size.front = Math.max(size.front, vertices[i + 2]);
      size.back = Math.max(size.back, -vertices[i + 2]);
    }
    expect(front, id).toBeLessThan(size.front + .02);
    expect(back, id).toBeGreaterThan(size.back - .05);
    expect(high, id).toBeLessThan(size.high);
  }
});

it.each([[390, 844], [1440, 900]])("fits a long body at %i × %i", (w, h) => {
  const floor = shoreFloor(h);
  for (const side of [-1, 1]) {
    const beast = { x: side * .9, y: 0, z: 0, body: long }, person = { x: -side * .9, y: 0, z: 0, body: beastBody("nobody", false) };
    for (const [kind, a, b] of [["set", person, beast], ["set", beast, person], ["hit", beast, person], ["wind", beast, person]]) {
      const camera = frameFight({ kind }, a, b, w, h, floor);
      for (const x of [beast.x + side * long.back * .9, beast.x - side * long.front]) for (const y of [0, 1.4]) {
        const { left, top } = projectFoot({ x, y, z: 0 }, camera, w, h, floor);
        expect(left, `${kind} ${side}`).toBeGreaterThan(-w * .03);
        expect(left, `${kind} ${side}`).toBeLessThan(w * 1.03);
        expect(top).toBeGreaterThan(0);
        expect(top).toBeLessThan(h);
      }
    }
  }
});

it("keeps a light body in a tall frame when a blow throws it back", () => {
  const [w, h] = [390, 844], floor = shoreFloor(h), light = beastBody("whiskerwind", true);
  for (const side of [-1, 1]) {
    const a = { x: side * .55, y: 0, z: 0, body: light }, b = { x: -side * .55, y: 0, z: 0, body: beastBody("nobody", false) };
    const camera = frameFight({ kind: "hit" }, a, b, w, h, floor);
    camera[4] *= 1.16;
    const mid = projectFoot(a, camera, w, h, floor).left, back = projectFoot({ ...a, x: a.x + side * (light.flung + .45) }, camera, w, h, floor).left;
    expect(back).toBeGreaterThan(0);
    expect(back).toBeLessThan(w);
    expect(Math.sign(back - mid)).toBe(side);
  }
});

it("walks up to a rooted foe on its open side and films from behind", () => {
  const open = [.6, .8], tree = { x: 4, y: 1, z: -3, open }, person = { x: 7, y: 0, z: 4 };
  const marks = fightMarks(new Map([["a", person], ["tree", tree], ["c", { x: 0, y: 0, z: 0 }]]),
    { first: "a", second: "tree", gap: 1.5, ground: () => .4 });
  expect(marks.get("tree")).toEqual(tree);
  expect(marks.get("a")).toMatchObject({ x: 4.9, y: .4 });
  expect(marks.get("a").z).toBeCloseTo(-1.8);
  for (const [w, h] of [[390, 844], [1440, 900]]) for (const [a, b] of [["a", "tree"], ["tree", "a"]]) {
    const camera = frameFight({ kind: "hit" }, marks.get(a), marks.get(b), w, h, shoreFloor(h));
    const foot = projectFoot(marks.get("a"), camera, w, h, shoreFloor(h));
    expect(foot.left).toBeGreaterThan(w * .15);
    expect(foot.left).toBeLessThan(w * .85);
    expect((camera[0] - tree.x) * open[0] + (camera[2] - tree.z) * open[1]).toBeGreaterThan(1.5);
  }
});

it("puts fight marks on the ground under them", () => {
  const marks = fightMarks(new Map([["a", { x: 0, y: 0, z: 0 }], ["b", { x: 2, y: 0, z: 0 }], ["c", { x: 1, y: 0, z: 0 }]]),
    { first: "a", second: "b", ground: (x, z) => x + 10 * z });
  for (const { x, y, z } of marks.values()) expect(y).toBeCloseTo(x + 10 * z);
});

describe("company places", () => {
  const site = { id: "yard", leg: 0, u: 0, region: { streamed: true, mark: () => ({ x: 0, y: 0, z: 0 }) } };
  const actor = id => ({ id, pose: "listen", figure: { id, hasAttribute: () => false } });
  const cast = world => companyCast(null, ["a", "b", "c", "d"].map(actor), site, "a", null, true, world);
  const slotOf = (all, id) => all.find(a => a.id === id).slot;

  it("keeps two foes side by side, with no one between", () => {
    for (const foe of ["b", "c", "d"]) for (const pair of [["a", foe], [foe, "a"]]) {
      const all = cast({ actors: {}, standoffs: [{ challenger: pair[0], defender: pair[1], location: "yard" }] });
      expect(Math.abs(slotOf(all, "a") - slotOf(all, foe))).toBe(1);
      expect(new Set(all.map(a => a.slot)).size).toBe(4);
      expect(slotOf(all, "a")).toBe(0);
    }
    const elsewhere = cast({ actors: {}, standoffs: [{ challenger: "a", defender: "d", location: "far" }] });
    expect(elsewhere.map(a => a.slot)).toEqual(cast({ actors: {} }).map(a => a.slot));
  });

  it("keeps the spot a person already holds", () => {
    const home = { x: 5, y: 1, z: 2 };
    expect(companyHome(site, { id: "b", slot: 0, home }, 0)).toEqual(home);
  });
});
