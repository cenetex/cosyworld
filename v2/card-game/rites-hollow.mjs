import { geometry } from "./rites-mesh.mjs";
import { mix } from "./math.mjs";
const between = (a, b, t) => a.map((v, i) => mix(v, b[i], t));
const ease = (a, b, t) => {
  const p = Math.min(1, Math.max(0, (t - a) / (b - a)));
  return p * p * (3 - 2 * p);
};
const gold = 0xeab260;
const bronze = 0x996238;

// The Repose clip points the crown 67° left of -Z. Align the bier with X.
const repose = { clip: "Repose", yaw: 157 * Math.PI / 180, at: [0, .009, 0],
  joints: {
    Head: [8, -36, 3], "Thigh.L": [-7, 0, 2], "Shin.L": [17, 0, 0],
    "Thigh.R": [0, 0, -3], "Shin.R": [8, 0, 0],
  } };
const witness = { at: [1.47, 0, -1.32], yaw: -1.12, clip: "Ground Idle" };

function vigil(stage, t) {
  stage.shadow(1.47, -1.32, .38, .24);
  stage.actor("vale", {
    ...witness,
    seconds: 3 * t,
    joints: { Head: [28 + 4 * Math.sin(t * Math.PI), -14, 4], Neck: [19, -9, 2], Chest: [9, -5, 0] },
    face: [-.5, -.5, .86, 0, .46, .42, .35, .61, .61],
  });
}

function camera(stage, step, t) {
  const shot = (a, b, focus, fov, p = t) => stage.camera(between(a, b, p), focus, fov);
  if (step === "body")
    return shot([-1.39, 1.49, 3.69], [-.19, 1.11, 3.29], [.16, .66, -.24], 38, ease(0, 1, t));
  if (step === "oil") {
    if (t < .31) return shot([.91, 1.25, 2.64], [.44, .93, 2.05], [-.24, .79, -.24], 34, t / .31);
    if (t < .78) return shot([-.61, .91, 1.66], [.08, .71, 1.57], [-.41, .542, -.12], 40, (t - .31) / .47);
    return shot([.48, 1.45, 1.67], [.26, 1.34, 1.83], [-.46, .5, -.12], 36, ease(.78, 1, t));
  }
  if (step === "cloth") {
    if (t < .68) return shot([1.59, 1.58, 1.53], [.46, 1.66, 2.02], [-.08, .47, -.12], 40, t / .68);
    return shot([.79, .91, 2.46], [.84, 1.16, 2.76], [-.03, .493, -.12], 35, ease(.68, 1, t));
  }
  if (t < .59) return shot([1.66, 1.62, 2.29], [.93, 1.42, 2.21], [-.11, .68, -.18], 42, t / .59);
  return shot([-.45, 1.21, 3.5], [-1.3, 1.55, 4], [.13, .65, -.15], 35, ease(.59, 1, t));
}

function mourner(stage, t, kneel, lean, left, right, eyes) {
  const blink = Math.max(.39, .65 * (1 - kneel), eyes, 1 - ease(.01, .056, Math.abs(t - .22)));
  const knee = Math.sqrt(kneel);
  stage.shadow(-.21, -.67, .39, .29 + .24 * kneel);
  return stage.actor("greek-antigone", {
    at: [-.21, 0, -.67], seconds: t * 4.5,
    joints: {
      Hips: [0, 0, 0, -.5 * kneel, -.06 * kneel],
      "Thigh.L": [-48 * knee, 0, 0], "Shin.L": [132 * knee, 0, 0],
      "Thigh.R": [-53 * knee, 0, 0], "Shin.R": [136 * knee, 0, 0],
      Spine: [lean * .54, 0, 0], Chest: [lean * .46, -3, 0],
      Neck: [13, -10, 0], Head: [30 - .69 * lean + 6 * eyes, -15 - 3 * kneel, -3 - 4 * eyes],
    },
    reach: { target: left, weight: 1, receive: { target: right, weight: 1 } },
    face: [-.54, -.49, .84, 0, .61, .7, .3, blink, blink],
  });
}

