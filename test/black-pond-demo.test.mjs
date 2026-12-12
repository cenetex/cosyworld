import { it, expect } from "vitest";
import { act, arrival, passage, stranded } from "../v2/card-game/black-pond/route.mjs";

it("opens the pond in light and returns through the attic in darkness", () => {
  const start = arrival();
  const dark = act(start, "flame");
  expect(act(dark, "cross")).toEqual(dark);
  const attic = act(start, "cross");
  expect(attic.room).toBe("attic");
  expect(passage(attic)).toBeNull();
  expect(act(act(attic, "flame"), "cross")).toEqual(dark);
});

it("leaves a grounded lamp in its room and recovers it on return", () => {
  const bank = act(arrival(), "carry");
  const attic = act(bank, "cross");
  expect(attic).toEqual({ room: "attic", lamp: "pond", lit: true });
  for (const action of ["carry", "flame"]) expect(act(attic, action)).toEqual(attic);
  expect(act(act(attic, "cross"), "carry")).toEqual(arrival());
});

it("lets Vale start again after leaving the Lamp in the attic", () => {
  const lost = ["cross", "flame", "carry", "cross"].reduce(act, arrival());
  expect(stranded(lost)).toBe(true);
  expect(passage(lost)).toBeNull();
  expect(act(lost, "restart")).toEqual(arrival());
});

it("keeps the GLB within the pond renderer's vertex, index and animation limits", async () => {
  const { readFileSync } = await import("node:fs");
  const data = readFileSync(new URL("../v2/card-game/assets/black-pond/vale.glb", import.meta.url));
  const model = JSON.parse(data.toString("utf8", 20, 20 + data.readUInt32LE(12)));
  const [skin] = model.skins;
  expect(skin.joints).toHaveLength(21);
  expect(skin.joints.map((id) => model.nodes[id].name)).toContain("LampSocket");
  const clip = model.animations[0];
  expect(clip.name).toBe("Pond Idle");
  const parts = model.meshes.flatMap((m) => m.primitives);
  expect(parts.map((part) => part.material)).toEqual([0, 1, 2]);
  expect(parts.reduce((total, p) => total + model.accessors[p.indices].count / 3, 0)).toBeLessThan(
    40000,
  );
  for (const part of parts) {
    expect(model.accessors[part.indices].componentType).toBe(5123);
    expect(part.attributes.COLOR_0).toBeDefined();
    if (part.material !== 2) expect(part.attributes.WEIGHTS_0).toBeDefined();
  }
  const parentFirst = new Set();
  for (const id of skin.joints) {
    const ancestor = skin.joints.find((k) => model.nodes[k].children?.includes(id));
    if (ancestor !== undefined) expect(parentFirst.has(ancestor)).toBe(true);
    parentFirst.add(id);
    const rotation = clip.channels.find((c) => c.target.node === id && c.target.path === "rotation");
    const { output } = clip.samplers[rotation.sampler];
    expect([2, 33]).toContain(model.accessors[output].count);
  }
});
