const sets = {
  calm: {
    offer: { Chest: [3, 0, 0], "UpperArm.R": [-26, 0, -9], "Forearm.R": [-58, 0, -6], "Hand.R": [-8, 0, 0], tilt: 2 },
    lean: { Spine: [4, 0, 0], Chest: [6, 0, 0], "UpperArm.R": [-10, 0, -12], "Forearm.R": [-24, 0, 0], tilt: -2 },
    settle: { Chest: [-3, 0, 2], "UpperArm.R": [4, 0, -8], "Forearm.R": [-12, 0, 0], tilt: -3 },
  },
  warm: {
    open: { Spine: [3, 0, 0], Chest: [5, 0, 0], "UpperArm.R": [-34, 0, -22], "Forearm.R": [-50, 0, -22], "Hand.R": [-14, 0, 0], tilt: 7 },
    heart: { Chest: [4, 0, 0], "UpperArm.R": [-20, 0, 6], "Forearm.R": [-96, 0, 48], tilt: 8 },
  },
  amused: {
    tease: { Chest: [-5, 0, 4], "UpperArm.R": [-12, 0, -26], "Forearm.R": [-70, 0, -10], "Hand.R": [-18, 0, 0], tilt: -10 },
    chuckle: { Spine: [-3, 0, 0], Chest: [-6, 0, -3], "UpperArm.R": [-22, 0, 4], "Forearm.R": [-100, 0, 34], tilt: 11 },
  },
  guarded: {
    shield: { Chest: [-4, 0, 3], "UpperArm.R": [-22, 0, 8], "Forearm.R": [-88, 0, 52], tilt: -4 },
    withhold: { Spine: [-2, 0, 0], Chest: [-3, 0, -4], "UpperArm.R": [8, 0, -4], "Forearm.R": [-10, 0, 0], tilt: 5 },
  },
  angry: {
    point: { Spine: [2, 0, 0], Chest: [4, 0, 0], "UpperArm.R": [-52, 0, -8], "Forearm.R": [-34, 0, -4], "Hand.R": [8, 0, 0], tilt: 0 },
    loom: { Spine: [3, 0, 0], Chest: [4, 0, 0], "UpperArm.R": [10, 0, -16], "Forearm.R": [-28, 0, 0], tilt: -3 },
  },
  afraid: {
    fend: { Spine: [-6, 0, 0], Chest: [-8, 0, 0], "UpperArm.R": [-40, 0, 2], "Forearm.R": [-86, 0, 6], "Hand.R": [26, 0, 0], tilt: -6 },
    shrink: { Spine: [-3, 0, 0], Chest: [-9, 0, 4], "UpperArm.R": [-18, 0, 10], "Forearm.R": [-104, 0, 50], tilt: 7 },
  },
  sad: {
    droop: { Spine: [2, 0, 0], Chest: [4, 0, 0], "UpperArm.R": [2, 0, 0], "Forearm.R": [-8, 0, 0], bow: 9, tilt: -2 },
    fold: { Spine: [1, 0, 0], Chest: [4, 0, 1], "UpperArm.R": [-14, 0, 8], "Forearm.R": [-84, 0, 50], bow: 8, tilt: 2 },
  },
  shocked: {
    recoil: { Spine: [-7, 0, 0], Chest: [-9, 0, 0], "UpperArm.R": [-14, 0, -18], "Forearm.R": [-46, 0, -10], "Hand.R": [22, 0, 0], bow: -5, tilt: 0 },
    clutch: { Spine: [-5, 0, 0], Chest: [-7, 0, 0], "UpperArm.R": [-26, 0, 6], "Forearm.R": [-98, 0, 44], bow: -4, tilt: 3 },
  },
  question: {
    ask: { Spine: [3, 0, 0], Chest: [4, 0, 0], "UpperArm.R": [-30, 0, -18], "Forearm.R": [-64, 0, -18], tilt: 5 },
    wonder: { Chest: [2, 0, -2], "UpperArm.R": [-16, 0, -16], "Forearm.R": [-46, 0, -20], tilt: -5 },
  },
  refusal: {
    stop: { Chest: [-4, 0, 0], "UpperArm.R": [-46, 0, -8], "Forearm.R": [-58, 0, 0], "Hand.R": [30, 0, 0], tilt: 0 },
    rise: { Spine: [-3, 0, 0], Chest: [-5, 0, 0], "UpperArm.R": [6, 0, -7], "Forearm.R": [-8, 0, 0], tilt: 0 },
  },
  listen: {
    attend: { Chest: [2, 0, 0], tilt: 3 },
    weigh: { Chest: [-2, 0, 1], tilt: -4 },
    incline: { Spine: [2, 0, 0], Chest: [3, 0, 0], tilt: 5 },
  },
  wait: {
    still: { tilt: 1 },
    ready: { Chest: [2, 0, 0], tilt: -2 },
  },
};

export function talkPose(id, key, tone, last) {
  const set = sets[tone] ?? sets.calm;
  const names = Object.keys(set).filter(name => name !== last);
  let seed = 7;
  for (const char of `${id}|${key}`) seed = (seed * 31 + char.charCodeAt(0)) >>> 0;
  const name = names[seed % names.length];
  return { name, angles: set[name] };
}
