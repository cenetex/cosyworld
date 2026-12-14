let standing;

export function blendTrack(a, b, x) {
  const quaternion = a.length === 4;
  const flip =
    quaternion && a.reduce((v, q, i) => v + q * b[i], 0) < 0 ? -1 : 1;
  const result = Array.from(a, (v, i) => v + x * (b[i] * flip - v));
  if (quaternion) {
    const length = Math.hypot(...result);
    for (let i = 0; i < 4; i++) result[i] /= length;
  }
  return result;
}

function track(data, width, duration) {
  const count = data.length / width;
  return (seconds) => {
    const f = Math.min(count - 1, (seconds * (count - 1)) / duration);
    const i = Math.min(count - 2, Math.floor(f)),
      k = i * width;
    return blendTrack(
      data.subarray(k, k + width),
      data.subarray(k + width, k + 2 * width),
      f - i,
    );
  };
}

function compile(records) {
  const clips = new Map();
  for (const { name, extras, tracks, duration } of records) {
    const channels = new Map();
    let weights;
    for (const { node, path, data, width } of tracks) {
      const sample = track(data, width, duration);
      if (path === "weights") weights = sample;
      else {
        if (!channels.has(node)) channels.set(node, {});
        channels.get(node)[path] = sample;
      }
    }
    if (!weights) throw Error("Missing expression track for " + name);
    clips.set(name, { ...extras, duration, channels, weights });
  }
  return clips;
}

function uniformTime(times, duration) {
  if (
    !(duration > 0) ||
    times.length < 2 ||
    !times.every(
      (t, i) => Math.abs(t - (i * duration) / (times.length - 1)) < 1e-5,
    )
  )
    throw Error("Expected evenly sampled traveller motion");
}

const jointNames =
  "Root Hips Coat.L Coat.R Spine Chest Neck Head UpperArm.L Forearm.L Hand.L LampSocket UpperArm.R Forearm.R Hand.R Thigh.L Shin.L Foot.L Thigh.R Shin.R Foot.R";
const targets =
  "Smile.R Smile.L LipPress CheekLift Brow.R Brow.L SideEye Blink.R Blink.L Grip.L";
export function motionLibrary(
  { animations, skins, nodes, accessors },
  floats,
  body,
  bind,
) {
  const { joints } = skins[0];
  const core = joints.slice(0, 21);
  if (
    joints.length < 21 ||
    joints.length > 48 ||
    bind.length !== 16 * joints.length ||
    body.extras.targetNames.join(" ") !== targets ||
    core.map((i) => nodes[i].name).join(" ") !== jointNames ||
    joints.some((id, i) =>
      nodes[id].children?.some(
        (child) => joints.includes(child) && joints.indexOf(child) <= i,
      ),
    )
  )
    throw Error("Incompatible traveller rig");
  const layout = core.map((i) => {
    const { name, translation, rotation, children } = nodes[i];
    return [
      i,
      name,
      translation,
      rotation,
      (children ?? []).filter((child) => core.includes(child)),
    ];
  });
  const signature = JSON.stringify([
    layout,
    Array.from(bind.subarray(0, 21 * 16)),
  ]);
  const records = animations.map(({ name, extras, samplers, channels }) => {
    const duration = accessors[samplers[0].input].max[0];
    if (extras?.cue !== undefined && !(extras.cue > 0 && extras.cue < duration))
      throw Error("Invalid traveller contact cue");
    const tracks = channels.map(({ target: { node, path }, sampler }) => {
      const { input, output, interpolation = "LINEAR" } = samplers[sampler];
      const times = floats(input, 1);
      uniformTime(times, duration);
      const width = { rotation: 4, translation: 3, weights: 10 }[path];
      if (
        !width ||
        interpolation !== "LINEAR" ||
        !nodes[node] ||
        (path !== "weights" && !joints.includes(node))
      )
        throw Error("Incompatible traveller motion track");
      const data = floats(output, path === "weights" ? 1 : width);
      if (data.length !== times.length * width || !data.every(Number.isFinite))
        throw Error("Invalid traveller key count");
      return { node, path, data, width };
    });
    return { name, extras, tracks, duration };
  });
  if (!records.some((c) => c.name === "Walk")) return compile(records);
  const key = JSON.stringify([
    signature,
    records.map(({ name, extras, tracks, duration }) => [
      name,
      extras,
      duration,
      tracks.map(({ node, path, data }) => [node, path, data.length]),
    ]),
  ]);
  const values = records.flatMap((c) => c.tracks);
  if (
    standing?.key === key &&
    values.every(({ data }, i) => {
      const other = standing.values[i].data;
      return data.every((v, j) => v === other[j]);
    })
  )
    return standing.clips;
  for (const t of values) t.data = t.data.slice();
  const clips = compile(records);
  standing = { key, values, clips };
  return clips;
}

const clamp = (v) => Math.max(-1, Math.min(1, v ?? 0));
function rotate([x, y, z, w], a, b, c) {
  const d = Math.sqrt(1 - a * a - b * b - c * c);
  return [
    w * a + x * d + y * c - z * b,
    w * b + y * d + z * a - x * c,
    w * c + z * d + x * b - y * a,
    w * d - x * a - y * b - z * c,
  ];
}
export function performanceLayer(face, controls, rolling) {
  const gaze = clamp(controls.gaze);
  const pitch = clamp(controls.pitch) * -0.5;
  const open = controls.anime ? Math.sin(controls.angle ?? 0) : 0;
  const accent = Math.max(0, clamp(controls.accent));
  const gesture = clamp(controls.gesture);
  const perform = rolling ? 0 : Math.max(0, clamp(controls.perform));
  for (const i of [0, 1]) {
    face[i] = Math.max(face[i], clamp(controls.smile));
    face[7 + i] = Math.max(face[7 + i], clamp(controls.blink));
  }
  if (accent) {
    face[0] = Math.max(face[0], accent);
    face[3] = Math.max(face[3], 0.7 * accent);
    face[5] = Math.max(face[5], 0.92 * accent);
  }
  face[7] = Math.max(face[7], clamp(controls.wink));
  face[6] = clamp(face[6] + 0.45 * clamp(controls.eye ?? gaze));
  if (controls.anime && controls.portraitWeights?.length === 9)
    for (let i = 0; i < 9; i++) face[i] = clamp(controls.portraitWeights[i]);
  face[9] *= controls.handsFree ? 0 : 1 - perform;
  return ({ name: bone, rotation: rest }, q) => {
    if (bone === "Head")
      return rotate(
        q,
        gesture * 0.059 + pitch,
        gaze * 0.126,
        -gesture * 0.032 - 0.034 * accent,
      );
    if (!perform) return q;
    if (bone === "Chest") return rotate(q, -0.03 * perform, 0.072 * perform, 0);
    if (bone === "UpperArm.L")
      return blendTrack(
        q,
        rotate(rest, -0.11 - 0.046 * open, 0, -0.04 + 0.025 * open),
        perform,
      );
    if (bone === "Forearm.L")
      return blendTrack(q, rotate(rest, 0, 0.07 + 0.038 * open, 0.07), perform);
    if (bone === "Hand.L") return blendTrack(q, rest, perform);
    return q;
  };
}