function bier(mesh) {
  mesh.box([0, .009, .013], [1.96, .02, .72], 0x67222a);
  for (const z of [-.325, .352]) {
    mesh.box([0, .021, z], [1.94, .003, .012], gold);
    for (let i = -18; i <= 18; i++) {
      const x = i * .05;
      mesh.tri([x - .016, .022, z], [x + .016, .022, z], [x, .022, z - .022 * Math.sign(z)], bronze);
    }
  }
  for (const [x, z, w, d] of [[0, .07, .76, .281], [.784, .172, .148, .082], [.784, -.22, .149, .086]]) {
    mesh.ball([x, .019, z], [w, .009, d], 0x321526, 14, 4);
  }
  mesh.ball([-.739, .026, .076], [.184, .022, .137], 0x932d2d);
}

// The lekythos follows the animated grip, including when the IK is at full extension.
function oil(mesh, grip, turn, flow) {
  const angle = 2.03 * turn, s = Math.sin(angle), c = Math.cos(angle);
  const point = (h, x = 0, z = 0) =>
    [grip[0] + x*c - h*s, grip[1] + h*c + x*s, grip[2] + z];
  const rings = [
    [-.184, .035, bronze], [-.173, .04, gold], [-.16, .027, 0x2f1820],
    [-.138, .048, 0x9e451f], [-.12, .055, gold], [-.114, .057, 0x381e1a],
    [-.071, .057, 0xc3672d], [-.065, .056, gold], [-.053, .05, 0x361b1c],
    [-.033, .023, 0xac4922], [-.011, .018, gold], [.04, .018, 0xa24b22],
    [.055, .034, 0x361b1c], [.063, .033, gold],
  ];
  for (let i = 1; i < rings.length; i++) {
    const [h, r, color] = rings[i], [y, base] = rings[i - 1];
    mesh.rod(point(y), point(h), base, r, color, 13);
  }
  for (let i = 0; i < 8; i++) {
    const leaf = (h, a) => point(h, .058 * Math.sin(a), .058 * Math.cos(a));
    const a = i * Math.PI / 4;
    mesh.quad(leaf(-.115, a), leaf(-.095, a - .23), leaf(-.07, a), leaf(-.095, a + .23), 0x351b19);
  }
  mesh.rod(point(.031, .014), point(.02, .057), .008, .008, gold);
  mesh.rod(point(.02, .057), point(-.057, .043), .008, .009, bronze);
  if (flow <= 0) return;
  const [x, y, z] = point(.062, -.024);
  const stream = v => [x - .06 * v, y - (y - .287) * v * v, z + .07 * v];
  for (let i = 0; i < 8; i++)
    mesh.rod(stream(i / 8), stream((i+1) / 8), .005 * flow, .005 * flow, [1.52, .8, .19], 5);
  mesh.ball(stream(1), [.033 * flow, .007, .026 * flow], [1.5, .84, .2], 8, 4);
}

function anoint(stage, t) {
  const lift = ease(0, .3, t) * (1 - ease(.67, .86, t));
  const turn = ease(.25, .44, t) * (1 - ease(.61, .76, t));
  const flow = ease(.38, .45, t) * (1 - ease(.61, .68, t));
  const hand = mourner(stage, t, 1, 18 + lift * 24,
    between([.22, .58, .25], [-.096 + .09 * ease(.35, .65, t), .669, .684], lift),
    [-.29, .48, .37], ease(.7, .79, t) * (1 - ease(.84, .98, t)));
  if (t < .78) oil(stage.mesh, hand, turn, flow);
}

