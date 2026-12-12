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
    return a[r] * b[c] + a[r + 4] * b[c + 1] + a[r + 8] * b[c + 2] + a[r + 12] * b[c + 3];
  });
}

export function valeModel(gl, buffer) {
  const length = new DataView(buffer).getUint32(12, true);
  const { nodes, meshes, skins, animations, accessors, bufferViews } = JSON.parse(
    new TextDecoder().decode(new Uint8Array(buffer, 20, length)),
  );
  function offset(index) {
    const item = accessors[index];
    return 28 + length + (bufferViews[item.bufferView].byteOffset || 0) + (item.byteOffset || 0);
  }
  const floats = (index, n) => new Float32Array(buffer, offset(index), accessors[index].count * n);
  const { joints, inverseBindMatrices } = skins[0],
    bind = floats(inverseBindMatrices, 16);
  const clip = animations[0],
    rotations = new Map();
  for (const { target, sampler } of clip.channels) {
    const { output } = clip.samplers[sampler];
    if (target.path === "rotation") rotations.set(target.node, floats(output, 4));
  }
  const socket = nodes.findIndex((n) => n.name === "LampSocket");
  const steps = Math.max(...Array.from(rotations.values(), (r) => r.length / 4)) - 1;
  const duration = accessors[clip.samplers[0].input].max[0];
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
      (sum, mesh) => sum + mesh.primitives.reduce((total, p) => total + accessors[p.indices].count, 0),
      0,
    ),
  );
  let end = 0;
  const gpu = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, gpu);
  gl.bufferData(gl.ARRAY_BUFFER, new Uint8Array(buffer, 28 + length), gl.STATIC_DRAW);
  const elements = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, elements);

  const parts = meshes.flatMap((mesh) =>
    mesh.primitives.map(({ attributes, indices, material }) => {
      const vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, elements);
      ["POSITION", "NORMAL", "COLOR_0", "JOINTS_0", "WEIGHTS_0"].forEach((name, i) => {
        const index = attributes[name];
        if (index === undefined) return;
        const { type, componentType } = accessors[index];
        gl.enableVertexAttribArray(i);
        gl.vertexAttribPointer(
          i,
          Number(type.slice(-1)),
          componentType,
          false,
          0,
          offset(index) - 28 - length,
        );
      });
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
