import { it, expect } from "vitest";
import { court } from "../v2/card-game/rites-court.mjs";
import { lens } from "../v2/card-game/rites-stage.mjs";
import { geometry } from "../v2/card-game/rites-mesh.mjs";
import { buildSet } from "../v2/card-game/rites-sets.mjs";
import { burialStep } from "../v2/card-game/rites-view.mjs";

const father = "greek-colonus-keeper", maiden = "greek-ismene", seer = "greek-tiresias";
function frame(t, gift = true, aspect = 1.6) {
  const poses = {}, mesh = geometry(12000);
  let camera, light;
  court({
    mesh, aspect, shadow() {},
    camera(...args) { camera = lens(...args, aspect); },
    light(point, power) { light = [...point, power]; },
    actor(id, pose) { poses[id] = pose; return pose.at; },
  }, gift, t);
  return { camera, poses, light, vertices: mesh.vertices() };
}

it("gives the token only in the witnessed gift scene, never during an unrelated change", () => {
  const gift = frame(.255);
  expect(gift.poses[father].reach.receive.weight).toBe(1);
  expect(gift.poses[maiden].reach.weight).toBe(1);
  expect(gift.vertices.length).toBeGreaterThan(0);
  const unseen = frame(.255, false);
  expect(unseen.poses[father]).toBeUndefined();
  expect(unseen.vertices).toHaveLength(0);
  expect(frame(1, false).poses[seer]).toBeDefined();
});

it("moves the seam between both skeletons from the ground upward", () => {
  expect(frame(.4).poses[seer]).toBeUndefined();
  let height = 0;
  for (const t of [.51, .55, .6, .66, .7]) {
    const {poses, light, vertices} = frame(t);
    expect(poses[maiden].at).toEqual(poses[seer].at);
    expect(poses[maiden].tide).toBeGreaterThan(height);
    height = poses[maiden].tide;
    expect(poses[seer].tide).toBe(-height);
    expect(light[3]).toBeGreaterThan(0);
    expect(vertices.every(Number.isFinite)).toBe(true);
  }
  expect(frame(.83).poses[maiden]).toBeUndefined();
  expect(frame(1).poses[seer].reach.receive.weight).toBe(1);
});

it("keeps both faces in the two-shots on portrait phones and landscape screens", () => {
  for (const aspect of [390/844, 1.6, 16/9]) {
    for (const t of [.01,.2,.49,.55,.6,.66,.73,.82]) {
      const { camera, poses } = frame(t,true,aspect);
      for (const {at} of Object.values(poses)) {
        const [x,y,z] = camera.project([at[0],1.57,at[2]]);
        expect(z).toBeGreaterThan(0);
        expect(Math.abs(x-.5)).toBeLessThan(.454);
        expect(Math.abs(y-.5)).toBeLessThan(.48);
      }
    }
  }
});

it("batches each 3D set into one finite static buffer on the initial allocation", () => {
  for (const palace of [true,false]) {
    const set = geometry(34000);
    buildSet(set,palace);
    const vertices = set.vertices();
    expect(vertices.length).toBeGreaterThan(0);
    expect(vertices.length).toBeLessThanOrEqual(34000*27);
    expect(vertices.every(Number.isFinite)).toBe(true);
    set.clear();
    expect(set.vertices().length).toBe(0);
  }
});

it("maps day and night presentations to the same settled funeral states", () => {
  for (const [scene, step] of Object.entries({fallen:"body",anointed:"oil",veiled:"cloth",buried:"buried"}))
    for (const time of ["day","night"])
      expect(burialStep("./assets/greek-drama/polynices-hollow-"+scene+"-"+time+".webp")).toBe(step);
  expect(burialStep("polynices-grave.webp")).toBeNull();
});