// Cast the head end first. The trailing edge travels farther, then settles a little later.
function shroud(mesh, t) {
  const reach = ease(0, .66, t);
  const across = ease(.08, .72, t);
  let previous;
  for (let i = 0; i <= 40; i++) {
    const u = i / 40;
    const x = mix(-.56 + .78*u, -1.069 + 2.16*u, reach);
    const edge = 1 - ease(.882, 1.07, Math.abs(x));
    const chest = .319 + .043 * Math.cos(11*x) + .102 * Math.exp(-36 * (x - .15) ** 2);
    const crown = Math.max(x < .25 ? .365 : .296, chest) * edge;
    const row = [];
    for (let j = 0; j <= 24; j++) {
      const v = j / 24, side = v * 2 - 1;
      const drop = ease(.21 + .12*u, .69 + .19*u, t);
      const bend = .027 * Math.sin(17*x + 4*side) + .014 * Math.cos(35*x - 2*side);
      const z = mix(-.29 + .12 * v, .018 + .55 * side + bend, across);
      const fold = .021 * Math.sin(16*x - 6*v) + .013 * Math.cos(27*x + 9*v);
      const loft = .54 + .163 * Math.sin(Math.PI * across) + .048 * v + .04 * Math.cos(x * 11);
      const drape = .024 + crown * (1 - ease(.46, .976, Math.abs(side))) + fold * (.56 + .44 * edge);
      const grip = (Math.exp(-75 * (x + .55)**2) + Math.exp(-75 * (x - .19)**2)) * (1 - ease(.1, .66, v));
      const gather = grip * Math.sin(Math.PI * across);
      const p = [x + bend * .44, mix(loft, drape, drop) + (x < 0 ? .1 : .067)*gather, z];
      row.push(p);
      if (i && j) {
        const band = i === 2 || i === 39 || j === 2 || j === 23;
        const braid = (i === 3 || i === 38) && j % 2 === 0 || (j === 3 || j === 22) && i % 2 === 0;
        const color = band ? 0xb28c5d : braid ? 0x56412f : (j % 7 === 0 ? 0x252335 : 0x191927);
        mesh.quad(previous[j-1], previous[j], p, row[j-1], color);
      }
    }
    previous = row;
  }
}

function veil(stage, t) {
  const lay = ease(.17, .73, t), release = ease(.7, .95, t);
  const grip = (x, y) => between([x, y + .21 * Math.sin(lay * Math.PI) - .19 * lay, .38 + .14 * lay],
    [x * .55, .53, .26], release);
  mourner(stage, t, 1, 19 + 22 * (lay - release), grip(.4, .62), grip(-.34, .555), .08);
  shroud(stage.mesh, t);
}

function shovel(mesh, hand, axis, t) {
  const along = (d, x = 0, z = 0) => [
    hand[0] + axis[0]*d + x, hand[1] + axis[1]*d, hand[2] + axis[2]*d + z,
  ];
  mesh.rod(along(-.56), along(.346), .018, .022, 0x89502f);
  mesh.rod(along(-.59), along(-.51), .025, .023, bronze);
  mesh.rod(along(.29), along(.35), .024, .027, gold);
  mesh.rod(along(.35, -.101), along(.35, .101), .021, .021, 0x6a3820);
  const blade = along(-.48);
  const far = along(-.67, -.053, .082);
  const near = along(-.67, .053, -.082);
  const tip = along(-.78, .025, 0);
  mesh.quad(blade, far, tip, near, 0x586276);
  mesh.tri(blade, far, along(-.7, 0, .015), 0x98a1ae);
  mesh.rod(near, tip, .007, .007, bronze, 5);
  mesh.rod(far, tip, .007, .007, bronze, 5);
  for (let i = 0; i < 39; i++) {
    const fall = Math.max(0, (t - .31 - i * .003) / .23);
    const x = far[0] + .043 + .076 * Math.sin(i * 43) - .28 * fall;
    const y = far[1] + .032 + .036 * Math.sin(i * 72) - .62 * fall**2;
    const z = far[2] - .08 + (.07 + .084 * fall) * Math.cos(i * 27);
    const r = .011 + .006 * (i % 4);
    if (y > .31) mesh.ball([x, y, z], [r, .81 * r, r], i % 2 ? 0x71371f : 0xa66a39, 5, 3);
  }
}

