import { readFileSync } from "node:fs";
import { expect, it, afterEach, vi } from "vitest";
import { humanAvatarIds } from "../v2/card-game/human-cast.mjs";
import { shoreRig } from "../v2/card-game/shore-rig.mjs";
import {
  faceWear,
  portraitEnd,
  portraitView,
  shapePortrait,
} from "../v2/card-game/render/face-view.mjs";

afterEach(() => vi.unstubAllGlobals());

const base = new URL("../v2/card-game/assets/black-pond/", import.meta.url);
const bytes = readFileSync(new URL("vale.glb", base));
const panels = JSON.parse(
  bytes.toString("utf8", 20, 20 + bytes.readUInt32LE(12)),
).meshes[0].extras.panels;

async function rig(id, edit = (data) => data) {
  vi.stubGlobal("createImageBitmap", async () => ({ close() {} }));
  const data = edit(readFileSync(new URL(id + ".glb", base)));
  const noop = () => {};
  const uploads = [];
  let tracking = false;
  const gl = {
    createBuffer: () => ({}),
    createVertexArray: noop,
    createTexture: () => ({}),
    bindBuffer: noop,
    bindVertexArray: noop,
    bufferData: (_, values) => {
      if (tracking && values instanceof Float32Array && values.length === 3 * portraitEnd) {
        uploads.push(values.slice());
      }
    },
    enableVertexAttribArray: noop,
    vertexAttribPointer: noop,
    activeTexture: noop,
    bindTexture: noop,
    texImage2D: noop,
    generateMipmap: noop,
    deleteBuffer: noop,
    deleteVertexArray: noop,
    deleteTexture: noop,
  };
  const model = await shoreRig(
    gl,
    data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength),
  );
  tracking = true;
  function pose(angle, controls = {}) {
    uploads.length = 0;
    const smile = controls.smile ?? 0;
    const blink = controls.blink ?? 0;
    const eye = controls.eye ?? 0;
    const hasWeights =
      controls.smile !== undefined ||
      controls.blink !== undefined ||
      controls.eye !== undefined;
    const combat = controls.gaze ? { Head: [0, controls.gaze * 25, 0] } : null;
    const camera = {
      turn: controls.anime === false ? -2.62 : angle,
      ...(hasWeights
        ? { portraitWeights: [smile, smile * 0.84, 0, 0.63 * smile + 0.07 * blink, 0, 0, -eye, blink, blink] }
        : {}),
    };
    model.pose(0, "Idle", null, 1, combat, null, camera);
    return uploads.slice();
  }
  return { model, pose };
}

function distance(a, b, [start, end]) {
  let max = 0;
  for (let i = start * 3; i < end * 3; i++)
    max = Math.max(max, Math.abs(a[i] - b[i]));
  return max;
}

it.each(humanAvatarIds)(
  "updates %s during paused turns and restores the original face exactly",
  async (id) => {
    const { model, pose } = await rig(id);
    const original = pose(0, { anime: false });
    const full = pose(1);
    expect(pose(1)).toHaveLength(0);
    const reverse = pose(-2.1);
    for (const [i, field] of full.entries()) {
      expect(field.length).toBe(3 * panels.hair[0]);
      expect(field.every(Number.isFinite)).toBe(true);
      expect(distance(field, reverse[i], panels.lips)).toBeGreaterThan(0.001);
    }
    const [smile] = pose(-2.1, { smile: 1, blink: 1 });
    expect(distance(smile, reverse[0], panels.lips)).toBeGreaterThan(0.001);
    expect(distance(smile, reverse[0], panels.eyelids)).toBeGreaterThan(0.001);
    const restored = pose(0, { anime: false });
    for (const [i, field] of restored.entries())
      expect(distance(field, original[i], panels.face)).toBe(0);
    expect(restored).toHaveLength(2);
    model.dispose();
  },
);

