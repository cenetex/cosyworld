// Pose deltas from frame zero of the free-handed idle, in stage axes. Mirrored
// sides are intentionally uneven so the wrists and knees can settle together.
function seated(breath, scale, tucked, wheels) {
  const bow = tucked ? 22 : 13;
  return {
    Hips: [0, 0, 0, -.795 * scale, -.23 * scale],
    Spine: [bow * .5, 0, -3],
    Chest: [bow * .5 - breath, 2, 1],
    Neck: [8 - breath * .25, -5, 3],
    Head: [tucked ? 20 : 24, -22, tucked ? 10 : -15],
    "Thigh.L": [-141, 0, 0],
    "Shin.L": [111, 0, 0],
    "Foot.L": [25, 0, 0],
    "Thigh.R": [-132, 0, 0],
    "Shin.R": [94, 0, 0],
    "Foot.R": [36, 0, 0],
    "Coat.L": [14, 0, 57],
    "Coat.R": [20, 0, -54],
    "UpperArm.L": [wheels ? -14 : tucked ? -92 : -54, 0, 0],
    "Forearm.L": [wheels ? -10 : -30, -67, -16],
    "Hand.L": [23, 0, 0],
    "UpperArm.R": [wheels ? -16 : tucked ? -70 : -43, 0, -9],
    "Forearm.R": [wheels ? -35 : -38, 44, 0],
    "Wing.L": [-10, 24, -14],
    "Wing.R": [-10, -24, 14],
  };
}

function spirit(breath, pip) {
  return {
    Hips: [0, 0, 0, pip ? -.62 : -.88, -.16],
    Chest: [10 - breath, 0, 0],
    Head: [pip ? 17 : 6, 1, 15],
    "Thigh.L": [pip ? -120 : -133, 6, 0],
    "Thigh.R": [pip ? -120 : -137, -8, 0],
    "Shin.L": [pip ? 69 : 87, 0, 0],
    "Shin.R": [pip ? 69 : 94, 0, 0],
    "Foot.L": [35, 0, 0],
    "Foot.R": [35, 0, 0],
    "Wing.L": [11, -8, 35],
    "Wing.R": [11, 8, -35],
    "Feeler.L": [9, 0, -11],
    "Feeler.R": [12, 0, 13],
    "Coat.L": [-37, 0, 55],
    "Coat.R": [-37, 0, -54],
    "Tails.L": [49, 0, 50],
    "Tails.R": [49, 0, -52],
    "UpperArm.L": [pip ? -49 : -33, 0, -6],
    "UpperArm.R": [pip ? -45 : -32, 0, 0],
    "Forearm.L": [pip ? 44 : -40, -49, 0],
    "Forearm.R": [pip ? 87 : -59, 56, 0],
  };
}

const still = {
  Head: [7, 18, -4],
  "Thigh.L": [-14, 0, 2],
  "Shin.L": [19, 0, 0],
  "Foot.L": [11, 12, 0],
  "Thigh.R": [-3, 0, -4],
  "Shin.R": [10, 0, 0],
  "Foot.R": [9, -14, 0],
  "UpperArm.R": [5, 0, -7],
  "Forearm.R": [19, 0, -6],
  "UpperArm.L": [-5, 0, 0],
  "Forearm.L": [-6, -47, 0],
  "Wing.L": [0, -17, 0],
  "Wing.R": [0, 17, 0],
};

export function restPose(name, time, clips, mesh, scale) {
  const pip = clips.has("Offer"), wheels = clips.has("Roll");
  const asleep = name === "Sleep";
  const breath = asleep ? .82 * Math.sin(time * Math.PI / 2.5) : 0;
  const tucked = ["Vale", "Ash", "Tavi"].includes(mesh.name);
  const angles = !asleep && !wheels ? still
    : pip || clips.has("Hush") ? spirit(breath, pip)
    : seated(breath, scale, tucked, wheels);
  return {
    angles, pip, recline: !asleep && !wheels,
    weights: mesh.extras?.targetNames?.map(n => n.startsWith("Blink.") ? 1 : 0),
    clip: clips.has("Ground Idle") ? "Ground Idle" : "Idle",
  };
}
