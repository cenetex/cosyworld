import { breather } from "./shore-terrain.mjs";
import { sculptDrapery } from "./render/drapery.mjs";
import { hangingCloth, secondaryMotion } from "./render/secondary.mjs";
import { bendJoint } from "./shore-combat.mjs";
import { foldSkirt, restPose } from "./shore-rest.mjs";
import { faceWear, noseRows, portraitEnd, portraitView, shapePortrait } from "./render/face-view.mjs";
import { panelEnds, portraitInk, plateHead } from "./render/portrait-ink.mjs";
import { jawHinge } from "./render/jaw.mjs";
import { beardSpans, laneCoordinates, panels } from "./render/fiber-paths.mjs";
import { garmentWear } from "./render/garment-wear.mjs";
import { wrapKit } from "./shore-wraps.mjs";
import { armRest, handMotion, handShapes } from "./shore-hands.mjs";
import { cross, dot } from "./math.mjs";

// The models bake a different shade into each hair lock. Under flat cel
// bands that reads as a pile of light and dark shards, so pull every lock of
// one hair group (scalp, beard, brows) nearly all the way to the group's mean.
function evenHair(colors, fibers, amount = 0.9) {
  const count = fibers.length / 4, size = colors.length / count;
  const groups = new Map();
  for (let i = 0; i < count; i++) {
    const w = fibers[4 * i + 3];
    if (w <= 0) continue;
    let g = groups.get(w);
    if (!g) groups.set(w, (g = { sum: new Float64Array(size), n: 0 }));
    for (let c = 0; c < size; c++) g.sum[c] += colors[size * i + c];
    g.n++;
  }
  for (let i = 0; i < count; i++) {
    const g = groups.get(fibers[4 * i + 3]);
    if (!g) continue;
    for (let c = 0; c < size; c++)
      colors[size * i + c] += amount * (g.sum[c] / g.n - colors[size * i + c]);
  }
}

function evenSkin(colors, size) {
  const tones = new Map();
  const end = Math.min(panelEnds.skin, colors.length / size);
  for (let i = 0; i < end; i++) {
    const key = Math.round(50 * colors[size * i]) + "," + Math.round(50 * colors[size * i + 1]);
    const tone = tones.get(key) ?? { first: i, n: 0 };
    tone.n++;
    tones.set(key, tone);
  }
  const { first } = [...tones.values()].reduce((a, b) => (b.n > a.n ? b : a), { first: 0, n: 0 });
  const main = [0, 1, 2].map(c => colors[size * first + c]);
  for (let i = 0; i < colors.length / size && i < panelEnds.lids; i++) {
    if (i === end) i = Math.max(end, panelEnds.eyes);
    const depth = colors[size * i + 1] / Math.max(1e-4, main[1]);
    const pull = 0.92 * Math.min(1, Math.max(0, (depth - 0.3) / 0.25));
    for (let c = 0; c < 3; c++) colors[size * i + c] += pull * (main[c] - colors[size * i + c]);
  }
}

const attributes = ["POSITION", "NORMAL", "COLOR_0", "JOINTS_0", "WEIGHTS_0", "TEXCOORD_0"];
const identity = [0, 0, 0, 1];
const coatSwing = .4;
const zero = [0, 0, 0];
const unit = [1, 1, 1];

const local = new Float64Array(16), copy = new Float32Array(16);
function transform([x, y, z, w], [a, b, c], [u, v, s], out = new Float64Array(16)) {
  out[0] = u * (1 - 2 * (y*y + z*z)); out[1] = u * 2 * (x*y + z*w); out[2] = u * 2 * (x*z - y*w);
  out[4] = v * 2 * (x*y - z*w); out[5] = v * (1 - 2 * (x*x + z*z)); out[6] = v * 2 * (y*z + x*w);
  out[8] = s * 2 * (x*z + y*w); out[9] = s * 2 * (y*z - x*w); out[10] = s * (1 - 2 * (x*x + y*y));
  out[3] = out[7] = out[11] = 0;
  out[12] = a; out[13] = b; out[14] = c; out[15] = 1;
  return out;
}

function product(a, b, out, offset = 0) {
  for (let i = 0; i < 16; i++) {
    const r = i % 4, c = i - r;
    out[offset + i] = a[r]*b[c] + a[r+4]*b[c+1] + a[r+8]*b[c+2] + a[r+12]*b[c+3];
  }
}

const delta = (a, b) => a.map((v, i) => v - b[i]);
const direction = v => {
  const length = Math.max(1e-7, Math.hypot(...v));
  return v.map(x => x / length);
};
const position = m => [m[12], m[13], m[14]];

function aim(matrix, from, to) {
  const a = direction(from), b = direction(to);
  const axis = cross(a, b), divisor = 1 + dot(a, b);
  if (divisor < 1e-6) return;
  for (let i = 0; i < 12; i += 4) {
    const turn = cross(axis, matrix.subarray(i, i + 3));
    const bend = cross(axis, turn);
    for (let j = 0; j < 3; j++) matrix[i+j] += turn[j] + bend[j] / divisor;
  }
}

const wristFree = Math.PI * 7 / 18, wristGive = Math.PI / 18;

function armPoints(ids, names) {
  if (!ids) return undefined;
  const arm = names.map(name => /^(UpperArm|Forearm|Hand|Fingers|Tips|Thumb)\./.test(name));
  return Uint8Array.from({ length: ids.length / 4 }, (_, i) => +arm[ids[4 * i]]);
}

function palmLine(m, positions, ids, joint) {
  const sum = [0, 0, 0];
  let count = 0;
  for (let i = 0; i < positions.length / 3; i++) if (ids[4 * i] === joint) {
    count++;
    for (let k = 0; k < 3; k++) sum[k] += positions[3 * i + k];
  }
  return count && [0, 1, 2].map(i => m[i] * sum[0] / count + m[4 + i] * sum[1] / count + m[8 + i] * sum[2] / count + m[12 + i]);
}

