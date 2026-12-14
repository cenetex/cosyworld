const tau = 2 * Math.PI;
const { sin, cos, max, min, abs } = Math;
const clamp = x => min(1, max(0, x));
const polar = (a, r, y) => [sin(a)*r, y, -cos(a)*r];
const tone = (hex, gain) => [16, 8, 0].map(k => (hex >> k & 255) * gain / 255);

// Keep the valley open to the setting sun. Further ridges are pushed into violet.
function valley(mesh, rand) {
  for (const [radius, ink, shift] of [[43,0x847992,.32],[26,0x57516c,-.6],[15,0x574851,1.2]]) {
    let previous;
    for (let i = 0; i <= 112; i++) {
      const a = i*tau/112;
      const valley = clamp((1-cos(a-.38))*3.5);
      const ridge = .16 + .05*sin(7*a+shift*6) + .04*sin(12*a+shift) + .07*rand();
      const h = radius*(valley*ridge + .025 + .04*rand()) - .55;
      const row = [
        polar(a, radius*(1+.08*rand()), h),
        polar(a, radius*(.81+.16*rand()), h*.56-.43),
        polar(a, radius*(.65+.18*rand()), h*.22-1),
        polar(a, radius*.62,-6),
      ];
      if (previous) for (let j=0; j<3; j++) {
        const light = 1 - .115*j + .11*cos(4*a+shift);
        mesh.tri(previous[j], row[j], row[j+1], tone(ink,light+.21*rand()));
        mesh.tri(previous[j], previous[j+1], row[j+1], tone(ink,light-.18*rand()));
      }
      previous = row;
    }
  }
}

function path(x, z) {
  return clamp(1.3 - abs(x - 1.72 + z*.23 + .49*sin(z*.92)) * 1.44);
}

function height(x,z) {
  const r = Math.hypot(x,z);
  const bank = clamp((r-2.75)*.54) * (1-path(x,z));
  return bank*(.33 + .21*sin(x*1.11+z) + .19*cos(z*1.32-x*.56) + .12*sin(4*x+3*z))
    - max(0,r-5)*.23;
}

function clearing(mesh, rand) {
  let previous;
  const count = 80;
  for (let ring=0; ring<=36; ring++) {
    const row = [];
    const radius = ring*.175 + max(0,ring-26)*.85;
    for (let i=0; i<count; i++) {
      const a = tau*(i+rand()*.6)/count;
      const [x,,z] = polar(a, ring ? radius + rand()*.12 : 0, 0);
      row.push([x,height(x,z),z]);
    }
    if (previous) row.forEach((p,i) => {
      const [x,y,z] = p, j = (i+1)%count;
      const sand = path(x,z);
      const base = radius<2.75 || sand>.48 ? 0x99633f : 0x705035;
      const light = .87 + .08*sin(x*3+z*4) + .12*cos(z*1.7+x) + .13*y + .085*sand;
      mesh.tri(previous[i],p,row[j],tone(base,light+rand()*.15));
      if (ring>1) mesh.tri(previous[i],previous[j],row[j],tone(base,light+rand()*.13));
    });
    previous = row;
  }
}

function marble(mesh, rand) {
  for (let j=-9; j<9; j++) for (let i=-9; i<9; i++) {
    const x = i + (j%2 ? .5 : 0), z = j*.76;
    const near = Math.hypot(x,z)<4.5;
    mesh.box([x,-.04,z],[.993,.08,.753],tone(near ? 0x736785 : 0x4a4a67,.91+rand()*.14));
  }
  mesh.box([0,-.12,0],[18,.21,14],0x241d37);
}

// The renderer batches the entire set once, independently of animated props.
export function buildSet(mesh, court) {
  let seed = 7283;
  const rand = () => ((seed = (Math.imul(1664525,seed)+1013904223) >>> 0) / 4294967296);
  valley(mesh,rand);
  if (court) marble(mesh,rand);
  else clearing(mesh,rand);
}
