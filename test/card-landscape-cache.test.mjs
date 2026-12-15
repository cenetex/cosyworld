import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import { landscapeCache } from "../v2/card-game/shore-terrain.mjs";
import { realmSite } from "../v2/card-game/realm-scenes.mjs";
import { joinSites } from "../v2/card-game/realm-routes.mjs";
import { prepareNeighbor, prepareRealm } from "../v2/card-game/realm-geometry.mjs";
import { backdrop } from "../v2/card-game/scene.mjs";
import { createWorld } from "../v2/card-game/world.mjs";

const world = createWorld({ seed: 31 });
function location(id) {
  const input = { id, world, painting: backdrop(id, world) };
  const site = realmSite(input);
  return { site, style: site.region.describe(input, () => false) };
}
const digest = data => createHash("sha256").update(data).digest("hex");

it("reuses selected and returning scenery without translating the stored meshes", async () => {
  const cache = landscapeCache();
  let builds = 0;
  const counted = (id, style, build) => cache(id, style, () => {
    builds++;
    return build();
  });
  const a = location("greek-delphi"), b = location("greek-oeta");
  const visit = (to, from) => prepareRealm(to.site, to.style, from && {
    source: from.style, route: joinSites(from.site, to.site),
  }, counted);
  const first = (await visit(a)).rooms[0].part;
  const before = digest(first.vertices);
  prepareNeighbor(b.site, b.style, -1, counted);
  expect(builds).toBe(2);
  const walk = await visit(b, a);
  expect(walk.rooms[0].part.vertices.buffer).not.toBe(first.vertices.buffer);
  await visit(b);
  await visit(a, b);
  const back = (await visit(a)).rooms[0].part;
  expect(builds).toBe(2);
  expect(back).toBe(first);
  expect(digest(back.vertices)).toBe(before);
  await visit({ ...a, style: { ...a.style, night: true } });
  expect(builds).toBe(3);
});

it("keeps translated earth on the same waterline in either direction", () => {
  const a = location("pond"), b = location("clearing");
  for (const [start, end] of [[a, b], [b, a]]) {
    const path = joinSites(start.site, end.site);
    expect(path.shift[1]).toBeCloseTo(0);
    for (let i = 0; i <= 40; i++) expect(path.mark("vale", 0, i / 40).y).toBeGreaterThan(0);
  }
});

it("charges the full backing storage and evicts the least recently visited geometry", () => {
  const cache = landscapeCache(128);
  const load = (id, floats = 16) => cache(id, {}, () => [{ vertices: new Float32Array(floats).subarray(0, 1) }]);
  const a = load("a"), b = load("b");
  expect(load("a")).toBe(a);
  load("c");
  expect(load("a")).toBe(a);
  expect(load("b")).not.toBe(b);
  expect(load("large", 64)).not.toBe(load("large", 64));
});