function easeWrist(hand, line, straight) {
  const forward = direction(line);
  const palm = direction([0, 1, 2].map(i => hand[i] * straight[0] + hand[4 + i] * straight[1] + hand[8 + i] * straight[2]));
  const bend = Math.acos(Math.max(-1, Math.min(1, dot(forward, palm))));
  if (bend <= wristFree) return false;
  const side = direction(palm.map((v, i) => v - forward[i] * dot(forward, palm)));
  const angle = wristFree + wristGive * (1 - Math.exp((wristFree - bend) / wristGive));
  aim(hand, palm, forward.map((v, i) => v * Math.cos(angle) + side[i] * Math.sin(angle)));
  return true;
}

function ladderPose({ height, pitch, weight, carrying, lean = .32, top = 8 }) {
  const step = height / pitch;
  const sway = Math.cos(Math.PI * step), bow = lean / .32;
  const angles = {
    Hips: [0, 0, 0, -.035 * weight, .045 * weight],
    Spine: [34 * bow * weight, -6 * sway * weight, 0],
    Head: [-46 * bow * weight, 0, 0],
  };
  if (carrying) angles["UpperArm.L"] = [-34 * weight, 0, 0];
  const closed = handShapes.grip.map(v => v * weight);
  angles["Grasp.R"] = closed;
  if (!carrying) angles["Grasp.L"] = closed;
  function goal(side, hand) {
    const phase = step - (hand ? .33 : 0);
    const offset = (side > 0) === hand ? 1 : 0;
    const rung = 2 * Math.floor((phase - offset) / 2) + offset;
    const u = Math.min(1, phase - rung);
    const start = Math.min(top, rung + (hand ? 5 : 0));
    const span = Math.min(2, top - start);
    const lift = span ? Math.sin(Math.PI * u) ** 2 : 0;
    const y = (start + span * u * u * (3 - 2 * u)) * pitch - height;
    const z = .22 + lean * y - .105 * lift;
    if (hand) {
      const release = Math.min(1, Math.max(0, (y - .56) / .38));
      return { target: [side * .205, y, z], weight: weight * release };
    }
    return { target: [side * .115, y + .1, z - .125], weight, pole: [side * .25, 0, .2] };
  }
  return { angles, goal, carrying };
}

const leaning = (base, extra) => {
  const all = { ...base };
  for (const [bone, angles] of Object.entries(extra)) all[bone] = angles.map((v, i) => v + (base?.[bone]?.[i] ?? 0));
  return all;
};

function stepPose({ weight, grade }) {
  const up = Math.max(0, grade), down = Math.max(0, -grade);
  return { Spine: [(9 * up - 2 * down) * weight, 0, 0], Head: [(8 * down - 4 * up) * weight, 0, 0] };
}

const ball = .1, flat = new Float32Array(12);

function restFoot(m, positions, ids, joint, scale) {
  const basis = new Float32Array(12);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) basis[4 * i + j] = m[4 * j + i] * scale;
  const ankle = [0, 1, 2].map(j => -(m[12] * m[4 * j] + m[13] * m[4 * j + 1] + m[14] * m[4 * j + 2]));
  let count = 0, x = 0, z = 0, low = Infinity;
  for (let i = 0; i < positions.length / 3; i++) if (positions[3 * i + 1] < .028 && ids[4 * i] === joint) {
    count++;
    x += positions[3 * i];
    z += positions[3 * i + 2];
    low = Math.min(low, positions[3 * i + 1]);
  }
  return count ? { basis, ankle: [ankle[0] - x / count, ankle[1] - low, ankle[2] - z / count].map(v => v * scale) } : null;
}

function flatFoot(rest, { yaw, pitch }, out) {
  const c = Math.cos(yaw), s = Math.sin(yaw), a = Math.cos(pitch), b = Math.sin(pitch);
  for (let i = 0; i < 12; i += 4) {
    const x = rest[i], y = rest[i + 1] * a - rest[i + 2] * b, z = rest[i + 1] * b + rest[i + 2] * a;
    out[i] = x * c + z * s;
    out[i + 1] = y;
    out[i + 2] = z * c - x * s;
  }
  return out;
}

function reachFor(shoulder, elbow, hand, { target, weight, pole: preferred }, update, sign) {
  const origin = position(shoulder);
  const upper = delta(position(elbow), origin);
  const lower = delta(hand, position(elbow));
  const goal = hand.map((v, i) => v + (target[i] - v) * weight);
  const line = delta(goal, origin), axis = direction(line);
  const a = Math.hypot(...upper), b = Math.hypot(...lower);
  const distance = Math.max(1e-5, Math.min(a+b, Math.hypot(...line)));
  const along = (a*a - b*b + distance*distance) / (2*distance);
  const bend = Math.sqrt(Math.max(0, a*a - along*along));
  const pole = upper.map((v, i) => v * (1-weight) + (preferred ?? [sign*0.13,-0.24,0])[i] * weight);
  const side = direction(pole.map((v, i) => v - axis[i] * dot(axis, pole)));
  aim(shoulder, upper, axis.map((v, i) => v * along + side[i] * bend));
  const moved = update(true);
  aim(elbow, delta(moved, position(elbow)), delta(goal, position(elbow)));
  update(false);
}

function blend(a, b, t, rotation, out = new Array(a.length)) {
  let left = 1 - t, right = t;
  if (rotation) {
    const dot = a[0]*b[0] + a[1]*b[1] + a[2]*b[2] + a[3]*b[3];
    if (Math.abs(dot) < 0.9995) {
      const angle = Math.acos(Math.abs(dot));
      left = Math.sin(left * angle) / Math.sin(angle);
      right = Math.sin(right * angle) / Math.sin(angle);
    }
    if (dot < 0) right *= -1;
  }
  for (let i = 0; i < a.length; i++) out[i] = a[i] * left + b[i] * right;
  if (rotation) {
    const length = Math.hypot(out[0], out[1], out[2], out[3]);
    for (let i = 0; i < 4; i++) out[i] /= length;
  }
  return out;
}