it("keeps the mouth toward the camera on either profile and eases through eye occlusion", async () => {
  const { model, pose } = await rig("vale");
  const [rest] = pose(0, { anime: false });
  for (const angle of [-2.1, 1.03]) {
    const [profile] = pose(angle);
    const { yaw } = portraitView(model.skin, angle);
    expect(Math.abs(Math.abs(yaw) - Math.PI / 2)).toBeLessThan(0.04);
    const [start, end] = panels.lips;
    let depth = 0;
    for (let i = 3 * start; i < 3 * end; i += 3) {
      depth +=
        -Math.sin(angle) * (profile[i] - rest[i]) +
        Math.cos(angle) * (profile[i + 2] - rest[i + 2]);
    }
    expect(depth / (end - start)).toBeGreaterThan(0.003);
  }
  const centre = local(rest, 2504, across) + 0.003;
  let [prev] = pose(0.25);
  for (let i = 1; i <= 60; i++) {
    const angle = 0.25 + i / 100;
    const [next] = pose(angle);
    let moved = 0;
    for (let k = 3 * panels.face[0]; k < 3 * panels.face[1]; k += 3) {
      if (local(rest, k / 3, across) > centre) continue;
      const [x, y, z] = [0, 1, 2].map((n) => next[k + n] - prev[k + n]);
      moved = Math.max(moved, Math.abs(x * Math.cos(angle) + z * Math.sin(angle)), Math.abs(y));
    }
    expect(moved).toBeLessThan(0.0006);
    prev = next;
  }
  model.dispose();
});

it("changes the portrait when the head turns independently of the stage", async () => {
  const { model, pose } = await rig("vale");
  const [first] = pose(0.5, { gaze: -1, eye: 0 });
  const [second] = pose(0.5, { gaze: 1, eye: 0 });
  expect(distance(first, second, panels.lips)).toBeGreaterThan(0.001);
  model.dispose();
});

const across = [0.85208807, 0.03199454, -0.52241964];
const upright = [-0.09994666, 0.98970905, -0.10240441];

function local(points, vertex, axis) {
  return axis.reduce((sum, f, k) => sum + f * points[3 * vertex + k], 0);
}

function span(points, start, end, axis) {
  const values = Array.from({ length: end - start }, (_, i) =>
    local(points, start + i, axis),
  );
  return Math.max(...values) - Math.min(...values);
}

it.each(humanAvatarIds)(
  "leaves %s's drawn eyes alone, tapers the chin, and keeps the smile on the face",
  async (id) => {
    const { model, pose } = await rig(id);
    const [base] = pose(-0.55, { anime: false, smile: 0.9 });
    const [ink] = pose(-0.55, { smile: 0.9 });
    const ratio = (start, end, axis) =>
      span(ink, start, end, axis) / span(base, start, end, axis);
    for (const [start, end] of [[2784, 2917], [3163, 3212], [3384, 3517]]) {
      expect(ratio(start, end, across)).toBeCloseTo(1, 1);
      expect(ratio(start, end, upright)).toBeCloseTo(1, 1);
    }
    expect(ratio(0, 46, across)).toBeLessThan(0.95);
    expect(ratio(0, 46, across)).toBeGreaterThan(0.88);
    expect(ratio(...panels.lips, upright)).toBeLessThan(0.97);
    model.dispose();
  },
);

it("smooths a raised bow lip without reversing the middle of the smile", async () => {
  const { model, pose } = await rig("vale");
  const [points, normals] = pose(0, { anime: false });
  const rise = () =>
    0.5 * (local(points, 2503, upright) + local(points, 2505, upright)) -
    local(points, 2504, upright);
  for (let i = 0; i < 3; i++) points[2504 * 3 + i] -= 0.00052 * upright[i];
  expect(rise()).toBeGreaterThan(0.00055);
  shapePortrait(points, normals, { yaw: 0, pitch: 0 });
  expect(Math.abs(rise())).toBeLessThan(0.00028);
  expect(normals.every(Number.isFinite)).toBe(true);
  model.dispose();
});

