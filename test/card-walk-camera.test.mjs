import { expect, it } from "vitest";
import { cameraMove } from "../v2/card-game/card-camera.mjs";
import { shoreFloor } from "../v2/card-game/shore-route.mjs";
import { shotAt, walkPlan, wholePlan } from "../v2/card-game/walk-plan.mjs";
import { differs, directWalk, drift, turningMs, viewfinder } from "../v2/card-game/walk-shots.mjs";
import { effects } from "../v2/card-game/shore-materials.mjs";
import { walkSight } from "../v2/card-game/walk-sight.mjs";

const names = plan => plan.shots.map(shot => shot.name);
const film = (plan, step = 20) =>
  Array.from({ length: Math.floor(plan.ms / step) + 1 }, (_, i) => ({ ms: i * step, ...shotAt(plan, i * step) }));

it("spends screen time by familiarity and keeps short walks whole", () => {
  expect(names(walkPlan(40))).toEqual(["leave", "road", "arrive"]);
  expect(names(walkPlan(40, 1))).toEqual(["leave", "arrive"]);
  expect(names(walkPlan(40, 2))).toEqual(["arrive"]);
  expect(names(walkPlan(7))).toEqual(["leave", "arrive"]);
  for (const visit of [0, 1, 2]) expect(names(walkPlan(4, visit))).toEqual(["whole"]);
  for (const kind of ["door", "gangway", "mirror"]) expect(names(walkPlan(15, 0, kind))).toEqual(["whole"]);
  for (const [visit, least, most] of [[0, 5000, 7000], [1, 2800, 3400], [2, 1200, 2000]])
    for (const length of [12, 40, 200]) {
      expect(walkPlan(length, visit).ms).toBeGreaterThanOrEqual(least);
      expect(walkPlan(length, visit).ms).toBeLessThanOrEqual(most);
    }
});

it("walks at a natural pace, at full speed through each cut, on any length of road", () => {
  const plans = [4, 7, 9, 12, 40, 200].flatMap(length => [0, 1, 2].map(visit => walkPlan(length, visit)));
  for (const plan of [...plans, wholePlan(15), wholePlan(8, 9000)]) {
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
    if (names(plan)[0] !== "arrive") expect(shotAt(plan, 0)).toMatchObject({ s: 0, gait: 0, blend: 0 });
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
