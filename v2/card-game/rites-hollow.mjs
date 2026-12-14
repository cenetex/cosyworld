const mix = (a, b, t) => a + (b - a) * t;
const between = (a, b, t) => a.map((v, i) => mix(v, b[i], t));
const ease = (a, b, t) => {
  const p = Math.min(1, Math.max(0, (t - a) / (b - a)));
  return p * p * (3 - 2 * p);
};
const gold = 0xeab260;
const bronze = 0x996238;

// The Repose clip points the crown 67° left of -Z. Align the bier with X.
const repose = { clip: "Repose", yaw: 157 * Math.PI / 180, at: [0, .012, 0] };
const witness = { at: [1.39, 0, -.94], yaw: -.92, clip: "Ground Idle" };

function vigil(stage, t) {
  stage.shadow(1.39, -.94, .38, .24);
  stage.actor("vale", {
    ...witness,
    seconds: 3 * t,
    joints: { Head: [22 + 6 * Math.sin(t * Math.PI), -11, 4], Chest: [6, -5, 0] },
    face: [-.1, -.1, .83, 0, .3, .38, .24, .2, .2],
  });
}

function camera(stage, step, t) {
  const shot = (a, b, focus, fov, p = t) => stage.camera(between(a, b, p), focus, fov);
  if (step === "body")
    return shot([-2.15, 1.68, 3.7], [-.51, 1.08, 3.08], [.06, .68, -.24], 37, ease(0, 1, t));
  if (step === "oil") {
    if (t < .31) return shot([.91, 1.25, 2.64], [.44, .93, 2.05], [-.24, .79, -.24], 34, t / .31);
    if (t < .78) return shot([-.99, .74, 1.37], [-.21, .64, 1.27], [-.38, .59, -.17], 39, (t - .31) / .47);
    return shot([-1.49, 1.38, 2.12], [-1.29, 1.21, 2.2], [-.02, .57, -.15], 36, ease(.78, 1, t));
  }
  if (step === "cloth") {
    if (t < .68) return shot([1.78, 1.44, 1.18], [.09, 1.78, 1.77], [-.08, .53, -.1], 38, t / .68);
    return shot([-.41, .62, 1.99], [-.74, .75, 2.28], [-.06, .54, -.12], 35, ease(.68, 1, t));
  }
  if (t < .59) return shot([-1.93, 1.71, 1.48], [-.92, 1.39, 1.98], [-.11, .7, -.18], 41, t / .59);
  return shot([.96, .87, 2.14], [1.56, 1.46, 3.87], [.07, .6, -.15], 33, ease(.59, 1, t));
}