it.each(humanAvatarIds)(
  "exposes %s's iris colour while keeping both pupils centred during gaze",
  async (id) => {
    const { model, pose } = await rig(id);
    for (const gaze of [-0.45, 0, 0.45]) {
      const [rest, normals] = pose(-0.55, { anime: false, eye: gaze });
      const [ink, adjusted] = pose(-0.55, { eye: gaze });
      for (const [start, end, stop] of [
        [2917, 3029, 3106],
        [3517, 3629, 3709],
      ]) {
        const ratio = (points) =>
          span(points, end, stop, across) / span(points, start, end, across);
        expect(ratio(ink)).toBeGreaterThan(0.35);
        expect(ratio(ink)).toBeLessThan(0.55);
        expect(ratio(ink) / ratio(rest)).toBeCloseTo(1, 1);
        const centre = (a, b) => {
          const values = Array.from({ length: b - a }, (_, i) =>
            local(ink, a + i, across),
          );
          return (Math.min(...values) + Math.max(...values)) / 2;
        };
        expect(Math.abs(centre(start, end) - centre(end, stop))).toBeLessThan(
          0.002,
        );
        expect(distance(normals, adjusted, [start, stop])).toBe(0);
      }
    }
    model.dispose();
  },
);

it("models the cheekbone without changing the rear of the skull", async () => {
  const { model, pose } = await rig("vale");
  const [base, normals] = pose(0, { anime: false });
  const shaped = base.slice();
  shapePortrait(shaped, normals, { yaw: 0, pitch: 0 });
  const forward = [0.51376706, 0.13947167, 0.84651702];
  const depth = (i) => local(shaped, i, forward) - local(base, i, forward);
  expect(depth(528)).toBeGreaterThan(0.0015);
  expect(depth(624)).toBe(0);
  model.dispose();
});

it.each(humanAvatarIds)("keeps %s's irises round and the far eye inside the face as the head turns", async (id) => {
  const { model, pose } = await rig(id);
  const forward = [0.51376706, 0.13947167, 0.84651702];
  for (const angle of [-0.95, -0.2, -0.02]) {
    const [ink] = pose(angle);
    const { yaw } = portraitView(model.skin, angle);
    expect(Math.abs(yaw)).toBeGreaterThan(0.3);
    const screen = across.map((v, k) => v * Math.cos(yaw) - forward[k] * Math.sin(yaw));
    const side = -Math.sign(yaw);
    for (const [start, end, white] of [[2917, 3029, 2784], [3517, 3629, 3384]]) {
      const shape = span(ink, start, end, screen) / span(ink, start, end, upright);
      const far = side * local(ink, white + 129, across) > side * local(ink, white + 3, across);
      expect(shape).toBeGreaterThan(far ? 0.55 : 0.85);
      expect(shape).toBeLessThan(1.15);
      if (!far) continue;
      const level = local(ink, white + 66, upright);
      let edge = -Infinity, eye = -Infinity;
      for (let i = 0; i < 1922; i++)
        if (Math.abs(local(ink, i, upright) - level) < 0.0075) edge = Math.max(edge, side * local(ink, i, screen));
      for (let i = white; i < white + 133; i++) eye = Math.max(eye, side * local(ink, i, screen));
      expect(edge - eye).toBeGreaterThan(0.001);
    }
  }
  model.dispose();
});

