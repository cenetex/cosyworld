import { describe, expect, it } from "vitest";
import { buildTerrain, rgb } from "../v2/card-game/shore-terrain.mjs";

describe("Modular terrain", () => {
  it("batches a region by material and keeps the authored UV corners", () => {
    const mesh = buildTerrain(({ grid, box, beam, cylinder }) => {
      grid("soil", 2, 3, (x, z) => [x, x * z, z], [0.25, 0.5, 0.75, 1]);
      box("#ffd200", [0, 0, 0], [1, 1, 1]);
      cylinder("soil", [0, 0, 2], 1, 0.3, 0.25);
      beam("#110011", [1, 0, 0], [2, 0, 2], 0.1);
    });
    expect(mesh.map((m) => m.material)).toEqual(["soil", ""]);
    expect(mesh[0].vertices.length).toBe(54 * (6 + 20));
    expect([...mesh[0].vertices.slice(0, 5)]).toEqual([0, 0, 0, 0.25, 0.5]);
    expect([...mesh[0].vertices.slice(12, 14)]).toEqual([0.75, 0.5]);
    expect(mesh[1].vertices.length).toBe(54 * 12);
    expect(rgb("#0000ff")).toEqual([0, 0, 1]);
  });
  it("rejects degenerate beam data before upload", () => {
    expect(() =>
      buildTerrain(({ beam }) => beam("#ff00ff", [0, 0, 0], [0, 0, 0], 1)),
    ).toThrow(/terrain batch/);
  });
});
