export function spiral(t, levels = 3) {
  const angle = t * 2 * Math.PI, r = 1 - t;
  let x = r * Math.cos(angle), z = r * Math.sin(angle);
  if (levels > 1) {
    const u = 2 * t % 1;
    const [a, b] = spiral(u, levels - 1);
    const scale = .36 * Math.sin(Math.PI * u) ** 2;
    const sign = t < .5 ? 1 : -1;
    x -= sign * scale * b;
    z += sign * scale * (a + u - 1);
  }
  return [x, z];
}