it.each(humanAvatarIds)("wraps %s's lids over the edge of both eyes and thins the far lash", async (id) => {
  const { model, pose } = await rig(id);
  const forward = [0.51376706, 0.13947167, 0.84651702];
  for (const angle of [-0.4, -0.2, -0.02]) {
    for (const blink of [0, 0.5]) {
      const [ink] = pose(angle, { blink });
      const { yaw } = portraitView(model.skin, angle);
      const turned = (a, b) => forward.map((v, k) => a * across[k] + b * v);
      const axes = [turned(Math.cos(yaw), -Math.sin(yaw)), upright, turned(Math.sin(yaw), Math.cos(yaw))];
      const at = (i) => axes.map((axis) => 100 * local(ink, i, axis));
      const width = (lash) => {
        const [edge, over] = [at(lash + 28), at(lash + 29)];
        return Math.hypot(over[0] - edge[0], over[1] - edge[1]);
      };
      const widths = [3163, 3766].map(width);
      const [near, far] = yaw < 0 ? widths : widths.reverse();
      if (Math.abs(yaw) > 0.3) expect(far).toBeLessThan(0.97 * near);
      for (const [white, lids] of [[2784, 3987], [3384, 4239]]) {
        const quads = [];
        for (const lid of [lids, lids + 126])
          for (let column = 0; column < 20; column++)
            for (let fold = 0; fold < 5; fold++) {
              const a = lid + 6 * column + fold;
              quads.push([a, a + 6, a + 1].map(at), [a + 1, a + 6, a + 7].map(at));
            }
        for (let column = 1; column < 18; column++)
          for (const edge of [0, 6]) {
            const [x, y, z] = at(white + 7 * column + edge);
            const cover = Math.max(...quads.map(([a, b, c]) => {
              const area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
              const u = ((x - a[0]) * (c[1] - a[1]) - (y - a[1]) * (c[0] - a[0])) / area;
              const v = ((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0])) / area;
              return u >= 0 && v >= 0 && u + v <= 1 ? a[2] + u * (b[2] - a[2]) + v * (c[2] - a[2]) : -Infinity;
            }));
            expect(cover).toBeGreaterThan(z);
          }
      }
    }
  }
  model.dispose();
});

it.each(humanAvatarIds)("keeps %s's eye corners near level on both sides", async (id) => {
  const { model, pose } = await rig(id);
  const [ink] = pose(0);
  for (const start of [2784, 3384]) {
    const [inner, outer] = [start + 3, start + 129];
    const tilt =
      (180 / Math.PI) *
      Math.atan2(
        local(ink, outer, upright) - local(ink, inner, upright),
        Math.abs(local(ink, outer, across) - local(ink, inner, across)),
      );
    expect(Math.abs(tilt)).toBeLessThan(8);
  }
  model.dispose();
});

it("shapes a face with the plain recipe when a model carries no usable face numbers", async () => {
  const { model, pose } = await rig("vale");
  const [base, normals] = pose(0, { anime: false });
  const plain = base.slice();
  shapePortrait(plain, normals.slice(), { yaw: 0.4, pitch: 0 });
  for (const face of [null, {}, 1.1]) {
    const shaped = base.slice();
    expect(() => shapePortrait(shaped, normals.slice(), { yaw: 0.4, pitch: 0 }, face)).not.toThrow();
    expect(shaped).toEqual(plain);
  }
  model.dispose();
});

const toward = [0.51376706, 0.13947167, 0.84651702];
const place = (x, y, z) =>
  [-0.0790465064, 1.6398259427, 0.0022925112].map((v, k) => v + 0.01 * (across[k] * x + upright[k] * y + toward[k] * z));

function sight(points, i, yaw) {
  const [x, , z] = [across, upright, toward].map((axis) =>
    100 * axis.reduce((sum, f, k) => sum + f * (points[3 * i + k] - place(0, 0, 0)[k]), 0));
  return x * Math.cos(yaw) - z * Math.sin(yaw);
}

it.each(humanAvatarIds)("folds %s's far side to one clean edge", async (id) => {
  const { model, pose } = await rig(id);
  const [base, normals] = pose(0, { anime: false });
  for (const yaw of [-1.05, 1.05]) {
    const side = -Math.sign(yaw);
    const shaped = base.slice();
    expect(shapePortrait(shaped, normals.slice(), { yaw, pitch: 0 }).fold).toBeTypeOf("function");
    const height = (i) => 100 * upright.reduce((sum, f, k) => sum + f * (shaped[3 * i + k] - place(0, 0, 0)[k]), 0);
    const wide = (i) => side * 100 * across.reduce((sum, f, k) => sum + f * (base[3 * i + k] - place(0, 0, 0)[k]), 0);
    const ids = Array.from({ length: 1922 }, (_, i) => i).filter((i) => height(i) > -3 && height(i) < 8);
    const middle = ids.filter((i) => Math.abs(wide(i)) < 0.5);
    for (const i of ids.filter((i) => wide(i) > 1)) {
      const near = middle.filter((k) => Math.abs(height(k) - height(i)) < 1.6);
      if (!near.length) continue;
      expect(side * sight(shaped, i, yaw)).toBeLessThan(Math.max(...near.map((k) => side * sight(shaped, k, yaw))) + 0.15);
    }
  }
  model.dispose();
});

