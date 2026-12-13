import { it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { pond, wardrobe } from "../v2/card-game/black-pond/ink/cast.mjs";
import { humanAvatars } from "../v2/card-game/human-cast.mjs";
import { publicAssets } from "../v2/card-game/public-assets.mjs";
import { valeModel } from "../v2/card-game/black-pond/vale.mjs";
import recipes from "../v2/scripts/travellers/recipes.json" with { type: "json" };

const files = new Set(publicAssets.map(({ file }) => file));

it("publishes the studio and maps the visitors by actor ID", () => {
  for (const extension of ["mjs", "css", "html"])
    expect(files.has("black-pond/travellers." + extension)).toBe(true);
  expect(Object.keys(recipes).sort()).toEqual(
    humanAvatars
      .map((a) => a.id)
      .filter((id) => id !== "vale")
      .sort(),
  );
});

it.each(humanAvatars)(
  "loads, poses and releases $name on the pond rig",
  ({ id, name }) => {
    const path = "assets/black-pond/" + id + ".glb";
    expect(files.has(path)).toBe(true);
    const raw = readFileSync(
      new URL("../v2/card-game/" + path, import.meta.url),
    );
    const doc = JSON.parse(raw.toString("utf8", 20, 20 + raw.readUInt32LE(12)));
    const [mesh] = doc.meshes;
    expect(mesh.name).toBe(name);
    expect(mesh.extras.appearance).toEqual(recipes[id]);
    const bones = doc.skins[0].joints;
    expect(bones.length).toBeGreaterThanOrEqual(21);
    expect(bones.length).toBeLessThanOrEqual(48);
    const surface = doc.accessors[mesh.primitives[0].attributes._FIBER];
    expect(surface).toMatchObject({
      type: "VEC4",
      componentType: 5120,
      normalized: true,
      count: doc.accessors[mesh.primitives[0].attributes.POSITION].count,
    });
    const parts = doc.meshes.flatMap((m) => m.primitives);
    expect(parts.map((p) => p.material)).toEqual([0, 1, 2]);
    expect(
      parts.reduce((sum, p) => sum + doc.accessors[p.indices].count / 3, 0),
    ).toBeLessThan(40000);
    for (const p of parts)
      expect(doc.accessors[p.indices].componentType).toBe(5123);
    const handles = new Set();
    const create = () => {
      const h = {};
      handles.add(h);
      return h;
    };
    const dispose = (h) => expect(handles.delete(h)).toBe(true);
    const noop = () => {};
    let valid = true;
    const actor = valeModel(
      {
        createBuffer: create,
        createVertexArray: create,
        deleteBuffer: dispose,
        deleteVertexArray: dispose,
        bindBuffer: noop,
        bufferData: noop,
        bindVertexArray: noop,
        enableVertexAttribArray: noop,
        vertexAttribPointer: noop,
        bufferSubData: (_, offset, values) => {
          valid &&= Number.isFinite(offset) && values.every(Number.isFinite);
        },
      },
      raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength),
    );
    expect(actor.pieces).toEqual(wardrobe(pond.find((a) => a.id === id)));
    expect(actor.pieces.map((p) => p.slot)).toEqual(
      expect.arrayContaining(["hair", "cut", "palette"]),
    );
    for (const piece of actor.pieces)
      expect(piece.rarity).toMatch(/^(common|uncommon|rare|epic|legendary)$/);
    expect(actor.clips.size).toBe(id === "ada" ? 2 : 10);
    expect(actor.clips.has("Walk")).toBe(id !== "ada");
    expect(actor.locomotion).toBe(id === "ada" ? "Roll" : "Walk");
    expect(actor.surface).toBe(true);
    expect(actor.framing.height).toBeCloseTo(id === "ada" ? 1.43 : 1.83);
    const atRest = actor.pose(0);
    expect(atRest[1]).toBeGreaterThan(0);
    for (const [clip, { duration, cue }] of actor.clips) {
      for (const t of [0, cue ?? duration / 2, duration]) {
        expect(actor.pose(t, clip).every(Number.isFinite)).toBe(true);
        actor.secondary(1 / 60, true, t === 0);
        expect(actor.skin.every(Number.isFinite)).toBe(true);
      }
    }
    expect(valid).toBe(true);
    expect(actor.pose(8)).toEqual(atRest);
    actor.dispose();
    expect(handles.size).toBe(0);
  },
);
