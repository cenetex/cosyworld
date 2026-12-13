import { buildCadmea } from "./shore-cadmea.mjs";

export function buildThebes(kit, state) {
  const { quad, box, beam, cylinder } = kit;
  const { docked, night } = state;
  const stone = [0.297, 0.6, 0.385, 0.659];
  const block = [0.389, 0.827, 0.57, 0.904];
  const wood = [0.27, 0.476, 0.291, 0.553];
  const rope = night ? "#907050" : "#ba8a55";
  const iron = night ? "#281f24" : "#473326";
  const grade = (z) => 0.34 + Math.min(7.6,Math.max(0, -z - 2)) * 0.134;

  function ground(material, left, right, far, near, uv, slope) {
    const top = slope ? grade(far) : 0.34;
    const base = slope ? grade(near) : 0.34;
    quad(material, [[left, top, far], [right, top, far], [right, base, near], [left, base, near]], uv);
  }
  function waterfront() {
    const tile = [0.018, 0.826, 0.847, 0.994];
    for (let i = -2; i <= 1; i++) {
      const x = i * 8;
      for (let j = 0; j < 5; j++) {
        const z = 4.2 + 2.05 * j;
        const [u, v, s, t] = tile;
        ground("harbor", x, x + 8, z, z + 2.05, [i % 2 ? s : u, j % 2 ? t : v, i % 2 ? u : s, j % 2 ? v : t]);
      }
      box("harbor", [x + 4, 0.12, 4.31], [8, 0.42, 0.22], stone, 0.74);
    }
    for (let i = 0; i < 5; i++) {
      const z = 4.2 - 3.1 * i;
      const far=Math.max(-9.6, z-3.1);
      const uv = i % 2 ? [0.213, 0.879, 0.953, 0.677] : [0.213, 0.677, 0.953, 0.879];
      ground("road", -16, -4.4, far, z, uv, true);
      for (let k = 0; k < 3; k++) {
        const at = z - (k + 0.5) * (z-far) / 3;
        const h = grade(at) + 0.24;
        box("harbor", [-4.285, h / 2 - 0.13, at], [0.38, h + 0.26, 1.025], stone, 0.86 + 0.09 * (k % 2));
        box("harbor", [-4.285, h + 0.058, at], [0.46, 0.116, 1.02], block);
      }
    }
  }

  function hillside() {
    const horizon = night ? 0.417 : 0.451;
    const panels = [
      [-61, -17, -44, -34, 0.88, 0.993],
      [-44, -34, 41, -34, 0.993, horizon],
      [41, -34, 61, -17, horizon, night ? 0.366 : 0.55],
    ];
    for (const [x, z, X, Z, u, U] of panels) {
      quad("road", [[x, 20, z], [X, 20, Z], [X, -1, Z], [x, -1, z]], [u, 0.025, U, 0.36]);
      quad("road", [[x, 51, z], [X, 51, Z], [X, 20, Z], [x, 20, z]], [u, 0, U, 0.025]);
    }
    for (let i = 0; i < 11; i++) {
      const x = 8.3 + i * 1.75;
      box("harbor", [x, 0.26, -5.74], [1.74, 0.8, 1.45], stone);
      box("harbor", [x, 0.71, -5.74], [1.75, 0.12, 1.54], block);
    }
    for (const x of [8.3, 16.6]) {
      cylinder("harbor", [x, 0.76, -5.74], 1.37, 0.53, 0.26, stone, 1, 7);
      cylinder(iron, [x, 2.13, -5.74], 0.29, 0.24, 0.42, wood);
      if (night) cylinder("#ffbc52", [x, 2.41, -5.74], 0.47, 0.21, 0, wood);
    }
  }
  function amphora(x, y, z, h) {
    const clay = [0.054, 0.843, 0.082, 0.875];
    const pot = (at, height, base, top, light) =>
      cylinder("road", [x, y + h * at, z], h * height, h * base, h * top, clay, light, 9);
    pot(0, 0.53, 0.14, 0.31, 0.84);
    pot(0.53, 0.21, 0.31, 0.14, 1.05);
    pot(0.74, 0.17, 0.14, 0.13, 0.76);
    pot(0.91, 0.06, 0.15, 0.19, 1.21);
    cylinder(iron, [x, y + h * 0.97, z], h * 0.008, h * 0.14, h * 0.14, wood);
    for (const s of [-1, 1]) {
      const handle = [x + s * h * 0.34, y + h * 0.82, z];
      beam("road", [x + s * h * 0.12, y + h * 0.89, z], handle, h * 0.047, clay);
      beam("road", handle, [x + s * h * 0.27, y + h * 0.53, z], h * 0.05, clay);
    }
  }
  function moorings() {
    for (const x of [-3.14, -1.77, 3.39, 5.78]) {
      cylinder("harbor", [x, 0.34, 4.61], 0.43, 0.236, 0.196, [0.101, 0.722, 0.132, 0.769], 1, 8);
      for (let i = 0; i < 3; i++) {
        const r = 0.31 - 0.024 * i;
        cylinder(rope, [x, 0.34 + 0.057 * i, 4.61], 0.052, r, r - 0.015, wood, 0.81 + 0.1 * i);
      }
    }
    line([-3.14, 0.62, 4.61], [-1.77, 0.62, 4.61], 0.235, 0.041);
    line([3.39, 0.64, 4.61], [5.78, 0.64, 4.61], 0.26, 0.04);
    amphora(3.65, 0.34, 5.53, 0.79);
    amphora(3.13, 0.34, 5.66, 0.53);
    const slats = [0.052, 0.41, 0.076, 0.515];
    for (const [x, z, angle] of [[5.26, 5.47, 0.16], [5.63, 6.38, -0.23]]) {
      box("harbor", [x, 0.68, z], [0.82, 0.68, 0.78], slats, 1.04, angle);
      for (const y of [0.41, 0.94])
        box("harbor", [x, y, z], [0.85, 0.08, 0.81], wood, 0.92, angle);
    }
  }
  function cypress(x, z, h) {
    const leaf = [0.932, 0.123, 0.945, 0.224];
    const bottom = grade(z);
    cylinder("harbor", [x, bottom, z], 0.92, 0.12, 0.08, wood, 0.73, 6);
    for (const [y, r, s, light] of [[0, 0.055, 0.094, 0.65], [0.29, 0.095, 0.071, 0.93], [0.56, 0.072, 0.036, 1.11], [0.75, 0.036, 0, 1.2]]) {
      cylinder("road", [x + 0.096 * y, bottom + 0.51 + h * y, z], h * 0.31, h * r, h * s, leaf, light, 7);
    }
  }

  function line(a, b, sag, width = 0.022) {
    let previous = a;
    for (let i = 1; i <= 6; i++) {
      const t = i / 6;
      const p = a.map((v, k) => v + t * (b[k] - v));
      p[1] -= 4 * sag * t * (1 - t);
      beam(rope, previous, p, width, wood);
      previous = p;
    }
  }
  function ship() {
    const brass = night ? "#c89450" : "#d9a958";
    const sail = night ? "#b7a38b" : "#fff1ce";
    const timber = [0.604, 0.664, 0.746, 0.678];
    const bow = (t, y, w) => [0.17 + 4.76 * t - 0.86 * w, y, -4.77 + 8.04 * t + 0.51 * w];
    const deck = (t, side, dy = 0) => {
      const arch = Math.sin(t * Math.PI);
      return bow(t, 1.4 - 0.49 * arch + dy, side * (0.07 + 1.03 * arch));
    };
    for (let i = 0; i < 10; i++) {
      const a = i / 10, b = a + 0.1;
      quad("harbor", [deck(a, 1), deck(a, -1), deck(b, -1), deck(b, 1)], wood, 1.22);
      for (const side of [-1, 1]) {
        const low = t => bow(0.046 + t * 0.897, -0.1, side * (0.03 + 0.69 * Math.sin(Math.PI * t)));
        const rail = t => deck(t, side, 0.28);
        const x = 0.535 + 0.328 * a;
        quad("harbor", [deck(a, side), deck(b, side), low(b), low(a)], [x, 0.599, x + 0.033, 0.678]);
        beam("harbor", deck(a, side), deck(b, side), 0.105, timber, 1.2);
        beam(brass, deck(a, side, -0.09), deck(b, side, -0.09), 0.025, wood);
        beam("harbor", deck(a, side), rail(a), 0.063, timber);
        beam("harbor", rail(a), rail(b), 0.052, timber);
      }
    }
    const eye = [0.79, 0.565, 0.858, 0.628];
    quad("harbor", [deck(0.79, 1.1, -0.08), deck(0.96, 1.11, -0.08), deck(0.96, 1.11, -0.48), deck(0.79, 1.1, -0.48)], eye);
    for (const end of [0, 1]) {
      const stem = bow(end ? 1.028 : -0.028, end ? 2.34 : 1.98, 0);
      beam("harbor", bow(end ? 0.942 : 0.046, -0.06, 0), stem, 0.18, timber);
      cylinder(brass, stem, 0.095, 0.146, 0.11, wood);
    }
    const peak = bow(0.49, 5.42, 0);
    cylinder("harbor", bow(0.49, 0.89, 0), 4.64, 0.104, 0.058, wood, 1.35);
    const spar = (w, h = 0) => bow(0.49, 4.41 + 0.06 * w + h, w);
    beam("harbor", spar(-2.19), spar(2.19), 0.093, wood);
    for (let i = -3; i < 3; i++) {
      const w = i * 0.655;
      cylinder(sail, spar(w + 0.328, -0.235), 0.235, 0.19, 0.26, wood);
      beam(sail, spar(w, -0.076), spar(w + 0.33, -0.18), 0.23, wood, 0.94);
      beam(sail, spar(w + 0.33, -0.18), spar(w + 0.655, -0.076), 0.23, wood, 0.88);
      beam(rope, spar(w, 0.068), spar(w, -0.22), 0.043, wood);
    }
    for (const side of [-1, 1]) {
      line(peak, spar(1.93 * side), 0.066);
      line(peak, deck(side === 1 ? 1 : 0, 0, 0.58), 0.08);
      line(spar(2 * side), deck(0.77, side, 0.27), 0.13);
      line(peak, deck(0.31, side, 0.27), 0.05);
      box("harbor", bow(0.49 + side * 0.16, 1.17, 0), [0.81, 0.42, 0.78], [0.544, 0.534, 0.568, 0.57], 1.15, 0.54);
    }
    line(deck(0.95, 1, 0.26), [5.78, 0.64, 4.61], 0.17, 0.035);
    line(deck(0.05, 1), [-4.51, 0.94, -3.55], 0.44, 0.033);
  }

  function arcade(x, z, width, rise) {
    const y = grade(z);
    const front = z + 1.27;
    const tiles = [0.25, 0.406, 0.307, 0.421];
    const plaster = [0.113, 0.369, 0.129, 0.437];
    const shop = [0.252, 0.461, 0.367, 0.589];
    const h = y + rise;
    box("harbor", [x, y + rise / 2 - 0.24, z - 0.48], [width, rise + 0.43, 2.45], plaster, 0.86);
    const wall = x + width / 2;
    for (const post of [z - 1.62, z - 0.41, z + 0.65])
      box("harbor", [wall, y + rise / 2 - 0.27, post], [0.17, rise + 0.3, 0.164], wood);
    for (const level of [y + 0.24, h - 0.5])
      box("harbor", [wall, level, z - 0.48], [0.18, 0.13, 2.46], wood, 0.88);
    box("harbor", [wall, y + 1.31, z - 0.96], [0.065, 1.21, 0.8], [0.325, 0.477, 0.356, 0.535]);
    box("harbor", [wall, y + 0.68, z - 0.96], [0.28, 0.11, 1.03], block);
    const edge = width / 2 + 0.25;
    quad("harbor", [[x - edge, h + 0.79, z - 0.31], [x + edge, h + 0.79, z - 0.31], [x + edge, h, front + 0.33], [x - edge, h, front + 0.33]], tiles);
    quad("harbor", [[x - edge, h, z - 2], [x + edge, h, z - 2], [x + edge, h + 0.79, z - 0.31], [x - edge, h + 0.79, z - 0.31]], tiles);
    beam("harbor", [x - edge, h, front + 0.33], [x + edge, h, front + 0.33], 0.17, tiles);
    for (const side of [-1, 1]) {
      const end = x + side * (edge - 0.26);
      beam("harbor", [end, h + 0.76, z - 0.31], [end, h, front + 0.33], 0.15, wood);
      beam("harbor", [end, h + 0.76, z - 0.31], [end, h, z - 2], 0.15, wood);
      const gable = [end, h + 0.76, z - 0.31];
      quad("harbor", [gable, gable, [end, h - 0.04, front + 0.33], [end, h - 0.04, z - 2]], plaster);
      box("harbor", [end, h - 0.19, z - 0.15], [0.14, 0.24, 3.26], wood);
    }
    const bays = Math.max(1, Math.round(width / 3.4));
    for (let i = 0; i <= bays; i++) {
      const col = x - width / 2 + 0.19 + i * (width - 0.38) / bays;
      cylinder("harbor", [col, y - 0.22, front], rise, 0.18, 0.138, stone, 1.08, 8);
      box("harbor", [col, h - 0.18, front], [0.43, 0.29, 0.43], block);
      box("harbor", [col, y + 0.01, front], [0.46, 0.47, 0.46], stone);
      if (i === bays) break;
      const next = col + (width - 0.38) / bays;
      const face = z + 0.756;
      quad("harbor", [[col, h - 0.22, face], [next, h - 0.22, face], [next, y, face], [col, y, face]], shop);
      if (night) {
        const a = col + 0.45;
        beam(iron, [a, h, front], [a, h - 0.35, front], 0.03, wood);
        cylinder("#ffbd66", [a, h - 0.57, front], 0.24, 0.109, 0.09, block, 1.2, 6);
      }
    }
  }
  function courtyard() {
    const y=grade(-10);
    const plaster=[.588,.455,.625,.532];
    const marble=[.732,.568,.784,.603];
    const timber=[.056,.737,.113,.779];
    const floor=[.23,.675,.918,.977];
    const clay=[.256,.107,.288,.337];
    const wall=(x,X,z,h,uv)=>{
      quad("court",[[x,y+h,z],[X,y+h,z],[X,y,z],[x,y,z]],uv);
    };
    for(let j=0;j<2;j++){
      ground("court",-14,-2,-18+j*4.21,-13.79+j*4.21,j?floor:[.23,.977,.918,.675],true);
    }
    // Return the quay wall around the corner under the east exit.
    for (let j=0;j<4;j++)
      box("court",[-3.11,y-.18-j*.36,-9.48+j*.29],[2.26,.36,.48],marble,.92);
    wall(-14.52,-10.19,-16.77,4.96,[.002,.008,.322,.662]);
    wall(-10.21,-2.68,-16.77,2.31,[.333,.392,.959,.665]);
    box("court",[-6.43,y+2.32,-16.75],[7.61,.14,.41],timber);
    for(const x of [-9.69,-8.27,-5.76,-3.49]){
      box("court",[x,y+1.18,-16.58],[.192,2.42,.21],clay);
      box("court",[x,y+2.38,-16.58],[.27,.14,.33],marble);
    }
    for(let i=0;i<17;i++){
      const p=[-10.09+i*.46,y+2.32+.082*Math.sin(i*1.6),-16.44];
      cylinder("court",p,.21+.24*Math.sin(i*2.2)**2,.41,.27,[.337,.24,.417,.368],.92+.14*Math.cos(i),6);
    }
    for(const x of [-3.49,-13.82]){
      for(const z of [-13.36,-15.34]){
        box("court",[x,y+1.372,z],[.29,2.76,.29],clay,.97);
        box("court",[x,y+2.754,z],[.42,.18,.42],marble);
      }
    }
    for(const x of [-13.61,-10.41]){
      cylinder("court",[x,y,-15.49],3.82,.206,.159,clay,1,9);
      for(const t of [.12,3.67])
        box("court",[x,y+t,-15.49],[.55,.28,.54],marble);
    }
    box("court",[-12.11,y+3.88,-16.2],[4.75,.32,2.15],timber);
    box("court",[-14.24,y+1.51,-15.02],[.31,3.02,3.48],plaster);
    box("court",[-3.21,y+1.33,-15.02],[.26,2.67,3.48],plaster);
    box("court",[-3.19,y+2.66,-13.34],[.42,.13,6.9],timber);
    for(const x of [-3.28,-13.48]){
      for(let i=0;i<3;i++){
        const width= .47+.31*(3-i);
        box("court",[x, y+.123+.236*i,-14.53],[width,.244,2.2],marble,.87);
      }
    }
    const well=[-6.92,y,-15.11];
    const lip=[.538,.602,.591,.638];
    for(const [lift,h,r,k] of [[0,.14,1.23,.81],[.14,.76,.94,1],[.9,.15,1.04,1.12]])
      cylinder("court",[well[0],y+lift,well[2]],h,r,r,lip,k,14);
    cylinder(iron,[well[0],y+1.05,well[2]],.019,.81,.81,lip,1,14);
    for(const x of [-7.76,-6.08])
      beam("court",[x,y+.97,-15.11],[x,y+2.51,-15.11],.096,timber);
    beam("court",[-8.04,y+2.49,-15.11],[-5.81,y+2.49,-15.11],.14,timber);
    beam(rope,[-6.93,y+2.41,-15.11],[-6.93,y+.93,-15.11],.029);
    for(const [x,z,h] of [[-8.56,-15,1.05],[-8.08,-14.84,.54],[-5.56,-14.61,.89],[-4.2,-13.12,1.08],[-9.96,-14.64,.76]])
      amphora(x,y,z,h);
    const table=[-11.19,y+.97,-13.56];
    box("court",table,[2.52,.113,1.05],timber);
    for(const x of [-12.23,-10.13])
      for(const z of [-13.96,-13.17])
        box("court",[x,y+.48,z],[.109,.96,.109],timber);
    box("court",[-10.84,y+.72,-13.025],[.73,.68,.038],[.136,.577,.191,.729]);
    amphora(-11.65,y+1.026,-13.62,.61);
    if(night){
      beam(iron,[-10.12,y+3.75,-15.42],[-10.12,y+2.64,-15.42],.034);
      cylinder("#ffc276",[-10.12,y+2.27,-15.42],.39,.16,.11,undefined,1.3,6);
    }
  }
  hillside();
  waterfront();
  moorings();
  arcade(-12.18, -0.46, 5.02, 2.44);
  arcade(-12.11, -4.12, 5.13, 3.54);
  courtyard();
  buildCadmea(kit, state);
  for (const [x, z, h] of [
    [-9.95, 1.21, 5.25], [-10.71, 1.76, 4.02], [-9.39, -3.02, 5.94],
    [-12.98, -18.31, 6.4], [-9.33, -17.86, 4.11], [-5.05, -4.58, 4.44],
    [-4.96, -6.04, 3.82], [-4.41, -17.42, 5.32], [-4.82, -17.63, 4.9],
  ]) cypress(x, z, h);
  amphora(-9.41, 0.34, -0.92, 0.93);
  amphora(-9.04, 0.34, -1.13, 0.5);
  amphora(-4.97, 0.34, 0.42, 0.64);
  box("harbor", [-9.48, 0.711, 2.75], [0.62, 0.143, 1.54], block);
  for (const z of [2.24, 3.23])
    box("harbor", [-9.48, 0.49, z], [0.47, 0.31, 0.25], stone);
  if (docked) ship();
}
