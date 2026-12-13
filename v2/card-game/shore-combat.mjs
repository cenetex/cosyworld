const stances = {
  ready: [6, -8, 2, 26, 112, 18, 89, 9, 6],
  threaten: [-4, -29, 9, -18, 137, 43, 117, 32, 8],
  attack: [26, 21, -19, 86, 100, -8, 60, 24, 12],
  guard: [12, 2, 7, 39, 152, 38, 141, 21, 14],
  hit: [-23, -19, -13, 8, 49, 4, 42, 43, 9],
  beaten: [38, 1, 32, 3, 17, 4, 24, -8, 18],
};

export function combatJoints(id, stance, held) {
  const [lean, twist, nod, upper, lower, off, elbow, wings, knees] =
    stances[stance];
  const pip = id === "moth";
  const strike = stance === "attack";
  const crouch = (pip ? 0.66 : 0.9) * (1 - Math.cos((knees * Math.PI) / 180));
  return {
    Hips: [0, 0, 0, -crouch],
    "Thigh.R": [-knees, 0, 0],
    "Thigh.L": [-knees, 0, 0],
    "Shin.R": [2 * knees, 0, 0],
    "Shin.L": [2 * knees, 0, 0],
    "Foot.L": [-knees, 0, 0],
    "Foot.R": [-knees, 0, 0],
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
  };
}

export function bendJoint(m, [pitch, yaw, roll, lift = 0]) {
  function turn(a, b, degrees) {
    if (!degrees) return;
    const angle = (degrees * Math.PI) / 180;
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
