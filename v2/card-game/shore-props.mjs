import { objectModel } from "./black-pond/ink/pond-world.mjs";
import { strokePart } from "./black-pond/ink/surface-ink.mjs";
import { shieldOfGuard, wearsShield } from "./guard-shields.mjs";
import { kiteArt } from "./kite-art.mjs";
import { geometry } from "./rites-mesh.mjs";
import { variantOf } from "./rules.mjs";
import { rgb } from "./shore-terrain.mjs";

export function propMount(item) {
  if (item.endsWith("-shield") || item === "greek-ion-gorgon")
    return { bone: "Forearm.L", scale: .72, rot: [-1.23, 2.12], offset: [.03, .39, -.02] };
  if (item === "greek-strung-bow" || item === "greek-story-sophocles-philoctetes-object")
    return { bone: "Hand.L", scale: .95, rot: [1.18, .32], offset: [0, .085, 0] };
  if (/(?:^|-)(?:staff|spear|oar|wand|shovel|ajax-tools|bacchae-object|willows-paddle)$/.test(item))
    return { bone: "Hand.R", scale: 1.55, rot: [2.72, 0], offset: [0, .085, 0] };
  return { bone: "Grip", scale: .36, rot: [0, 0], offset: [0, 0, 0] };
}

export function actorProps(world, id, held) {
  const props = [];
  const shield = wearsShield(world, id) && shieldOfGuard(id);
  if (shield) props.push({ item: shield, variant: "", slot: "shield" });
  if (held && held !== "lamp" && held !== shield)
    props.push({ item: held, variant: kiteArt(world, held) ?? variantOf(world, held) ?? "", slot: "held" });
  return props;
}

function centroid(triangles) {
  const center = [0, 0, 0];
  for (const [a, b, c] of triangles)
    for (let i = 0; i < 3; i++) center[i] += a[i] + b[i] + c[i];
  return center.map(n => n / (triangles.length * 3));
}

function transform({ scale, rot: [pitch, yaw], offset: [u, v, w] }, [gx, gy, gz]) {
  const c = Math.cos(pitch), s = Math.sin(pitch), r = Math.cos(yaw), t = Math.sin(yaw);
  return ([a, b, d]) => {
    const x = a - gx, y = b - gy, z = d - gz, depth = y * s + z * c;
    return [u + scale * (x * r + depth * t), v + scale * (y * c - z * s), w + scale * (depth * r - x * t)];
  };
}

export function propKit(gl, bind) {
  const cache = new Map();
  let white;

  function build(item, variant) {
    const shape = objectModel(item, variant);
    if (!shape?.triangles.length) return null;
    const { triangles, paths, grip } = shape, mount = propMount(item);
    const point = transform(mount, grip ?? centroid(triangles));
    const faces = geometry(triangles.length), palette = new Map();
    for (const [a, b, c, k] of triangles) {
      if (!palette.has(k)) palette.set(k, rgb(k));
      faces.tri(point(a), point(b), point(c), palette.get(k));
    }
    const arrays = [], buffers = [];
    function upload(data, columns) {
      const vao = gl.createVertexArray(), buffer = gl.createBuffer();
      arrays.push(vao);
      buffers.push(buffer);
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      for (let i = 0; i < columns; i++) {
        gl.enableVertexAttribArray(i);
        gl.vertexAttribPointer(i, 3, gl.FLOAT, false, columns * 12, i * 12);
      }
      gl.bindVertexArray(null);
      return vao;
    }
    const vao = upload(faces.vertices(), 3), count = triangles.length * 3;
    const anchors = [];
    const strokes = paths.map(({ points, ...style }, i) => ({
      ...style, kind: "lamp", id: item + "-" + i,
      points: points.map(p => anchors.push(point(p)) - 1),
    }));
    const mesh = { anchors: ids => upload(new Float32Array(ids.flatMap(i => anchors[i])), 1) };
    const ink = bind([strokePart(0, mesh, strokes)]);
    if (!white) {
      white = gl.createTexture();
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, white);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4).fill(255));
    }
    return {
      item, ink, bone: mount.bone,
      draw(part) {
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, white);
        gl.bindVertexArray(vao);
        for (const i of [3, 4, 5, 8]) gl.vertexAttrib4f(i, 0, 0, 0, 0);
        gl.uniform1i(part, 0);
        gl.drawArrays(gl.TRIANGLES, 0, count);
        gl.bindVertexArray(null);
      },
      dispose() {
        ink.dispose();
        for (const vao of arrays) gl.deleteVertexArray(vao);
        for (const buffer of buffers) gl.deleteBuffer(buffer);
      },
    };
  }

  function cached(item, variant) {
    const key = item + ":" + variant;
    const entry = cache.has(key) ? cache.get(key) : build(item, variant);
    cache.delete(key);
    cache.set(key, entry);
    if (cache.size > 16) {
      const oldest = cache.keys().next().value;
      cache.get(oldest)?.dispose();
      cache.delete(oldest);
    }
    return entry;
  }

  function mounted(model, grip, props = []) {
    const parts = [];
    parts.hasHeld = false;
    for (const { item, variant, slot } of props) {
      const entry = cached(item, variant);
      if (!entry) continue;
      const matrix = entry.bone === "Grip" ? grip : model.bone(entry.bone);
      if (!matrix) continue;
      parts.push({ ...entry, matrix });
      if (slot === "held") parts.hasHeld = true;
    }
    return parts;
  }
  mounted.dispose = () => {
    for (const entry of cache.values()) entry?.dispose();
    cache.clear();
    if (white) gl.deleteTexture(white);
    white = null;
  };
  return mounted;
}
