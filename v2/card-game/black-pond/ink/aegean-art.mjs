const sun = "#ffdfa2";
const tau = Math.PI * 2;
const steps = (n, fn) => Array.from({ length: n + 1 }, (_, i) => fn(i / n, i));
export function atelier({ triangle, stroke, plant }, random) {
  let index = 0;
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
  function column(x, y, z, h, r) {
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
    const s = r * 0.26;
    block(x, y, z, r * 2.89, s, r * 2.89, "#be7860", "#ffddad", "#755467");
    turn(
      x,
      y,
      z,
      [
        [s, r * 1.34],
        [s * 1.35, r * 1.34, "#825761"],
        [2 * s, r * 1.03, "#ecbf86"],
        [h - 3 * s, r * 0.82],
        [h - 2.9 * s, r * 0.94, "#704650"],
        [h - 2.5 * s, r, "#c99454"],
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
          x + Math.sin(a) * r * (1.03 - t * 0.21),
          y + s * 2 + t * (h - s * 5),
          z + Math.cos(a) * r * (1.034 - t * 0.21),
        ]),
        i < 0 ? "#a46954" : "#fff1b9",
        i === -5 ? 1.75 : 0.89,
      );
    }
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
  function temple(x, y, z, w, h, n) {
    const r = (w / n) * 0.155;
    for (let i = 0; i < 3; i++)
      block(
        x,
        y + i * r * 0.37,
        z,
        w + ((0.7 - i * 0.2) * w) / n,
        r * 0.38,
        2.1 - i * 0.31,
        "#c79175",
        "#f9d49e",
        "#805c6c",
      );
    y += 1.1 * r;
    block(x, y, z - 1, w, h, 0.3, "#754757");
    for (let i = 0; i < n; i++) column(x + w * ((i + 0.5) / n - 0.5), y, z, h, r);
    frieze(x, y + h, z, w + 0.08, h / 3);
    const t = y + h * 1.12,
      b = z + 0.12 * h;
    const roof = [
      [x - w * 0.55, t, b],
      [x, t + w * 0.143, b],
      [x + w * 0.55, t, b],
    ];
    triangle(...roof, "#aa4d42");
    triangle(
      [x - w * 0.45, t + 0.06, b + 0.01],
      [x, t + w * 0.12, b + 0.01],
      [x + w * 0.45, t + 0.06, b + 0.01],
      "#713443",
    );
    stroke(roof, sun, 3.2);
    for (let i = -4; i <= 4; i++) {
      const a = x + i * w * 0.071;
      stroke(
        [
          [a - 0.09, t + 0.09, b + 0.02],
          [a, t + w * (0.106 - 0.016 * Math.abs(i)), b + 0.02],
          [a + 0.09, t + 0.09, b + 0.02],
        ],
        "#efac5b",
        2.75,
      );
    }
  }
  function stone(x, y, z, w, h, d, colors, tag = 0, anchored = false) {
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
  return { roll, block, quad, turn, tree, cypress, stone, column, temple, frieze, stroke, triangle };
}
