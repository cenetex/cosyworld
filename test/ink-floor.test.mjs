import { expect, it } from "vitest";
import { fixedCamera, mark, project, unprojectFloor } from "../v2/card-game/black-pond/ink/pond-camera.mjs";
import { realmCamera } from "../v2/card-game/black-pond/ink/realm-camera.mjs";

it("keeps authored prop marks on the ground at every stage aspect and camera yaw", () => {
  for (const aspect of [0.46, 1.52, 2.3]) {
    for (const place of ["pond", "attic", "willows-landing", "elysium-void-002"]) {
      const pond = place === "pond";
      const camera = pond ? fixedCamera("stage", aspect) : realmCamera(place, aspect);
      const ground = pond ? mark[1] : 0.65;
      for (const point of [[0.11, 0.76], [0.5, 0.72], [0.9, 0.75]]) {
        const pos = unprojectFloor(point, camera, aspect, ground);
        expect(pos[1]).toBe(ground);
        const [x, y] = project(pos, camera, aspect);
        expect(x).toBeCloseTo(point[0], 8);
        expect(y).toBeCloseTo(point[1], 8);
      }
      expect(unprojectFloor([0.5, camera[5]], camera, aspect, ground)).toBeNull();
    }
  }
});
