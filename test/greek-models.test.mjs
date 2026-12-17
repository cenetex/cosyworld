import { deflateSync } from "node:zlib";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { it, expect, afterEach, vi } from "vitest";
import packs from "../v2/card-game/packs.json" with { type: "json" };
import cast from "../v2/card-game/assets/greek-stage/cast.json" with { type: "json" };
import {
  greekCast,
  greekModels,
  assembleModel,
} from "../v2/card-game/greek-models.mjs";
import { shoreRig } from "../v2/card-game/shore-rig.mjs";
import { publicAssets } from "../v2/card-game/public-assets.mjs";

afterEach(() => vi.unstubAllGlobals());

const first = "greek-antigone";
const fileResponse = (file) =>
  new Response(
    readFileSync(new URL("../v2/card-game/" + file, import.meta.url)),
  );

it("gives every Greek Drama role a published model and keeps repeated roles separate", () => {
  const pack = packs.packs.find((p) => p.id === "greek-drama");
  expect(Object.keys(greekCast).sort()).toEqual(
    Object.keys(pack.avatars).sort(),
  );
  const files = new Set(publicAssets.map(({ file }) => file));
  const appearances = new Set();
  for (const [id, avatar] of Object.entries(pack.avatars)) {
    const { name, title, text, model } = greekCast[id];
    expect([name, title, text]).toEqual([
      avatar.name,
      pack.places[avatar.place].name,
      avatar.seed,
    ]);
    appearances.add(model);
  }
  expect(appearances).toEqual(new Set(Object.keys(cast.models)));
  for (const key of [...appearances, "shared"])
    expect(files.has("assets/greek-stage/" + key + ".bin")).toBe(true);
  for (const name of ["Theseus", "Andromache", "Clytemnestra"]) {
    const roles = Object.values(greekCast).filter((a) => a.name === name);
    expect(roles.length).toBeGreaterThan(1);
    expect(new Set(roles.map((a) => a.model)).size).toBe(1);
  }
});

it("restores every GLB from a single shared download and animates each rig", async () => {
  vi.stubGlobal("createImageBitmap", async () => ({ close() {} }));
  let requests = 0;
  const get = greekModels(async (file) => {
    requests++;
    return fileResponse(file);
  });
  const noop = () => {};
  const gl = {
    createBuffer: () => ({}),
    createVertexArray: () => ({}),
    createTexture: () => ({}),
    bindBuffer: noop,
    bufferData: noop,
    bindVertexArray: noop,
    enableVertexAttribArray: noop,
    vertexAttribPointer: noop,
    activeTexture: noop,
    bindTexture: noop,
    texImage2D: noop,
    generateMipmap: noop,
    deleteVertexArray: noop,
    deleteBuffer: noop,
    deleteTexture: noop,
  };
  for (const [id, [length, hash]] of Object.entries(cast.models)) {
    const bytes = await get(id);
    expect(bytes.byteLength).toBe(length);
    expect(
      createHash("sha256").update(new Uint8Array(bytes)).digest("hex"),
    ).toBe(hash);
    const size = new DataView(bytes).getUint32(12, true);
    const mesh = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 20, size))).meshes[0];
    expect(
      mesh.extras.pieces.map((p) => p.slot),
      id,
    ).toEqual(expect.arrayContaining(["hair", "cut", "palette"]));
    for (const piece of mesh.extras.pieces)
      expect(piece.rarity, id).toMatch(
        /^(common|uncommon|rare|epic|legendary)$/,
      );
    const rig = await shoreRig(gl, bytes);
    for (const clip of ["Idle", "Walk"]) {
      rig.pose(0.25, clip);
      rig.secondary(1 / 24, true, false);
      expect(rig.skin.every(Number.isFinite), id).toBe(true);
    }
    rig.dispose();
  }
  expect(requests).toBe(Object.keys(cast.models).length + 1);
}, 30000);

it("skips cancelled loads, retries a missing bank and rejects corrupt parts", async () => {
  let requests = 0;
  const get = greekModels(async (file) => {
    requests++;
    if (requests === 1 && file.endsWith("shared.bin"))
      return new Response(null, { status: 404 });
    return fileResponse(file);
  });
  const controller = new AbortController();
  controller.abort();
  await expect(get(first, controller.signal)).rejects.toMatchObject({
    name: "AbortError",
  });
  await expect(get("greek-unknown")).rejects.toThrow("Unknown Greek actor");
  expect(requests).toBe(0);
  await expect(get(first)).rejects.toThrow("Greek mesh unavailable");
  expect((await get(first)).byteLength).toBe(cast.models[first][0]);
  expect(() => assembleModel(new Uint8Array(4), new Uint8Array(8), 1)).toThrow(
    "Unknown Greek mesh format",
  );
});

it("rejects a larger library from another release before assembling a model", async () => {
  const wrong = deflateSync(new Uint8Array(cast.sizes.shared + 4));
  const get = greekModels(async (file) =>
    file.endsWith("shared.bin") ? new Response(wrong) : fileResponse(file),
  );
  await expect(get(first)).rejects.toThrow("Greek cast version mismatch");
});
