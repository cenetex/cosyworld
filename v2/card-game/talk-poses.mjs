const speak = {
  offer: { Chest: [3, 0, 0], "UpperArm.R": [-26, 0, -9], "Forearm.R": [-58, 0, -6], "Hand.R": [-8, 0, 0], tilt: 2 },
  lean: { Spine: [4, 0, 0], Chest: [6, 0, 0], "UpperArm.R": [-10, 0, -12], "Forearm.R": [-24, 0, 0], tilt: -2 },
  raise: { Chest: [-2, 0, 0], "UpperArm.R": [-24, 0, 4], "Forearm.R": [-92, 0, 42], tilt: 3 },
  settle: { Chest: [-3, 0, 2], "UpperArm.R": [4, 0, -8], "Forearm.R": [-12, 0, 0], tilt: -3 },
};
const sets = {
  speak,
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
  const set = sets[tone] ?? sets.speak;
  const names = Object.keys(set).filter(name => name !== last);
  let seed = 7;
  for (const char of `${id}|${key}`) seed = (seed * 31 + char.charCodeAt(0)) >>> 0;
  const name = names[seed % names.length];
  return { name, angles: set[name] };
}