function motion(data, floats) {
  const clips = new Map();
  for (const animation of data.animations ?? []) {
    const tracks = data.nodes.map(() => ({}));
    let duration = 0;
    for (const { target: { node, path }, sampler } of animation.channels) {
      const { input, output } = animation.samplers[sampler];
      const times = floats(input), values = floats(output);
      const size = values.length / times.length;
      const outs = path === "weights" ? [] : [new Float64Array(size), new Float64Array(size)];
      let flip = 0;
      duration = Math.max(duration, times.at(-1));
      tracks[node][path] = (t) => {
        const i = Math.min(times.length - 2, Math.floor(t / times.at(-1) * (times.length - 1)));
        const x = Math.max(0, Math.min(1, (t - times[i]) / (times[i + 1] - times[i])));
        const start = i * size;
        return blend(values.subarray(start, start + size),
          values.subarray(start + size, start + 2 * size), x, path === "rotation", outs[flip ^= 1]);
      };
    }
    clips.set(animation.name, { ...animation.extras, duration, tracks });
  }
  return clips;
}

async function surface(gl, bytes, image) {
  if (!image) {
    const texture = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE,
      new Uint8Array([255, 255, 255, 255]));
    return texture;
  }
  const bitmap = await createImageBitmap(new Blob([bytes], { type: image.mimeType }), {
    premultiplyAlpha: "none", colorSpaceConversion: "none",
  });
  const texture = gl.createTexture();
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.SRGB8_ALPHA8, gl.RGBA, gl.UNSIGNED_BYTE, bitmap);
  bitmap.close();
  gl.generateMipmap(gl.TEXTURE_2D);
  return texture;
}

