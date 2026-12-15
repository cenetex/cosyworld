import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import packs from "../v2/card-game/packs.json" with { type: "json" };
import cast from "../v2/card-game/assets/void-stage/cast.json" with { type: "json" };
import { voidModels, voidSeed } from "../v2/card-game/void-models.mjs";
import { guest, wardrobe } from "../v2/card-game/black-pond/ink/cast.mjs";
import { portraitPaths } from "../v2/card-game/black-pond/ink/portrait-paths.mjs";
import { fiberPaths } from "../v2/card-game/black-pond/ink/fiber-paths.mjs";
import { valeModel } from "../v2/card-game/black-pond/vale.mjs";

const ids = Object.keys(
  packs.packs.find((p) => p.id === "elysium").avatars,
).sort();

it("assigns one stable shore guest per built-in Void resident", () => {
  expect(ids).toHaveLength(79);
  expect(Object.keys(cast.actors).sort()).toEqual(ids);
  expect(Object.keys(cast.models).sort()).toEqual(ids);
  expect(new Set(ids.map(voidSeed)).size).toBe(ids.length);
  for (const id of ids) {
    const hash = createHash("sha256")
      .update("void-1/" + id)
      .digest();
    expect(voidSeed(id), id).toBe(hash.readUInt32BE(0) % 10000);
  }
});

it("does not request models for unknown actors or cancelled scenes", async () => {
  let requests = 0;
  const load = voidModels(() => {
    requests++;
    throw Error("Unexpected request");
  });
  for (const id of [
    "elysium-custom",
    "greek-antigone",
    "__proto__",
    undefined,
    [ids[0]],
  ]) {
    expect(voidSeed(id)).toBeUndefined();
    await expect(load(id)).rejects.toThrow("Unknown Void actor");
  }
  await expect(load(ids[0], AbortSignal.abort())).rejects.toMatchObject({
    name: "AbortError",
  });
  expect(requests).toBe(0);
});

it("loads each rig on demand, matches the drawn face and binds the ink to moving geometry", async () => {
  const files = [];
  const load = voidModels(async (file) => {
    files.push(file);
    return new Response(
      readFileSync(new URL("../v2/card-game/" + file, import.meta.url)),
    );
  });
  const gl = new Proxy({}, { get: () => () => ({}) });
  const expected = ["assets/void-stage/shared.bin"];
  const recipes = new Set();
  const silhouettes = new Map();
  for (const id of ids) {
    const data = await load(id);
    expected.push("assets/void-stage/" + id + ".bin");
    expect(files).toEqual(expected);
    expect(
      createHash("sha256").update(new Uint8Array(data)).digest("hex"),
    ).toBe(cast.models[id][1]);
    const size = new DataView(data).getUint32(12, true);
    const mesh = JSON.parse(
      new TextDecoder().decode(new Uint8Array(data, 20, size)),
    ).meshes[0];
    const actor = guest(voidSeed(id));
    expect(mesh.name, id).toBe(actor.id);
    expect(mesh.extras.pieces, id).toEqual(wardrobe(actor));
    expect(
      {
        ...mesh.extras.appearance,
        id: mesh.name,
        name: actor.name,
        title: actor.title,
      },
      id,
    ).toEqual(actor);
    recipes.add(JSON.stringify(mesh.extras.appearance));
    const marks = [];
    const model = valeModel(gl, data, (material, vao, body) => {
      if (material !== 0) return;
      const { positions, fibers } = body;
      let capelet = false;
      for (let i = 0; i < positions.length / 3; i++) {
        const x = positions[3 * i],
          y = positions[3 * i + 1],
          z = positions[3 * i + 2];
        if (
          fibers[4 * i + 3] < 0 &&
          x < -0.39 &&
          y > 1.05 &&
          y < 1.2 &&
          Math.abs(z) < 0.1
        ) {
          capelet = true;
          break;
        }
      }
      const outline = [
        actor.hair,
        actor.hairColor,
        actor.cut,
        actor.palette,
        actor.details.includes("straw"),
        capelet,
      ].join("/");
      expect(silhouettes.get(outline), id).toBeUndefined();
      silhouettes.set(outline, id);
      marks.push(...portraitPaths(body), ...fiberPaths(body, actor));
      expect(
        marks.every((mark) =>
          mark.points.every(
            (i) =>
              Number.isInteger(i) && i >= 0 && i < body.positions.length / 3,
          ),
        ),
        id,
      ).toBe(true);
    });
    expect(new Set(marks.map((p) => p.kind)), id).toEqual(
      new Set(["face", "hair", "cloth"]),
    );
    for (const name of ["Pond Idle", model.locomotion]) {
      model.pose(0.25, name, null, 1, {
        anime: true,
        angle: 0.52,
        blink: 1,
        smile: 0.7,
      });
      expect(model.skin.every(Number.isFinite), id).toBe(true);
    }
    model.dispose();
  }
  expect(recipes.size).toBe(ids.length);
  expect(silhouettes.size).toBe(ids.length);
}, 30000);
