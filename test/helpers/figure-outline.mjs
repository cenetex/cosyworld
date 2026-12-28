const sizes = { SCALAR: 1, VEC3: 3, VEC4: 4, MAT4: 16 };
const kinds = { 5121: Uint8Array, 5123: Uint16Array, 5126: Float32Array };

function open(buffer) {
  const length = new DataView(buffer).getUint32(12, true);
  const doc = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 20, length)));
  const read = index => {
    const { bufferView, byteOffset = 0, componentType, count, type } = doc.accessors[index];
    const start = 28 + length + (doc.bufferViews[bufferView].byteOffset ?? 0) + byteOffset, Kind = kinds[componentType];
    return new Kind(buffer.slice(start, start + count * sizes[type] * Kind.BYTES_PER_ELEMENT));
  };
  return { doc, read };
}

export function jointPoints(buffer, skin) {
  const { doc, read } = open(buffer), { joints, inverseBindMatrices } = doc.skins[0], bind = read(inverseBindMatrices);
  return name => {
    const k = 16 * joints.findIndex(i => doc.nodes[i].name === name);
    const rest = [0, 1, 2].map(a => -[0, 1, 2].reduce((sum, b) => sum + bind[k + 4 * a + b] * bind[k + 12 + b], 0));
    return [0, 1, 2].map(r => skin[k + r] * rest[0] + skin[k + 4 + r] * rest[1] + skin[k + 8 + r] * rest[2] + skin[k + 12 + r]);
  };
}

export function silhouette(buffer, skin, turn, { wide = 200, high = 220, scale = 100 } = {}) {
  const { doc, read } = open(buffer), mask = new Uint8Array(wide * high), c = Math.cos(turn), s = Math.sin(turn);
  for (const { attributes, indices } of doc.meshes[0].primitives) {
    const at = read(attributes.POSITION), ids = read(attributes.JOINTS_0), weights = read(attributes.WEIGHTS_0), order = read(indices);
    const unit = weights instanceof Float32Array ? 1 : weights instanceof Uint8Array ? 255 : 65535, flat = new Float32Array(at.length / 3 * 2);
    for (let i = 0; i < at.length / 3; i++) {
      const p = [0, 0, 0];
      for (let j = 0; j < 4; j++) {
        const w = weights[4 * i + j] / unit, k = 16 * ids[4 * i + j];
        if (w) for (let r = 0; r < 3; r++) p[r] += w * (skin[k + r] * at[3 * i] + skin[k + 4 + r] * at[3 * i + 1] + skin[k + 8 + r] * at[3 * i + 2] + skin[k + 12 + r]);
      }
      flat[2 * i] = wide / 2 + scale * (c * p[0] + s * p[2]);
      flat[2 * i + 1] = high - 10 - scale * p[1];
    }
    for (let t = 0; t < order.length; t += 3) {
      const [ax, ay, bx, by, dx, dy] = [0, 1, 2].flatMap(k => [flat[2 * order[t + k]], flat[2 * order[t + k] + 1]]);
      const area = (bx - ax) * (dy - ay) - (by - ay) * (dx - ax);
      if (!area) continue;
      for (let y = Math.max(0, Math.floor(Math.min(ay, by, dy))); y <= Math.min(high - 1, Math.ceil(Math.max(ay, by, dy))); y++)
        for (let x = Math.max(0, Math.floor(Math.min(ax, bx, dx))); x <= Math.min(wide - 1, Math.ceil(Math.max(ax, bx, dx))); x++) {
          const u = ((bx - x) * (dy - y) - (by - y) * (dx - x)) / area, v = ((dx - x) * (ay - y) - (dy - y) * (ax - x)) / area;
          if (u >= -.01 && v >= -.01 && u + v <= 1.01) mask[y * wide + x] = 1;
        }
    }
  }
  return mask;
}

export function overlap(a, b) {
  let both = 0, either = 0;
  for (let i = 0; i < a.length; i++) {
    both += a[i] & b[i];
    either += a[i] | b[i];
  }
  return both / either;
}
