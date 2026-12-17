import { expect, it } from "vitest";
import { realmSite, routeSite } from "../v2/card-game/realm-scenes.mjs";
import { joinSites, worldOrigin } from "../v2/card-game/realm-routes.mjs";
import { countryside } from "../v2/card-game/landscape/countryside.mjs";
import { geometry } from "../v2/card-game/realms/pond-world.mjs";
import { projectFoot, groupClose, shoreFloor } from "../v2/card-game/shore-route.mjs";
import { packDefinition } from "../v2/card-game/pack-registry.mjs";
import { frontierLayout, voidRoom } from "../v2/card-game/world/elysium-frontier.mjs";
import { voidWorld } from "../v2/card-game/realms/void-world.mjs";
import { project } from "../v2/card-game/realms/pond-camera.mjs";

const { places } = packDefinition("elysium");
it("keeps the first island bare and whole pine settlements outside the travel corridors", () => {
  for (const n of [1, 8, 10, 11, 12, 13, 19, 21, 82]) {
    const id = voidRoom(n), site = routeSite(id);
    const cut = countryside([], worldOrigin(site), 31).clearance(site);
    const g = geometry();
    voidWorld(g, { id, seed: 31, painting: places[id].backdrop, scenery: 1 });
    const { trees, vertices } = g.pack();
    const towns = trees.filter(({ r }) => r > 2);
    if (n === 1) {
      expect(towns).toHaveLength(0);
      continue;
    }
    const intact = towns.filter(({ x,y,z,r,h }) => !cut(x-r,x+r,y,y+h,z-r,z+r));
    expect(intact.length, id).toBeGreaterThan(0);
    for (const { vertex, vertexEnd } of intact) {
      let light = 0, pines = 0;
      for (let j = vertex; j < vertexEnd; j += 7) {
        if (vertices[j + 6] === 4) light++;
        if (vertices[j + 6] === 11) pines++;
        expect(vertices[j + 2]).toBeLessThan(-6);
      }
      expect(light).toBeGreaterThan(0);
      expect(pines).toBeGreaterThan(0);
    }
  }
});

function measure(id, seed, scenery) {
  const tens = [], units = [];
  let triangles = 0, segments = 0;
  const palette = new Set();
  voidWorld({
    triangle(a, b, c, pigment) {
      if (pigment === "#ffe391") tens.push([a, b, c]);
      if (pigment === "#97efff") units.push([a, b, c]);
      palette.add(pigment);
      triangles++;
    },
    stroke(points) {
      segments += points.length - 1;
    },
  }, { id, seed, scenery, painting: "./" + places[id].backdrop });
  return { tens, units, triangles, segments, palette };
}

it("leaves the introductory puzzles and original coordinate landmarks alone", () => {
  for (const number of [1, 2, 3, 4, 5, 6, 7, 8, 9, 13, 19, 21]) {
    const { tens, units } = measure(voidRoom(number), 11);
    expect([...tens, ...units]).toHaveLength(0);
  }
});

it("keeps the gold and blue stones legible in every generated room during arrival", () => {
  const rooms = [...frontierLayout.numbers]
    .filter((number) => ![13, 19, 21].includes(number))
    .map(voidRoom);
  expect(rooms.length).toBeGreaterThan(60);
  for (const id of rooms) {
    const { tens, units, triangles, segments } = measure(id, 31, 1);
    const number = Number(id.slice(-3));
    expect(tens.length, id).toBe(Math.floor(number / 10));
    expect(units.length, id).toBe(number % 10);
    expect(tens.flat().every(([x]) => x < 0), id).toBe(true);
    expect(units.flat().every(([x]) => x > 0), id).toBe(true);
    expect(triangles, id).toBeLessThan(8000);
    expect(segments, id).toBeLessThan(5000);
    for (const aspect of [0.46, 1.6, 2.3]) {
      const h = 720, w = Math.round(h * aspect), floor = shoreFloor(h);
      const site = realmSite({ id, painting: "./" + places[id].backdrop });
      const cam = site.region.camera(site, w, h, floor);
      const foot = projectFoot({ x: 0, y: 0.65, z: 0 }, cam, w, h, floor);
      const camera = [...cam, foot.projection[1], 1 - foot.projection[2], 0.5];
      expect([...tens, ...units].flat().every((point) => {
        const [x, y] = project(point, camera, aspect);
        return x > .02 && x < .98 && y > .03 && y < .4;
      }), id).toBe(true);
    }
  }
});

it("keeps each chamber's family and number when the sky changes", () => {
  for (const [number, pigment] of [[25, "#c46a4e"], [26, "#4789af"], [20, "#735194"], [17, "#307670"]]) {
    const id = voidRoom(number);
    const a = measure(id, 0, 1), b = measure(id, 121, 0);
    expect(a.palette.has(pigment), id).toBe(true);
    expect(a.tens).toEqual(b.tens);
    expect(a.units).toEqual(b.units);
    expect(a.triangles).toBeGreaterThan(b.triangles);
  }
});

it.each([[390, 844], [320, 568], [1440, 900], [844, 390]])(
  "frames the shuttle between the cast and keeps the clue stones in view at %i × %i", (w, h) => {
    const site = number => {
      const id = voidRoom(number);
      return realmSite({ id, painting: "./" + places[id].backdrop });
    };
    const room = site(11), previous = site(10);
    const floor = shoreFloor(h), close = groupClose(w, h, floor);
    const camera = room.region.camera(room, w, h, floor);
    const foot = point => projectFoot(point, camera, w, h, floor);
    const route = joinSites(previous, room);
    for (const [slot, lane] of ["vale", "keeper"].entries()) {
      const mark = room.region.seat(slot), actor = foot({ ...mark, y: .65 });
      const { left } = foot({ x: Math.sign(mark.x) * 1.52, y: 2.36, z: -5.45 });
      expect(Math.abs(actor.left - w / 2)).toBeGreaterThan(Math.abs(left - w / 2) + .22 * actor.pixels);
      expect(Math.min(actor.left, w - actor.left)).toBeGreaterThan(.49 * actor.pixels);
      expect(route.mark(lane, 0, 1, close).x).toBeCloseTo(mark.x);
      expect(route.mark(lane, 0, 0, close).x).toBeCloseTo(previous.region.seat(slot).x + route.shift[0]);
    }
    const { tens, units } = measure(room.id, 23, 1);
    for (const [x, y, z] of [...tens, ...units].flat()) {
      const stone = foot({ x, y, z });
      expect(stone.top).toBeGreaterThan(h * .05);
      expect(stone.top).toBeLessThan(h * .4);
    }
  },
);
