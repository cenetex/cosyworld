const stances = {
  ready: [7, -8, 1, 27, 113, 18, 94, 10, 7, 0],
  threaten: [-8, -33, 12, -24, 139, 49, 124, 36, 15, -4],
  attack: [29, 26, -23, 88, 100, -14, 58, 17, 12, 6],
  guard: [15, 4, 6, 48, 155, 43, 151, 24, 18, -1],
  hit: [-26, -21, -12, 2, 45, -4, 51, 48, 13, -6],
  beaten: [44, 1, 30, 4, 15, 6, 21, -10, 23, -2],
};
const fists = {
  ready: { body: [9, -22, 0, 15, 0, -18], right: [-.13, -.21, .24], elbow: [-.13, -.25, -.1], left: [.09, -.17, .4], feet: [.17, -.17] },
  threaten: { body: [0, -40, 4, 24, -6, -24], right: [-.25, -.37, -.06], elbow: [-.1, -.04, -.3], left: [.05, -.14, .43], feet: [.19, -.13] },
  attack: { body: [21, 32, -16, 14, 5, 16], right: [-.03, -.2, .68], elbow: [-.2, -.16, 0], left: [.13, -.16, .3], feet: [.14, -.17] },
  guard: { body: [13, -12, 6, 22, -3, -14], right: [-.07, -.12, .3], elbow: [-.17, -.25, 0], left: [.06, -.08, .36], feet: [.17, -.19] },
  fold: { body: [31, 24, 14, 24, -9, 6], right: [-.1, -.42, .4], elbow: [-.26, -.1, -.1], left: [.08, -.34, .38], feet: [.14, -.26] },
  jolt: { body: [-22, -30, 16, 22, -11, -10], right: [-.27, -.42, .16], elbow: [-.2, -.2, -.1], left: [.14, -.3, .24], feet: [.1, -.29] },
};
const rad = Math.PI / 180;
const legs = {
  vale: [0.39, 0.49, 0.046, -0.021, -0.003],
  moth: [0.32, 0.34, 0.01, -0.01],
  keeper: [0.449, 0.489, 0.014, -0.014],
};

const targets = new WeakMap();

function balance(pose, { id, held }) {
  const [upper, lower, rightZ, shinZ, leftZ = rightZ] = legs[id] ?? legs.vale;
  const [front = 0, rear = 0, lift = 0] = pose.Feet ?? [];
  for (const side of ["L", "R"]) {
    const down = upper + lower + pose.Hips[3] - (side === "L" ? lift : 0);
    const thighZ = side === "R" ? rightZ : leftZ;
    const back = pose.Hips[4] - thighZ - shinZ - (side === "L" ? front : rear);
    const a = Math.hypot(upper, thighZ);
    const b = Math.hypot(lower, shinZ);
    const cosine = (down * down + back * back - a * a - b * b) / (2 * a * b);
    const knee = Math.acos(Math.min(1, Math.max(-1, cosine)));
    const thigh =
      Math.atan2(back, down) - Math.atan2(b * Math.sin(knee), a + b * cosine);
    const hipAngle = (thigh + Math.atan2(thighZ, upper)) / rad;
    const ankleAngle = (thigh + knee + Math.atan2(shinZ, lower)) / rad;
    pose["Thigh." + side] = [hipAngle, 0, 0];
    pose["Shin." + side] = [ankleAngle - hipAngle, 0, 0];
    pose["Foot." + side] = [-ankleAngle, 0, 0];
  }
  if (held) {
    const [pitch, yaw] = pose.Chest;
    const x = Math.sin(yaw * rad) * Math.sin(pitch * rad);
    const z = Math.cos(yaw * rad) * Math.sin(pitch * rad);
    pose["UpperArm.L"] = [
      -Math.atan2(z, Math.cos(pitch * rad)) / rad,
      0,
      Math.asin(x) / rad,
    ];
  }
  return pose;
}

const smooth = t => t * t * (3 - 2 * t);
const channels = ["thrust", "block", "draw", "load", "reach", "aim", "bind", "loose", "level"];

