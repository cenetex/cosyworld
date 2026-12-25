export const handShapes = {
  relaxed: [0, 0, 0],
  open: [-12, -18, -8],
  grip: [44, 52, 42],
  fist: [70, 84, 56],
};

const order = ["Fingers", "Tips", "Thumb"];
const rad = Math.PI / 360;

export function handMotion(nodes) {
  const curls = nodes.map(({ name, extras }) => {
    const [finger, side] = name?.split(".") ?? [];
    return extras?.curl && order.includes(finger) ? { side, part: order.indexOf(finger), curl: extras.curl, turn: new Float64Array(4) } : null;
  });
  const shape = { L: [0, 0, 0], R: [0, 0, 0] };
  let clasp = 0;
  return {
    set(pose, held, morph) {
      clasp = morph;
      const reach = pose?.reach ?? 0, bow = pose?.weapon === "bow", spear = pose?.weapon === "spear";
      for (const side of ["L", "R"]) {
        const rest = held?.[side] ? handShapes.grip : handShapes.relaxed;
        const ready = side === "L" ? (bow ? handShapes.grip : handShapes.fist) : bow || spear ? handShapes.grip : handShapes.fist;
        const asked = pose?.["Grasp." + side];
        for (let i = 0; i < 3; i++) shape[side][i] = asked?.[i] ?? rest[i] + (ready[i] - rest[i]) * reach;
      }
    },
    rotation(i) {
      if (!curls[i]) return null;
      const { side, part, curl: [x, y, z, rest], turn } = curls[i];
      const angle = rad * (rest + shape[side][part]) * (side === "L" ? 1 - clasp : 1), s = Math.sin(angle);
      turn[0] = x * s;
      turn[1] = y * s;
      turn[2] = z * s;
      turn[3] = Math.cos(angle);
      return turn;
    },
  };
}