function blossom(mesh, x, y, z, color) {
  for (let i = 0; i < 5; i++) {
    const a = i * 1.257;
    const point = (r, b, h) => [x + r * Math.cos(b), y + h, z + r * Math.sin(b)];
    mesh.quad([x, y, z], point(.029, a - .56, .01), point(.04, a, .02), point(.029, a + .56, .018), color);
  }
  mesh.ball([x, y+.008, z], [.012, .008, .012], gold, 5, 3);
}

function scatter(mesh) {
  for (let i = 0; i < 36; i++) {
    const a = 2.4 * i;
    const r = .148 + .13 * Math.sin(3 * i);
    const x = r * Math.sin(a) + (i % 3 ? -1.02 : .81);
    const z = .72 + r * Math.cos(a);
    mesh.tri([x, .006, z], [x+.036, .011, z+.021], [x+.03, .016, z-.015], i % 3 ? 0x941e24 : 0xf4b669);
    if (i % 7 === 0) blossom(mesh, x, .009, z, i % 2 ? 0xffedc0 : 0xc82d22);
  }
}

function mound(mesh, t) {
  let previous;
  for (let i = 0; i <= 11; i++) {
    const u = i / 11;
    const row = [];
    for (let j = 0; j <= 40; j++) {
      const a = j * Math.PI / 20;
      const r = u * (1 + .026 * Math.sin(5*a) + .022 * Math.cos(11*a));
      const x = r * 1.342 * Math.cos(a), z = r * .722 * Math.sin(a);
      const noise = .013 * (Math.sin(i * 37 + 13*a) + Math.sin(i * 29 - 7*a));
      const y = t * (.462 - .489 * u**2 + noise * u) - .016;
      const p = [x, y, z];
      row.push(p);
      if (i && j) {
        const color = noise < -.01 ? 0x97603f : noise > .008 ? 0xb37749 : 0xa96a42;
        if (i === 1) mesh.tri(previous[j], p, row[j-1], color);
        else mesh.quad(previous[j-1], previous[j], p, row[j-1], color);
      }
    }
    previous = row;
  }
  if (t < .95) return;
  blossom(mesh, -.412, .411, .047, 0xc53424);
  blossom(mesh, -.343, .428, .127, 0xffe2a5);
  blossom(mesh, -.314, .433, .06, 0xdd4c2b);
  const stem = f => [-.42 + .54*f, .406 + .046 * Math.sin(2 * f), .012 + .056*f];
  for (let i = 0; i < 9; i++) {
    const a = i / 9;
    const [x, y, z] = stem(a);
    mesh.rod(stem(a), stem((i+1) / 9), .006, .006, bronze, 5);
    for (const sign of [-1, 1]) {
      const tip = [x + .13, y + .056, z + sign * .087];
      mesh.tri(stem(a), [x + .082, y + .024, z + sign * .026], tip, 0x617342);
      mesh.tri(stem(a), [x + .052, y + .032, z + sign * .072], tip, 0xa4a05f);
    }
  }
}

function bury(stage, t) {
  const lift = ease(.02, .29, t), tip = ease(.21, .49, t);
  const dig = 1 - ease(.55, .82, t), settle = ease(.62, .98, t);
  const axis = between([-.775, .375, -.502], [-.678, .274, -.676], tip);
  const left = between([.174 - .146*tip, .728 + .152*lift, .465 + .036*tip], [.1, .57, .23], settle);
  const right = left.map((v, i) => v + axis[i] * .36);
  const hand = mourner(stage, t, 1 - dig * (.37 + lift * .24),
    24 + dig * (14 - lift * 14), left, between(right, [-.25, .56, .22], settle), settle);
  if (t < .59) shovel(stage.mesh, hand, axis, t);
  mound(stage.mesh, ease(.34, .67, t));
}

