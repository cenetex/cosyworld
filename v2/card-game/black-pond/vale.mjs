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

export function valeModel(gl, buffer) {
  const length = new DataView(buffer).getUint32(12, true);
  const { nodes, meshes, skins, animations, accessors, bufferViews } =
    JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 20, length)));
  const startOf = ({ bufferView, byteOffset }) =>
    28 + length + (bufferViews[bufferView].byteOffset ?? 0) + (byteOffset ?? 0);
  const offset = (index) => startOf(accessors[index]);
  const floats = (index, n) =>
    new Float32Array(buffer, offset(index), accessors[index].count * n);
  const { joints, inverseBindMatrices } = skins[0],
    bind = floats(inverseBindMatrices, 16);
  const socket = nodes.findIndex((n) => n.name === "LampSocket");
  const body = meshes[nodes.find((n) => n.skin === 0).mesh];
  const face = body.primitives[0];
  const clips = new Map();
  for (const clip of animations) {
    const channels = new Map();
    let weights, duration;
    for (const {
      target: { node, path },
      sampler,
    } of clip.channels) {
      const { input, output } = clip.samplers[sampler];
      const count = accessors[input].count;
      const data = floats(
        output,
        path === "rotation" ? 4 : path === "translation" ? 3 : 1,
      );
      const width = data.length / count;
      function sample(seconds) {
        const f = Math.min(
          count - 1,
          (seconds * (count - 1)) / accessors[input].max[0],
        );
        const i = Math.min(count - 2, Math.floor(f)),
          k = i * width;
        return blendTrack(
          data.subarray(k, k + width),
          data.subarray(k + width, k + 2 * width),
          f - i,
        );
      }
      if (path === "weights") {
        weights = sample;
        duration = accessors[input].max[0];
      } else {
        if (!channels.has(node)) channels.set(node, {});
        channels.get(node)[path] = sample;
      }
    }
    clips.set(clip.name, { ...clip.extras, duration, channels, weights });
  }
  function blendTrack(a, b, x) {
    const quaternion = a.length === 4;
    const flip =
      quaternion && a.reduce((v, q, i) => v + q * b[i], 0) < 0 ? -1 : 1;
    const result = Array.from(a, (v, i) => v + x * (b[i] * flip - v));
    if (quaternion) {
      const length = Math.hypot(...result);
      for (let i = 0; i < 4; i++) result[i] /= length;
    }
    return result;
  }
  function sample(name, time) {
    const clip = clips.get(name);
    const t = clip.loop ? time % clip.duration : Math.min(time, clip.duration);
    return {
      face: clip.weights(t),
      bone: (id, kind) =>
        clip.channels.get(id)?.[kind]?.(t) ?? nodes[id][kind] ?? [0, 0, 0],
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
    const lo = 3 * Math.min(...group.map(({ ids }) => ids[0]));
    const hi = 3 * (1 + Math.max(...group.map(({ ids }) => ids.at(-1))));
    const rest = base.subarray(lo, hi);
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
  let previousWeights;
  function morph(weights) {
    const sameFace =
      previousWeights &&
      weights
        .slice(0, grip)
        .every((weight, i) => weight === previousWeights[i]);
    const sameGrip = previousWeights && weights[grip] === previousWeights[grip];
    for (const { buffer, lo, rest, points, group, first } of regions) {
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
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferSubData(gl.ARRAY_BUFFER, lo * 4, points);
    }
    previousWeights = weights;
  }
  const skin = new Float32Array(joints.length * 16);
  const feet = new Float32Array(12);
  const soles = joints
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
  const gpu = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, gpu);
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Uint8Array(buffer, 28 + length),
    gl.STATIC_DRAW,
  );
  const elements = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, elements);

  const parts = meshes.flatMap((mesh) =>
    mesh.primitives.map(({ attributes, indices, material }) => {
      const vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, elements);
      ["POSITION", "NORMAL", "COLOR_0", "JOINTS_0", "WEIGHTS_0"].forEach(
        (name, i) => {
          const index = attributes[name];
          if (index === undefined) return;
          const { type, componentType } = accessors[index];
          gl.enableVertexAttribArray(i);
          const animated = buffers.get(index);
          gl.bindBuffer(gl.ARRAY_BUFFER, animated ?? gpu);
          gl.vertexAttribPointer(
            i,
            Number(type.slice(-1)),
            componentType,
            false,
            0,
            animated ? 0 : offset(index) - 28 - length,
          );
        },
      );
      const count = accessors[indices].count,
        start = end;
      indicesData.set(new Uint16Array(buffer, offset(indices), count), start);
      end += count;
      return { vao, material, count, start };
    }),
  );
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indicesData, gl.STATIC_DRAW);
  gl.bindVertexArray(null);
  return {
    skin,
    clips,
    framing: body.extras.framing,
    feet,
    pose(t, name = "Pond Idle", from = null, mix = 1) {
      const main = sample(name, t);
      const other = from && mix < 1 ? sample(from.name, from.time) : null;
      morph(other ? blendTrack(other.face, main.face, mix) : main.face);
      let lamp;
      const world = new Map();
      joints.forEach((id, k) => {
        function get(kind) {
          const a = main.bone(id, kind);
          return other ? blendTrack(other.bone(id, kind), a, mix) : a;
        }
        let m = transform(get("rotation"), get("translation"));
        if (world.has(id)) m = product(world.get(id), m);
        for (const child of nodes[id].children ?? []) world.set(child, m);
        skin.set(product(m, bind.subarray(k * 16, k * 16 + 16)), 16 * k);
        if (id === socket) lamp = m.slice(12, 15);
      });
      for (const [bone, index] of soles) {
        const left = bone === "Foot.L";
        const x = left ? 0.178 : -0.09,
          z = left ? -0.0245 : 0.0245;
        const m = index * 16;
        for (let i = 0; i < 3; i++) {
          const at = m + i;
          const p = skin[at] * x + skin[at + 8] * z + skin[at + 12];
          const off = (left ? 0 : 6) + i;
          feet[off] = p;
          feet[off + 3] =
            p +
            skin[at] * (left ? 0.022 : -0.066) +
            skin[at + 8] * (left ? 0.098 : 0.076);
        }
      }
      return lamp;
    },
    dispose() {
      for (const { vao } of parts) gl.deleteVertexArray(vao);
      for (const buffer of [gpu, elements, ...buffers.values()])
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
