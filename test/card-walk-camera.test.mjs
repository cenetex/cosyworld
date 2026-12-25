import { expect, it } from "vitest";
import { cameraMove } from "../v2/card-game/card-camera.mjs";
import { shoreFloor } from "../v2/card-game/shore-route.mjs";
import { shotAt, walkPlan, wholePlan } from "../v2/card-game/walk-plan.mjs";
import { differs, directWalk, drift, hides, turningMs, viewfinder } from "../v2/card-game/walk-shots.mjs";
import { effects } from "../v2/card-game/shore-materials.mjs";
import { hurryTrip, tripAt } from "../v2/card-game/walk-trip.mjs";
import { walkSight } from "../v2/card-game/walk-sight.mjs";

const names = plan => plan.shots.map(shot => shot.name);
const film = (plan, step = 20) =>
  Array.from({ length: Math.floor(plan.ms / step) + 1 }, (_, i) => ({ ms: i * step, ...shotAt(plan, i * step) }));

it("eases each tap into a faster walk and keeps the arrival", () => {
  const plan = wholePlan(8), walk = {};
  const at = ms => tripAt(walk, plan, ms);
  const before = at(1000);
  hurryTrip(walk, 1000);
  expect(at(1000)).toEqual(before);
  expect(at(1001).k).toBeCloseTo(1001 / plan.ms, 6);
  expect(at(1300).k).toBeCloseTo(1450 / plan.ms);
  for (let i = 0; i < 8; i++) hurryTrip(walk, 1300);
  expect(at(1600).k).toBeCloseTo(2350 / plan.ms);
  expect(at(1600).done).toBe(false);
  expect(at(plan.ms / 2)).toMatchObject({ done: true, u: 1 });
  expect(tripAt({}, plan, plan.ms / 2).done).toBe(false);
  expect(tripAt({ reverse: true }, plan, Infinity)).toMatchObject({ done: true, u: 0 });
});

it("spends screen time by familiarity and keeps short walks whole", () => {
  expect(names(walkPlan(40))).toEqual(["leave", "road", "arrive"]);
  expect(names(walkPlan(40, 1))).toEqual(["leave", "arrive"]);
  expect(names(walkPlan(40, 2))).toEqual(["arrive"]);
  for (const length of [7, 8, 14]) expect(names(walkPlan(length))).toEqual(["leave", "arrive"]);
  for (const visit of [0, 1, 2]) expect(names(walkPlan(4, visit))).toEqual(["whole"]);
  for (const [visit, least, most] of [[0, 5000, 7000], [1, 2800, 3400], [2, 1200, 2000]])
    for (const length of [16, 40, 200]) {
      expect(walkPlan(length, visit).ms).toBeGreaterThanOrEqual(least);
      expect(walkPlan(length, visit).ms).toBeLessThanOrEqual(most);
    }
});

it("shows the road only when it leaves a real distance out", () => {
  for (let length = 5; length < 30; length += .5) {
    const plan = walkPlan(length);
    if (!names(plan).includes("road")) continue;
    const walked = film(plan).reduce((sum, { s, shot }, i, all) =>
      sum + (all[i + 1]?.shot === shot ? all[i + 1].s - s : 0), 0) * length;
    expect(length - walked).toBeGreaterThan(8);
  }
});

const gates = [["door", 6.4, [3.2, 3.2]], ["mirror", 19.4, [5.7, 5.7]], ["mirror", 19.4, [13.7, 13.7]],
  ["gangway", 9, [1.9, 5.2]], ["gangway", 13, [6.6, 7.8]]];
it("cuts at the gate of a door, mirror or gangway", () => {
  for (const [kind, length, gate] of gates) {
    for (const visit of [0, 1]) {
      const plan = walkPlan(length, visit, kind, gate);
      expect(names(plan)).toHaveLength(2);
      expect(plan.ms).toBeGreaterThan(2500);
      expect(plan.ms).toBeLessThan(4300);
      const before = film(plan).filter(({ shot }) => shot === plan.shots[0]).at(-1);
      expect(Math.abs(before.s * length - gate[0])).toBeLessThan(.4);
      expect(shotAt(plan, plan.shots[1].start).s * length).toBeGreaterThanOrEqual(gate[1] - .75);
    }
    expect(names(walkPlan(length, 2, kind, gate))).toEqual(["arrive"]);
  }
});

