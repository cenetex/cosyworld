import { expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import {
  batches,
  cloth,
  count,
  step,
} from "../v2/card-game/black-pond/cloth.mjs";
import { player } from "../v2/card-game/black-pond/studio-stage.mjs";

it("solves disjoint batches with a fixed waist and a bounded outer hem", () => {
  for (const batch of batches) {
    const indices = batch.flatMap(([i, j]) => [i, j]);
    expect(new Set(indices).size).toBe(indices.length);
  }
  const a = cloth(),
    b = cloth();
  let hem;
  for (let i = 0; i < 120; i++) {
    hem = a.simulate(step, 1.5, 0);
    if (i % 2) expect(b.simulate(2 * step, 1.5, 0)).toEqual(hem);
  }
  expect(hem.slice(0, 8)).toEqual(new Float32Array(8));
  expect(Math.max(...hem)).toBeGreaterThan(0.01);
  expect(hem.every((v) => v >= 0 && v < 0.06801)).toBe(true);
  expect(a.simulate(0, 0, 0)).toEqual(hem.slice());
  expect(a.simulate(1, 1, 0)).toEqual(new Float32Array(count));
});

it("ignores late GPU results on seek and holds the displayed pose on pause", async () => {
  const fabric = cloth();
  const pending = new Float32Array(2 * count);
  pending[24] = 0.05;
  const gpu = { solve: async () => pending, fail: vi.fn() };
  const empty = new Float32Array(count);
  const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
  fabric.simulate(step, 1, 0, gpu);
  fabric.reset();
  await flush();
  expect(fabric.simulate(step / 2, 1, 0)).toEqual(empty);
  fabric.simulate(step / 2, 1, 0, gpu);
  await flush();
  expect(fabric.simulate(0, 1, 0)).toEqual(empty);
  expect(fabric.simulate(step / 2, 1, 0)[24]).toBeCloseTo(0.05);
  expect(gpu.fail).not.toHaveBeenCalled();
});

function prepare(id, track) {
  const bytes = readFileSync(
    new URL(
      "../v2/card-game/assets/black-pond/" + id + ".glb",
      import.meta.url,
    ),
  );
  const gl = new Proxy(
    { bufferSubData: (_, start, data) => track(data.byteLength) },
    {
      get: (obj, key) => obj[key] ?? (() => ({})),
    },
  );
  return player(
    gl,
    { id },
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
  );
}

it("limits morph transfers when four travellers walk for one second", () => {
  let uploaded = 0;
  const actors = ["vale", "mara", "nell", "rue"].map((id) =>
    prepare(id, (n) => (uploaded += n)),
  );
  for (let i = 0; i <= 60; i++) {
    actors.forEach((actor, j) =>
      actor.pose({
        time: i * step,
        dt: step,
        angle: 0,
        lamp: !j,
        walk: true,
        moving: true,
      }),
    );
    if (!i) uploaded = 0;
  }
  expect(uploaded).toBeLessThan(5000000);
  actors.forEach((a) => a.model.dispose());
});

it("skips the hem simulation for fitted outfits", () => {
  for (const id of ["ash", "ada", "vale"]) {
    const solve = vi.fn(async () => new Float32Array(count * 2));
    const actor = prepare(id, () => {});
    actor.pose({
      time: 1,
      dt: step,
      angle: 0,
      lamp: true,
      walk: true,
      moving: true,
      wind: true,
      detail: true,
      compute: { solve },
    });
    expect(solve).toHaveBeenCalledTimes(id === "vale" ? 1 : 0);
    actor.model.dispose();
  }
});