export async function shoreRig(gl, buffer, visitPart, height) {
  const length = new DataView(buffer).getUint32(12, true);
  const data = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 20, length)));
  const { nodes, meshes, images, accessors, bufferViews } = data;
  if (meshes[0].primitives.some(p => p.attributes._FIBER !== undefined)) buffer = buffer.slice(0);
  const offset = ({ bufferView, byteOffset }) =>
    28 + length + (bufferViews[bufferView].byteOffset ?? 0) + (byteOffset ?? 0);
  const bytes = (view) => new Uint8Array(buffer, offset(view), bufferViews[view.bufferView].byteLength);
  const floats = (index) => {
    const acc = accessors[index];
    const channels = { SCALAR: 1, VEC3: 3, VEC4: 4, MAT4: 16 };
    return new Float32Array(buffer, offset(acc), acc.count * channels[acc.type]);
  };
  const image = images?.[0];
  const texture = await surface(gl, image && bytes(image), image);
  const clips = motion(data, floats);
  if (clips.has("Pond Idle")) clips.set("Idle", clips.get("Pond Idle"));
  const { joints = [], inverseBindMatrices } = data.skins?.[0] ?? {};
  const bind = joints.length ? floats(inverseBindMatrices) : null;
  const skin = new Float32Array(joints.length * 16);
  const hang = hangingCloth(data, skin);
  const secondary = data.skins?.[0] ? secondaryMotion(data, skin, hang) : () => {};
  const gait = data.skins?.[0]?.extras?.motion;
  const wheels = gait?.wheelContacts;
  const handle = gait?.grip ?? (wheels && { socket: "LampSocket", handleHeight: 0.273 });
  const grip = nodes.findIndex(node => node.name === (handle?.socket ?? "LampGrip"));
  const [left, right] = ["L", "R"].map(side =>
    ["UpperArm", "Forearm", "Hand"].map(name => nodes.findIndex(node => node.name === name+"."+side)));
  const named = Object.fromEntries(["Head", "Chest", "Forearm.L", "Forearm.R", "Hand.L", "Hand.R", "Hold.R"]
    .map(name => [name, nodes.findIndex(node => node.name === name)]));
  const wrists = [left, right].flatMap(([, elbow, hand]) => {
    const joint = joints.indexOf(hand);
    if (joint < 0) return [];
    const { POSITION, JOINTS_0 } = meshes[0].primitives[0].attributes;
    const straight = palmLine(bind.subarray(16 * joint, 16 * joint + 16), floats(POSITION), bytes(accessors[JOINTS_0]), joint);
    return straight ? [{ elbow, hand, straight }] : [];
  });
  const legs = ["L", "R"].map(side =>
    ["Thigh", "Shin", "Foot"].map(name => nodes.findIndex(node => node.name === name+"."+side)));
  const scale = height ? height / accessors[meshes[0].primitives[0].attributes.POSITION].max[1] : 1;
  const rootScale = scale === 1 ? null : transform(identity, zero, [scale, scale, scale]);
  const mesh = nodes.findIndex(node => node.mesh === 0);
  const world = nodes.map(() => new Float32Array(16));
  const flats = legs.map((leg, i) => {
    const joint = joints.indexOf(leg[2]);
    if (joint < 0) return null;
    const { POSITION, JOINTS_0 } = meshes[0].primitives[0].attributes;
    return restFoot(bind.subarray(16 * joint, 16 * joint + 16), floats(POSITION), bytes(accessors[JOINTS_0]), joint, scale);
  });
  function tread({ weight, feet }, limb) {
    const goals = feet.map(({ at, yaw, pitch }, i) => {
      if (!flats[i]) return null;
      const [x, y, z] = flats[i].ankle, c = Math.cos(pitch), s = Math.sin(pitch), front = z - ball;
      const h = y * c - front * s, d = ball + y * s + front * c;
      return { target: [at[0] + x * Math.cos(yaw) + d * Math.sin(yaw), at[1] + h, at[2] + d * Math.cos(yaw) - x * Math.sin(yaw)], weight, pole: [(i ? -.12 : .12) + Math.sin(yaw), 0, Math.cos(yaw)] };
    });
    let drop = 0;
    for (const [i, goal] of goals.entries()) if (goal) {
      const [hip, knee, ankle] = legs[i].map(joint => position(world[joint]));
      const long = .985 * (Math.hypot(...delta(knee, hip)) + Math.hypot(...delta(ankle, knee)));
      const across = Math.min(long, Math.hypot(goal.target[0] - hip[0], goal.target[2] - hip[2]));
      drop = Math.max(drop, hip[1] - goal.target[1] - Math.sqrt(long ** 2 - across ** 2));
    }
    for (const m of world) m[13] -= drop * weight;
    for (const [i, goal] of goals.entries()) if (goal) {
      const foot = world[legs[i][2]], loose = foot.slice(0, 12);
      limb(legs[i], goal, () => foot, i ? -1 : 1);
      flatFoot(flats[i].basis, feet[i], flat);
      for (let k = 0; k < 12; k++) foot[k] = loose[k] + (flat[k] - loose[k]) * weight;
    }
  }
  const morphs = [], portrait = {}, worn = [];
  const looks = meshes[0].extras?.appearance;
  let lastWeights, lastView, lastJaw = 0, fold, frame, hinge = null, hidden = null, wrapped = null, redress = false;
  const buffers = [], anchorArrays = [];
  function allocate() {
    const buffer = gl.createBuffer();
    buffers.push(buffer);
    return buffer;
  }

  const dirty = new Map();
  function update({ gpu, full, mirror }, start, values) {
    full.set(values, start / full.BYTES_PER_ELEMENT);
    dirty.set(gpu, full);
    mirror?.(start, values);
  }

  function anchorArray(a, slotGroups, ids) {
    const vao = gl.createVertexArray();
    anchorArrays.push(vao);
    gl.bindVertexArray(vao);
    for (const location of [0, 3, 4]) {
      const acc = accessors[a[attributes[location]]];
      if (!acc) continue;
      const size = +acc.type.at(-1);
      const Type = {5121: Uint8Array, 5123: Uint16Array, 5126: Float32Array}[acc.componentType];
      const source = new Type(buffer, offset(acc), acc.count * size);
      const packed = new Type(ids.length * size);
      const gpu = allocate();
      function gather(first, values) {
        let lo = 0;
        while (lo < ids.length && ids[lo] < first) lo++;
        let hi = lo;
        while (hi < ids.length && ids[hi] < first + values.length / size) {
          const src = (ids[hi] - first) * size;
          for (let i = 0; i < size; i++) packed[hi*size+i] = values[src+i];
          hi++;
        }
        return [lo, hi];
      }
      gather(0, source);
      gl.bindBuffer(gl.ARRAY_BUFFER, gpu);
      gl.bufferData(gl.ARRAY_BUFFER, packed, gl.DYNAMIC_DRAW);
      gl.enableVertexAttribArray(location);
      gl.vertexAttribPointer(location, size, acc.componentType, !!acc.normalized, 0, 0);
      for (const group of slotGroups) {
        const slot = group[location];
        if (!slot) continue;
        const baseVertex = slot.baseVertex ?? 0;
        const prev = slot.mirror;
        slot.mirror = (start, values) => {
          prev?.(start, values);
          const stride = size * Type.BYTES_PER_ELEMENT;
          const [lo, hi] = gather(baseVertex + start / stride, values);
          if (lo < hi) dirty.set(gpu, packed);
        };
      }
    }
    gl.bindVertexArray(null);
    return vao;
  }

  function animateBuffer(faceSlot, bodySlot, index, name, targets, painted) {
    const base = floats(index);
    const deltas = targets.flatMap((target, key) => {
      const sparse = accessors[target[name]]?.sparse;
      if (!sparse) return [];
      const { indices, values, count } = sparse;
      const ArrayType = indices.componentType === 5121 ? Uint8Array : Uint16Array;
      const ids = new ArrayType(buffer, offset(indices), count);
      const delta = new Float32Array(buffer, offset(values), count * 3);
      return delta.some(value => value !== 0) ? [{ ids, delta, key }] : [];
    });
    const grip = targets.length - 1;
    for (const hand of [false, true]) {
      const group = deltas.filter(t => (t.key === grip) === hand);
      if (!group.length) continue;
      const face = painted && !hand;
      const slot = hand ? bodySlot : faceSlot;
      const baseVertex = slot.baseVertex ?? 0;
      const lo = face ? 0 : 3 * Math.min(...group.map(t => t.ids[0]));
      const hi = face ? 3 * portraitEnd : 3 * (1 + Math.max(...group.map(t => t.ids.at(-1))));
      const rest = base.subarray(lo, hi), points = new Float32Array(rest.length);
      if (face) portrait[name] = points;
      function blendRegion(weights) {
        points.set(rest);
        for (const { ids, delta, key } of group) {
          const w = weights[key];
          if (!w) continue;
          for (let i = 0; i < ids.length; i++) {
            const k = 3 * ids[i] - lo;
            for (let j = 0; j < 3; j++) points[k+j] += w * delta[3*i+j];
          }
        }
      }
      function upload() {
        update(slot, (lo - 3 * baseVertex) * 4, points);
      }
      morphs.push({ hand, blendRegion, upload });
    }
  }

  const blink = [0, 0], noseEdge = new Float32Array(2 * noseRows);
  function morph(weights, camera, jaw = 0) {
    blink[0] = weights.length >= 9 ? weights[7] : 0;
    blink[1] = weights.length >= 9 ? weights[8] : 0;
    const view = camera && portrait.POSITION && portraitView(skin, camera.turn, camera.ray);
    const grip = weights.length - 1;
    const sameHand = Math.abs((lastWeights ? lastWeights[grip] : 0) - weights[grip]) < 5e-4;
    const sameView = (!view && !lastView) ||
      (Boolean(view && lastView) && Math.abs(view.yaw - lastView.yaw) < 1e-3 && Math.abs(view.pitch - lastView.pitch) < 1e-3);
    const sameFace = Boolean(lastWeights) && !redress && sameView && Math.abs(jaw - lastJaw) < 5e-4 &&
      weights.every((w, i) => i === grip || Math.abs(w - lastWeights[i]) < 5e-4);
    for (const region of morphs)
      if (!(region.hand ? sameHand : sameFace)) region.blendRegion(weights);
    const shifted = fold || frame || hinge;
    if (!sameFace) {
      if (!view || !lastView || Math.abs(view.yaw - lastView.yaw) > 0.15) hidden = null;
      const shape = view && shapePortrait(portrait.POSITION, portrait.NORMAL, view, looks?.face, looks?.details?.some(d => d.endsWith("beard")), hidden);
      fold = shape?.fold;
      frame = shape?.frame;
      hidden = shape?.folded ?? null;
      if (shape) noseEdge.set(shape.nose);
      else noseEdge.fill(0);
      hinge = portrait.POSITION ? jawHinge(portrait.POSITION, jaw) : null;
      hinge?.face();
      lastJaw = jaw;
      if (portrait.POSITION) wrapped?.fit(portrait.POSITION);
    }
    for (const region of morphs)
      if (!(region.hand ? sameHand : sameFace)) region.upload();
    if ((fold || frame || hinge || shifted || redress) && !(sameFace && sameHand))
      for (const item of worn) {
        const { slot, start, rest, level, front, ear, side, framed, beard } = item;
        const points = item.spare ??= rest.slice(), seen = item.points ?? rest;
        points.set(rest);
        if (beard) hinge?.beard(points);
        else if (!ear && wrapped?.bare) points.forEach((_, i) => (points[i] = points[i % 3]));
        else {
          if (framed) frame?.(points, side, front);
          fold?.(points, level, front, ear);
        }
        let same = 0;
        while (same < points.length && points[same] === seen[same]) same++;
        if (same === points.length) continue;
        item.spare = item.points;
        item.points = points;
        update(slot, 12 * (start - (slot.baseVertex ?? 0)), points);
      }
    redress = false;
    if (!sameFace || !sameHand) {
      if (!lastWeights || lastWeights.length !== weights.length) lastWeights = new Float32Array(weights.length);
      if (!sameHand) lastWeights[grip] = weights[grip];
      if (!sameFace) {
        for (let i = 0; i < grip; i++) lastWeights[i] = weights[i];
        lastView = view ? { yaw: view.yaw, pitch: view.pitch } : null;
      }
    }
  }

  const skirts = [];
  const apron = nodes.some(node => node.name === "Apron.Thigh.L");
  const robe = meshes[0].extras?.appearance?.cut === "peplos" || !!data.skins?.[0]?.extras?.hang?.long;
  const parts = [], breathe = breather();
  for (const part of meshes[0].primitives) {
    await breathe();
    const a = part.attributes;
    const appearance = meshes[0].extras?.appearance;
    const fibre = accessors[a._FIBER];
    const fibers = fibre && new Int8Array(buffer, offset(fibre), 4 * fibre.count);
    const positions = floats(a.POSITION);
    const indices = accessors[part.indices];
    const rawIndices = new Uint16Array(buffer, offset(indices), indices.count);
    const embroidery = fibers && sculptDrapery({
      positions, normals: floats(a.NORMAL), colors: floats(a.COLOR_0), fibers, appearance,
      indices: rawIndices,
    });
    if (embroidery) await breathe();
    // Beards are built from body panels; hand the GPU a copy that marks them
    // as hair growing downwards, so they get the hair shader, not skin brush.
    let gpuFibers = fibers, whiskers = [];
    if (fibers && part.material === 0) {
      const beards = beardSpans({ indices: rawIndices, fibers, positions }, appearance);
      if (beards.length) gpuFibers = fibers.slice();
      whiskers = beards;
      for (const { start, size } of beards)
        for (let i = start; i < start + size; i++) gpuFibers.set([0, -127, 0, 1], 4 * i);
      if (a.COLOR_0 !== undefined) {
        evenHair(floats(a.COLOR_0), gpuFibers);
        evenSkin(floats(a.COLOR_0), floats(a.COLOR_0).length / (positions.length / 3));
      }
    }
    let details, lanes, wear = [];
    if (fibers) {
      const mesh = { indices: rawIndices, fibers: gpuFibers, positions };
      const spans = panels(mesh);
      lanes = laneCoordinates(mesh, spans);
      await breathe();
      if (part.material === 0) wear = faceWear(positions, panels(mesh, 3));
      if (part.material === 0 && a.COLOR_0 !== undefined && a.NORMAL !== undefined)
        for (const _ of garmentWear({ ...mesh, skin: appearance?.skin, limb: armPoints(accessors[a.JOINTS_0] && bytes(accessors[a.JOINTS_0]), joints.map(i => nodes[i].name)), normals: floats(a.NORMAL), colors: floats(a.COLOR_0) }, spans, lanes, portraitEnd)) await breathe();
      await breathe();
      const ink = portraitInk(positions, appearance?.hair, plateHead(appearance));
      await breathe();
      details = new Uint8Array(ink.length / 3 * 4);
      for (let i = 0, j = 0; i < ink.length; i += 3, j += 4) {
        details[j] = ink[i];
        details[j+1] = ink[i+1];
        details[j+2] = ink[i+2];
        details[j+3] = ({ old: 254, mature: 90 }[appearance?.age] ?? 0) + (appearance?.frame === "man");
      }
    }
    const vertexCount = positions.length / 3;
    let split = null;
    if (fibers && part.targets && part.material === 0 && vertexCount > portraitEnd) {
      const gripTarget = accessors[part.targets.at(-1)?.POSITION]?.sparse;
      const gripIds = gripTarget && new (gripTarget.indices.componentType === 5121 ? Uint8Array : Uint16Array)(
        buffer, offset(gripTarget.indices), gripTarget.count);
      if (!gripIds || gripIds.every(id => id >= portraitEnd)) {
        let faceCount = 0, bodyCount = 0, cross = false;
        for (let i = 0; i < rawIndices.length; i += 3) {
          const x = rawIndices[i], y = rawIndices[i + 1], z = rawIndices[i + 2];
          const fx = x < portraitEnd, fy = y < portraitEnd, fz = z < portraitEnd;
          if (fx && fy && fz) faceCount += 3;
          else if (!fx && !fy && !fz) bodyCount += 3;
          else { cross = true; break; }
        }
        if (!cross && faceCount > 0 && bodyCount > 0) {
          const faceOrder = new Uint16Array(faceCount), bodyOrder = new Uint16Array(bodyCount);
          let fi = 0, bi = 0;
          for (let i = 0; i < rawIndices.length; i += 3) {
            const x = rawIndices[i], y = rawIndices[i + 1], z = rawIndices[i + 2];
            if (x < portraitEnd) {
              faceOrder[fi++] = x; faceOrder[fi++] = y; faceOrder[fi++] = z;
            } else {
              bodyOrder[bi++] = x - portraitEnd; bodyOrder[bi++] = y - portraitEnd; bodyOrder[bi++] = z - portraitEnd;
            }
          }
          split = { faceOrder, bodyOrder };
        }
      }
    }
    function buildVao(startVertex, count, order, elementData) {
      const vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      const slots = [];
      if (fibers) {
        const bind = (slot, data, size, type, normalized = false) => {
          gl.bindBuffer(gl.ARRAY_BUFFER, allocate());
          gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
          gl.enableVertexAttribArray(slot);
          gl.vertexAttribPointer(slot, size, type, normalized, 0, 0);
        };
        bind(6, (embroidery ?? positions).subarray(3 * startVertex, 3 * (startVertex + count)), 3, gl.FLOAT);
        bind(7, details.subarray(4 * startVertex, 4 * (startVertex + count)), 4, gl.UNSIGNED_BYTE);
        bind(8, gpuFibers.subarray(4 * startVertex, 4 * (startVertex + count)), 4, gl.BYTE, true);
        bind(9, lanes.subarray(4 * startVertex, 4 * (startVertex + count)), 4, gl.BYTE, true);
      }
      attributes.forEach((name, location) => {
        const index = part.attributes[name];
        if (index === undefined) return;
        const acc = accessors[index], gpu = allocate();
        const size = +acc.type.at(-1);
        const Type = {5121: Uint8Array, 5123: Uint16Array, 5126: Float32Array}[acc.componentType];
        const raw = new Type(buffer, offset(acc), acc.count * size);
        const slice = count === acc.count && startVertex === 0
          ? raw : raw.subarray(startVertex * size, (startVertex + count) * size);
        const morph = part.targets && location < 2;
        const skirt = (apron || robe) && (!split || startVertex >= portraitEnd) && (location === 0 || location === 3);
        const dynamic = morph || skirt;
        const full = dynamic ? slice.slice() : null;
        slots[location] = { gpu, full, baseVertex: startVertex };
        gl.bindBuffer(gl.ARRAY_BUFFER, gpu);
        gl.bufferData(gl.ARRAY_BUFFER, full ?? slice, dynamic ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW);
        gl.enableVertexAttribArray(location);
        gl.vertexAttribPointer(location, size, acc.componentType, !!acc.normalized, 0, 0);
      });
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, allocate());
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, elementData, gl.STATIC_DRAW);
      gl.bindVertexArray(null);
      return { vao, slots, indices: { count: order.length, componentType: indices.componentType }, vertexOffset: startVertex };
    }
    const built = split
      ? [
          buildVao(0, portraitEnd, split.faceOrder, split.faceOrder),
          buildVao(portraitEnd, vertexCount - portraitEnd, split.bodyOrder, split.bodyOrder),
        ]
      : [buildVao(0, vertexCount, rawIndices, bytes(indices))];
    const faceSlots = built[0].slots, bodySlots = built[split ? 1 : 0].slots;
    if (part.targets) {
      for (const item of [...wear, ...whiskers.map(({ start, size }) => ({ start, size, beard: true }))])
        worn.push({ ...item, slot: bodySlots[0], rest: positions.slice(3 * item.start, 3 * (item.start + item.size)) });
      for (const location of [0, 1]) {
        const index = part.attributes[attributes[location]];
        if (index !== undefined) animateBuffer(faceSlots[location], bodySlots[location], index, attributes[location], part.targets, !!fibers);
      }
    }
    if (apron || robe) {
      const ids = bytes(accessors[a.JOINTS_0]);
      const names = joints.map(i => nodes[i].name);
      let folded = false, ranges;
      skirts.push(asleep => {
        if (asleep === folded) return;
        folded = asleep;
        ranges ??= foldSkirt(apron, names, positions, ids) ?? [];
        for (const [location, byteOffset, seated, standing] of ranges) {
          const stride = location === 3 ? 4 : 12;
          const target = split && byteOffset >= portraitEnd * stride ? bodySlots : faceSlots;
          const base = target[location].baseVertex ?? 0;
          update(target[location], byteOffset - base * stride, asleep ? seated : standing);
        }
      });
    }
    if (part.targets && part.material === 0 && fibers && a.JOINTS_0 !== undefined)
      wrapped = wrapKit(gl, {
        positions, fibers: gpuFibers, indices: rawIndices,
        joints: bytes(accessors[a.JOINTS_0]), names: joints.map(i => nodes[i].name),
      }, bodySlots[0], update);
    await breathe();
    if (visitPart) {
      const grip = accessors[part.targets?.at(-1)?.POSITION]?.sparse;
      const slotGroups = split ? [faceSlots, bodySlots] : [faceSlots];
      visitPart(part.material, built[0].vao, {
        positions, fibers, appearance,
        anchors: ids => anchorArray(a, slotGroups, ids),
        grip: grip?.indices.componentType === 5123
          ? new Uint16Array(buffer, offset(grip.indices), grip.count) : null,
        normals: floats(a.NORMAL),
        colors: floats(a.COLOR_0),
        joints: joints.length ? bytes(accessors[a.JOINTS_0]) : null,
        names: joints.map(i => nodes[i].name),
        indices: rawIndices,
      });
    }
    parts.push(...built.map(({ vao, indices: partIndices, vertexOffset }) => ({
      vao, material: part.material, indices: partIndices, vertexOffset,
    })));
  }

  function sample(name, time) {
    if (wheels && !clips.has(name)) name = name.startsWith("Walk") ? "Roll" : "Idle";
    const { tracks, loop, duration } = clips.get(name);
    const t = Math.max(0, loop ? time % duration : Math.min(time, duration));
    const striding = name.startsWith("Walk");
    return (i, path, fallback) => {
      const v = tracks[i][path]?.(t) ?? nodes[i][path] ?? fallback;
      return striding && path === "rotation" && /^(Coat|Tails)\./.test(nodes[i].name)
        ? blend(nodes[i].rotation ?? identity, v, coatSwing, true) : v;
    };
  }

  function socket() {
    const m = world[grip].slice();
    if (handle) {
      for (let i = 0; i < 3; i++) m[12+i] += m[4+i] * handle.handleHeight;
      for (let i = 0; i < 12; i++) m[i] /= scale;
    }
    return m;
  }

  function palm(chain = right) {
    const m = world[chain[2]].slice();
    for (let i = 0; i < 3; i++) m[12+i] += m[4+i] * .095;
    return m;
  }

  const hands = handMotion(nodes), arms = armRest(nodes, !!wheels), holding = { L: false, R: false, empty: 0, palm: 0 };
  const mixes = { rotation: new Float64Array(4), translation: new Float64Array(3), scale: new Float64Array(3) };
  function pose(seconds, name = "Idle", prior = null, mix = 1, combat, reach, camera, climb, steps, gait) {
    if (!joints.length) return null;
    const rest = name === "Sleep" || name === "Repose"
      ? restPose(name, seconds, clips, meshes[0], scale, apron || robe) : null;
    const current = rest ? sample(rest.clip, 0) : sample(name, seconds);
    const previous = !rest && prior && mix < 1 ? sample(prior.name, prior.time) : null;
    const ladder = !rest && !wheels && climb?.weight ? ladderPose(climb) : null;
    const treading = !rest && !wheels && !ladder && steps?.weight ? steps : null;
    const jointsPose = ladder?.angles ?? (treading && leaning(combat, stepPose(treading))) ?? (rest?.recline && combat ? { ...rest.angles, ...combat } : rest?.angles ?? combat);
    for (const fit of skirts) fit(name === "Sleep");
    function value(i, path, fallback) {
      if (rest && nodes[i].name?.startsWith("Eye.")) {
        if (path === "scale") return rest.pip ? [1, .095, 1] : [1, 1, .07];
        if (rest.pip && path === "translation")
          return [nodes[i].translation[0], .1089, .0895];
      }
      const v = current(i, path, fallback);
      return previous ? blend(previous(i, path, fallback), v, mix, path === "rotation", mixes[path]) : v;
    }
    const clasp = morphs.length ? (rest?.weights ?? value(mesh, "weights", meshes[0].weights)).at(-1) * (rest ? 1 : 1 - Math.max(holding.empty, holding.palm)) : 0;
    hands.set(rest ? null : jointsPose, holding, clasp);
    arms.set({ name: rest || ladder ? "" : name, prior: previous && prior, mix: previous ? mix : 1, pose: jointsPose, held: holding, morph: clasp, reach });
    function visit(i, parent) {
      transform(hands.rotation(i) ?? value(i, "rotation", identity), value(i, "translation", zero),
        value(i, "scale", unit), local);
      if (parent) product(parent, local, world[i]);
      else world[i].set(local);
      const eased = arms.angles(i), angles = jointsPose?.[nodes[i].name];
      if (eased) bendJoint(world[i], eased);
      if (angles && !(wheels && /^(Hips|Thigh|Shin|Foot)/.test(nodes[i].name))) bendJoint(world[i], angles);
      if (gait?.[nodes[i].name]) bendJoint(world[i], gait[nodes[i].name]);
      for (const child of nodes[i].children ?? []) visit(child, world[i]);
    }
    for (const root of data.scenes[data.scene ?? 0].nodes) visit(root, rootScale);
    function limb([shoulder, elbow, hand], goal, gripAt, side) {
      if (!goal?.weight || shoulder < 0 || elbow < 0 || hand < 0) return;
      reachFor(world[shoulder], world[elbow], position(gripAt()), goal, upper => {
        const parent = upper ? shoulder : elbow;
        for (const child of nodes[parent].children) visit(child, world[parent]);
        return position(gripAt());
      }, side);
    }
    if (treading) tread(treading, limb);
    if (ladder) {
      for (const [i, leg] of legs.entries()) {
        const side = i ? -1 : 1, arm = i ? right : left;
        if (i || !ladder.carrying) limb(arm, ladder.goal(side, true), () => palm(arm), side);
        const foot = world[leg[2]];
        if (!foot) continue;
        const basis = foot.slice(0, 12);
        limb(leg, ladder.goal(side, false), () => foot, side);
        foot.set(basis);
      }
    } else if (!rest && combat?.reach && !reach && named.Head >= 0) {
      const { weapon, shield, draw, loose, thrust, load, block, bind, aim, mark, FistR, ElbowR, FistL } = combat;
      const head = world[named.Head];
      const arm = (chain, x, y, z, pole, hit = 0) => {
        const target = [x * scale, head[13] + y * scale, z * scale];
        if (hit) for (const [i, k] of [[0, 1], [1, 2]]) target[k] += (mark[i] - target[k]) * hit;
        limb(chain, { target, weight: combat.reach, pole }, () => palm(chain), chain === left ? 1 : -1);
      };
      if (weapon === "bow") {
        arm(left, .1 - .16 * aim, -.62 + .65 * aim, .37 + .22 * aim, [.21, -.18, 0]);
        arm(right, -.05 - .1 * aim - .07 * loose, -.6 + .65 * aim,
          .26 - .21 * draw - .36 * loose, [-.25, -.19 + .24 * aim, -.19]);
      } else {
        if (shield) arm(left, .16 - .2 * block, -.46 + .31 * block, .36 + .17 * block - .11 * bind, [.14,-.27,0]);
        if (weapon === "spear")
          arm(right, -.24 + .15 * thrust, -.4 - .02 * load + .17 * thrust,
            .27 - .36 * load + .53 * thrust, [-.21,-.2,-.25 * load]);
        else if (FistR) arm(right, ...FistR, ElbowR, mark ? thrust : 0);
        if (FistL) arm(left, ...FistL, [.13, -.25, 0]);
      }
    } else if (!rest) {
      limb(left, reach, socket, 1);
      limb(right, reach?.receive, palm, -1);
    }
    for (const { elbow, hand, straight } of wrists)
      if (easeWrist(world[hand], delta(position(world[hand]), position(world[elbow])), straight))
        for (const child of nodes[hand].children ?? []) visit(child, world[hand]);
    if (rest?.recline) {
      const floor = transform(identity, [0, rest.height * scale, 0], unit);
      bendJoint(floor, [-90, -67, 0]);
      const center = .89 * scale;
      for (const j of joints) {
        world[j][13] -= center;
        copy.set(world[j]);
        product(floor, copy, world[j]);
      }
    }
    joints.forEach((id, i) => product(world[id], bind.subarray(i*16, i*16+16), skin, i*16));
    hang(0, !!rest || !!wheels);
    if (morphs.length) {
      let weights = rest?.weights ?? value(mesh, "weights", meshes[0].weights);
      if (!rest && (holding.empty || holding.palm)) weights = weights.with(-1, clasp);
      const face = camera?.portraitWeights?.length >= 9 ? camera.portraitWeights : null;
      const blend = face ? camera.faceMix ?? 1 : 0;
      if (!rest && weights.length === 10 && (face || camera?.eyeWeights)) {
        if (weights === meshes[0].weights) weights = weights.slice();
        if (camera?.eyeWeights && blend < 1) {
          const { eye, lid, blink: b } = camera.eyeWeights;
          weights[3] = Math.min(1, weights[3] + 0.07 * b);
          weights[4] = Math.max(0, weights[4] - 0.08 * b);
          weights[5] = Math.max(0, weights[5] - 0.08 * b);
          weights[6] = -eye;
          weights[7] = weights[8] = lid;
        }
        for (let i = 0; face && i < 9; i++) weights[i] += (face[i] - weights[i]) * blend;
      }
      morph(weights, camera, face && !rest ? (face[9] ?? 0) * blend : 0);
    }
    for (const [gpu, data] of dirty) {
      gl.bindBuffer(gl.ARRAY_BUFFER, gpu);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
    }
    dirty.clear();
    const held = socket();
    if (!rest && reach?.inRight && right[2] >= 0) held.set(position(palm()), 12);
    return held;
  }

  function draw(partLocation, offsetLocation) {
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    for (const { vao, material, indices, vertexOffset = 0 } of parts) {
      gl.bindVertexArray(vao);
      gl.uniform1i(partLocation, material);
      if (offsetLocation) gl.uniform1i(offsetLocation, vertexOffset);
      gl.drawElements(gl.TRIANGLES, indices.count, indices.componentType, 0);
    }
    if (offsetLocation) gl.uniform1i(offsetLocation, 0);
    gl.bindVertexArray(null);
  }
  const soles = wheels ? [0, 6].map(i => {
    const contact = wheels.slice(i, i + 3);
    return () => contact;
  }) : joints.flatMap((node, joint) => {
    if (!["Foot.L","Foot.R"].includes(nodes[node].name)) return [];
    const attrs = meshes[0].primitives[0].attributes;
    const p = floats(attrs.POSITION), ids = bytes(accessors[attrs.JOINTS_0]);
    const base = [];
    for (let i=0; i<p.length/3; i++) {
      if(p[i*3+1]<.028 && ids[4*i]===joint)
        base.push(p[i*3],p[i*3+1],p[i*3+2]);
    }
    if(!base.length) return [];
    const m = skin.subarray(16*joint,16*(joint+1));
    const position = [0,0,0];
    return [() => {
      let min=Infinity,x=0,z=0;
      for (let k=0; k<base.length;k+=3){
        const a=base[k],b=base[k+1],c=base[k+2];
        x+=a*m[0]+b*m[4]+c*m[8];
        min=Math.min(min,a*m[1]+b*m[5]+c*m[9]);
        z+=a*m[2]+b*m[6]+c*m[10];
      }
      position[0]=m[12]+x*3/base.length;
      position[1]=m[13]+min;
      position[2]=m[14]+z*3/base.length;
      return position;
    }];
  });
  function dress(names, turn) {
    redress = wrapped?.dress(names, turn) || redress;
    return wrapped?.worn ?? [];
  }
  function dispose() {
    wrapped?.dispose();
    for (const b of buffers) gl.deleteBuffer(b);
    for (const { vao } of parts) gl.deleteVertexArray(vao);
    for (const vao of anchorArrays) gl.deleteVertexArray(vao);
    gl.deleteTexture(texture);
  }
  function bone(name) {
    if (!(named[name] >= 0)) return null;
    const m = Float32Array.from(world[named[name]]);
    m[13] -= rig.ground;
    return m;
  }
  const rig = { holding, skin, clips, pose, secondary, draw, dress, soles, dispose, bone, blink, noseEdge, get gape() { return lastJaw; }, ground: 0, stride: gait?.stride };
  return rig;
}
