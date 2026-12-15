export function waterLilies(quad, sample, shore) {
  for (let i = 0; i < 42; i++) {
    const z = 2.3 + Math.floor(i / 4) * 0.4 + 0.17 * sample(i, 0);
    const row = i % 4;
    const x = shore(z) + 0.6 + row * 0.44 + 0.18 * sample(i, 1);
    if (Math.sin(z * 3.8) + 2 * sample(i, 2) < 0.97) continue;
    const radius = 0.11 + 0.14 * sample(i, 3);
    const yaw = sample(i, 4) * Math.PI - 1.57;
    const center = [x, 0.009, z];
    const point = (a, r, h) => [
      x + radius * r * Math.cos(a + yaw),
      0.009 + radius * h,
      z + radius * r * Math.sin(a + yaw),
    ];
    const edge = (k) =>
      point(0.23 + k * 0.58, 1, 0.064 + 0.04 * Math.cos(k * 2));
    const halo = (k) => [x + 1.25 * radius * Math.cos(k * 0.63 + yaw), 0.004, z + 1.25 * radius * Math.sin(k * 0.63 + yaw)];
    for (let k = 0; k < 10; k += 2) quad("#0f2a2c", [[x, 0.004, z], halo(k), halo(k + 1), halo(k + 2)]);
    for (let k = 0; k < 10; k += 2)
      quad("#367870", [center, edge(k), edge(k + 1), edge(k + 2)], undefined, [
        0.47,
        1.29,
        0.81 + 0.09 * Math.cos(k),
        1,
      ]);
    quad("#7fc0a0", [center, edge(1), point(0.81, 0.62, 0.09), point(0.23, 0.55, 0.07)]);
    if (sample(i, 5) < 0.58 || radius < 0.14) continue;
    for (let k = 0; k < 10; k++) {
      const a = (k * Math.PI) / 5;
      const h = k % 2 ? 0.39 : 0.61;
      quad(
        k % 2 ? "#b075a8" : "#ffd3dd",
        [
          center,
          point(a - 0.41, 0.31, 0.15),
          point(a, 0.7, h),
          point(a + 0.41, 0.31, 0.15),
        ],
        undefined,
        [0.35, 0.72, 1.33, 0.82],
      );
    }
    for (let k = 0; k < 6; k++) {
      const a = (k * Math.PI) / 3 + 0.28;
      quad("#ffe796", [
        center,
        point(a - 0.51, 0.22, 0.44),
        point(a, 0.28, 0.63),
        point(a + 0.51, 0.22, 0.44),
      ]);
      quad("#fff6e8", [point(a, 0.3, 0.68), point(a + 0.1, 0.5, 0.6), point(a, 0.58, 0.58), point(a - 0.1, 0.5, 0.6)]);
    }
  }
}