it("narrows the far half of face wear with the fold and hides the parts behind it", async () => {
  const { model, pose } = await rig("vale");
  const [base, normals] = pose(0, { anime: false });
  const ring = Array.from({ length: 24 }, (_, i) => [3.5 + 2.8 * Math.cos((i * Math.PI) / 12), 2.5 * Math.sin((i * Math.PI) / 12), 9.8]);
  const arm = Array.from({ length: 12 }, (_, i) => [6.5 + 0.2 * i, 0.4, 9.8 - 0.8 * i]);
  const hat = Array.from({ length: 12 }, (_, i) => [i - 6, 6 + (i % 2), 11]);
  const all = new Float32Array(3 * (portraitEnd + 48));
  [...ring, ...arm, ...hat].forEach((v, i) => all.set(place(...v), 3 * (portraitEnd + i)));
  const spans = [[0, 24], [24, 12], [36, 12]].map(([start, size]) => ({ start: portraitEnd + start, size }));
  const wear = faceWear(all, spans);
  expect(wear.map(({ start, front }) => [start - portraitEnd, front])).toEqual([[0, true], [24, false]]);
  const width = (points, yaw) => {
    const values = Array.from({ length: points.length / 3 }, (_, i) => sight(points, i, yaw));
    return [Math.min(...values), Math.max(...values)];
  };
  const shaped = (yaw) => {
    const { fold } = shapePortrait(base.slice(), normals.slice(), { yaw, pitch: 0 });
    return wear.map(({ start, size, level, front }) => {
      const points = all.slice(3 * start, 3 * (start + size));
      fold?.(points, level, front);
      return points;
    });
  };
  for (const yaw of [-0.5, 0, 0.5])
    shaped(yaw).forEach((points, k) => expect(points).toEqual(all.slice(3 * wear[k].start, 3 * (wear[k].start + wear[k].size))));
  const rest = width(all.slice(3 * portraitEnd, 3 * (portraitEnd + 24)), -1);
  const [lens, temple] = shaped(-1).map((points) => width(points, -1));
  expect(lens[1] - lens[0]).toBeLessThan(0.4 * (rest[1] - rest[0]));
  expect(lens[1] - lens[0]).toBeGreaterThan(0.2 * (rest[1] - rest[0]));
  expect(temple[1]).toBeLessThan(lens[0]);
  expect(shaped(1)[0]).toEqual(all.slice(3 * portraitEnd, 3 * (portraitEnd + 24)));
  model.dispose();
});

const heights = (points, i) =>
  100 * upright.reduce((sum, f, k) => sum + f * (points[3 * i + k] - place(0, 0, 0)[k]), 0);

it("tucks a far ear and its earring behind the cheek together and without a jump", async () => {
  const { model, pose } = await rig("vale");
  const [base, normals] = pose(0, { anime: false });
  const gem = Array.from({ length: 12 }, (_, i) => [7.6 + 0.5 * Math.cos(i), -4.8 + 0.5 * Math.sin(i), 1]);
  const all = new Float32Array(3 * (portraitEnd + 12));
  gem.forEach((v, i) => all.set(place(...v), 3 * (portraitEnd + i)));
  const [worn] = faceWear(all, [0, 3, 6, 9].map((start) => ({ start: portraitEnd + start, size: 3 })));
  expect(worn).toMatchObject({ start: portraitEnd, size: 12, ear: { side: 1 } });
  const far = Array.from({ length: 2438 }, (_, i) => i).filter((i) => i >= 1922 && sight(base, i, 0) > 5);
  const show = (yaw) => {
    const shaped = base.slice(), points = all.slice(3 * portraitEnd);
    shapePortrait(shaped, normals.slice(), { yaw, pitch: 0 }).fold?.(points, undefined, undefined, worn.ear);
    const cheek = (y) => Math.max(...Array.from({ length: 1922 }, (_, i) => i)
      .filter((i) => Math.abs(heights(shaped, i) - y) < 0.7).map((i) => sight(shaped, i, yaw)));
    return [
      Math.max(...far.map((i) => sight(shaped, i, yaw) - cheek(heights(shaped, i)))),
      Math.max(...gem.map((_, i) => sight(points, i, yaw))) - cheek(-4.8),
    ];
  };
  let last = show(-0.1);
  expect(last[0]).toBeGreaterThan(1);
  expect(last[1]).toBeGreaterThan(1);
  for (let yaw = -0.12; yaw > -1.5; yaw -= 0.02) {
    const next = show(yaw);
    next.forEach((value, k) => expect(Math.abs(value - last[k])).toBeLessThan(0.6));
    if (yaw < -0.55) next.forEach((value) => expect(value).toBeLessThan(0.1));
    last = next;
  }
  model.dispose();
});

