export function point(skin, joint, [x, y, z]) {
  const m = joint * 16;
  return [0, 1, 2].map(
    (i) =>
      skin[m + i] * x +
      skin[m + 4 + i] * y +
      skin[m + 8 + i] * z +
      skin[m + 12 + i],
  );
}
export const portraitCenter = skin => point(skin, 7, [-0.0790465064, 1.639825943, 0.0022925112]);
