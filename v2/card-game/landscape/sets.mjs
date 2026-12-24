const room = 60, edge = 20, sight = 40, width = 1300;
const stage = [9, 7];
const grid = 5;

export function gather(keys, joins) {
  const parent = new Map([...keys].map(k => [k, k]));
  const root = k => {
    while (parent.get(k) !== k) k = parent.get(k);
    return k;
  };
  for (const [a, b] of joins) parent.set(root(a), root(b));
  const sets = new Map();
  for (const k of parent.keys()) {
    const r = root(k);
    if (!sets.has(r)) sets.set(r, []);
    sets.get(r).push(k);
  }
  return [...sets.values()];
}

export function placeSets(sets, spots, land) {
  const plots = sets.map(keys => {
    const points = keys.flatMap(spots);
    const box = [0, 2].map((axis, i) => {
      const low = Math.min(...points.map(p => p[axis])) - stage[i], high = Math.max(...points.map(p => p[axis])) + stage[i];
      const size = Math.max(room, high - low + 2 * edge);
      return { low: (low + high - size) / 2, size };
    });
    return { keys, box, land: land(keys), order: keys.slice().sort()[0] };
  });
  const lands = [...new Set(plots.map(p => p.land))].sort((a, b) => a - b);
  const shifts = new Map();
  let front = 0;
  for (const name of lands) {
    const row = plots.filter(p => p.land === name)
      .sort((a, b) => b.box[1].size - a.box[1].size || a.order.localeCompare(b.order));
    let x = 0, deep = 0;
    for (const { keys, box: [across, back] } of row) {
      if (x && x + across.size > width) {
        x = 0;
        front += deep + sight;
        deep = 0;
      }
      for (const k of keys) shifts.set(k, [x - width / 2 - across.low, 0, front - back.low]);
      x += across.size + sight;
      deep = Math.max(deep, back.size);
    }
    front += deep + 2 * sight;
  }
  for (const shift of shifts.values()) {
    shift[2] -= front / 2;
    for (const i of [0, 2]) shift[i] = grid * Math.round(shift[i] / grid);
  }
  return shifts;
}
