import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { shoreRig } from "../v2/card-game/shore-rig.mjs";
import { footfalls, stairRuns } from "../v2/card-game/walk-steps.mjs";
import { createWorld } from "../v2/card-game/world.mjs";
import { backdrop } from "../v2/card-game/scene.mjs";
import { crossing, realmSite, realmWindow } from "../v2/card-game/realm-scenes.mjs";
import { prepareRealm } from "../v2/card-game/realm-geometry.mjs";
import { planTrip } from "../v2/card-game/walk-trip.mjs";
import { shoreFloor } from "../v2/card-game/shore-route.mjs";
import { civicStair } from "../v2/card-game/landscape/civic-stair.mjs";

afterEach(() => vi.unstubAllGlobals());

const length = 9, foot = 3, tread = .32, riser = .16, treads = 8;
const flight = sign => {
  const climbed = z => sign * riser * Math.max(0, Math.min(treads, (z - foot) / tread));
  const ground = ({ z }) => sign * riser * Math.max(0, Math.min(treads, Math.floor((z - foot) / tread) + 1));
  return { ground, walk: footfalls(u => ({ x: 0, y: climbed(u * length), z: u * length, heading: 0 }), ground, length) };
};
const way = [["up", 1], ["down", -1]];

describe("feet on a flight of steps", () => {
  it("leaves a flat road and a smooth slope alone", () => {
    for (const grade of [0, .4]) {
      const at = u => ({ x: 0, y: grade * u * length, z: u * length, heading: 0 });
      expect(footfalls(at, p => p.y, length)).toBeNull();
    }
  });

  it("does not take one ledge for a stair", () => {
    expect(stairRuns(Array.from({ length: 200 }, (_, i) => i < 100 ? 0 : .2))).toEqual([]);
  });

  it.each(way)("puts one foot on each tread going %s", (_, sign) => {
    const { walk, ground } = flight(sign), steps = walk.contacts.filter(c => c.tread);
    expect(steps).toHaveLength(treads - 1);
    for (const [i, step] of steps.entries()) {
      expect(step.y).toBeCloseTo(ground(step));
      if (i) expect(step.z - steps[i - 1].z).toBeCloseTo(tread, 1);
    }
  });

  it.each(way)("keeps a planted foot still and never under a tread going %s", (_, sign) => {
    const { walk, ground } = flight(sign), held = [null, null];
    for (let i = 0; i <= 900; i++) for (const [side, foot] of walk.at(i / 900).feet.entries()) {
      if (!foot.planted) {
        held[side] = null;
        expect(foot.y).toBeGreaterThan(ground(foot) - riser * .75);
        continue;
      }
      if (held[side]) expect([foot.x, foot.y, foot.z]).toEqual(held[side]);
      held[side] = [foot.x, foot.y, foot.z];
      expect(foot.y).toBeCloseTo(ground(foot));
    }
  });

  it("walks slower on the steps than on the flat", () => {
    const { walk } = flight(1), speed = z => {
      const s = walk.spent(z / length);
      return walk.paced(s + .01) - walk.paced(s - .01);
    };
    expect(speed(foot + tread * treads / 2)).toBeLessThan(.75 * speed(1));
    expect(walk.paced(0)).toBe(0);
    expect(walk.paced(1)).toBe(1);
  });

  it("slows on a ladder without looking for treads", () => {
    const climb = footfalls(u => ({ x: 0, y: u * length, z: 0, heading: 0, climb: { weight: 1 } }), () => 0, length);
    expect(climb.effort).toBeGreaterThan(2 * length);
    expect(climb.at).toBeUndefined();
  });
});

it.each(way)("sets Vale's soles on the treads going %s", async (_, sign) => {
  vi.stubGlobal("createImageBitmap", async () => ({ close() {} }));
  const file = new URL("../v2/card-game/assets/black-pond/vale.glb", import.meta.url);
  const rig = await shoreRig(new Proxy({}, { get: () => () => ({}) }), Uint8Array.from(readFileSync(file)).buffer);
  const { walk } = flight(sign);
  for (let z = foot + tread; z < foot + tread * (treads - 1); z += .04) {
    const now = walk.at(z / length);
    const steps = { weight: now.weight, grade: now.grade, feet: now.feet.map(f => ({ pitch: f.pitch, yaw: 0, at: [f.x, f.y - now.y, f.z - z] })) };
    rig.pose((28 / 24) * (now.phase / 2 + .27), "Walk Empty", null, 1, null, null, null, null, steps);
    for (const [i, sole] of rig.soles.entries()) if (now.feet[i].planted && now.feet[i].pitch < .1) {
      const [x, y, along] = sole();
      expect(Math.abs(y + now.y - now.feet[i].y)).toBeLessThan(.035);
      expect(Math.hypot(x - now.feet[i].x, along + z - now.feet[i].z)).toBeLessThan(.16);
    }
  }
  rig.dispose();
});

it("stands both walkers on the real steps of the Assembly", async () => {
  const world = createWorld({ seed: 31 });
  const view = id => {
    world.actors.vale.place = id;
    const input = { id, world, painting: backdrop(id, world), traveler: "vale" }, site = realmSite(input);
    return { id, site, input, actors: [], local: site.region.describe(input, () => false, () => false) };
  };
  const from = view(civicStair.site), { site, input, local } = view(civicStair.top);
  const walk = crossing(from, site, { verb: "move", actorId: "vale" }, false);
  const { trip, neighbors, roads, views } = realmWindow(input, site, walk, () => false, () => false, 4);
  const mesh = await prepareRealm(site, local, trip, undefined, neighbors, roads, views);
  const plan = planTrip(walk, site.region, { w: 1280, h: 720, floor: shoreFloor(720), slots: { departureSlot: 0, lastSlot: 0 }, figures: [] }, mesh, 0);
  for (const walker of ["vale", "keeper"]) {
    const steps = plan.steps[walker].contacts.filter(c => c.tread);
    expect(steps.length, walker).toBeGreaterThanOrEqual(civicStair.flights.length * (civicStair.steps - 1));
    for (const [i, step] of steps.entries()) if (i) expect(step.y - steps[i - 1].y, walker).toBeGreaterThanOrEqual(-.01);
  }
}, 30000);
