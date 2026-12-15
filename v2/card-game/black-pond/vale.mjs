import { sculptDrapery } from "./drapery.mjs";
import { portraitInk } from "./portrait-ink.mjs";
import { sculptLocks } from "./sculpt-locks.mjs";
import { portraitEnd, portraitView, shapePortrait } from "./face-view.mjs";
import { secondaryMotion } from "./secondary.mjs";
import { blendTrack, motionLibrary, performanceLayer } from "./motion.mjs";

function transform([x, y, z, w], [a, b, c] = [0, 0, 0]) {
  return [
    1 - 2 * (y * y + z * z),
    2 * (x * y + w * z),
    2 * (x * z - w * y),
    0,
    2 * (x * y - w * z),
    1 - 2 * (x * x + z * z),
    2 * (y * z + w * x),
    0,
    2 * (x * z + w * y),
    2 * (y * z - w * x),
    1 - 2 * (x * x + y * y),
    0,
    a,
    b,
    c,
    1,
  ];
}

function product(a, b) {
  return a.map((_, i) => {
    const r = i % 4,
      c = i - r;
    return (
      a[r] * b[c] +
      a[r + 4] * b[c + 1] +
      a[r + 8] * b[c + 2] +
      a[r + 12] * b[c + 3]
    );
  });
}

