import { readFileSync } from "node:fs";
import { expect, it, vi } from "vitest";
import { panels } from "../v2/card-game/render/fiber-paths.mjs";
import { portraitInk } from "../v2/card-game/render/portrait-ink.mjs";
import { portraitEnd } from "../v2/card-game/render/face-view.mjs";
import { greekModels } from "../v2/card-game/greek-models.mjs";
import { cross, dot } from "../v2/card-game/math.mjs";
import { shoreRig } from "../v2/card-game/shore-rig.mjs";

const load = greekModels(file => new Response(readFileSync(new URL("../v2/card-game/" + file, import.meta.url))));
const pelasgus = () => load("greek-story-aeschylus-suppliant-women-first");

async function capture(bytes, ids) {
  let vao, buffer, face, body, anchors, mesh;
  const vaos = [], uploads = [];
  const gl = new Proxy({
    ARRAY_BUFFER: 34962, DYNAMIC_DRAW: 35048, UNSIGNED_BYTE: 5121,
    createVertexArray: () => {
      const created = {};
      vaos.push(created);
      return created;
    },
    createBuffer: () => ({}),
    bindVertexArray: value => { vao = value; },
    bindBuffer: (_, value) => { buffer = value; },
    vertexAttribPointer(slot, size, type, normalized, stride, offset) {
      vao[slot] = Object.assign(buffer, { size, type, normalized, stride, offset });
    },
    bufferData(target, data, usage) {
      if (buffer.data) uploads.push({ buffer, target, usage, length: data.length });
      buffer.data = data.slice();
    },
    bufferSubData: vi.fn(),
  }, { get: (obj, key) => obj[key] ?? (() => {}) });
  const rig = await shoreRig(gl, bytes, (material, array, part) => {
    if (material !== 0) return;
    face = array;
    body = vaos[vaos.indexOf(array) + 1];
    mesh = part;
    anchors = part.anchors(ids);
  });
  return { rig, gl, face, body, mesh, anchors, uploads };
}

it("replaces whole face and anchor buffers and preserves the rest of each vertex stream", async () => {
  const ids = [0, 665, 2440, 2759, 5412];
  const { rig, gl, face, body, mesh, anchors, uploads } = await capture(await pelasgus(), ids);
  for (const part of [face, body])
    expect(part[7]).toMatchObject({ size: 4, type: gl.UNSIGNED_BYTE, normalized: false, stride: 0, offset: 0 });
  const ink = portraitInk(mesh.positions, mesh.appearance.hair);
  const details = Uint8Array.from([...face[7].data, ...body[7].data]);
  expect(details).toHaveLength(ink.length / 3 * 4);
  const years = { old: 255, mature: 90 }[mesh.appearance.age] ?? 0;
  expect(years).toBeGreaterThan(0);
  expect(details.every((v, i) => v === (i % 4 === 3 ? years : ink[i - Math.floor(i / 4)]))).toBe(true);

  function pose(x, jaw) {
    uploads.length = 0;
    const portraitWeights = [jaw, 0, 0, 0, 0, 0, 0, 0, 0];
    rig.pose(.45, "Idle", null, 1, null, null, { turn: .51, ray: [x, -.54, .36], portraitWeights });
  }
  pose(.25, 0);
  expect(uploads.map(u => u.buffer)).toEqual([face[0], anchors[0], body[0], face[1], body[1]]);
  const original = [face[0].data, face[1].data];
  const restBody = [body[0].data, body[1].data];
  for (const [x, jaw] of [[-.25, 0], [-.25, .8], [.25, 0]]) {
    pose(x, jaw);
    expect(uploads).toHaveLength(3);
    for (const stream of [face[0], face[1], anchors[0]]) {
      const upload = uploads.find(u => u.buffer === stream);
      const length = stream === anchors[0] ? ids.length * 3 : portraitEnd * 3;
      expect(upload).toMatchObject({ target: gl.ARRAY_BUFFER, usage: gl.DYNAMIC_DRAW, length });
      expect(stream.data).toBeInstanceOf(Float32Array);
      expect(stream.data.every(Number.isFinite)).toBe(true);
    }
    expect(uploads.some(u => u.buffer === body[0] || u.buffer === body[1])).toBe(false);
    for (const slot of [0, 1]) {
      const same = (v, i) => v === original[slot][i];
      expect(face[slot].data.every(same)).toBe(x === .25);
      expect(body[slot].data).toEqual(restBody[slot]);
    }
    expect(anchors[0].data.every((v, i) => {
      const id = ids[Math.floor(i / 3)];
      const source = id < portraitEnd ? face[0].data : body[0].data;
      const local = id < portraitEnd ? id : id - portraitEnd;
      return v === source[3 * local + i % 3];
    })).toBe(true);
    pose(x, jaw);
    expect(uploads).toHaveLength(0);
  }
  expect(gl.bufferSubData).not.toHaveBeenCalled();
  rig.dispose();
});

