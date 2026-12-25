export const handShapes = {
  relaxed: [0, 0, 0],
  open: [-12, -18, -8],
  cup: [6, 12, 0],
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
        const rest = side === "L" && held?.palm ? handShapes.cup : held?.[side] ? handShapes.grip : handShapes.relaxed;
        const full = held?.[side] || bow || spear && side === "R";
        const ready = full ? handShapes.grip : handShapes.fist;
        for (let i = 0; i < 3; i++) shape[side][i] = pose?.["Grasp." + side]?.[i] ?? rest[i] + (ready[i] - rest[i]) * reach;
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

const hanging = {
  "Forearm.L": [24, -25, 2], "Hand.L": [-3, -31, 7],
  "Forearm.R": [21, 35, -10], "Hand.R": [-6, 39, -17],
};
const lap = { "UpperArm.L": [12, 0, 0], "Forearm.L": [21, -30, -103], "Hand.L": [15, 11, -82] };
const upright = /^(Pond Idle|Ground Idle|Idle|Walk Empty|Walk)$/;

export function armRest(nodes, seated) {
  const angles = seated ? lap : nodes.some(({ extras }) => extras?.curl) ? hanging : {};
  const turned = nodes.map(({ name }) => angles[name] && { side: name.at(-1), goal: angles[name], now: [0, 0, 0] });
  const share = { L: 0, R: 0 }, calm = seated ? /Idle$/ : upright;
  return {
    set({ name, prior, mix, pose, held, morph, reach }) {
      const still = +calm.test(name) * mix + (prior ? +calm.test(prior.name) : +calm.test(name)) * (1 - mix);
      const free = still * (1 - (pose?.reach ?? 0));
      for (const side of ["L", "R"]) {
        const posed = Math.max(0, ...["UpperArm.", "Hand."].flatMap(bone => (pose?.[bone + side] ?? [0]).slice(0, 3).map(Math.abs)));
        const busy = Math.min(1, posed / 25);
        const passing = (side === "L" ? reach?.weight : reach?.receive?.weight) ?? 0;
        share[side] = free * (1 - passing) * (1 - busy * busy * (3 - 2 * busy)) * (seated ? held.empty ?? 0 : held[side] ? 0 : side === "L" ? 1 - morph : 1);
      }
    },
    angles(i) {
      const joint = turned[i];
      if (!joint || !share[joint.side]) return null;
      for (let k = 0; k < 3; k++) joint.now[k] = joint.goal[k] * share[joint.side];
      return joint.now;
    },
  };
}