export function valeModel(gl, buffer, inspect) {
  const length = new DataView(buffer).getUint32(12, true);
  const doc = JSON.parse(
    new TextDecoder().decode(new Uint8Array(buffer, 20, length)),
  );
  const { nodes, meshes, skins, accessors, bufferViews } = doc;
  const startOf = ({ bufferView, byteOffset }) =>
    28 + length + (bufferViews[bufferView].byteOffset ?? 0) + (byteOffset ?? 0);
  const offset = (index) => startOf(accessors[index]);
  const floats = (index, n) =>
    new Float32Array(buffer, offset(index), accessors[index].count * n);
  const motion = skins[0].extras?.motion;
  const socket = nodes.findIndex(
    (n) => n.name === (motion?.grip?.socket ?? "LampSocket"),
  );
  const body = meshes[nodes.find((n) => n.skin === 0).mesh];
  const face = body.primitives[0];
  const fiber = face.attributes._FIBER;
  if (fiber !== undefined) {
    buffer = buffer.slice(0);
    sculptLocks(floats(face.attributes.POSITION, 3), floats(face.attributes.NORMAL, 3),
      new Int8Array(buffer, offset(fiber), accessors[fiber].count * 4),
      new Uint16Array(buffer, offset(face.indices), accessors[face.indices].count),
      body.extras?.appearance);
  }
  const { joints, inverseBindMatrices } = skins[0],
    bind = floats(inverseBindMatrices, 16);
  function hasHem(index) {
    if (index === undefined) return false;
    const count = accessors[index].count;
    const mask = new Int8Array(buffer, offset(index), count * 4);
    const xyz = floats(face.attributes.POSITION, 3);
    for (let i = 0; i < count; i++) {
      if (mask[4 * i + 3] < 0 && mask[4 * i + 2] > 0 && xyz[3 * i + 1] < 1.05)
        return true;
    }
    return false;
  }
  const embroidery = face.attributes._FIBER !== undefined && sculptDrapery({
    positions: floats(face.attributes.POSITION, 3),
    normals: floats(face.attributes.NORMAL, 3),
    colors: floats(face.attributes.COLOR_0, 3),
    fibers: new Int8Array(buffer, offset(face.attributes._FIBER), accessors[face.attributes._FIBER].count * 4),
    indices: new Uint16Array(buffer, offset(face.indices), accessors[face.indices].count),
    appearance: body.extras?.appearance,
  });
  const clips = motionLibrary(doc, floats, body, bind);
  function sample(name, time) {
    const clip = clips.get(name);
    const t = clip.loop ? time % clip.duration : Math.min(time, clip.duration);
    return {
      face: clip.weights(t),
      bone: (id, kind) =>
        clip.channels.get(id)?.[kind]?.(t) ??
        nodes[id][kind] ??
        (kind === "rotation" ? [0, 0, 0, 1] : [0, 0, 0]),
    };
  }
  const buffers = new Map();
  function region(attribute, first, end) {
    const index = face.attributes[attribute];
    const base = floats(index, 3);
    if (!buffers.has(index)) {
      const gpu = gl.createBuffer();
      buffers.set(index, gpu);
      gl.bindBuffer(gl.ARRAY_BUFFER, gpu);
      gl.bufferData(gl.ARRAY_BUFFER, base, gl.DYNAMIC_DRAW);
    }
    const group = face.targets.slice(first, end).map((target) => {
      const { count, indices, values } = accessors[target[attribute]].sparse;
      return {
        ids: new Uint16Array(buffer, startOf(indices), count),
        deltas: new Float32Array(buffer, startOf(values), count * 3),
      };
    });
    const lo = first ? 3 * Math.min(...group.map(({ ids }) => ids[0])) : 0;
    const hi = 3 * (1 + Math.max(...group.map(({ ids }) => ids.at(-1))));
    const rest = base.subarray(lo, first ? hi : 3 * portraitEnd);
    return {
      buffer: buffers.get(index),
      lo,
      rest,
      points: new Float32Array(rest.length),
      group,
      first,
    };
  }
  const grip = face.targets.length - 1;
  const regions = [
    region("POSITION", 0, grip),
    region("POSITION", grip),
    region("NORMAL", grip),
    region("NORMAL", 0, grip),
  ];
  let previousWeights, previousView;
  const blink = [0, 0];
  function morph(weights, view) {
    blink[0] = weights[7] ?? 0;
    blink[1] = weights[8] ?? 0;
    const sameFace =
      previousWeights &&
      previousView?.yaw === view?.yaw &&
      previousView?.pitch === view?.pitch &&
      weights
        .slice(0, grip)
        .every((weight, i) => weight === previousWeights[i]);
    const sameGrip = previousWeights && weights[grip] === previousWeights[grip];
    for (const { lo, rest, points, group, first } of regions) {
      if (first === grip ? sameGrip : sameFace) continue;
      let n = first;
      points.set(rest);
      for (const { ids, deltas } of group) {
        const w = weights[n++];
        if (!w) continue;
        for (let j = 0; j < ids.length; j++) {
          const d = ids[j] * 3 - lo;
          for (let i = 0; i < 3; i++) points[d + i] += w * deltas[3 * j + i];
        }
      }
    }
    if (!sameFace && view)
      shapePortrait(
        regions[0].points,
        regions[3].points,
        view,
        body.extras.appearance?.face,
        body.extras.appearance?.lid,
      );
    for (const { buffer, lo, points, first } of regions) {
      if (first === grip ? sameGrip : sameFace) continue;
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferSubData(gl.ARRAY_BUFFER, lo * 4, points);
    }
    previousWeights = weights;
    previousView = view;
  }
  const skin = new Float32Array(joints.length * 16);
  const feet = new Float32Array(motion?.wheelContacts ?? 12);
  const soles = motion?.wheelContacts
    ? []
    : joints
        .map((id, i) => [nodes[id].name, i])
        .filter(([n]) => n.startsWith("Foot."));
  const indicesData = new Uint16Array(
    meshes.reduce(
      (sum, mesh) =>
        sum +
        mesh.primitives.reduce(
          (total, p) => total + accessors[p.indices].count,
          0,
        ),
      0,
    ),
  );
  let end = 0;
  const vertexBytes = Math.max(
    ...meshes.flatMap((mesh) =>
      mesh.primitives.flatMap((part) =>
        Object.values(part.attributes).map((i) => {
          const view = bufferViews[accessors[i].bufferView];
          return (view.byteOffset ?? 0) + view.byteLength;
        }),
      ),
    ),
  );
  const gpu = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, gpu);
  const base = 28 + length;
  let vertices = new Uint8Array(buffer, base, vertexBytes);
  if (embroidery) {
    vertices = vertices.slice();
    vertices.set(new Uint8Array(embroidery.buffer), offset(face.attributes.POSITION) - base);
  }
  gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
  const ink = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, ink);
  gl.bufferData(
    gl.ARRAY_BUFFER,
    portraitInk(
      floats(face.attributes.POSITION, 3),
      body.extras.appearance?.hair,
    ),
    gl.STATIC_DRAW,
  );
  const elements = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, elements);

  const parts = meshes.flatMap((mesh) =>
    mesh.primitives.map(({ attributes, indices, material }) => {
      const vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, elements);
      [
        "POSITION",
        "NORMAL",
        "COLOR_0",
        "JOINTS_0",
        "WEIGHTS_0",
        "_FIBER",
        "POSITION", // Bind-space coordinates keep painted marks attached.
      ].forEach((name, i) => {
        const index = attributes[name];
        if (index === undefined) return;
        const { type, componentType } = accessors[index];
        gl.enableVertexAttribArray(i);
        const animated = i === 6 ? undefined : buffers.get(index);
        gl.bindBuffer(gl.ARRAY_BUFFER, animated ?? gpu);
        gl.vertexAttribPointer(
          i,
          Number(type.slice(-1)),
          componentType,
          accessors[index].normalized ?? false,
          0,
          animated ? 0 : offset(index) - 28 - length,
        );
      });
      if (attributes === face.attributes) {
        gl.bindBuffer(gl.ARRAY_BUFFER, ink);
        gl.enableVertexAttribArray(7);
        gl.vertexAttribPointer(7, 3, gl.UNSIGNED_BYTE, false, 0, 0);
      }
      const count = accessors[indices].count,
        start = end;
      indicesData.set(new Uint16Array(buffer, offset(indices), count), start);
      end += count;
      if (inspect && (material === 0 || material === 2)) {
        const fibers = attributes._FIBER;
        inspect(material, vao, {
          grip: material === 0 ? regions[1].group[0].ids : null,
          positions: floats(attributes.POSITION, 3),
          normals: floats(attributes.NORMAL, 3),
          colors: floats(attributes.COLOR_0, 3),
          fibers:
            fibers === undefined
              ? null
              : new Int8Array(
                  buffer,
                  offset(fibers),
                  accessors[fibers].count * 4,
                ),
          indices: indicesData.subarray(start, end),
        });
      }
      return { vao, material, count, start };
    }),
  );
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indicesData, gl.STATIC_DRAW);
  gl.bindVertexArray(null);
  return {
    skin,
    blink,
    secondary: secondaryMotion(doc, skin),
    hasHem: hasHem(face.attributes._FIBER),
    surface: face.attributes._FIBER !== undefined,
    clips,
    motion,
    locomotion: clips.has("Roll") ? "Roll" : clips.has("Walk") ? "Walk" : null,
    stride: motion?.stride ?? 0.89,
    framing: body.extras.framing,
    pieces: body.extras.pieces ?? [],
    feet,
    pose(t, name = "Pond Idle", from = null, mix = 1, controls = null) {
      const main = sample(name, t);
      const other = from && mix < 1 ? sample(from.name, from.time) : null;
      const weights = other
        ? blendTrack(other.face, main.face, mix)
        : main.face;
      const layer =
        controls && performanceLayer(weights, controls, name === "Roll");
      let lamp;
      const world = new Map();
      joints.forEach((id, k) => {
        function get(kind) {
          const a = main.bone(id, kind);
          return other ? blendTrack(other.bone(id, kind), a, mix) : a;
        }
        const q = get("rotation");
        let m = transform(layer ? layer(nodes[id], q) : q, get("translation"));
        if (world.has(id)) m = product(world.get(id), m);
        for (const child of nodes[id].children ?? []) world.set(child, m);
        skin.set(product(m, bind.subarray(k * 16, k * 16 + 16)), 16 * k);
        if (id === socket) lamp = m.slice(12, 15);
      });
      morph(
        weights,
        controls?.anime ? portraitView(skin, controls.angle ?? 0) : null,
      );
      for (const [bone, index] of soles) {
        const left = bone === "Foot.L";
        const [x, z, dx, dz] =
          motion?.soles?.[bone] ??
          (left
            ? [0.178, -0.0245, 0.022, 0.098]
            : [-0.09, 0.0245, -0.066, 0.076]);
        const m = index * 16;
        for (let i = 0; i < 3; i++) {
          const at = m + i;
          const p = skin[at] * x + skin[at + 8] * z + skin[at + 12];
          const off = (left ? 0 : 6) + i;
          feet[off] = p;
          feet[off + 3] = p + skin[at] * dx + skin[at + 8] * dz;
        }
      }
      return lamp;
    },
    dispose() {
      for (const { vao } of parts) gl.deleteVertexArray(vao);
      for (const buffer of [gpu, ink, elements, ...buffers.values()])
        gl.deleteBuffer(buffer);
    },
    draw(uniform, visible) {
      for (const { vao, material, count, start } of parts) {
        if (material === 2 && !visible) continue;
        gl.bindVertexArray(vao);
        gl.uniform1i(uniform, material);
        gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_SHORT, start * 2);
      }
      gl.bindVertexArray(null);
    },
  };
}
