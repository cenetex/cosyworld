const vaults = new Set(["greek-lemnos", "greek-sicily", "greek-egypt-tomb", "greek-argos-tomb", "greek-scythian-crag"]);

export const isVault = id => vaults.has(id);

export function approachVault(points, reverse) {
  const a = points[reverse ? points.length - 1 : 0];
  const b = points[reverse ? 0 : points.length - 1];
  const dx = b[0] - a[0], dz = b[2] - a[2];
  const run = Math.min(5, dz * .4);
  const size = Math.hypot(dx, dz - run);
  for (let i = 1; i < points.length - 1; i++) {
    const p = points[reverse ? points.length - 1 - i : i];
    const distance = (run + size) * i / (points.length - 1);
    const t = Math.max(0, (distance - run) / size);
    const u = 1 - t;
    const flare = Math.sin(Math.PI * i / (points.length - 1)) * Math.tanh(dx / 9);
    p[0] = a[0] + .94 * flare + dx * t * t * (1 + u * 1.7);
    p[2] = a[2] + Math.min(run, distance) + t * (dz - run + u * Math.min(3, Math.abs(dx) * .38));
  }
}

const lapis = "#246275", ochre = "#e99f4f", slate = "#3a3347", cinnabar = "#993d34";

function tomb({ block, column, frieze, stroke }, egypt, vessel) {
  const trim = egypt ? lapis : cinnabar;
  for (let j = 0; j < 6; j++) {
    const z = -3.84 + j * 1.18;
    for (const s of [-1, 1]) {
      block(s * 3.39, .48, z, .56, 3.86, 1.2, "#a47a63", "#edbc75", "#9a7560");
      if (!(j % 2)) continue;
      column(s * 2.63, .65, z, 2.96, .32);
      block(2.63 * s, 3.29, z, .87, .17, .89, trim, ochre);
      block(2.63 * s, .64, z, .92, .38, .92, "#a16d54", "#fbd688");
    }
  }
  block(0, 3.65, -.8, 7.24, .67, 6.9, "#b37b4a", "#c59864", "#684546");
  block(0, .52, -4.16, 6.44, 3.36, .53, "#805549");
  for (const z of [-3.66, 2.55]) {
    block(0, 3.35, z, 7.2, .43, .53, trim, ochre);
    frieze(0, 3.43, z + .26, 7.24, .74);
    for (const s of [-1, 1]) {
      block(s * 3.4, .15, z, 2.08, 3.88, .96, "#cd965f", "#edc17c", "#8e5d51");
      block(s * 3.4, 3.95, z, 2.3, .19, 1.2, trim, ochre);
      if (egypt) {
        block(s*3.4,4.13,z,2.48,.29,1.31,ochre,lapis);
        for (const u of [-.66,0,.66]) {
          const x = s*3.4+u;
          block(x,.87,z+.49,.47,2.73,.04,lapis);
          block(x,1,z+.51,.25,2.47,.04,slate);
          for (const y of [1.01,2.87,3.22]) block(x,y,z+.54,.31,.093,.052,ochre);
        }
      } else for (let i = 0; i < 6; i++) {
        const x = s * 3.42, y = 1.02 + .39 * i;
        stroke([[x-.18,y,z+.49],[x,y+.18,z+.49],[x+.18,y,z+.49]], trim, 2.1);
      }
    }
  }
  const h = egypt ? 1.96 : 1.22;
  block(0, .64, -2.54, 3.22, .38, 1.24, "#af765a", "#f4ca88");
  block(0, 1, -2.54, 2.84, .61, .97, trim, "#fddca1");
  block(0, 1.56, -2.54, 2.97, .13, 1.13, ochre, "#fbd6a6");
  block(0, 1.7, -3.15, 1.48, h, .58, "#d19756", ochre);
  for (let j = 0; j < 6; j++)
    block(0, 1.84 + h * j / 7, -2.85, .94 - .18 * (j % 3), .047, .033, trim);
  for (const s of [-1, 1]) vessel(1.13 * s, 1.69, -2.48, .48);
}

function cavern({ stone, block, stroke, roll }, id, vessel) {
  const sicily = id === "greek-sicily", crag = id === "greek-scythian-crag";
  const colors = sicily ? ["#814741", "#99543a", "#c98c55", "#70383f", "#58323b"] :
    crag ? ["#465575", "#63708b", "#879aa4", "#3d425b", "#29374a"] :
      ["#57465f", "#72516b", "#bc8272", "#514254", "#423249"];
  for (const s of [-1, 1]) {
    for (let i = 0; i < 8; i++) {
      const z = 2.78 - i * 1.01;
      stone(s * (3.61 + .32 * roll()), -.08, z, 1.52, 4.23 + roll() * 1.42, 1.32, colors, 0, true);
      stone(s * (2.39 + roll()), .52, z, .44, .21 + .47 * roll(), .52, colors, 0, true);
      stone(2.21 * s, 3.31, z, 1.58, 1.42 + roll(), 1.42, colors, 0, true);
    }
    if (!crag) vessel(s * 1.93, .66, -1.79, .61);
  }
  for (let i = -3; i <= 3; i++) {
    if (i || !crag) stone(i * .87, .42, -4, 1.21, 4.82 + .83 * roll(), 1.1, colors, 0, true);
    stone(i, 3.69, 2.54, 1.45, 1.48 + .94 * roll(), .94, colors, 0, true);
    if (!crag) stone(i, 3.83, -.85, 1.51, 2.1, 3.43, colors, 0, true);
  }
  if (sicily) {
    for (let i = -4; i <= 4; i++)
      block(i * .38, .63, -2.39, .115, .68 + roll() * .19, .11, "#995d3d", "#f0b066");
    for (const y of [.87, 1.18]) block(0, y, -2.29, 3.45, .09, .093, "#97663d");
  } else if (!crag) {
    for (let j = 0; j < 9; j++)
      stroke([[-1.17, 1.1 + j * .04, -2.21], [0, .92 + j * .05, -2.24],
        [1.12, 1.08 + j * .05, -2.21]], j % 3 ? "#b86745" : ochre, 3);
    for (const s of [-1, 1]) block(1.12 * s, .62, -2.25, .17, 1.12, .15, "#614032");
  }
}

export function vaultRoom(g, art, id, vessel) {
  if (id.endsWith("-tomb")) tomb(art, id === "greek-egypt-tomb", vessel);
  else cavern(art, id, vessel);
  for (const side of [-1, 1]) {
    const x = side * 2.12;
    art.block(x, .63, -1.11, .27, .86, .28, slate, ochre);
    art.block(x, 1.48, -1.11, .42, .12, .41, "#ae7444", ochre);
    art.triangle([x-.14,1.6,-1.11], [x+.13,1.6,-1.11], [x-.06,1.93,-1.11], "#ffd384", 4);
    g.light?.(x, 1.91, -1.04, 1.5);
  }
}