it("restores folded positions and joints without mutating the standing pose or unrelated anchors", async () => {
  const ids = [11716, 13790];
  const { rig, gl, face, body, anchors, uploads } = await capture(await load("greek-antigone"), ids);
  rig.pose(.3, "Idle");
  const standing = [body[0].data, body[3].data];
  const restFace = [face[0].data.slice(), face[3].data.slice()];
  for (const name of ["Sleep", "Idle"]) {
    uploads.length = 0;
    rig.pose(.3, name);
    rig.pose(.3, name);
    for (const [slot, width, rest] of [[0, 3, standing[0]], [3, 4, standing[1]]]) {
      const stream = body[slot].data;
      expect(stream).toHaveLength(rest.length);
      expect(stream.every((v, i) => v === rest[i])).toBe(name === "Idle");
      const packed = anchors[slot].data;
      expect(packed.every((v, i) => v === stream[width * (ids[Math.floor(i / width)] - portraitEnd) + i % width])).toBe(true);
      expect(uploads.filter(u => u.buffer === anchors[slot])).toHaveLength(1);
    }
    if (name === "Idle") expect(face[0].data).toEqual(restFace[0]);
    expect(face[3].data).toEqual(restFace[1]);
  }
  expect(gl.bufferSubData).not.toHaveBeenCalled();
  rig.dispose();
});

const sub = (a, b) => a.map((v, i) => v - b[i]);
function pierces(a, b, [c, d, e]) {
  const direction = sub(b, a), u = sub(d, c), v = sub(e, c);
  const h = cross(direction, v), det = dot(u, h);
  if (Math.abs(det) < 1e-10) return false;
  const s = sub(a, c), x = dot(s, h) / det;
  if (x < 0 || x > 1) return false;
  const q = cross(s, u), y = dot(direction, q) / det, t = dot(v, q) / det;
  return y >= 0 && x + y <= 1 && t >= 0 && t <= 1;
}

it("keeps Pelasgus's tunic under the right cap with finite outward unit normals", async () => {
  const bytes = await pelasgus();
  let mesh;
  const gl = new Proxy({}, { get: () => () => ({}) });
  const rig = await shoreRig(gl, bytes, (material, _, part) => { if (!material) mesh = part; });
  const { positions: p, normals: n } = mesh;
  const rest = new Float32Array(bytes, p.byteOffset, p.length);
  const normals = new Float32Array(bytes, n.byteOffset, n.length);
  const cloth = panels(mesh).filter(panel => panel.material < 0 && panel.rings === 9);
  const chest = cloth.find(panel => panel.stride === 64);
  const cap = cloth.find(panel => panel.stride === 17 && p[3 * panel.start] < 0);
  const offsets = panel => Array.from({ length: panel.size }, (_, i) => 3 * (panel.start + i));
  const shell = offsets(cap);
  const shoulder = offsets(chest).filter(k => rest[k] < -.15 && rest[k+1] > 1.32);
  expect(shoulder).toHaveLength(91);
  for (const k of [...offsets(chest), ...shell]) {
    expect(p.subarray(k, k+3).every(Number.isFinite)).toBe(true);
    expect(Math.hypot(n[k], n[k+1], n[k+2])).toBeCloseTo(1, 5);
    expect(n[k]*normals[k] + n[k+1]*normals[k+1] + n[k+2]*normals[k+2]).toBeGreaterThan(0);
  }
  for (const k of shoulder) {
    let gap, nearest = Infinity;
    for (const j of shell) {
      const x = p[k] - p[j], y = p[k+1] - p[j+1], z = p[k+2] - p[j+2];
      const distance = x*x + y*y + z*z;
      if (distance >= nearest) continue;
      nearest = distance;
      gap = x*n[j] + y*n[j+1] + z*n[j+2];
    }
    expect(gap, "vertex " + k / 3).toBeLessThan(0);
  }
  function triangles({ start, size }) {
    const faces = [];
    for (let i = 0; i < mesh.indices.length; i += 3) {
      if (mesh.indices[i] < start || mesh.indices[i] >= start + size) continue;
      const points = Array.from(mesh.indices.subarray(i, i+3), j => [...p.subarray(3*j, 3*j+3)]);
      const bounds = [0, 1, 2].map(axis => points.map(v => v[axis]));
      faces.push({ points, lo: bounds.map(v => Math.min(...v)), hi: bounds.map(v => Math.max(...v)) });
    }
    return faces;
  }
  const fabric = triangles(chest);
  for (const panel of cloth.filter(panel => panel.stride === 17)) {
    for (const a of triangles(panel)) for (const b of fabric) {
      if (a.lo.some((v, i) => v > b.hi[i] || a.hi[i] < b.lo[i])) continue;
      for (let i = 0; i < 3; i++) {
        expect(pierces(a.points[i], a.points[(i+1)%3], b.points)).toBe(false);
        expect(pierces(b.points[i], b.points[(i+1)%3], a.points)).toBe(false);
      }
    }
  }
  rig.dispose();
});
