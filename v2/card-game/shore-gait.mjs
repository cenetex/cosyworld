const plain = { lean: 0, chest: 0, head: 0, swing: 0, sway: 0, twist: 0, reach: 1, idle: 1, ahead: 0 };
const gaits = {
  vale: { swing: 24 },
  ash: { chest: -4, head: 3, swing: 19, sway: 4, reach: .98, idle: .82, ahead: 1.3 },
  mara: { lean: -2, chest: -2, head: 2, swing: 29, sway: 2, twist: 5, reach: 1.05, idle: 1.1, ahead: 2.9 },
  nell: { lean: 9, chest: 4, head: -9, swing: 11, sway: 2, reach: .84, idle: .75, ahead: .6 },
  orin: { lean: 3, chest: 6, head: 2, swing: 14, reach: .94, idle: .9, ahead: 3.4 },
  rue: { lean: -3, chest: -3, head: 4, swing: 17, reach: 1.08, idle: .94, ahead: 2.2 },
  tavi: { lean: 3, head: -3, swing: 33, sway: 2, twist: 4, reach: .87, idle: 1.25, ahead: 1.8 },
  ada: { idle: .92, ahead: 2.5 },
};
for (const [id, gait] of Object.entries(gaits)) gaits[id] = Object.freeze({ ...plain, ...gait });

export const gaitOf = id => Object.hasOwn(gaits, id) ? gaits[id] : null;
export const strideReach = id => gaitOf(id)?.reach ?? 1;
export const strideStretch = id => (1.26 * strideReach(id) - 1) / .26;

const cycle = 28 / 24, clip = { left: 29.2, right: 6.6, late: 2.74 };

export function gaitPose(gait, { poise = 1, walk = 0, time = 0, left = 1, right = 1 }) {
  if (!gait || !poise) return null;
  const step = 2 * Math.PI * time / cycle, on = poise * walk;
  const beat = Math.cos(step) * on, side = Math.sin(step) * on;
  const swing = gait.swing && on;
  const pull = left * swing * (gait.swing - clip.left) * Math.cos(step);
  const push = right * swing * (clip.right * Math.cos(step - clip.late) - gait.swing * Math.cos(step));
  return {
    Spine: [gait.lean * poise, 0, 0],
    Chest: [gait.chest * poise, gait.twist * beat, -gait.sway * side],
    Head: [gait.head * poise, -gait.twist * beat, .6 * gait.sway * side],
    "UpperArm.L": [pull, 0, 0],
    "UpperArm.R": [push, 0, 0],
  };
}

export const idleTime = (gait, name, time, still) => gait && /Idle$/.test(name) ? time * gait.idle + (still ? 0 : gait.ahead) : time;
