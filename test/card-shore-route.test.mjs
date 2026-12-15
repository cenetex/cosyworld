import { describe, expect, it } from "vitest";
import { scenes } from "../v2/card-game/shore-scenes.mjs";
import {
  advance,
  cameraBeat,
  castLights,
  placement,
  mark,
  shoreFloor,
  footfall,
  frameCamera,
  groupClose,
  progress,
  projectFoot,
  shoreCamera,
} from "../v2/card-game/shore-route.mjs";

const route = Array.from({ length: 101 }, (_, i) => i / 100);

describe("3D shore paths", () => {
  it("traces the bank, climbs the step and goes around the platform wall", () => {
    for (const companion of [false, true]) {
      const end = footfall(0, 1, companion);
      const start = footfall(1, 0, companion);
      expect(end.x).toBeCloseTo(start.x);
      expect(end.z).toBeCloseTo(start.z);
      expect(end.y).toBeCloseTo(0.608);
      const bank = route.map((u) => footfall(0, u, companion));
      for (const { x, y, z } of bank) {
        const d =
          Math.hypot((x - 2) * 1.22, (z + 1.26) * 0.885) -
          5.35 +
          0.205 * Math.sin(1.34 * x + 0.22 * z) +
          0.13 * Math.cos(1.76 * z - 0.44 * x);
        expect(d).toBeGreaterThan(1);
        const inlet = Math.hypot((x + 1.22) * 0.44, z - 11.08) - 3.66;
        const channel = Math.hypot(x - 3.46, (z - 6.57) * 0.61) - 2.01;
        const edge =
          Math.min(inlet, channel) +
          0.079 * Math.sin(2.37 * x - 0.88 * z) +
          0.038 * Math.cos(4.35 * z + 3 * x);
        expect(edge * 0.78).toBeGreaterThan(y);
        expect(Math.hypot(x + 4.85, z - 4.46)).toBeGreaterThan(0.7);
        expect(Math.hypot(x + 6.67, z - 2.84)).toBeGreaterThan(0.7);
      }
      const yard = route.map((u) => footfall(1, u, companion));
      expect(
        yard.filter((p) => p.x < -8 && p.x > -9).every((p) => p.z > 0),
      ).toBe(true);
      expect(yard.at(-1).x).toBeLessThan(-10);
      expect(yard.at(-1).y).toBeCloseTo(0.32);
    }
  });

  it("holds position while turning and eases through the halfway point", () => {
    for (const reverse of [true, false]) {
      expect(progress(0.04, reverse)).toBe(progress(0, reverse));
      expect(progress(0.96, reverse)).toBe(progress(1, reverse));
      expect(progress(0.5, reverse)).toBeCloseTo(0.5);
      const positions = route.map((t) => progress(t, reverse));
      const steps = positions
        .slice(1)
        .map((p, i) => (reverse ? positions[i] - p : p - positions[i]));
      expect(Math.min(...steps)).toBeGreaterThanOrEqual(0);
      expect(Math.max(...steps)).toBeLessThan(0.013);
    }
  });

  it("keeps the same marks on either side of a cut at the station", () => {
    for (const id of ["vale", "keeper", "moth"]) {
      const { x, y, z } = mark(id, 0, 1);
      const other = mark(id, 1, 0);
      expect(other.x).toBeCloseTo(x, 10);
      expect(other.y).toBeCloseTo(y, 10);
      expect(other.z).toBeCloseTo(z, 10);
      expect(y).toBeCloseTo(0.608);
    }
  });

  it("uses the visible rig and wick for lighting and clears them on a cut", () => {
    const figure = {
      dataset: { shoreModel: "vale" },
      classList: { contains: () => false },
      getAttribute: () => null,
    };
    const state = {
      actors: [{ id: "vale", figure, lamp: true, lit: true }],
      lamp: true,
    };
    const pose = {
      point: { x: 3, y: 0.5, z: 1 },
      metres: 1.78,
      wick: [2, 2, 1],
      feet: [2.9, 2, 0, 0, 3.1, 2, 0.1, 0],
      presence: 1,
    };
    placement.set(figure, pose);
    const values = new Float32Array(40);
    castLights(values, state, false);
    expect([...values.slice(0, 3)]).toEqual([3, 0.5, 1]);
    expect([...values.slice(12, 16)]).toEqual([2, 2, 1, 1]);
    expect(values.slice(16, 24)).toEqual(new Float32Array(pose.feet));
    state.lamp = false;
    castLights(values, state, false);
    expect(values[15]).toBe(0);
    for (const combat of [true, false]) {
      if (!combat) delete figure.dataset.shoreModel;
      expect(castLights(values, state, combat).some(Boolean)).toBe(false);
    }
  });

  it("holds each composition while the walkers turn, then eases into travel", () => {
    for (const leg of [0, 1]) {
      expect(cameraBeat(leg, 0.05)).toBe(0);
      expect(cameraBeat(leg, 0.96)).toBe(1);
      const walk = route.map((u) => cameraBeat(leg, u));
      expect(walk).toEqual([...walk].sort((a, b) => a - b));
    }
  });
  it("frames Vale above the hand with room for the mirror", () => {
    for (const [w, h] of [
      [1280, 760],
      [960, 680],
      [390, 844],
      [320, 568],
    ]) {
      const floor = shoreFloor(h);
      const camera = frameCamera(shoreCamera(0), w, h, floor, { leg: 0, u: 0 });
      const { pixels, top, left } = projectFoot(
        footfall(0, 0),
        camera,
        w,
        h,
        floor,
      );
      const body = (pixels * 1.78) / h;
      expect(body).toBeGreaterThan(w > h ? 0.4 : 0.22);
      expect(top / h - body).toBeGreaterThan(0.07);
      expect(top / h).toBeLessThan(0.74);
      if (w > h) expect(left / w).toBeLessThan(0.5);
    }
  });
  it.each([
    [360, 800],
    [390, 844],
    [320, 568],
  ])("keeps Pip’s open wings and the outer mirror rim in frame at %i × %i", (w, h) => {
    const floor = shoreFloor(h);
    const camera = frameCamera(shoreCamera(0), w, h, floor, { leg: 0, u: 0 });
    const pip = mark("moth", 0, 0, groupClose(w, h, floor));
    const wing = projectFoot(pip, camera, w, h, floor);
    const rim = projectFoot({ x: 5.01, y: 1.97, z: 0.18 }, camera, w, h, floor);
    expect(wing.left - wing.pixels * 0.86).toBeGreaterThan(6);
    expect(rim.left).toBeLessThan(w - 6);
  });
  it("reverses each journey along the same route", () => {
    for (const t of route)
      expect(progress(t, true)).toBeCloseTo(progress(1 - t, false));
    expect(progress(0, false)).toBe(0);
    expect(progress(1, false)).toBe(1);
  });

  it.each([
    [390, 844],
    [320, 568],
    [1280, 760],
    [960, 680],
  ])("keeps both walkers in view at %i × %i", (w, h) => {
    for (const leg of [0, 1]) {
      const floor = shoreFloor(h);
      for (const u of [0, 1]) {
        const camera = frameCamera(shoreCamera(leg + u), w, h, floor, {
          leg,
          u,
        });
        const slots = ["vale", "moth", "keeper"]
          .map(
            (id) =>
              projectFoot(
                mark(id, leg, u, groupClose(w, h, floor)),
                camera,
                w,
                h,
                floor,
              ).left,
          )
          .sort((a, b) => a - b);
        expect(slots[0]).toBeGreaterThan(w * 0.07);
        expect(slots[2]).toBeLessThan(w * 0.93);
        expect(
          Math.min(slots[1] - slots[0], slots[2] - slots[1]),
        ).toBeGreaterThan(40);
      }
      for (const u of route) {
        const camera = frameCamera(
          shoreCamera(leg + cameraBeat(leg, u)),
          w,
          h,
          0.48,
          { leg, u: cameraBeat(leg, u), pair: true },
          1,
        );
        for (const companion of [true, false]) {
          const point = mark(
            companion ? "moth" : "vale",
            leg,
            u,
            groupClose(w, h, 0.48),
          );
          const { left, top, pixels } = projectFoot(point, camera, w, h, 0.48);
          expect(left).toBeGreaterThan(w * 0.14);
          expect(left).toBeLessThan(w * 0.86);
          expect(top - 1.8 * pixels).toBeGreaterThan(0);
          expect(top).toBeLessThan(h * 0.6);
        }
      }
    }
  });
});

