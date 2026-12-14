// Pose deltas from frame zero of the free-handed idle, in stage axes. Mirrored
// sides are intentionally uneven so the wrists and knees can settle together.
function seated(breath, scale, tucked, wheels, robe) {
  const bow = tucked ? 22 : 13;
  return {
    Hips: [0, 0, 0, -.90 * scale, -.26 * scale],
    Spine: [bow * .5, 0, -3],
    Chest: [bow * .5 - breath, 2, 1],
    Neck: [8 - breath * .25, -5, 3],
    Head: [tucked ? 17 : 20, -25, tucked ? 10 : -15],
    "Thigh.L": [-141, 0, 0],
    "Shin.L": [83, 0, 0],
    "Foot.L": [52, 0, 0],
    "Thigh.R": [-132, 0, 0],
    "Shin.R": [73, 0, 0],
    "Foot.R": [53, 0, 0],
    "Coat.L": [-32, 0, 21],
    "Coat.R": [-26, 0, -23],
    "UpperArm.L": [wheels ? -14 : robe ? -107 : tucked ? -113 : -67, 0, 0],
    "Forearm.L": [wheels ? 19 : robe ? 24 : tucked ? 25 : -29, -73, 1],
    "Hand.L": [wheels ? 27 : 43, -8, 24],
    "UpperArm.R": [wheels ? -16 : robe || tucked ? -87 : -43, 0, -9],
    "Forearm.R": [wheels ? -34 : robe || tucked ? -18 : -38, 37, 0],
    "Wing.L": [-10, 24, -14],
    "Wing.R": [-10, -24, 14],
  };
}

function spirit(breath, pip) {
  return {
    Hips: [0, 0, 0, pip ? -.656 : -.95, -.19],
    Chest: [10 - breath, 0, 0],
    Head: [pip ? 17 : 6, 1, 15],
    "Thigh.L": [pip ? -120 : -133, 6, 0],
    "Thigh.R": [pip ? -120 : -137, -8, 0],
    "Shin.L": [pip ? 57 : 79, 0, 0],
    "Shin.R": [pip ? 57 : 86, 0, 0],
    "Foot.L": [45, 0, 0],
    "Foot.R": [45, 0, 0],
    "Wing.L": [-42, 36, 13],
    "Wing.R": [-42, -36, -13],
    "Feeler.L": [9, 0, -11],
    "Feeler.R": [12, 0, 13],
    "Coat.L": [-30, 0, 19],
    "Coat.R": [-30, 0, -20],
    "Tails.L": [8, 0, 16],
    "Tails.R": [8, 0, -15],
    "UpperArm.L": [pip ? -49 : -51, 0, -6],
    "UpperArm.R": [pip ? -45 : -49, 0, 0],
    "Forearm.L": [pip ? 44 : -40, -49, 0],
    "Forearm.R": [pip ? 87 : -59, 56, 0],
  };
}

// A long skirt has no solid thighs underneath. Its walking weights follow
// both thighs and would swing the hem past the face in a deep fold. Fit the
// panels to a seated profile from the floor to the knees and back to the belt.
export function foldSkirt(apron, names, positions, joints) {
  const bone = apron ? "Apron.Thigh." : "Thigh.";
  const left = names.indexOf(bone + "L"), right = names.indexOf(bone + "R");
  const root = names.indexOf("Root");
  const rows = [];
  for (let i = 0; i < positions.length / 3; i++) {
    if (joints[4*i] === left || joints[4*i+1] === right) rows.push(i);
  }
  if (!rows.length) return;
  const hem = rows.reduce((min, i) => Math.min(min, positions[3*i+1]), 1);
  const lo = rows[0], hi = rows.at(-1) + 1;
  const folded = positions.slice(3 * lo, 3 * hi);
  const anchors = joints.slice(4 * lo, 4 * hi);
  for (const i of rows) {
    const k = (i - lo) * 3;
    const z = folded[k+2];
    const y = folded[k+1];
    const edge = Math.max(0, (.56 - y) / .41);
    const top = Math.max(0, Math.min(1, (y - .56) / .505));
    const front = Math.max(0, Math.min(1, .5 + z * 2.35));
    const lift = (1 - top) * (.022 + front * (.46 - edge * .42));
    folded[k+1] = lift + top * Math.max(.02, y - .9);
    folded[k+2] = (1-top) * (z * .69 + edge * .37 + .017) + top * (z - .26);
    if (apron) {
      // The shorter panels wrap the thighs. Extend longer aprons around
      // the bent knee while keeping the original opening at the belt.
      const knee = Math.max(.58, hem);
      const t = Math.min(1, (1.065 - y) / (1.065 - knee));
      const shin = Math.max(0, knee-y) / .26;
      folded[k] *= 1 + .06*t;
      const waist = Math.max(0, 1 - 4*t);
      folded[k+1] = .08 + .289*t + .70*z + (.085 - .70*z)*waist - .184*shin;
      folded[k+2] = -.26 + .26*t - .70*z + 1.7*z*waist + (.232 + 1.28*z)*shin;
    }
    anchors.fill(root, 4*(i-lo), 4*(i-lo+1));
  }
  return [
    [0, 12 * lo, folded, positions.subarray(3*lo, 3*hi)],
    [3, 4 * lo, anchors, joints.subarray(4*lo, 4*hi)],
  ];
}

function still(pip, keeper) {
  return {
    Head: [5, 26, -4],
    "Thigh.L": [-14, 0, 2],
    "Shin.L": [pip ? 31 : 26, 0, 0],
    "Foot.L": [6, 14, 0],
    "Thigh.R": [-3, 0, -4],
    "Shin.R": [pip || keeper ? 9 : 14, 0, 0],
    "Foot.R": [8, -14, 0],
    "UpperArm.R": [7, 0, -7],
    "Forearm.R": [pip ? 118 : keeper ? 5 : 33, 0, -6],
    "UpperArm.L": [2, 0, 0],
    "Forearm.L": [pip ? 79 : keeper ? 42 : 31, -15, 0],
    "Hand.L": [9, 0, 0],
    "Wing.L": [0, -17, 0],
    "Wing.R": [0, 17, 0],
  };
}

export function restPose(name, time, clips, mesh, scale, robe) {
  const pip = clips.has("Offer"), keeper = clips.has("Hush"), wheels = clips.has("Roll");
  const asleep = name === "Sleep";
  const breath = asleep ? .82 * Math.sin(time * Math.PI / 2.5) : 0;
  const tucked = ["Vale", "Ash", "Tavi"].includes(mesh.name);
  const angles = !asleep && !wheels ? still(pip, keeper)
    : pip || keeper ? spirit(breath, pip)
    : seated(breath, scale, tucked, wheels, robe);
  if (!asleep && wheels) {
    angles.Head = [29, 5, -18];
    angles.Chest = [11, 2, -6];
  }
  if (asleep && mesh.extras?.appearance?.solar) {
    angles["Wing.L"] = [-12, 24, 21];
    angles["Wing.R"] = [-12, -24, -21];
  }
  return {
    angles, pip, recline: !asleep && !wheels,
    height: pip || keeper ? .165 : .13,
    weights: mesh.extras?.targetNames?.map(n => n.startsWith("Blink.") ? 1 : 0),
    clip: clips.has("Ground Idle") ? "Ground Idle" : "Idle",
  };
}
