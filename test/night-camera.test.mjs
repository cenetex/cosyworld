import { expect, it } from "vitest";
import { nightTilt, openSky, skyCamera } from "../v2/card-game/night-camera.mjs";
import { groupClose, projectFoot, shoreFloor } from "../v2/card-game/shore-route.mjs";
import { routeSite } from "../v2/card-game/realm-scenes.mjs";
import { realmPlaces } from "../v2/card-game/realm-routes.mjs";
import { locationWeather } from "../v2/card-game/weather.mjs";
import { fixedCamera, mark, project } from "../v2/card-game/black-pond/ink/pond-camera.mjs";
import { liftHorizon, realmCamera } from "../v2/card-game/black-pond/ink/realm-camera.mjs";

const outside = id => openSky(id, locationWeather({ turn: 36 }, id)?.exposure);

it("leaves walls and underground ceilings alone", () => {
  for (const id of ["attic", "greek-jocasta-rooms", "greek-underworld", "forest-cottage", "ruby-high-library"])
    expect(outside(id), id).toBe(false);
  for (const id of ["pond", "greek-road-thebes", "greek-harbor", "greek-ship", "wilderness-mirror-tarn", "hill"])
    expect(outside(id), id).toBe(true);
});

it("eases up while still and returns to travel faster, with instant reduced motion", () => {
  const tilt = nightTilt();
  expect(tilt(true, 0)).toBe(0);
  expect(tilt(true, 825)).toBeCloseTo(.5);
  expect(tilt(true, 1650)).toBe(1);
  expect(tilt(false, 1835)).toBeCloseTo(.5);
  expect(tilt(false, 2020)).toBe(0);
  expect(tilt(true, 2020, true)).toBe(1);
  expect(tilt(false, 2020, true)).toBe(0);
});

it.each([[390, 844], [1400, 900], [844, 390]])("frames the stars above the traveller at %i × %i", (w, h) => {
  const floor = Math.max(.5, shoreFloor(h));
  for (const id of [...realmPlaces].filter(outside)) {
    const site = routeSite(id);
    const { region, leg, u } = site;
    const point = region.mark("vale", leg, u, groupClose(w, h, floor));
    const day = region.camera(site, w, h, floor);
    expect(skyCamera(day, point, w, h, floor, 0)).toBe(day);
    const camera = skyCamera(day, point, w, h, floor, 1, id);
    const foot = projectFoot(point, camera, w, h, floor);
    expect(camera[1], id).toBeLessThan(day[1]);
    expect(camera[1] - point.y, id).toBeGreaterThan(.6);
    expect(1 - foot.projection[2], id).toBeGreaterThan(.66 * floor);
    if (id === "pond" && w > h) {
      expect(camera[0]).toBeGreaterThan(.6);
      expect(foot.left / w).toBeGreaterThan(.32);
    }
    expect(foot.top / h, id).toBeLessThan(floor);
    expect(foot.top - 1.72 * foot.pixels, id).toBeGreaterThan(.06 * h);
  }
});

it("holds the fixed camera's floor mark steady under the rising sky", () => {
  for (const aspect of [.46, 1.7]) {
    for (const pond of [false, true]) {
      const base = pond ? fixedCamera("stage", aspect) : realmCamera("greek-harbor", aspect);
      const anchor = pond ? mark : [0, .65, 0];
      const night = liftHorizon(base, 1, pond);
      expect(night[5]).toBeGreaterThan(.6);
      expect(project(anchor, night, aspect)[1]).toBeCloseTo(project(anchor, base, aspect)[1]);
    }
  }
});