function sharedCast(ids, site, width, height) {
  const floor = shoreFloor(height);
  const rect = { width, height, left: 0, top: 0 };
  const actors = ids.map(id => ({
    id, pose: "walk", figure: {
      dataset: { avatar: id, shoreModel: id },
      style: { setProperty() {}, removeProperty() {} },
      classList: { contains: () => false },
      hasAttribute: () => false, getAttribute: () => null,
    },
  }));
  const cast = { children: actors.map(a => a.figure), getBoundingClientRect: () => rect };
  const state = { site, actors, region: site.region, traveler: "mara" };
  const camera = site.region.camera(site, width, height, floor);
  function frame(trip, t = 1) {
    advance(state, trip, camera, floor, t, rect, cast);
    return actors.map(a => placement.get(a.figure));
  }
  return { frame, camera, floor, state };
}

it("separates the lead from human and spirit escorts through both bends, in either direction", () => {
  for (const ids of [["mara", "moth", "keeper"], ["vale", "mara", "moth"], ["ada", "mara"]]) {
    const { frame } = sharedCast(ids, scenes.get("station"), 390, 844);
    for (const leg of [0, 1]) for (const reverse of [false, true]) {
      const trip = { leg, reverse, from: new Set(ids) };
      const gaps = route.slice(0, -1).flatMap(t => {
        const poses = frame(trip, t);
        const lead = poses[ids.indexOf("mara")];
        expect(lead.point).toEqual(mark("vale", leg, progress(t, reverse), 1));
        return poses.filter(p => p !== lead).map(({ point }) =>
          Math.hypot(point.x - lead.point.x, point.z - lead.point.z));
      });
      expect(Math.min(...gaps)).toBeGreaterThan(.48);
    }
  }
});