it("walks at a natural pace, at full speed through each cut, on any length of road", () => {
  const plans = [4, 7, 9, 12, 40, 200].flatMap(length => [0, 1, 2].map(visit => walkPlan(length, visit)));
  for (const plan of [...plans, wholePlan(15), wholePlan(8, 9000),
    ...gates.map(([kind, length, gate]) => walkPlan(length, 0, kind, gate))]) {
    const frames = film(plan);
    const pace = i => (frames[i + 1].s - frames[i].s) * plan.length / .02;
    for (let i = 0; i + 1 < frames.length; i++) {
      if (frames[i].shot !== frames[i + 1].shot) {
        expect(pace(i - 1)).toBeCloseTo(1.3, 1);
        expect(pace(i + 1)).toBeCloseTo(1.3, 1);
        expect(frames[i + 1].s).toBeGreaterThan(frames[i].s);
        expect(frames[i].gait).toBeCloseTo(1);
        continue;
      }
      expect(pace(i)).toBeGreaterThanOrEqual(-1e-9);
      expect(pace(i)).toBeLessThan(1.8);
    }
    expect(shotAt(plan, plan.ms).s).toBeCloseTo(1);
    expect(shotAt(plan, plan.ms)).toMatchObject({ gait: 0, blend: 1 });
    if (!["arrive", "gate"].includes(names(plan)[0])) expect(shotAt(plan, 0)).toMatchObject({ s: 0, gait: 0, blend: 0 });
  }
});

it("changes scenery and light at the cuts and holds them still inside each shot", () => {
  const plan = walkPlan(40);
  for (const { shot, blend } of film(plan)) {
    if (shot.name === "leave") expect(blend).toBe(0);
    if (shot.name === "road") expect(Math.abs(blend - .5)).toBeLessThan(.05);
    if (shot.name === "arrive") expect(blend).toBe(1);
  }
});

const heading = degrees => degrees * Math.PI / 180;
function road(angle, length) {
  const dx = Math.cos(heading(angle)), dz = Math.sin(heading(angle));
  const place = s => ({ x: dx * length * s, y: 0, z: dz * length * s });
  const rest = ({ x, z }) => [x - .6, 1.6, z + 6, 0, 1, 0];
  return { length, place, rests: [rest(place(0)), rest(place(1))] };
}
const slab = (x, z, wide) => ({ phase: 0, part: { vertices: Float32Array.from([
  [x - wide, 0, z], [x + wide, 0, z], [x + wide, 9, z], [x - wide, 0, z], [x + wide, 9, z], [x - wide, 9, z],
].flatMap(p => [...p, 0, 0, 0, 0])) } });

it.each([[1440, 900], [390, 844], [844, 390]])("frames, separates and keeps the direction of every shot at %i by %i", (w, h) => {
  const view = viewfinder(w, h, shoreFloor(h));
  for (const angle of [0, 60, 90, 150, 180, 240, 300]) for (const visit of [0, 1, 2]) {
    const trip = road(angle, 40), plan = directWalk({ ...trip, visit, view });
    let last;
    for (const frame of film(plan, 50)) {
      const point = trip.place(frame.s), camera = frame.shot.camera(frame.k, point, frame.s);
      expect(view.seen(camera, point), [angle, visit, frame.ms].join(" ")).toBe(true);
      const now = { shot: frame.shot, yaw: camera[3], pixels: view.project(point, camera).pixels,
        side: drift(trip.place(0), trip.place(1), camera[3]) };
      if (last && last.shot !== now.shot) {
        expect(differs(last, now)).toBe(true);
        expect(last.side * now.side).toBeGreaterThanOrEqual(0);
      } else if (last) expect(Math.abs(now.yaw - last.yaw) * 20).toBeLessThan(heading(15));
      last = now;
    }
  }
});

it("shows only the arrival when no two shots can keep one direction", () => {
  const view = viewfinder(1440, 900, shoreFloor(900));
  const bend = s => s < .5 ? { x: 40 * s, y: 0, z: 0 } : { x: 40 * (1 - s), y: 0, z: 0 };
  const rest = [-.6, 1.6, 6, 0, 1, 0], wall = { blocks: ([x]) => Math.abs(x) > 1.5, tears: () => false };
  const plan = directWalk({ length: 40, visit: 1, place: bend, rests: [rest, rest], view, sight: wall });
  expect(names(plan)).toEqual(["arrive"]);
});

it("chooses a view that a bystander does not cover", () => {
  expect(hides({ x: 0, z: 3 }, [0, 1.6, 6], { x: 0, z: 0 })).toBe(true);
  expect(hides({ x: 1, z: 3 }, [0, 1.6, 6], { x: 0, z: 0 })).toBe(false);
  expect(hides({ x: 0, z: -2 }, [0, 1.6, 6], { x: 0, z: 0 })).toBe(false);
  const view = viewfinder(1440, 900, shoreFloor(900)), trip = road(0, 40);
  const figures = [{ x: 19.5, z: 3 }, { x: 20.5, z: 3 }];
  for (const { shot, k, s } of film(directWalk({ ...trip, view, figures }), 200).filter(({ shot }) => shot.name === "road")) {
    const point = trip.place(s), eye = shot.camera(k, point, s);
    expect(figures.some(figure => hides(figure, eye, point))).toBe(false);
  }
});

