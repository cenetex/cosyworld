import { sculptDrapery } from "./black-pond/drapery.mjs";
import { bendJoint } from "./shore-combat.mjs";
import { foldSkirt, restPose } from "./shore-rest.mjs";
import { portraitEnd, portraitView, shapePortrait } from "./black-pond/face-view.mjs";
import { portraitInk } from "./black-pond/portrait-ink.mjs";
import { sculptLocks } from "./black-pond/sculpt-locks.mjs";
import { cross, dot } from "./math.mjs";

const attributes = ["POSITION", "NORMAL", "COLOR_0", "JOINTS_0", "WEIGHTS_0", "TEXCOORD_0"];
const identity = [0, 0, 0, 1];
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

function ladderPose({ height, pitch, weight, carrying }) {
  const step = height / pitch;
  const sway = Math.cos(Math.PI * step);
  const angles = {
    Hips: [0, 0, 0, -.035 * weight, .045 * weight],
    Spine: [34 * weight, -6 * sway * weight, 0],
    Head: [-46 * weight, 0, 0],
  };
  if (carrying) angles["UpperArm.L"] = [-34 * weight, 0, 0];
  function goal(side, hand) {
    const phase = step - (hand ? .33 : 0);
    const offset = (side > 0) === hand ? 1 : 0;
    const rung = 2 * Math.floor((phase - offset) / 2) + offset;
    const u = Math.min(1, phase - rung);
    const start = Math.min(8, rung + (hand ? 5 : 0));
    const span = Math.min(2, 8 - start);
    const lift = span ? Math.sin(Math.PI * u) ** 2 : 0;
    const y = (start + span * u * u * (3 - 2 * u)) * pitch - height;
    const z = .22 + .32 * y - .105 * lift;
    if (hand) {
      const release = Math.min(1, Math.max(0, (y - .56) / .38));
      return { target: [side * .205, y, z], weight: weight * release };
    }
    return { target: [side * .115, y + .1, z - .125], weight, pole: [side * .25, 0, .2] };
  }
  return { angles, goal, carrying };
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
  const gait = data.skins?.[0]?.extras?.motion;
  const wheels = gait?.wheelContacts;
  const handle = gait?.grip ?? (wheels && { socket: "LampSocket", handleHeight: 0.273 });
  const grip = nodes.findIndex(node => node.name === (handle?.socket ?? "LampGrip"));
  const [left, right] = ["L", "R"].map(side =>
    ["UpperArm", "Forearm", "Hand"].map(name => nodes.findIndex(node => node.name === name+"."+side)));
  const named = Object.fromEntries(["Head", "Chest", "Forearm.L", "Forearm.R", "Hand.L", "Hand.R"]
    .map(name => [name, nodes.findIndex(node => node.name === name)]));
  const legs = ["L", "R"].map(side =>
    ["Thigh", "Shin", "Foot"].map(name => nodes.findIndex(node => node.name === name+"."+side)));
  const scale = height ? height / accessors[meshes[0].primitives[0].attributes.POSITION].max[1] : 1;
  const rootScale = scale === 1 ? null : transform(identity, zero, [scale, scale, scale]);
  const mesh = nodes.findIndex(node => node.mesh === 0);
  const world = nodes.map(() => new Float32Array(16));
  const morphs = [], portrait = {};
  let lastWeights, lastView;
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

  function anchorArray(a, slots, ids) {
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
      slots[location].mirror = (start, values) => {
        const stride = size * Type.BYTES_PER_ELEMENT;
        const [lo, hi] = gather(start / stride, values);
        if (lo < hi) dirty.set(gpu, packed);
      };
    }
    gl.bindVertexArray(null);
    return vao;
  }

  function animateBuffer(slot, index, name, targets, painted) {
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
        update(slot, lo * 4, points);
      }
      morphs.push({ hand, blendRegion, upload });
    }
  }

  const blink = [0, 0];
  function morph(weights, camera) {
    blink[0] = weights.length >= 9 ? weights[7] : 0;
    blink[1] = weights.length >= 9 ? weights[8] : 0;
    const view = camera && portrait.POSITION && portraitView(skin, camera.turn, camera.ray);
    const grip = weights.length - 1;
    const sameHand = lastWeights && lastWeights[grip] === weights[grip];
    const sameFace = lastWeights && view?.yaw === lastView?.yaw && view?.pitch === lastView?.pitch &&
      weights.every((w, i) => i === grip || w === lastWeights[i]);
    for (const region of morphs)
      if (!(region.hand ? sameHand : sameFace)) region.blendRegion(weights);
    if (view && !sameFace)
      shapePortrait(portrait.POSITION, portrait.NORMAL, view, meshes[0].extras.appearance?.face,
        meshes[0].extras.appearance?.lid);
    for (const region of morphs)
      if (!(region.hand ? sameHand : sameFace)) region.upload();
    lastWeights = weights;
    lastView = view;
  }

  const skirts = [];
  const apron = nodes.some(node => node.name === "Apron.Thigh.L");
  const robe = meshes[0].extras?.appearance?.cut === "peplos";
  const parts = meshes[0].primitives.map(part => {
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const a = part.attributes;
    const appearance = meshes[0].extras?.appearance;
    const fibre = accessors[a._FIBER];
    const fibers = fibre && new Int8Array(buffer, offset(fibre), 4 * fibre.count);
    const positions = floats(a.POSITION);
    if (fibers && part.material === 0) {
      const triangles = accessors[part.indices];
      sculptLocks(positions, floats(a.NORMAL), fibers,
        new Uint16Array(buffer, offset(triangles), triangles.count), appearance);
    }
    const slots = [];
    if (apron || robe) {
      const ids = bytes(accessors[a.JOINTS_0]);
      const names = joints.map(i => nodes[i].name);
      let folded = false, ranges;
      skirts.push(asleep => {
        if (asleep === folded) return;
        folded = asleep;
        ranges ??= foldSkirt(apron, names, positions, ids) ?? [];
        for (const [location, offset, seated, standing] of ranges) {
          update(slots[location], offset, asleep ? seated : standing);
        }
      });
    }
    const embroidery = fibers && sculptDrapery({
      positions, normals: floats(a.NORMAL), colors: floats(a.COLOR_0), fibers, appearance,
      indices: new Uint16Array(buffer, offset(accessors[part.indices]), accessors[part.indices].count),
    });
    if (fibers) {
      const bind = (slot, data, size, type, normalized = false) => {
        gl.bindBuffer(gl.ARRAY_BUFFER, allocate());
        gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
        gl.enableVertexAttribArray(slot);
        gl.vertexAttribPointer(slot, size, type, normalized, 0, 0);
      };
      bind(6, embroidery ?? positions, 3, gl.FLOAT);
      const ink = portraitInk(positions, appearance?.hair);
      const details = new Uint8Array(ink.length / 3 * 4);
      for (let i = 0, j = 0; i < ink.length; i += 3, j += 4) {
        details[j] = ink[i];
        details[j+1] = ink[i+1];
        details[j+2] = ink[i+2];
      }
      bind(7, details, 4, gl.UNSIGNED_BYTE);
      bind(8, fibers, 4, gl.BYTE, true);
    }
    attributes.forEach((name, location) => {
      const index = part.attributes[name];
      if (index === undefined) return;
      const acc = accessors[index], gpu = allocate();
      const morph = part.targets && location < 2;
      const dynamic = morph || ((apron || robe) && (location === 0 || location === 3));
      const full = dynamic ? (location === 3 ? bytes(acc) : floats(index)).slice() : null;
      slots[location] = { gpu, full };
      gl.bindBuffer(gl.ARRAY_BUFFER, gpu);
      gl.bufferData(gl.ARRAY_BUFFER, full ?? bytes(acc), dynamic ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW);
      gl.enableVertexAttribArray(location);
      gl.vertexAttribPointer(location, +acc.type.at(-1), acc.componentType, !!acc.normalized, 0, 0);
      if (morph) animateBuffer(slots[location], index, name, part.targets, !!fibers);
    });
    const indices = accessors[part.indices];
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, allocate());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, bytes(indices), gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    if (visitPart) {
      const grip = accessors[part.targets?.at(-1)?.POSITION]?.sparse;
      visitPart(part.material, vao, {
        positions, fibers, appearance,
        anchors: ids => anchorArray(a, slots, ids),
        grip: grip?.indices.componentType === 5123
          ? new Uint16Array(buffer, offset(grip.indices), grip.count) : null,
        normals: floats(a.NORMAL),
        colors: floats(a.COLOR_0),
        joints: joints.length ? bytes(accessors[a.JOINTS_0]) : null,
        names: joints.map(i => nodes[i].name),
        indices: new Uint16Array(buffer, offset(indices), indices.count),
      });
    }
    return { vao, material: part.material, indices };
  });

  function sample(name, time) {
    if (wheels && !clips.has(name)) name = name.startsWith("Walk") ? "Roll" : "Idle";
    const { tracks, loop, duration } = clips.get(name);
    const t = Math.max(0, loop ? time % duration : Math.min(time, duration));
    return (i, path, fallback) => tracks[i][path]?.(t) ?? nodes[i][path] ?? fallback;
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

  const mixes = { rotation: new Float64Array(4), translation: new Float64Array(3), scale: new Float64Array(3) };
  function pose(seconds, name = "Idle", prior = null, mix = 1, combat, reach, camera, climb) {
    if (!joints.length) return null;
    const rest = name === "Sleep" || name === "Repose"
      ? restPose(name, seconds, clips, meshes[0], scale, apron || robe) : null;
    const current = rest ? sample(rest.clip, 0) : sample(name, seconds);
    const previous = !rest && prior && mix < 1 ? sample(prior.name, prior.time) : null;
    const ladder = !rest && !wheels && climb?.weight ? ladderPose(climb) : null;
    const jointsPose = ladder?.angles ?? (rest?.recline && combat ? { ...rest.angles, ...combat } : rest?.angles ?? combat);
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
    function visit(i, parent) {
      transform(value(i, "rotation", identity), value(i, "translation", zero),
        value(i, "scale", unit), local);
      if (parent) product(parent, local, world[i]);
      else world[i].set(local);
      const angles = jointsPose?.[nodes[i].name];
      if (angles && !(wheels && /^(Hips|Thigh|Shin|Foot)/.test(nodes[i].name))) bendJoint(world[i], angles);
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
      const { weapon, shield, draw, loose, thrust, load, block, bind, aim } = combat;
      const head = world[named.Head];
      const arm = (chain, x, y, z, pole) => {
        const target = [x * scale, head[13] + y * scale, z * scale];
        limb(chain, { target, weight: combat.reach, pole }, () => palm(chain), chain === left ? 1 : -1);
      };
      if (weapon === "bow") {
        arm(left, .04 - .1 * aim, -.37 + .4 * aim, .41 + .18 * aim, [.21, -.18, 0]);
        arm(right, -.05 - .1 * aim - .07 * loose, -.37 + .42 * aim,
          .26 - .21 * draw - .36 * loose, [-.25, -.19 + .24 * aim, -.19]);
      } else {
        if (shield) arm(left, .16 - .2 * block, -.46 + .31 * block, .36 + .17 * block - .11 * bind, [.14,-.27,0]);
        if (weapon === "spear")
          arm(right, -.24 + .15 * thrust, -.4 + .19 * load + .17 * thrust,
            .27 - .36 * load + .53 * thrust, [-.21,-.2,0]);
        else if (weapon === "unarmed" || weapon === "shield")
          arm(right, -.17 + .13 * thrust, -.19 + .12 * thrust, .28 - .23 * load + .54 * thrust, [-.22,-.28,0]);
      }
    } else if (!rest) {
      limb(left, reach, socket, 1);
      limb(right, reach?.receive, palm, -1);
    }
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
    if (morphs.length) {
      let weights = rest?.weights ?? value(mesh, "weights", meshes[0].weights);
      const face = camera?.portraitWeights;
      if (!rest && face?.length === 9 && weights.length === 10) {
        if (weights === meshes[0].weights) weights = weights.slice();
        for (let i = 0; i < 9; i++) weights[i] = face[i];
      }
      morph(weights, camera);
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

  function draw(partLocation) {
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    for (const { vao, material, indices } of parts) {
      gl.bindVertexArray(vao);
      gl.uniform1i(partLocation, material);
      gl.drawElements(gl.TRIANGLES, indices.count, indices.componentType, 0);
    }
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
  function dispose() {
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
  const rig = { skin, clips, pose, draw, soles, dispose, bone, blink, ground: 0, stride: gait?.stride };
  return rig;
}
