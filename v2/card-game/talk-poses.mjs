import { handShapes } from "./shore-hands.mjs";

const { open, grip, fist } = handShapes;
const sets = {
  calm: {
    offer: { Chest: [3, 0, 0], "UpperArm.R": [-11, 5, 4], "Forearm.R": [-58, -20, 7], "Hand.R": [5, -15, 21], "Grasp.R": open, tilt: 2 },
    lean: { Spine: [4, 0, 0], Chest: [6, 0, 0], "UpperArm.R": [-10, 0, -12], "Forearm.R": [-24, 0, 0], tilt: -2 },
    settle: { Chest: [-3, 0, 2], "UpperArm.R": [4, 0, -8], "Forearm.R": [-12, 0, 0], tilt: -3 },
  },
  warm: {
    open: { Spine: [3, 0, 0], Chest: [5, 0, 0], "UpperArm.R": [-15, 5, 0], "Forearm.R": [-61, -34, -7], "Hand.R": [-8, -20, 21], "Grasp.R": open, tilt: 7 },
    heart: { Chest: [4, 0, 0], "UpperArm.R": [-16, 7, 4], "Forearm.R": [-98, 51, -26], "Hand.R": [-21, -9, -12], tilt: 8 },
  },
  amused: {
    tease: { Chest: [-5, 0, 4], "UpperArm.R": [2, -1, -2], "Forearm.R": [-55, -44, -64], "Hand.R": [-17, -43, 1], tilt: -10 },
    chuckle: { Spine: [-3, 0, 0], Chest: [-6, 0, -3], "UpperArm.R": [-9, 8, 8], "Forearm.R": [-110, 41, -13], "Hand.R": [-6, 3, -8], "Grasp.R": grip, tilt: 11 },
  },
  guarded: {
    shield: { Chest: [-4, 0, 3], "UpperArm.R": [-10, 4, 3], "Forearm.R": [-81, 52, -36], "Hand.R": [-33, -10, -11], "Grasp.R": fist, tilt: -4 },
    withhold: { Spine: [-2, 0, 0], Chest: [-3, 0, -4], "UpperArm.R": [8, 0, -4], "Forearm.R": [-10, 0, 0], "Grasp.R": fist, tilt: 5 },
  },
  angry: {
    point: { Spine: [2, 0, 0], Chest: [4, 0, 0], "UpperArm.R": [-33, 11, -2], "Forearm.R": [-34, -22, -32], "Hand.R": [6, -18, -19], "Grasp.R": open, tilt: 0 },
    loom: { Spine: [3, 0, 0], Chest: [4, 0, 0], "UpperArm.R": [10, 0, -16], "Forearm.R": [-28, 0, 0], "Grasp.R": fist, tilt: -3 },
  },
  afraid: {
    fend: { Spine: [-6, 0, 0], Chest: [-8, 0, 0], "UpperArm.R": [-6, 6, 6], "Forearm.R": [-60, -56, -68], "Hand.R": [-59, -58, 21], "Grasp.R": open, tilt: -6 },
    shrink: { Spine: [-3, 0, 0], Chest: [-9, 0, 4], "UpperArm.R": [0, 2, 7], "Forearm.R": [-107, 44, -20], "Hand.R": [-17, -10, -5], "Grasp.R": grip, tilt: 7 },
  },
  sad: {
    droop: { Spine: [2, 0, 0], Chest: [4, 0, 0], "UpperArm.R": [2, 0, 0], "Forearm.R": [-8, 0, 0], bow: 9, tilt: -2 },
    fold: { Spine: [1, 0, 0], Chest: [4, 0, 1], "UpperArm.R": [-14, 6, 5], "Forearm.R": [-71, 56, -32], "Hand.R": [-38, 0, -12], bow: 8, tilt: 2 },
  },
  shocked: {
    recoil: { Spine: [-7, 0, 0], Chest: [-9, 0, 0], "UpperArm.R": [17, -6, -1], "Forearm.R": [-46, -37, -84], "Hand.R": [-33, -50, -1], "Grasp.R": open, bow: -5, tilt: 0 },
    clutch: { Spine: [-5, 0, 0], Chest: [-7, 0, 0], "UpperArm.R": [-1, 3, 7], "Forearm.R": [-102, 46, -27], "Hand.R": [-22, -7, -10], "Grasp.R": grip, bow: -4, tilt: 3 },
  },
  question: {
    ask: { Spine: [3, 0, 0], Chest: [4, 0, 0], "UpperArm.R": [-12, 4, 0], "Forearm.R": [-66, -31, -18], "Hand.R": [-10, -26, 16], "Grasp.R": open, tilt: 5 },
    wonder: { Chest: [2, 0, -2], "UpperArm.R": [-18, 11, 11], "Forearm.R": [-107, 42, 0], "Hand.R": [-9, 8, -1], "Grasp.R": grip, tilt: -5 },
  },
  refusal: {
    stop: { Chest: [-4, 0, 0], "UpperArm.R": [-19, 8, 2], "Forearm.R": [-42, -35, -77], "Hand.R": [-66, -58, 5], "Grasp.R": open, tilt: 0 },
    rise: { Spine: [-3, 0, 0], Chest: [-5, 0, 0], "UpperArm.R": [6, 0, -7], "Forearm.R": [-8, 0, 0], "Grasp.R": fist, tilt: 0 },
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