function mourner(stage, t, kneel, lean, left, right, eyes) {
  const blink = Math.max(eyes, 1 - ease(.01, .056, Math.abs(t - .22)));
  const knee = Math.sqrt(kneel);
  stage.shadow(-.21, -.67, .39, .29 + .24 * kneel);
  return stage.actor("greek-antigone", {
    at: [-.21, 0, -.67], seconds: t * 4.5,
    joints: {
      Hips: [0, 0, 0, -.5 * kneel, -.06 * kneel],
      "Thigh.L": [-48 * knee, 0, 0], "Shin.L": [132 * knee, 0, 0],
      "Thigh.R": [-53 * knee, 0, 0], "Shin.R": [136 * knee, 0, 0],
      Spine: [lean * .54, 0, 0], Chest: [lean * .46, -3, 0],
      Neck: [5, -6, 0], Head: [19 - .33 * lean + 8 * eyes, -12, -3 - 4 * eyes],
    },
    reach: { target: left, weight: 1, receive: { target: right, weight: 1 } },
    face: [-.35, -.31, .84, 0, .61, .7, .3, blink, blink],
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
  mesh.ball([-.739, .04, .076], [.224, .049, .186], 0x932d2d);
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
  const stream = v => [x - .06 * v, y - (y - .313) * v * v, z + .07 * v];
  for (let i = 0; i < 8; i++)
    mesh.rod(stream(i / 8), stream((i+1) / 8), .006 * flow, .006 * flow, [1.65, .92, .24], 5);
  mesh.ball(stream(1), [.033 * flow, .007, .026 * flow], [1.5, .84, .2], 8, 4);
}

function anoint(stage, t) {
  const lift = ease(0, .3, t) * (1 - ease(.67, .86, t));
  const turn = ease(.25, .44, t) * (1 - ease(.61, .76, t));
  const flow = ease(.38, .45, t) * (1 - ease(.61, .68, t));
  const hand = mourner(stage, t, 1, 18 + lift * 24,
    between([.22, .58, .25], [-.09 + .1 * ease(.35, .65, t), .66, .64], lift),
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
      const loft = .55 + .27 * Math.sin(Math.PI * across) + .1 * v + .04 * Math.cos(x * 11);
      const drape = .039 + crown * (1 - ease(.43, .989, Math.abs(side))) + fold * (.56 + .44 * edge);
      const p = [x + bend * .44, mix(loft, drape, drop), z];
      row.push(p);
      if (i && j) {
        const band = i === 2 || i === 39 || j === 2 || j === 23;
        const braid = (i === 3 || i === 38) && j % 2 === 0 || (j === 3 || j === 22) && i % 2 === 0;
        const color = band ? bronze : braid ? gold : (j % 7 === 0 ? 0x252335 : 0x191927);
        mesh.quad(previous[j-1], previous[j], p, row[j-1], color);
      }
    }
    previous = row;
  }
}

function veil(stage, t) {
  const lay = ease(.17, .73, t), release = ease(.7, .95, t);
  const grip = (x, y) => between([x, y + .2 * Math.sin(lay * Math.PI) - .24 * lay, .38 + .16 * lay],
    [x * .55, .53, .26], release);
  mourner(stage, t, 1, 19 + 22 * (lay - release), grip(.4, .62), grip(-.34, .61), .08);
  shroud(stage.mesh, t);
}

function shovel(mesh, hand, axis, t) {
  const along = (d, x = 0, z = 0) => [
    hand[0] + axis[0]*d + x, hand[1] + axis[1]*d, hand[2] + axis[2]*d + z,
  ];
  mesh.rod(along(-.56), along(.43), .018, .022, 0x89502f);
  mesh.rod(along(-.59), along(-.51), .025, .023, bronze);
  mesh.rod(along(.37), along(.44), .024, .027, gold);
  mesh.rod(along(.44, -.101), along(.44, .101), .021, .021, 0x6a3820);
  const blade = along(-.48);
  const far = along(-.64, 0, .134);
  const near = along(-.64, 0, -.134);
  const tip = along(-.79);
  mesh.quad(blade, far, tip, near, 0x586276);
  mesh.tri(blade, far, along(-.7, 0, .015), 0x98a1ae);
  mesh.rod(near, tip, .007, .007, bronze, 5);
  mesh.rod(far, tip, .007, .007, bronze, 5);
  for (let i = 0; i < 31; i++) {
    const fall = Math.max(0, (t - .29 - i * .004) / .27);
    const x = tip[0] + .132 * Math.sin(i * 43) - .127 * fall;
    const y = tip[1] + .037 + .08 * Math.sin(i * 72) - .93 * fall**2;
    const z = tip[2] + (.067 + .084 * fall) * Math.cos(i * 27);
    if (y > .29) mesh.ball([x, y, z], [.042, .03, .033], i % 2 ? 0x793f27 : 0xb16b39, 5, 3);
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
      const y = t * (.619 - .625 * u**2 + noise * u) - .016;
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
  if (t < .97) return;
  const stem = f => [-.47 + .6*f, .549 + .061 * Math.sin(2 * f), .026 + .073*f];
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
  const axis = between([-.751, .523, -.41], [.3, .806, -.51], tip);
  const left = between([.29, .73 + .43*lift, .31], [.1, .57, .23], settle);
  const right = left.map((v, i) => v + axis[i] * .32);
  const hand = mourner(stage, t, 1 - dig * (.37 + lift * .43),
    24 + dig * (14 - lift * 13), left, between(right, [-.25, .56, .22], settle), settle);
  if (t < .59) shovel(stage.mesh, hand, axis, t);
  mound(stage.mesh, ease(.34, .67, t));
}

export function hollow(stage, step, t) {
  camera(stage, step, t);
  vigil(stage, t);
  stage.shadow(0, 0, 1.39, .68, .78);
  const mesh = stage.mesh;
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
