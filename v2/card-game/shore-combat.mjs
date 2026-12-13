const stances = {
  ready: [7, -8, 1, 27, 113, 18, 94, 10, 7, 0],
  threaten: [-8, -33, 12, -24, 139, 49, 124, 36, 15, -4],
  attack: [29, 26, -23, 88, 100, -14, 58, 17, 12, 6],
  guard: [15, 4, 6, 48, 155, 43, 151, 24, 18, -1],
  hit: [-26, -21, -12, 2, 45, -4, 51, 48, 13, -6],
  beaten: [44, 1, 30, 4, 15, 6, 21, -10, 23, -2],
};
const rad = Math.PI / 180;
const legs = { vale: [0.39, 0.49], moth: [0.32, 0.34], keeper: [0.45, 0.49] };

function plant(pose, id) {
  const [upper, lower] = legs[id];
  const a = pose["Thigh.R"][0] * rad;
  const b = -pose["Foot.R"][0] * rad;
  pose.Hips = [
    0,
    0,
    0,
    upper * (Math.cos(a) - 1) + lower * (Math.cos(b) - 1),
    upper * Math.sin(a) + lower * Math.sin(b),
  ];
  return pose;
}

export function combatJoints(id, stance, held) {
  const [lean, twist, nod, upper, lower, off, elbow, wings, knees, shift] =
    stances[stance];
  const pip = id === "moth";
  const strike = stance === "attack";
  return plant(
    {
      "Thigh.R": [shift - knees, 0, 0],
      "Thigh.L": [shift - knees, 0, 0],
      "Shin.R": [2 * knees, 0, 0],
      "Shin.L": [2 * knees, 0, 0],
      "Foot.L": [-shift - knees, 0, 0],
      "Foot.R": [-shift - knees, 0, 0],
      Chest: [lean, twist, 0],
      Head: [nod, -twist * 0.63, 0],
      "UpperArm.R": [-upper - lean, 0, strike ? 19 : -6],
      "Forearm.R": [
        upper - lower + (pip ? 132 : id === "vale" ? 27 : 10),
        pip ? 42 : strike ? 7 : 0,
        0,
      ],
      "UpperArm.L": [held ? -lean : -off - lean, 0, 0],
      "Forearm.L": [held ? 0 : off - elbow + (pip ? 77 : 38), 0, 0],
      "Wing.L": [0, -wings, wings * 0.31],
      "Wing.R": [0, wings, -wings * 0.31],
      "Feeler.L": [nod, 0, -wings * 0.33],
      "Feeler.R": [nod, 0, wings * 0.33],
    },
    id,
  );
}

export function bendJoint(m, [pitch, yaw, roll, lift = 0, shift = 0]) {
  function turn(a, b, degrees) {
    if (!degrees) return;
    const angle = degrees * rad;
    const c = Math.cos(angle),
      s = Math.sin(angle);
    for (let i = 0; i < 12; i += 4) {
      const x = m[i + a],
        y = m[i + b];
      m[i + a] = c * x - s * y;
      m[i + b] = s * x + c * y;
    }
  }
  m[13] += lift;
  m[14] += shift;
  turn(1, 2, pitch);
  turn(2, 0, yaw);
  turn(0, 1, roll);
}

export function combatCue(id, { beat, phase, blend, timing }) {
  const actor = beat.actorId === id;
  const target = beat.targetId === id;
  const guard = beat.kind === "guard" || beat.kind === "intercept";
  function cue(pose, duration = 0) {
    return { pose, duration: duration * blend };
  }
  if (phase === "telegraph") {
    if (actor) return cue(guard ? "guard" : "threaten", timing.telegraph);
    if (target && beat.kind === "threaten")
      return cue("ready", timing.telegraph);
  }
  if (phase === "strike" && actor) return cue("attack", timing.lunge);
  if (phase === "impact") {
    if (actor) return cue("attack");
    if (target)
      return cue(beat.outcome === "guarded" ? "guard" : "hit", timing.hitStop);
  }
  if (phase === "resolve" && beat.kind === "attack" && (actor || target))
    return cue(
      target && beat.outcome === "guarded" ? "guard" : "ready",
      timing.back,
    );
  if (phase === "beaten" && beat.loserId === id)
    return cue("beaten", timing.beaten * 0.78);
  return null;
}

export function sampleJoints(cue, now) {
  if (!cue || !cue.duration || now >= cue.start + cue.duration) return cue?.to;
  const t = Math.max(0, (now - cue.start) / cue.duration);
  const mix = t * t * (3 - 2 * t);
  const pose = {};
  for (const [bone, target] of Object.entries(cue.to)) {
    pose[bone] = target.map(
      (v, i) => mix * v + (1 - mix) * (cue.from?.[bone]?.[i] ?? 0),
    );
  }
  return pose;
}
