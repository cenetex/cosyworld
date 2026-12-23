const dark = "#351932",
  sun = "#ffd685",
  milk = "#fff4cf",
  rust = "#a45c36";

export function spiritPaths(id, part, { positions }) {
  const paths = [];
  function mark(name, start, length, step, width, color, span = 1) {
    const points = Array.from({ length }, (_, i) => {
      const first = start + i * step;
      let best = first;
      for (let j = first + 1; j < first + span; j++) {
        if (positions[j * 3 + 2] > positions[best * 3 + 2]) best = j;
      }
      return best;
    });
    paths.push({
      id: id + "-" + name + "-" + start,
      kind: "cloth",
      points,
      width,
      color,
      opacity: 0.89,
      pressure: length === 2 ? [0.83, 0.53] : undefined,
    });
  }
  if (id === "moth") {
    if (part === 0) {
      for (const side of [0, 1]) {
        const wing = 3378 * side;
        mark("wing-veil", wing + 2226, 29, 5, 5, milk, 5);
        for (const i of [2563, 2615])
          mark("vein", wing + i, 13, 4, 4.2, rust, 4);
        for (const i of [3108, 3243])
          mark("wing-rim", wing + i, 27, 5, 6, sun, 5);
        const face = 954 * side;
        mark("ear", face + 14532, 6, 6, 4.8, milk, 6);
        mark("lash", face + 15212, 9, 6, 5.6, dark, 6);
        mark("brow", face + 15266, 5, 6, 3.6, rust, 6);
        for (let i = 0; i < 5; i++) {
          mark("tuft", face + 14412 + 20 * i, 4, 5, 2.9, rust, 5);
          mark("cheek", face + 14928 + 20 * i, 4, 5, 3.1, milk, 5);
        }
        mark("smile", 14113 + 75 * side, 6, 5, 3.4, dark, 5);
        mark("feeler", 16850 + 973 * side, 19, 7, 4.7, rust, 7);
        mark("silk", 17743 + 973 * side, 16, 5, 3.8, milk, 5);
      }
      for (const start of [12817, 13157])
        for (let i = 0; i < 7; i++)
          mark("ruff", start + 20 * i, 4, 5, 3.6, i % 2 ? milk : "#cb8d56", 5);
      mark("bib", 9772, 10, 6, 4.2, sun, 6);
      for (const i of [10345, 10489]) mark("bow", i, 7, 8, 4.2, "#98bddd", 8);
    }
    if (part === 2)
      for (const i of [144, 468]) {
        mark("rim", i + 80, 20, 1, 2.9, dark);
        mark("iris", i + 140, 11, 1, 2.9, dark);
        mark("honey", i + 171, 9, 1, 3.6, sun);
      }
  } else if (part === 0) {
    for (const side of [0, 408]) {
      mark("eye", 2000 + side + 48, 12, 2, 2.8, dark);
      mark("lid", 2274 + side, 3, 12, 3.4, dark, 12);
      mark("catchlight", 2310 + side, 7, 1, 2.4, milk);
    }
    mark("hour", 2732, 5, 12, 3, dark, 6);
    mark("minute", 2806, 5, 12, 3, dark, 6);
    mark("mouth", 2880, 3, 12, 2.6, dark, 12);
    for (const i of [3224, 3336, 3448]) mark("crown", i, 28, 4, 3.1, sun, 4);
    mark("bill", 3560, 23, 1, 4.7, dark);
    for (const i of [8707, 8819, 8931, 9043, 9491, 9603])
      mark("coat", i, 14, 8, 4.8, sun, 8);
    for (const i of [11706, 11770, 12734, 12798])
      mark("collar", i, 8, 8, 3.6, sun, 8);
    for (let k = 0; k < 60; k++)
      mark("dial", 1296 + k * 4, 2, 3, k % 5 ? 1.4 : 3, dark);
    for (let k = 1536; k < 1916; k += 4) mark("numeral", k, 2, 3, 2.3, dark);
  } else if (part === 1) {
    for (const [i, n] of [
      [0, 16],
      [18, 5],
      [26, 10],
      [39, 8],
    ]) {
      mark("bezel", 540 + i, n, 1, 4.5, sun);
      mark("case", 636 + i, n, 1, 2.1, rust);
    }
    mark("fob", 3581, 12, 2, 3.3, milk);
  }
  return paths;
}
