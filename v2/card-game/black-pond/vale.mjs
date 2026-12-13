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
  const clip = animations[0],
    rotations = new Map();
  for (const { target, sampler } of clip.channels) {
    const { output } = clip.samplers[sampler];
    if (target.path === "rotation")
      rotations.set(target.node, floats(output, 4));
  }
  const socket = nodes.findIndex((n) => n.name === "LampSocket");
  const steps =
    Math.max(...Array.from(rotations.values(), (r) => r.length / 4)) - 1;
  const channel = clip.channels.find(({ target }) => target.path === "weights");
  const { input, output } = clip.samplers[channel.sampler];
  const duration = accessors[input].max[0];
  const weights = floats(output, 1);
  const face = meshes[nodes[channel.target.node].mesh].primitives[0];
  const targets = face.targets.map(({ POSITION }) => {
    const { count, indices, values } = accessors[POSITION].sparse;
    return {
      ids: new Uint16Array(buffer, startOf(indices), count),
      deltas: new Float32Array(buffer, startOf(values), count * 3),
    };
  });
  const positions = floats(face.attributes.POSITION, 3);
  const stop = 1 + Math.max(...targets.map(({ ids }) => ids.at(-1)));
  const rest = positions.subarray(0, stop * 3);
  const expression = new Float32Array(rest.length);
  const moving = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, moving);
  gl.bufferData(gl.ARRAY_BUFFER, positions, gl.DYNAMIC_DRAW);
  function animateFace(frame, mix) {
    expression.set(rest);
    const n = targets.length;
    for (let i = 0; i < n; i++) {
      const k = frame * n + i;
      const w = weights[k] + mix * (weights[k + n] - weights[k]);
      if (!w) continue;
      const { ids, deltas } = targets[i];
      for (let j = 0; j < ids.length; j++) {
        const d = ids[j] * 3;
        expression[d] += w * deltas[3 * j];
        expression[d + 1] += w * deltas[3 * j + 1];
        expression[d + 2] += w * deltas[3 * j + 2];
      }
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, moving);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, expression);
  }
  const poses = Array.from({ length: steps + 1 }, (_, frame) => {
    const world = new Map(),
      matrices = [];
    let socketPosition;
    joints.forEach((index, k) => {
      const node = nodes[index],
        track = rotations.get(index);
      const first = track.length === 8 ? 0 : frame * 4;
      let m = transform(track.subarray(first, first + 4), node.translation);
      if (world.has(index)) m = product(world.get(index), m);
      for (const child of node.children ?? []) world.set(child, m);
      matrices.push(...product(m, bind.subarray(k * 16, k * 16 + 16)));
      if (index === socket) socketPosition = m.slice(12, 15);
    });
    return [...matrices, ...socketPosition];
  });
  const slot = joints.length * 16;
  const skin = new Float32Array(joints.length * 16);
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
          const animated = index === face.attributes.POSITION;
          gl.bindBuffer(gl.ARRAY_BUFFER, animated ? moving : gpu);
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
    pose(t) {
      const f = ((t % duration) / duration) * steps,
        k = Math.floor(f),
        a = poses[k],
        b = poses[k + 1];
      animateFace(k, f - k);
      const sample = (i) => a[i] + (b[i] - a[i]) * (f - k);
      for (let i = 0; i < skin.length; i++) skin[i] = sample(i);
      return [sample(slot), sample(slot + 1), sample(slot + 2)];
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