const surface = (outcome, shielded) => outcome === "guarded" ? shielded ? .56 : .38 : shielded ? .42 : .16;
export const strikeStep = weapon => weapon === "bow" ? 0 : weapon === "spear" ? .21 : .24;

export function combatRange({ weapon, outcome }, shielded = false, own = null, foe = null) {
  const deep = foe ? Math.max(0, foe.front - surface("hit", false)) : 0;
  if (own?.style) return own.reach + strikeStep(weapon) + surface(outcome, shielded) + deep;
  if (deep) return combatRange({ weapon, outcome }, shielded) + deep;
  const guarded = outcome === "guarded";
  if (weapon === "bow") return guarded ? 2.89 : 2.6;
  if (weapon === "spear") return 2.12 + (guarded ? shielded ? .42 : .21 : 0);
  return .66 + strikeStep(weapon) + surface(outcome, shielded);
}

export function strikeMark(distance, own, head, outcome, shielded, front = 0) {
  const chest = head - (shielded ? .4 : outcome === "guarded" ? .14 : .28);
  return [Math.max(chest, Math.min(head, own - .42)), distance - surface(outcome, shielded) - Math.max(0, front - surface("hit", false))];
}

export function combatJoints(id, stance, held, mounts = [], weapon) {
  const shield = mounts.includes("Forearm.L"), armed = !!weapon;
  weapon ??= mounts.includes("Hand.L") ? "bow" : mounts.some(key => key.endsWith("-spear"))
    ? "spear" : shield ? "shield" : "unarmed";
  const bow = weapon === "bow", spear = weapon === "spear";
  const level = +(spear && armed);
  held ||= mounts.includes("Grip");
  const load = stance === "threaten", guard = stance === "guard";
  const [tip, swing, dip, upper, lower, off, elbow, wings, bend, push] =
    bow && (load || stance === "attack") ? [3, -37, -3, 64, 153, 86, 103, 16, 9, 0] :
    spear && load ? [-6, -29, 5, -22, 88, 39, 104, 12, 16, -6] :
    spear && stance === "attack" ? [26, 35, -18, 89, 95, 5, 73, 10, 16, 9] :
    stances[stance];
  const body = [tip, swing, dip, bend, push];
  const pip = id === "moth";
  const strike = stance === "attack";
  const spirit = pip || id === "keeper";
  const hit = stance === "hit" && !spirit;
  const box = spirit ? null : hit ? fists[shield ? "jolt" : "fold"] : bow || spear ? null : fists[stance];
  const [lean, twist, nod, knees, shift, square] = box?.body ?? [...body, 0];
  const punch = strike && !bow && !spear;
  const braced = stance !== "beaten" && (stance !== "hit" || hit);

  const [thigh, shin] = legs[id] ?? legs.vale;
  const height = thigh + shin;
  const tilt = shift * rad * (id === "keeper" ? 0.76 : 1);
  const drop = height * (Math.cos(knees * rad) * Math.cos(tilt) - 1);
  const pose = {
    weapon, shield, level, loose: +(bow && strike), thrust: +strike, block: guard ? 1 : hit ? .55 : 0, load: +load, bind: +hit,
    draw: +(bow && load), release: bow && strike ? 1 : -1, aim: +(bow && (load || strike)),
    reach: spirit ? +punch : +braced,
    Hips: [0, square, 0, drop, height * Math.sin(tilt)],
    Feet: [...(box?.feet ?? (spirit || stance === "beaten" ? [0, 0] : [.15, -.15])), 0],
    Chest: [lean, twist, 0],
    Head: [nod, box ? -.86 * (twist + square) : -twist * 0.63, 0],
    "UpperArm.R": [-upper - lean, 0, strike ? 19 : -6],
    "Forearm.R": [
      upper - lower + (pip ? 132 : id === "vale" ? 27 : 10),
      pip ? 42 : strike ? 7 : 0,
      0,
    ],
    "UpperArm.L": [-off - lean, 0, 0],
    "Forearm.L": [held ? 0 : off - elbow + (pip ? 77 : 38), 0, 0],
    "Hand.R": [strike && id === "vale" ? -36 : 0, 0, strike && pip ? 26 : 0],
    "Wing.L": [0, -wings, wings * 0.31],
    "Wing.R": [0, wings, -wings * 0.31],
    "Feeler.L": [nod, 0, -wings * 0.33],
    "Feeler.R": [nod, 0, wings * 0.33],
  };
  if (box || spirit) {
    const { right, elbow, left } = box ?? fists.attack;
    if (!bow && !spear) Object.assign(pose, { FistR: right, ElbowR: elbow });
    if (box && !bow && !shield && !held) pose.FistL = left;
  }
  if (braced && mounts.includes("Hand.R"))
    pose["Hand.R"][0] = (strike ? 18 : 8) - lean - pose["UpperArm.R"][0] - pose["Forearm.R"][0];
  const target = { id, held, stance };
  targets.set(pose, target);
  return balance(pose, target);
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
    if (target && beat.kind === "attack" && beat.outcome === "guarded")
      return cue("guard", timing.telegraph);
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
  if (phase === "resolve" && beat.kind === "attack" && target && beat.outcome !== "guarded")
    return { ...cue("ready", timing.back * 1.5), hold: .3 };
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
  const { hold = 0 } = cue;
  const t = Math.max(0, ((now - cue.start) / cue.duration - hold) / (1 - hold));
  const target = targets.get(cue.to);
  const stance = target?.stance;
  const attack = stance === "attack";
  const recoil = stance === "hit";
  const settle = stance === "ready";
  const accent = Math.sin(Math.max(0, t) * Math.PI) ** 2;
  const bow = cue.to.weapon === "bow";
  const spear = cue.to.weapon === "spear";
  const drive = smooth(Math.min(1, t / (attack ? .88 : 1)));
  const pose = { weapon: cue.to.weapon, shield: cue.to.shield, mark: cue.to.mark };
  for (const name of channels) {
    if (cue.to[name] === undefined) continue;
    const from = cue.from?.[name] ?? 0;
    const blend = name === "draw" && attack ? smooth(Math.min(1, t / .28)) :
      name === "thrust" && settle ? smooth(Math.min(1, t / .74)) : drive;
    pose[name] = from + (cue.to[name] - from) * blend;
  }
  pose.release = bow && attack ? Math.max(0, (t - .12) / .88) : -1;
  if (bow && attack) pose.loose = smooth(Math.min(1, pose.release * 5));

  for (const [bone, angles] of Object.entries(cue.to)) {
    if (!Array.isArray(angles) || bone === "mark" || (target && /^(Thigh|Shin|Foot)/.test(bone))) continue;
    let phase = t;
    if (bone === "Hips") phase += accent * (recoil ? -0.1 : 0.17);
    if (/^(Forearm|Hand|UpperArm|Fist)/.test(bone))
      phase -= accent * (attack ? 0.2 : settle ? 0.18 : 0.09);
    if (/^(Head|Wing|Feeler)/.test(bone))
      phase -= accent * (recoil || settle ? 0.22 : 0.09);
    const mix = phase * phase * (3 - 2 * phase);
    pose[bone] = angles.map(
      (v, i) => mix * v + (1 - mix) * (cue.from?.[bone]?.[i] ?? (/^(Fist|Elbow|Feet)/.test(bone) ? v : 0)),
    );
  }
  if (!target) return pose;
  if (pose.Feet && (attack || settle || recoil)) pose.Feet[2] += (attack ? .06 : .03) * accent;
  if (bow && attack) {
    pose.Chest[1] -= 5 * accent;
    pose.Head[0] += 2 * accent;
  } else if (attack) {
    pose.Chest[1] -= (spear ? 8 : 14) * accent;
    pose["Forearm.R"][0] -= 25 * accent;
    pose.Head[0] -= 9 * accent;
  } else if (settle) {
    pose["Forearm.R"][0] += 19 * accent;
    pose.Head[0] += 7 * accent;
  } else if (stance === "guard") {
    if (cue.impact) pose.bind = Math.sin(t * Math.PI / 2);
    pose.Chest[0] -= (cue.impact ? 13 : 5) * accent;
  }
  return balance(pose, target);
}