it("moves the camera off a large thing close to the lens", () => {
  const view = viewfinder(390, 844, shoreFloor(844)), trip = road(0, 40);
  const face = [[-2, 0], [2, 0], [2, 1.2], [-2, 0], [2, 1.2], [-2, 1.2]];
  const rooms = [{ phase: 0, part: { vertices: Float32Array.from(face.flatMap(([x, y]) => [38.5 + x, y, 7, 0, 0, 0, 0])) } }];
  const sight = walkSight({ rooms }, [0, 1].map(trip.place));
  const share = sight => film(directWalk({ ...trip, visit: 2, view, sight }), 200).reduce((most, { s, k, shot }) => {
    const point = trip.place(s), eye = shot.camera(k, point, s), ahead = view.foreground(eye, point);
    return Math.max(most, ahead.filter(at => walkSight({ rooms }, [trip.place(1)]).blocks(eye, at, 1)).length / ahead.length);
  }, 0);
  expect(share()).toBeGreaterThan(.12);
  expect(share(sight)).toBeLessThan(.12);
});

it("moves the road shot off a hidden stretch, and drops it when no view is clear", () => {
  const view = viewfinder(1440, 900, shoreFloor(900)), trip = road(0, 40);
  const direct = rooms => directWalk({ ...trip, view, sight: walkSight({ rooms }, [0, .34, .42, .5, .58, .66, 1].map(trip.place)) });
  const wall = [slab(20, 1, 2)], sight = walkSight({ rooms: wall }, [trip.place(.5)]);
  expect(sight.blocks([20, 1.4, 6], [20, 1.5, 0], .5)).toBe(true);
  expect(sight.blocks([20, 1.4, 6], [26, 1.5, 0], .5)).toBe(false);
  const plan = direct(wall);
  expect(names(plan)).toEqual(["leave", "road", "arrive"]);
  for (const { s, k, shot, blend } of film(plan, 100)) {
    const point = trip.place(s), eye = shot.camera(k, point, s);
    expect(sight.blocks(eye, [point.x, 1.55, point.z], blend)).toBe(false);
  }
  expect(names(direct([slab(20, 1, 14), slab(20, -1, 14)]))).toEqual(["leave", "arrive"]);
});

it("never shows the edge of a painted sky from the road", () => {
  const view = viewfinder(390, 844, shoreFloor(844)), trip = road(90, 40);
  const quad = [[-60, 0], [60, 0], [60, 160], [-60, 0], [60, 160], [-60, 160]];
  const batches = [{ vertices: Float32Array.from(quad.flatMap(([x, y]) => [x, y, -60, 0, 0, 0, 0, 0, effects.sky])) }];
  const sight = walkSight({ batches }, [trip.place(.5)]);
  const tears = (x, yaw) => sight.tears([x, 1.5, 10], view.skyline([x, 1.5, 10, yaw, 1, 0]), .5);
  expect([tears(0, 0), tears(60, 0), tears(200, 0)]).toEqual([false, true, false]);
  const { shot, k } = film(directWalk({ ...trip, view, sight })).find(frame => frame.shot.name === "road");
  const camera = shot.camera(k, trip.place(shot.center));
  expect(sight.tears(camera, view.skyline(camera), .5)).toBe(false);
});

it("uses a link's own road view only when it frames the walker", () => {
  const view = viewfinder(1280, 800, shoreFloor(800)), trip = road(0, 40);
  const eyeOf = own => {
    const { shot } = film(directWalk({ ...trip, view, own })).find(frame => frame.shot.name === "road");
    return shot.camera(0, trip.place(shot.center), shot.center).slice(0, 3);
  };
  const own = { eye: [19, 3, 14], aim: [20, 1, 0], lens: 1.2, center: .5 };
  expect(eyeOf(own)).toEqual(own.eye);
  const lost = { ...own, eye: [60, 3, 14], aim: [60, 1, 0] };
  expect(eyeOf(lost)).not.toEqual(lost.eye);
});

it("gives a long turn enough time to stay slow", () => {
  const plan = wholePlan(5), yaw = s => heading(90) * s;
  const slow = wholePlan(5, turningMs(yaw, plan));
  expect(slow.ms).toBeGreaterThan(plan.ms);
  const frames = film(slow);
  for (let i = 1; i < frames.length; i++)
    expect((yaw(frames[i].s) - yaw(frames[i - 1].s)) / .02).toBeLessThan(heading(20));
});

it("eases into a shot with a different lens and follows the map to a new place", () => {
  const move = cameraMove(900);
  move("wide", [0, 1, 4, 0, 1], 0);
  move.shift([10, 0, 0]);
  const close = [12, 1, 2, 0, 2, .1];
  expect(move("close", close, 10)).toEqual([10, 1, 4, 0, 1, 0]);
  const half = move("close", close, 460);
  expect(half[0]).toBeCloseTo(11);
  expect(half[5]).toBeCloseTo(.05);
});
