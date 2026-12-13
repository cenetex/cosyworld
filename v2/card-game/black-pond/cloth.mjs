// A fitted cloth proxy. 8 points around the body and 4 rings waist to hem.
// Each point moves out from its skinned rest surface, which forms a one-sided
// collision boundary. The first ring is pinned. Distances are in metres.
export const step = 1 / 60;
export const count = 32;
const layers = [
  [8, 0, 0.004],
  [8, 1, 0.004], // along the cloth
  [1, 0, 0.007],
  [1, 1, 0.007], // across each ring
  [16, 0, 0.014], // resist folding between alternate rows
];
// Edges of a single colour share no points, so the GPU can solve them together.
export const batches = layers.map(([stride, parity, compliance]) => {
  const edges = [];
  for (let i = 0; i < count; i++) {
    if (Math.floor(i / stride) % 2 !== parity) continue;
    const j = stride === 1 ? (i & ~7) + ((i + 1) & 7) : i + stride;
    if (j < count && j >= 8) edges.push([i, j, compliance / (step * step)]);
  }
  return edges;
});

export function project(positions, multipliers) {
  multipliers.fill(0);
  for (let iteration = 0; iteration < 3; iteration++) {
    let k = 0;
    for (const edges of batches)
      for (const [i, j, alpha] of edges) {
        const movable = i >= 8 ? 1 : 0;
        const d =
          (positions[j] - positions[i] - alpha * multipliers[k]) /
          (movable + 1 + alpha);
        multipliers[k++] += d;
        positions[i] += movable * d;
        positions[j] -= d;
      }
  }
}

export function cloth() {
  let remaining = 0,
    time = 0,
    generation = 0,
    pending = false,
    completed = null;
  const offsets = new Float32Array(count);
  const next = new Float32Array(count);
  const velocity = new Float32Array(count);
  const lambdas = new Float32Array(count * batches.length);
  function reset() {
    offsets.fill(0);
    velocity.fill(0);
    remaining = time = 0;
    generation++;
    completed = null;
  }
  function simulate(dt, wind, turn, gpu = null) {
    if (dt > 0.25 || dt < 0 || !Number.isFinite(dt)) reset();
    if (!(dt > 0 && dt <= 0.25)) return offsets;
    // Keep the last displayed pose stable while paused or being inspected.
    if (completed) {
      offsets.set(completed.subarray(0, count));
      velocity.set(completed.subarray(count));
      completed = null;
    }
    remaining = Math.min(4 * step, remaining + dt);
    if (pending) return offsets;
    const steps = Math.floor(remaining / step);
    if (!steps) return offsets;
    remaining -= steps * step;
    const forces = new Float32Array(count * steps);
    for (let j = 0; j < steps; j++) {
      time += step;
      const gust = 0.7 + 0.3 * Math.sin(3 * time) + 0.15 * Math.sin(7 * time);
      for (let i = 8; i < count; i++) {
        const theta = ((i % 8) * Math.PI) / 4 + turn;
        const row = Math.floor(i / 8) / 3;
        const side = Math.sin(theta + 0.48 * Math.sin(time * 2) - 0.7 * row);
        forces[j * count + i] =
          row *
          wind *
          gust *
          (2.8 + 3.5 * side + 1.3 * Math.sin(time * 4 - theta));
      }
    }
    if (gpu) {
      const tick = generation;
      pending = true;
      gpu
        .solve(offsets, velocity, forces, steps)
        .then((result) => {
          if (generation !== tick) return;
          if (result.length !== 2 * count || !result.every(Number.isFinite))
            gpu.fail();
          else completed = result;
        })
        .catch(gpu.fail)
        .finally(() => {
          pending = false;
        });
    } else {
      for (let j = 0; j < steps; j++) {
        for (let i = 8; i < count; i++) {
          next[i] =
            offsets[i] +
            0.9 * velocity[i] * step +
            (forces[j * count + i] - 42 * offsets[i]) * step * step;
        }
        project(next, lambdas);
        for (let i = 8; i < count; i++) {
          const v = Math.min(0.068, Math.max(0, next[i]));
          velocity[i] = (v - offsets[i]) / step;
          offsets[i] = v;
        }
      }
    }
    return offsets;
  }
  return { reset, simulate };
}
