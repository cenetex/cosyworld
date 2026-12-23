const sun = "#ffdfa2";
const tau = Math.PI * 2;
const steps = (n, fn) => Array.from({ length: n + 1 }, (_, i) => fn(i / n, i));
export function atelier({ triangle, stroke, plant, solid, lamp }, random) {
  let index = 0, grouped = false;
  const roll = () => random(index++);
  function quad(a, b, c, d, k, tag = 0) {
    triangle(a, b, c, k, tag);
    triangle(a, c, d, k, tag);
  }
  function block(x, y, z, w, h, depth, k, top = k, side = k, tag = 0) {
    if (tag === 1 && h > w && h > depth) tag = 8;
    const l = x - w / 2,
      r = l + w,
      f = z + depth / 2,
      b = f - depth,
      t = y + h;
    const a = [l, t, f],
      c = [r, t, f],
      d = [l, t, b],
      e = [r, t, b];
    const finish = grouped || t <= .66 ? null : solid?.([l, r, y, t, b, f]);
    quad([l, y, f], [r, y, f], c, a, k, tag);
    quad([l, y, b], [l, y, f], a, d, side, tag);
    quad([r, y, f], [r, y, b], e, c, side, tag);
    quad([r, y, b], [l, y, b], d, e, k, tag);
    quad(a, c, e, d, top, tag);
    quad([l, y, b], [r, y, b], [r, y, f], [l, y, f], side, tag);
    if (z > -6 && Math.abs(x) < 7 && w > 0.11 && w < 6 && h > 0.085 && depth > 0.08 && tag !== 4) {
      const rim = (u, v) => [l + w * u, y + h * v, f + 0.002];
      stroke([rim(0, 0.08), rim(0, 1), rim(0.62, 1), rim(1, 1)], "#342439", 1.67);
      stroke([rim(0.07, 1), [x, t - 0.009, f + 0.003], rim(0.89, 1)], "#cf996f", 1.07);
      if (h > 0.52) stroke([rim(1, 0.05), [r - 0.009, y + h * 0.42, f], rim(1, 0.97)], "#b27b64", 1.32);
    }
    finish?.();
  }
  function turn(x, y, z, profile, paint, n = 16) {
    let prev;
    for (const [height, radius, k] of profile) {
      const ring = steps(n, (a) => [
        x + Math.sin(tau * a) * radius,
        y + height,
        z + Math.cos(tau * a) * radius,
      ]);
      if (prev)
        for (let i = 0; i < n; i++)
          quad(prev[i], prev[i + 1], ring[i + 1], ring[i], k || paint[i % paint.length]);
      prev = ring;
    }
    return prev;
  }
  function whole(box, build) {
    if (grouped) return build();
    const finish = solid?.(box, true);
    grouped = true;
    build();
    grouped = false;
    finish?.();
  }
  function column(x, y, z, h, r) {
    whole([x - r, x + r, y, y + h, z - r, z + r], () => shaft(x, y, z, h, r));
  }
  function shaft(x, y, z, h, r) {
    const marble = [
      "#ffdfa2",
      "#f3c08c",
      "#e7ae7d",
      "#ffc98d",
      "#f7d9ac",
      "#fff0c3",
      "#efd4b0",
      "#ffe1ac",
      "#f2d4aa",
      "#ddac8a",
      "#c2977d",
      "#936e67",
      "#9d7570",
      "#c4987d",
      "#aa7766",
      "#eeb88c",
    ];
    const s = r * 0.26, q = r * 1.1;
    block(x, y, z, r * 3.05, s, r * 3.05, "#be7860", "#ffddad", "#755467");
    turn(
      x,
      y,
      z,
      [
        [s, q * 1.3],
        [s * 1.6, q * 1.32, "#825761"],
        [2 * s, q * 1.04, "#ecbf86"],
        [h * .4, q * 1.01],
        [h - 3 * s, q * 0.79],
        [h - 2.9 * s, q * 0.94, "#704650"],
        [h - 2.5 * s, q * 0.9, "#c99454"],
        [h - 1.26 * s, r * 1.34],
        [h - s, r * 1.36, "#643646"],
      ],
      marble,
    );
    block(x, y + h - s, z, r * 2.9, s, r * 2.9, "#ffc68e", "#fff3cf", "#925f59");
    for (let i = -5; i <= 5; i++) {
      const a = i * 0.266;
      stroke(
        steps(4, (t) => [
          x + Math.sin(a) * q * (1.035 - t * t * 0.245),
          y + s * 2 + t * (h - s * 5),
          z + Math.cos(a) * q * (1.04 - t * t * 0.245),
        ]),
        i < 0 ? "#a46954" : "#fff1b9",
        i === -5 ? 1.75 : 0.89,
      );
    }
    if (r >= .25) for (const side of [-1, 1])
      stroke(steps(14, t => {
        const a = t * tau * 1.6, k = r * .5 * (1 - t * .75);
        return [x + side * (r * 1.12 + k * Math.sin(a)), y + h - s - r * .42 + k * Math.cos(a), z + r * 1.47];
      }), "#8b4a4a", 2.6);
  }
  function facade(x, y, z, w, h, { pier = "#e8b486", band = "#a94438", field = "#23616b", ground } = {}) {
    const n = Math.max(1, Math.round(w / 1.45)), k = w / n, l = x - w / 2;
    const face = (a, b, c, d, color, lift) =>
      quad([a, b, z + lift], [c, b, z + lift], [c, d, z + lift], [a, d, z + lift], color);
    block(x, y, z + .06, w, .2, .12, "#8a5a60", "#f1c99a", "#634055");
    if (ground) face(l, y + .2, l + w, y + h - .28, ground, .004);
    face(l, y + .2, l + w, y + .2 + h * .2, band, .012);
    stroke([[l, y + .2 + h * .2, z + .02], [l + w, y + .2 + h * .2, z + .02]], sun, 2.2);
    for (let i = 0; i < n; i++) {
      const a = l + i * k + k * .2, b = l + (i + 1) * k - k * .2, c = y + h * .34, d = y + h * .7;
      face(a, c, b, d, "#4b2c45", .008);
      face(a + .05, c, b, d - .05, band, .016);
      stroke([[a, c, z + .02], [b, c, z + .02], [b, d, z + .02]], "#f4bc80", 1.6);
    }
    for (let i = 0; i <= n; i++) {
      const p = l + .09 + i * (w - .18) / n;
      block(p, y + .2, z + .045, .16, h - .52, .09, pier, "#fff0c3", "#946458");
      block(p, y + h - .36, z + .06, .26, .08, .12, "#f8d09a");
    }
    face(l, y + h - .28, l + w, y + h - .09, field, .02);
    for (let i = 0; i < n * 3; i++)
      for (const u of [-.04, .04]) {
        const p = l + (i + .5) * k / 3 + u;
        stroke([[p, y + h - .26, z + .03], [p, y + h - .11, z + .03]], sun, 1.5);
      }
    block(x, y + h - .09, z + .09, w + .04, .09, .18, "#f8bb79", "#fff0c3", "#7a4a50");
    stroke([[l, y + h - .1, z + .03], [l + w, y + h - .1, z + .03]], "#342439", 3);
  }
  function frieze(x, y, z, w, scale = 1) {
    const s = scale;
    block(x, y, z, w, 0.36 * s, 0.64 * s, "#562f44", "#f4bc80", "#442940");
    block(x, y + 0.09 * s, z, w, 0.185 * s, 0.68 * s, "#23616b");
    for (const a of [0, 0.325]) block(x, y + a * s, z, w + 0.1 * s, 0.05 * s, 0.79 * s, "#f8bb79");
    const n = Math.ceil(w / (0.285 * s)),
      k = w / n;
    for (let i = 0; i < n; i++) {
      const l = x - w / 2 + i * k;
      stroke(
        [
          [0.5, 0.16],
          [0.72, 0.16],
          [0.72, 0.23],
          [0.2, 0.23],
          [0.2, 0.12],
          [1, 0.12],
          [1, 0.24],
        ].map(([a, b]) => [l + a * k, y + b * s, z + 0.342 * s]),
        sun,
        1.7 * s,
      );
    }
  }
  function temple(x, y, z, w, h, n, depth = Math.min(1.2 * w, 5.6)) {
    whole([x - w * .6, x + w * .6, y, y + h * 1.3 + w * .15, z - depth - .5, z + .6], () => sanctum(x, y, z, w, h, n, depth));
  }
  function sanctum(x, y, z, w, h, n, depth) {
    const bay = w / n, r = Math.min(h / 10.5, bay * .25), s = h / 3, near = z > -8;
    const middle = z - depth / 2, back = z - depth, eave = y + 1.1 * r + h * 1.125, ridge = eave + w * .15;
    for (let i = 0; i < 3; i++) {
      const out = (.95 - i * .22) * bay;
      block(x, y + i * r * .37, middle, w + out, r * .38, depth + out, "#c79175", "#f9d49e", "#805c6c");
    }
    y += 1.1 * r;
    const antis = n < 4, inner = antis ? w * .94 : w - 2.1 * bay, cella = depth - (antis ? 1.1 : 1.9);
    block(x, y, z - 1 - cella / 2, inner, h, cella, near ? "#d99a72" : "#754757", undefined, "#9a6358");
    if (near) facade(x, y, z - .99, inner, h, { pier: "#ffdcae", band: "#bd4f38", ground: "#efbd8a" });
    block(x, y, z - .97, bay * .8, h * .76, .1, "#3b2638", "#3b2638", "#3b2638");
    for (const side of [-1, 1]) block(x + side * bay * .45, y, z - .93, .1, h * .76, .14, "#e8b486");
    block(x, y + h * .76, z - .93, bay * 1.1, .12, .16, "#f8d09a");
    const flank = antis ? 0 : Math.max(2, Math.round((depth - bay) / (bay * 1.15)));
    if (antis) for (const side of [-1, 1]) block(x + side * w * .43, y, z - .5, w * .09, h, 1.1, "#efbd8a", "#fff0c3", "#c79175");
    for (let i = 0; i < n; i++) column(x + w * ((i + .5) / n - .5), y, z, h, r);
    for (const side of [-1, 1]) {
      const at = x + side * (w - bay) / 2;
      for (let i = 1; i <= flank; i++) column(at, y, z - i * (depth - bay * .5) / flank, h, r);
      block(at, y + h, middle, .64 * s, .36 * s, depth - .1, "#562f44", "#f4bc80", "#562f44");
      block(at, y + h + .09 * s, middle, .68 * s, .185 * s, depth, "#23616b");
      for (const a of [0, .325]) block(at, y + h + a * s, middle, .79 * s, .05 * s, depth + .1, "#f8bb79");
    }
    block(x, y + h, back + bay * .5, w, .36 * s, .64 * s, "#562f44");
    frieze(x, y + h, z, w + .08, s);
    const f = z + .16 * h, rear = back - .1;
    const gable = (d, u = 1, lift = 0) => [[x - w * .55 * u, eave + lift, d], [x, eave + (ridge - eave) * u + lift, d], [x + w * .55 * u, eave + lift, d]];
    const [left, top, right] = gable(f), [endLeft, endTop, endRight] = gable(rear);
    quad(left, right, endRight, endLeft, "#643646");
    quad(left, endLeft, endTop, top, "#aa4d42");
    quad(right, top, endTop, endRight, "#8e3f39");
    triangle(endRight, endTop, endLeft, "#713443");
    triangle(left, top, right, "#aa4d42");
    triangle(...gable(f + .01, .82, .05), "#713443");
    for (let i = 0, rows = Math.ceil(depth / .42); i <= rows; i++) {
      const d = f + (rear - f) * i / rows, rib = i % 3 ? "#6f2f35" : "#e2995a";
      for (const edge of [left, right]) stroke([[edge[0], eave + .012, d], [x, ridge + .012, d]], rib, 1.6);
    }
    for (const edge of [left, right]) stroke([[edge[0], eave, f], [edge[0], eave, rear]], sun, 3);
    stroke([top, endTop], "#e2995a", 5);
    const roof = [left, top, right];
    stroke(roof, sun, 3.2);
    stroke(roof.map(([a, c, d]) => [a, c - .08, d + .01]), "#4b2c45", 2.4);
    for (const [a, c, d] of roof) {
      triangle([a - .13, c, d + .03], [a + .13, c, d + .03], [a, c + .34, d + .03], "#e2995a");
      stroke([[a - .15, c + .2, d + .04], [a, c + .02, d + .04], [a + .15, c + .2, d + .04]], sun, 2);
    }
    for (let i = 0; i <= n * 2; i++) {
      const a = x + w * (i / (n * 2) - .5);
      triangle([a - .08, eave - .03, f + .02], [a + .08, eave - .03, f + .02], [a, eave + .15, f + .02], i % 2 ? "#e2995a" : "#b0553e");
    }
    for (let i = -4; i <= 4; i++) {
      const a = x + i * w * .071;
      stroke([[a - .09, eave + .09, f + .02], [a, eave + w * (.106 - .016 * Math.abs(i)), f + .02], [a + .09, eave + .09, f + .02]], "#efac5b", 2.75);
    }
  }
  function stone(x, y, z, w, h, d, ...finish) {
    whole([x - w * .7, x + w * .7, y, y + h, z - d * .7, z + d * .7], () => rock(x, y, z, w, h, d, ...finish));
  }
  function rock(x, y, z, w, h, d, colors, tag = 0, anchored = false) {
    const n = 9;
    const ring = steps(n - 1, (t) => [
      x + w * Math.cos(tau * t) * (0.68 + 0.25 * roll()),
      y + h * (0.25 + 0.38 * roll()),
      z + d * Math.sin(tau * t),
    ]);
    ring[n - 1] = ring[0];
    const top = [x + w * (roll() - 0.5) * 0.68, y + h, z];
    const upper = ring.map(([a, , b]) => [
      x + (a - x) * 0.73,
      y + h * (0.79 + roll() * 0.13),
      z + (b - z) * 0.7,
    ]);
    upper[n - 1] = upper[0];
    for (let i = 0; i < n - 1; i++) {
      quad(ring[i], ring[i + 1], upper[i + 1], upper[i], colors[i % colors.length], tag);
      triangle(top, upper[i], upper[i + 1], colors[2], tag);
      if (anchored) {
        const base = ([a,,b]) => [x+1.17*(a-x),y,z+1.12*(b-z)];
        const edge = ring[i], next = ring[i+1];
        quad(base(edge),base(next),next,edge,colors.at(-1),tag);
        if(i%2===0) stroke([base(edge),edge,upper[i],top],colors[0],1.27);
        const mix = (a,b,t)=>a.map((q,k)=>q+(b[k]-q)*t);
        for(let j=0;j<7 && z > -9;j++){
          const low = j < 3, t = low ? j/3 : (j-3)/4;
          const p = low ? mix(base(edge),edge,t) : mix(edge,upper[i],t);
          const q = low ? mix(base(next),next,t+.095) : mix(next,upper[i+1],t+.056);
          const stratum = f => {
            const [a,b,c]=mix(p,q,f);
            return [a+(a-x)*.044,b+h*.018*Math.sin(7*f+j),c+(c-z)*.044];
          };
          const mid=stratum(.52);
          triangle(p,mid,q,colors[(i+j)%colors.length]);
          stroke([p,stratum(.31),mid,stratum(.81),q],j%3===0?colors[2]:colors.at(-1),1.23);
        }
      } else triangle([x, y, z], ring[i + 1], ring[i], tag === 2 ? "#527043" : colors.at(-1), tag);
    }
  }
  function cypress(x, y, z, h) {
    const finish = plant?.(x, y, z, .06, h);
    const r = h * (0.057 + 0.037 * roll());
    block(x, y, z, 0.105, h * 0.28, 0.09, "#4a3643");
    turn(
      x,
      y,
      z,
      [
        [0.12 * h, 0.025],
        [0.27 * h, r * 0.84],
        [0.5 * h, r],
        [0.72 * h, r * 0.67],
        [h, 0.018],
      ],
      ["#325554", "#39675a", "#5f7750", "#647744", "#a3a550", "#374954", "#2e394a", "#25444b", "#2a4c50"],
      9,
    );
    for (let i = 0; i < 32; i++) {
      const s = roll() * 1.7 - 0.85,
        t = 0.18 + roll() * 0.69;
      const p = x + s * r * Math.min(0.85, 2 * (0.91 - t)),
        a = y + h * t;
      stroke(
        [
          [p, a, z + r * 0.84],
          [p + r * 0.13, a + 0.046 * h, z + r],
          [p + 0.015, a + h * 0.067, z + r],
        ],
        s > 0.1 ? "#8c974f" : "#212f45",
        1 + roll() * 1.4,
      );
    }
    finish?.();
  }
  function tree(x, y, z, s = 1, bloom = false, leaves) {
    const finish = plant?.(x, y, z, .24*s, 2.2*s);
    const start = index;
    const originalTreeSamples = 3288;
    index += originalTreeSamples;
    let k = 0;
    const draw = () => random(start, ++k);
    const near = z > -7;
    const bark = ["#3a2c38", "#4d383b", "#754032", "#905438", "#714036", "#432e36"];
    const green = leaves ?? (bloom ? ["#934b70", "#ce607d", "#e8808d", "#f8b3a0", "#ffe8cb"]
      : ["#1e4543", "#305648", "#537844", "#89a348", "#cad767"]);
    const lean = (draw() - .5) * .48;
    const at = (a, b, c) => [x + a * s, y + b * s, z + c * s];
    function limb(spine) {
      const rows = spine.map(([u, v, w, r], j) => {
        const a = spine[j-1] || spine[j], b = spine[j+1] || spine[j];
        const angle = Math.atan2(b[1] - a[1], b[0] - a[0]);
        return steps(6, t => at(u + r*Math.sin(angle)*Math.sin(t*tau),
          v - r*Math.cos(angle)*Math.sin(t*tau), w + r*Math.cos(t*tau)));
      });
      for (let j = 1; j < rows.length; j++) {
        const a = rows[j-1], b = rows[j];
        for (let i = 0; i < 6; i++) quad(a[i], b[i], b[i+1], a[i+1], bark[(i+3)%6]);
      }
      for (const edge of near ? [0,1,5] : [0])
        stroke(rows.map(row=>row[edge]), edge === 0 ? "#ce8750" : "#302434", edge === 1 ? 1.92 : 1.32);
    }
    limb([[0,0,0,.31],[.04,.29,.025,.22],[lean,.82,0,.16],[lean-.08,1.39,-.08,.12],[.08,2.52,0,.056]]);
    if (near) for (let i = 0; i < 6; i++) {
      const a = (i / 5 - .5) * 3.65, dx = Math.sin(a), dz = Math.cos(a);
      const r = .65 + .32 * draw();
      limb([[.04,.48,.02,.11],[dx*.28,.12,dz*.26,.082],
        [dx*.54,.054,dz*.5,.052],[dx*r,.003,dz*r,.007]]);
    }
    function spray(u,v,w,r) {
      const center = at(u,v,w), top = at(u,v+.43*r,w);
      const rim = steps(near ? 9 : 7, t => {
        const d = r*(.39 + draw()*.37);
        return at(u+Math.cos(t*tau)*d, v+(draw()-.55)*r*.16, w+Math.sin(t*tau)*d*.92);
      });
      rim[rim.length-1] = rim[0];
      const lower = at(u,v-.22*r,w);
      const crown = rim.map(([a,b,c]) => [center[0] + (a-center[0])*.69, b+.27*r*s, center[2]+(c-center[2])*.67]);
      for(let i=1;i<rim.length;i++){
        const a=rim[i-1], b=rim[i], c=crown[i-1], d=crown[i];
        triangle(lower,a,b,green[0],2);
        quad(a,b,d,c,green[draw() < .55 ? 1 : 2],2);
        triangle(c,d,top,green[draw() < .65 ? 3 : 2],2);
        if (!near && i%2) continue;
        const tip = [a[0]+s*r*(draw()-.5)*.36,a[1]-.11*r*s,a[2]+.15*r*s];
        triangle(a,c,tip,green[1],2);
        for(let j=0;j<(near?4:1);j++){
          const p = j%2 ? a : c;
          const l = (.077+.128*draw())*r*s;
          const q = [p[0]+(draw()-.5)*l*2,p[1]+l*(draw()-.26),p[2]+l*.51];
          const mid = [q[0]+l*.25,p[1]+l*.17,q[2]-.017];
          triangle(p,mid,q,green[j%2 ? 2 : 4],2);
          if (j===0) stroke([p,mid,q],bloom ? "#ffeed0" : "#dbcc67",1.56);
        }
      }
    }
    const branches = near ? 8 : 6;
    for(let i=0;i<branches;i++){
      const a=i*2.4, dx=Math.cos(a), dz=Math.sin(a);
      const r=(1-i/branches)*1.36 + draw()*.29, v=1.78+i*.94/branches+draw()*.24;
      limb([[lean*.9-.06,1.08+i*.08,-.034,.091],
        [lean+dx*r*.42,1.52+i*.07,dz*.26,.058],
        [dx*r*.82,v-.31,dz*.56,.044],[dx*r,v,dz*.63,.014]]);
      spray(dx*r,v,dz*.63,.93+draw()*.29);
      if (near) spray(dx*(r-.27),v+.06+draw()*.29,dz*.39,.83);
    }
    finish?.();
  }
  return { roll, block, quad, turn, tree, cypress, stone, column, temple, frieze, facade, stroke, triangle, light: (...at) => lamp?.(...at) };
}
