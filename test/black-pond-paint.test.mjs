import {
  fields,
  inks,
  portraitInk,
  scalpInk,
} from "../v2/card-game/black-pond/portrait-ink.mjs";
import { it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { brushTile, panelEnds } from "../v2/card-game/black-pond/paint.mjs";
import recipes from "../v2/scripts/travellers/recipes.json" with { type: "json" };

it("regenerates the same neutral brush grain after a context reset", () => {
  const a = brushTile(),
    b = brushTile();
  expect(a).toHaveLength(256 * 256);
  expect(a.every((value, i) => value === b[i])).toBe(true);
  expect(new Set(a).size).toBe(256);
  expect(
    Math.abs(a.reduce((n, x) => n + x, 0) / a.length - 127.5),
  ).toBeLessThan(1);
});

function head(id) {
  const file = new URL(
    "../v2/card-game/assets/black-pond/" + id + ".glb",
    import.meta.url,
  );
  const bytes = readFileSync(file);
  const size = bytes.readUInt32LE(12);
  const doc = JSON.parse(bytes.toString("utf8", 20, 20 + size));
  const body = doc.meshes[0];
  const accessor = doc.accessors[body.primitives[0].indices];
  const view = doc.bufferViews[accessor.bufferView];
  const start =
    bytes.byteOffset +
    28 +
    size +
    (view.byteOffset ?? 0) +
    (accessor.byteOffset ?? 0);
  const indices = new Uint16Array(bytes.buffer, start, accessor.count);
  const pos = doc.accessors[body.primitives[0].attributes.POSITION];
  const xyz = doc.bufferViews[pos.bufferView];
  const origin =
    bytes.byteOffset +
    28 +
    size +
    (xyz.byteOffset ?? 0) +
    (pos.byteOffset ?? 0);
  return {
    points: new Float32Array(bytes.buffer, origin, 3 * pos.count),
    panels: body.extras.panels,
    triangles: indices.filter((v) => v < panelEnds.lids),
  };
}

it("preserves the painted panel boundaries across all generated head shapes", () => {
  const { panels, triangles } = head("vale");
  expect(panels).toMatchObject({
    complexion: [0, panelEnds.skin],
    eyelids: [panelEnds.eyes, panelEnds.lids],
    face: [0, panelEnds.lids],
  });
  const ends = Object.values(panelEnds);
  const panel = (i) => ends.findIndex((end) => i < end);
  expect(
    triangles.every((id, i) => panel(id) === panel(triangles[i - (i % 3)])),
  ).toBe(true);
  for (const id of Object.keys(recipes)) {
    const candidate = head(id).triangles;
    expect(candidate.length, id).toBe(triangles.length);
    expect(
      candidate.every((v, i) => v === triangles[i]),
      id,
    ).toBe(true);
  }
});

it("removes the fringe shadow only from exposed skin on receding hairlines", () => {
  const { points } = head("vale");
  const original = portraitInk(points);
  const bare = portraitInk(points, "tonsure");
  expect(Object.values(inks)).not.toContain(scalpInk);
  expect(
    bare.every((value, i) =>
      i < panelEnds.skin * 3 && i % 3 === 2
        ? value === scalpInk
        : value === original[i],
    ),
  ).toBe(true);
});

it("fits separate mouth and eye paint to each traveller's rest shape", () => {
  for (const id of ["vale", ...Object.keys(recipes)]) {
    const { panels, triangles, points } = head(id);
    const uv = portraitInk(points);
    expect(uv.length).toBe(points.length);
    const plate = (index) => uv[index * 3 + 2];
    for (const [channel, anchor] of [665, 2759].entries()) {
      const [x, y, z] = points.slice(3 * anchor, 3 * anchor + 3);
      const height = (x + .0790465) * -.099947 + (y - 1.6398259) * .989709 - (z - .0022925) * .102404;
      expect(Math.abs(-uv[channel] / 2550 - height)).toBeLessThan(.0002);
    }
    expect(plate(panelEnds.skin - 1)).toBe(0);
    expect(plate(panelEnds.eyes)).toBe(0);
    expect(
      triangles.every((v, i) => plate(v) === plate(triangles[i - (i % 3)])),
      id,
    ).toBe(true);
    let next = panelEnds.skin;
    for (const [name, start, end] of fields) {
      expect(start).toBe(next);
      expect(plate(start)).toBe(inks[name]);
      for (let i = 0; i < 2; i++) {
        const values = uv
          .subarray(start * 3, end * 3)
          .filter((_, j) => j % 3 === i);
        expect(Math.min(...values)).toBe(0);
        expect(Math.max(...values)).toBe(255);
      }
      next = end;
    }
    expect(next).toBe(panelEnds.eyes);
    if (panels) {
      for (const eye of ["irisR", "irisL"]) {
        const [start, end] = panels[eye];
        expect(plate(start)).toBe(inks.iris);
        expect(plate(end - 1)).toBe(inks.iris);
        expect(plate(end)).toBe(inks.pupil);
      }
    }
  }
});
