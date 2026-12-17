const folds = [
  ["little", [355, 405, 389, 393, 385, 423, 406, 407, 113], true],
  ["little-edge", [395, 397, 401, 93, 408, 407]],
  ["ring", [326, 329, 316, 317, 324, 305, 304], true],
  ["ring-edge", [341, 340, 338, 90, 76, 70]],
  ["middle", [314, 319, 320, 312, 269, 268, 13], true],
  ["middle-edge", [257, 247, 248, 249, 32, 54, 23, 22]],
  ["index", [10, 209, 246, 36, 37, 31], true],
  ["joint", [401, 398, 388, 385]],
  ["crease", [348, 324, 318]],
  ["curl", [253, 254, 249]],
  ["thumb", [451, 450, 166, 457], true],
];
export function gripPaths({ grip }) {
  if (grip?.length !== 520) return [];
  return folds.map(([name, ids, light]) => ({
    id: "grip-" + name,
    kind: "hand",
    points: ids.map((i) => grip[i]),
    color: light ? "#ffd295" : "#6f302e",
    width: light ? 2.4 : 1.7,
    opacity: light ? 0.66 : 0.8,
  }));
}

const details = [
  [
    "handle",
    [903, 906, 912, 918, 920, 926, 934, 932, 936, 939, 946, 950],
    1.95,
  ],
  ["inner-wire", [908, 907, 913, 919, 922, 923], 1.45],
  ["foot", [20, 19, 23, 22, 2, 1, 5], 3.6],
  ["foot-shadow", [28, 29, 30, 32, 24], 1.9],
  ["band", [227, 231, 229, 232, 234, 238, 236, 239], 2.25],
  ["collar", [253, 255, 258, 259, 260, 264, 265], 2.6],
  ["wick", [280, 284, 285, 291, 290], 2.1],
  ["glass", [78, 90, 102, 107, 121], 5.8],
  ["glass-edge", [75, 91, 107, 120], 1.8],
  ["glass-light", [81, 82, 92, 104, 109], 3.5],
  ["shade", [307, 309, 310, 314, 316, 317], 3],
  ["hood", [150, 152, 153, 155, 154, 156, 141, 143], 3.3],
  ["crown", [361, 364, 367, 371], 2.8],
  ["cap", [179, 184, 185], 2.3],
  ["guard", [469, 441, 444, 448, 451, 453], 1.65],
  ["brace", [379, 390, 397, 405, 413, 418, 423, 430], 3.4],
  ["brace-inner", [391, 398, 406, 412, 424], 1.7],
  ["hinge", [655, 661, 671, 678, 684, 689, 695], 2.7],
];
export function lampPaths(mesh) {
  if (mesh.positions.length !== 951 * 3) return [];
  return details.map(([name, points, width], i) => ({
    kind: "lamp",
    id: "lamp-" + name,
    points,
    width,
    color: [
      "#ffe3a6",
      "#602529",
      "#ffe8aa",
      "#421825",
      "#d07836",
      "#ffbd6e",
      "#fff4cc",
      "#fffde4",
      "#ffd39a",
      "#fff9dc",
      "#ffc067",
      "#ffeaaf",
      "#ffce84",
      "#ffffcf",
      "#ffdb89",
      "#ffe8ad",
      "#461a16",
      "#ffbe67",
    ][i],
    opacity: name === "glass-light" ? 0.68 : 0.92,
  }));
}