it("seats six visible players and spirits with separate faces and shadow slots", () => {
  const ids = ["mara", "vale", "ada", "rue", "nell", "moth"];
  const values = new Float32Array(40), crowd = new Float32Array(36);
  for (const site of scenes.values()) {
    if (site.region.pack === "greek-drama") continue;
    const { frame, camera, floor, state } = sharedCast(ids, site, 390, 844);
    const poses = frame();
    const xs = poses.map(({point}) => projectFoot(point, camera, 390, 844, floor).left).sort((a,b) => a-b);
    expect(poses[2].metres).toBeCloseTo(1.43);
    expect(Math.min(xs[0], 390-xs.at(-1), ...xs.slice(1).map((x,i) => x-xs[i]))).toBeGreaterThan(30);
    poses.forEach((p, i) => { p.feet = new Float32Array(8).fill(i+1); });
    castLights(values, state, false, crowd);
    for (const [i, { point, metres }] of poses.entries()) {
      const data = i < 3 ? values : crowd;
      const start = i < 3 ? 4*i : (i-3)*12;
      const feet = i < 3 ? 16 + i*8 : start + 4;
      expect(data.slice(start, start+4)).toEqual(new Float32Array([point.x,point.y,point.z,metres]));
      expect(data.slice(feet, feet+8)).toEqual(poses[i].feet);
    }
  }
});

it.each([[320, 568], [390, 844], [844, 390], [1440, 900]])(
  "keeps the broadside boar clear of the traveler at %i × %i", (width, height) => {
    const site = scenes.get("wilderness-mossy-crossroads");
    const { state, camera, floor } = sharedCast(["mara"], site, width, height);
    const values = {};
    const guest = {
      dataset: { avatar: "wilderness-briar-boar" },
      hasAttribute: () => false,
      style: { setProperty: (key, value) => { values[key] = parseFloat(value); } },
    };
    const rect = { width, height, left: 0, top: 0 };
    const cast = { children: [guest], getBoundingClientRect: () => rect };
    advance(state, null, camera, floor, 1, rect, cast);
    const lead = placement.get(state.actors[0].figure);
    const { left, pixels } = projectFoot(lead.point, camera, width, height, floor);
    const center = width / 2 + values["--foot-x"];
    const half = .39 * .52 * height * values["--foot-scale"];
    expect(half).toBeGreaterThan(.6 * pixels);
    expect(center - half).toBeGreaterThan(left + .49 * pixels);
    expect(center + half).toBeLessThan(width - 4);
    guest.dataset.removing = "true";
    advance(state, { finish: true }, camera, floor, 1, rect, cast);
    expect(values["--foot-presence"]).toBe(0);
    expect(width / 2 + values["--foot-x"]).toBe(center);
  },
);