export function hollow(stage, step, t) {
  camera(stage, step, t);
  // Keep the witness in the wide shots. Skip a full skinning pass during inserts.
  if (step === "body" || step === "buried" && t >= .59) vigil(stage, t);
  stage.shadow(0, 0, 1.39, .68, .78);
  const mesh = stage.mesh;
  scatter(mesh);
  if (step !== "buried" || t < .59) {
    stage.actor("greek-polynices-shade", repose);
    bier(mesh);
    if (step === "buried") shroud(mesh, 1);
  }
  if (step === "oil") anoint(stage, t);
  else if (step === "cloth") veil(stage, t);
  else if (step === "buried") bury(stage, t);
  else {
    const k = ease(.35, .95, t);
    mourner(stage, t, k, 18*k, [.13, .97 - .42*k, .25], [-.18, .96 - .41*k, .28], 0);
  }
  if (step === "oil" && t >= .78 || step === "cloth" || step === "buried") {
    stage.shadow(-1.14, .39, .147, .078);
    oil(mesh, [-1.14, .187, .39], 0, 0);
  }
}

function fallen(mesh) {
  const skin = 0xb77959, cloak = 0x7a2934, hair = 0x3d2630;
  mesh.ball([-.71, .16, 0], [.185, .145, .15], hair);
  mesh.ball([-.67, .198, .018], [.136, .121, .112], skin);
  mesh.ball([-.668, .315, .034], [.028, .026, .022], skin);
  for (let i = 0; i < 12; i++) {
    const a = i * Math.PI / 11;
    mesh.ball([-.78, .16 + .134 * Math.sin(a), .13 * Math.cos(a)], [.068, .04, .04], hair, 6, 4);
  }
  mesh.rod([-.58, .155, 0], [-.45, .16, 0], .075, .093, skin);
  mesh.ball([-.25, .173, 0], [.312, .151, .21], 0x86452e);
  mesh.ball([.095, .145, 0], [.26, .129, .216], cloak);
  for (const s of [-1, 1]) {
    mesh.rod([.21, .14, .105*s], [.78, .09, .12*s], .105, .052, skin);
    mesh.ball([.81, .126, .12*s], [.082, .115, .065], 0x53332d);
    mesh.rod([-.44, .146, .2*s], [-.14, .114, .256*s], .081, .057, cloak);
    mesh.rod([-.14, .114, .256*s], [.084, .262, .047*s], .059, .034, skin);
    mesh.ball([.084, .262, .047*s], [.079, .03, .046], skin);
    mesh.rod([-.48, .211, .19*s], [-.15, .294, .08*s], .017, .013, gold);
  }
  mesh.ball([-.119, .304, 0], [.028, .016, .137], gold);
}

export function restingPlace(g, step) {
  if (!step) return;
  const mesh = geometry();
  mesh.box([0, -.276, 0], [2.74, .541, 1.44], 0x8d6354);
  mesh.box([0, -.44, 0], [2.89, .16, 1.52], 0xad8065);
  mesh.box([0, -.104, 0], [2.83, .067, 1.52], 0xd6a457);
  mesh.box([0, -.041, 0], [2.91, .079, 1.57], 0xe2be95);
  if (step === "buried") mound(mesh, 1);
  else {
    bier(mesh);
    if (step === "cloth") shroud(mesh, 1);
    else fallen(mesh);
  }
  if (step !== "body") oil(mesh, [-.42, .187, .61], 0, 0);
  const data = mesh.vertices();
  const point = i => [data[i], 1.182 + data[i + 1], data[i + 2] - 1.81];
  for (let i = 0; i < data.length; i += 27) {
    const light = 1.03 + .23 * Math.abs(data[i + 4]) + .08 * data[i + 3];
    g.triangle(point(i), point(i + 9), point(i + 18),
      [data[i + 6] * light, data[i + 7] * light, data[i + 8] * light]);
  }
}
