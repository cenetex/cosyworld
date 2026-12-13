import { expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { publicAssets } from "../v2/card-game/public-assets.mjs";

function model(name) {
  const file = `assets/black-pond/cast/${name}.glb`;
  expect(publicAssets).toContainEqual({
    file,
    contentType: "model/gltf-binary",
  });
  const bytes = readFileSync(
    new URL(`../v2/card-game/${file}`, import.meta.url),
  );
  expect(bytes.toString("ascii", 0, 4)).toBe("glTF");
  expect(bytes.readUInt32LE(4)).toBe(2);
  expect(bytes.readUInt32LE(8)).toBe(bytes.length);
  const end = 20 + bytes.readUInt32LE(12);
  const data = JSON.parse(bytes.toString("utf8", 20, end));
  expect(data.buffers).toHaveLength(1);
  expect(data.buffers[0].uri).toBeUndefined();
  expect(data.images.length).toBeGreaterThan(0);
  for (const image of data.images) {
    expect(image.uri).toBeUndefined();
    expect(data.bufferViews[image.bufferView].byteLength).toBeGreaterThan(0);
  }
  return data;
}

it.each(["vale", "pip", "keeper"])(
  "ships %s with a hand socket and independent travel clips",
  (name) => {
    const data = model(name);
    const sockets = data.nodes.filter((n) => n.name === "LampGrip");
    expect(sockets).toHaveLength(1);
    const parent = data.nodes.find((n) =>
      n.children?.includes(data.nodes.indexOf(sockets[0])),
    );
    expect(parent.name).toBe("Hand.L");
    expect(
      data.nodes.some((n) => n.name === "Lamp" && n.mesh !== undefined),
    ).toBe(false);
    const [skin] = data.skins;
    for (const name of ["Idle", "Walk"]) {
      const clips = data.animations.filter((a) => a.name === name);
      expect(clips).toHaveLength(1);
      const [clip] = clips;
      expect(
        clip.channels.some(
          (c) =>
            skin.joints.includes(c.target.node) &&
            c.target.path === "rotation" &&
            data.accessors[clip.samplers[c.sampler].input].count > 2,
        ),
      ).toBe(true);
    }
    const primitives = data.meshes.flatMap((m) => m.primitives);
    for (const p of primitives) {
      expect(p.attributes.TEXCOORD_0).toBeDefined();
      expect(p.attributes.COLOR_0).toBeDefined();
      expect(
        data.materials[p.material].pbrMetallicRoughness.baseColorTexture,
      ).toBeDefined();
    }
    const tris = primitives.reduce(
      (n, p) => n + data.accessors[p.indices].count / 3,
      0,
    );
    expect(tris).toBeLessThan(40000);
  },
);
it("places the standalone lamp handle at its origin with the base below it", () => {
  const data = model("lamp");
  const [mesh] = data.meshes;
  const pos = data.accessors[mesh.primitives[0].attributes.POSITION];
  expect(pos.min[1]).toBeCloseTo(-0.273, 3);
  expect(Math.abs(pos.max[1])).toBeLessThan(0.004);
});
