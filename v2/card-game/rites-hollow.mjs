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

export function hollow(stage, step, t) {
  camera(stage, step, t);
  vigil(stage, t);
  stage.shadow(0, 0, 1.39, .68, .78);
  const kneel = step === "body" ? ease(.35, .95, t) : 1;
  const eyes = step === "buried" ? ease(.63, .87, t) : 0;
  mourner(stage, t, kneel, 18 * kneel, [.13, .97 - .42 * kneel, .25], [-.18, .96 - .41 * kneel, .28], eyes);
  if (step !== "buried") {
    stage.actor("greek-polynices-shade", repose);
    bier(stage.mesh);
  }
}