it.each(humanAvatarIds)("runs %s's far cheek to the chin in one curve", async (id) => {
  const { model, pose } = await rig(id);
  const [base, normals] = pose(0, { anime: false });
  const yaw = -0.6, shaped = base.slice();
  shapePortrait(shaped, normals.slice(), { yaw, pitch: 0 });
  const edge = (y) => Math.max(...Array.from({ length: 1922 }, (_, i) => i)
    .map((i) => sight(shaped, i, yaw) - 1.5 * Math.max(0, Math.abs(heights(shaped, i) - y) - 0.35)));
  for (const y of [-3, -4, -5]) expect(edge(y)).toBeGreaterThan((edge(y - 1.5) + edge(y + 1.5)) / 2 - 0.25);
  expect(edge(-2) - edge(0)).toBeLessThan(0.6);
  model.dispose();
});

it.each(humanAvatarIds)("sets %s's lips forward of the hollow above the chin near profile", async (id) => {
  const { model, pose } = await rig(id);
  const [base, normals] = pose(0, { anime: false });
  const yaw = -1.1, shaped = base.slice();
  shapePortrait(shaped, normals.slice(), { yaw, pitch: 0 });
  const front = (lo, hi) => Math.max(...Array.from({ length: 2784 }, (_, i) => i)
    .filter((i) => heights(shaped, i) > lo && heights(shaped, i) < hi).map((i) => sight(shaped, i, yaw)));
  const seam = heights(shaped, 2504), deep = seam - heights(shaped, 0);
  const hollow = front(seam - 0.45 * deep, seam - 0.3 * deep);
  expect(front(seam - 0.15 * deep, seam + 0.15 * deep)).toBeGreaterThan(hollow + 0.1);
  expect(front(seam - 0.9 * deep, seam - 0.55 * deep)).toBeGreaterThan(hollow - 0.1);
  model.dispose();
});

it("loads and turns a model that carries no mesh extras", async () => {
  const { model, pose } = await rig("vale", (data) => {
    const at = data.indexOf('"extras":{"targetNames"');
    expect(at).toBeGreaterThan(0);
    data.write('"absent"', at);
    return data;
  });
  expect(pose(0.5)[0].every(Number.isFinite)).toBe(true);
  model.dispose();
});

it.each(humanAvatarIds)("hides %s's far nostril and draws one nose edge on the far side as the head turns", async (id) => {
  const { model, pose } = await rig(id);
  pose(-0.55);
  expect(Math.max(...model.noseEdge.map(Math.abs))).toBeLessThan(0.05);
  for (const angle of [-1.2, 0]) {
    const [ink] = pose(angle);
    const { yaw } = portraitView(model.skin, angle);
    const [far, near] = [[2042, 2055], [2300, 2313]].sort(
      (a, b) => Math.sign(yaw) * (local(ink, a[0], across) - local(ink, b[0], across)),
    );
    expect(span(ink, ...far, across)).toBeLessThan(0.0001);
    expect(span(ink, ...near, across)).toBeGreaterThan(0.001);
    for (let k = 0; k < model.noseEdge.length; k += 2)
      if (model.noseEdge[k + 1] > 0.1) expect(model.noseEdge[k] * yaw).toBeLessThan(0);
    expect(Math.max(...model.noseEdge)).toBeGreaterThan(0.5);
  }
  model.dispose();
});
