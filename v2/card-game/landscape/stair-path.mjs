export function stairPath(start) {
  const points = [start], stepped = [];
  const to = (u, h, d, step = false) => {
    const [a, b, c] = points.at(-1);
    const length = Math.hypot(u - a, h - b, d - c);
    if (length < 1e-6) return;
    const count = step ? 1 : Math.max(1, Math.ceil(length / 0.8));
    for (let i = 1; i <= count; i++) {
      points.push([a + (u - a) * i / count, b + (h - b) * i / count, c + (d - c) * i / count]);
      stepped.push(step);
    }
  };
  const lay = place => {
    const ends = points.map(place);
    return { ends, decks: stepped.map((step, i) => ({ a: ends[i], b: ends[i + 1], stepped: step })) };
  };
  return { points, to, lay };
}
