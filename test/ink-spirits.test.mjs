import { readFileSync } from "node:fs";
import { it, expect, vi } from "vitest";
import { shoreRig } from "../v2/card-game/shore-rig.mjs";
import { spiritPaths } from "../v2/card-game/black-pond/ink/spirits.mjs";
import { ribbons } from "../v2/card-game/black-pond/ink/surface-ink.mjs";

it.each([
  ["moth", "pip", "Offer", ["Wing.R", "Wing.L", "Feeler.L", "Eye.R"]],
  ["keeper", "keeper", "Hush", ["Hour", "Minute", "Head", "Fob", "Coat.L"]],
])("keeps %s marks on the animated mesh", async (id, file, gesture, joints) => {
  const buffer = readFileSync(
    new URL(
      `../v2/card-game/assets/black-pond/cast/${file}.glb`,
      import.meta.url,
    ),
  );
  const gl = new Proxy({}, { get: () => () => ({}) });
  const marks = [];
  const bones = new Set();
  vi.stubGlobal("createImageBitmap", async () => ({ close() {} }));
  try {
    const rig = await shoreRig(
      gl,
      Uint8Array.from(buffer).buffer,
      (part, vao, mesh) => {
        const paths = spiritPaths(id, part, mesh);
        expect(paths).toEqual(spiritPaths(id, part, mesh));
        for (const path of paths) {
          expect(path.points.length).toBeGreaterThanOrEqual(2);
          for (const i of path.points) {
            expect(i >= 0 && i < mesh.positions.length / 3).toBe(true);
            bones.add(mesh.names[mesh.joints[i * 4]]);
          }
        }
        marks.push(...paths);
      },
    );
    for (const name of joints) expect(bones.has(name), name).toBe(true);
    expect(new Set(marks.map((m) => m.id)).size).toBe(marks.length);
    expect(ribbons(marks).data.every(Number.isFinite)).toBe(true);
    const poses = ["Idle", "Walk", gesture].map((name) => {
      expect(rig.pose(0.48, name).every(Number.isFinite)).toBe(true);
      return rig.skin.slice();
    });
    expect(poses[0]).not.toEqual(poses[1]);
    expect(poses[0]).not.toEqual(poses[2]);
    rig.dispose();
  } finally {
    vi.unstubAllGlobals();
  }
});
