const right = [.85208807, .03199454, -.52241964];
const up = [-.09994666, .98970905, -.10240441];
const front = [.51376706, .13947167, .84651702];
const origin = [-7.90465, 163.98259, .22925];
const { sin, cos, PI } = Math;

const dot = (a, b) => a[0]*b[0] + a[1]*b[1] + a[2]*b[2];
const cross = ([a,b,c], [x,y,z]) => [b*z-c*y, c*x-a*z, a*y-b*x];
const sub = (a, b) => [a[0]-b[0], a[1]-b[1], a[2]-b[2]];
const add = (a, b, t = 1) => [a[0]+t*b[0], a[1]+t*b[1], a[2]+t*b[2]];
function unit(v) {
  const n = Math.hypot(...v) || 1;
  return v.map(x => x/n);
}
function head(p, i) {
  const a = [p[i]*100-origin[0], p[i+1]*100-origin[1], p[i+2]*100-origin[2]];
  return [dot(a,right), dot(a,up), dot(a,front)];
}
const world = ([x,y,z], k) => x*right[k] + y*up[k] + z*front[k];

function wave(guides, seed, strength) {
  const last = guides.length-1;
  const tip = guides[last];
  const outward = unit(sub(guides[last>>1], [0, 1.6, -1.3]));
  const across = unit(cross(sub(tip, guides[0]), outward));
  const turn = sin(seed*1.67);
  return guides.map((guide, j) => {
    const t = j/last;
    const arch = sin(PI*t);
    const sweep = t*Math.PI*(2.15+.48*turn) + .85*turn;
    const s = arch*1.58*sin(sweep) + t*t*(1.62*turn-.4);
    const lift = arch*(1.17+.64*cos(sweep)) + t*t*(1.16+.78*turn);
    return add(add(guide, across, s*strength), outward, lift*strength);
  });
}

function sweepLock(p, normals, fibers, start, sides, path, widths) {
  let side;
  for (let j=0; j<path.length; j++) {
    const center = path[j];
    const flow = unit(sub(path[j+1] ?? center, path[j-1] ?? center));
    side ??= Math.abs(flow[0]) < .8 ? [1,0,0] : [0,1,0];
    side = unit(add(side, flow, -dot(flow, side)));
    const axis = cross(flow, side);
    for (let k=0; k<sides; k++) {
      const a = k*2*PI/sides;
      const radial = side.map((x, i) => cos(a)*x + .79*sin(a)*axis[i]);
      const n = unit(side.map((x, i) => cos(a)*x + sin(a)*axis[i]/.79));
      const vertex = add(center, radial, widths[j]);
      const index = start + j*sides + k;
      for (let i=0; i<3; i++) {
        p[3*index+i] = (world(vertex,i) + origin[i])*.01;
        normals[3*index+i] = world(n,i);
        fibers[4*index+i] = Math.round(world(flow,i)*127);
      }
    }
  }
}

const covered = new Set(["straw", "helm", "crest", "scarf", "cap", "brim", "wings",
  "headband", "laurel", "diadem", "crown", "veil", "serpents", "spectacles", "hood"]);

export function sculptLocks(p, normals, fibers, indices, appearance) {
  if (!fibers || appearance?.details?.some(d => covered.has(d))) return;
  const spans = new Int32Array(fibers.length/4);
  const first = new Int32Array(spans.length);
  for (let i=0; i<indices.length; i+=3) {
    const a=indices[i], b=indices[i+1], c=indices[i+2];
    if (fibers[a*4+3] <= 30) continue;
    const lo=Math.min(a,b,c), hi=Math.max(a,b,c);
    if (!spans[lo]) first[lo]=i;
    spans[lo]++;
    spans[hi]--;
  }
  for (let i=0, start=0, open=0; i<spans.length; i++) {
    open+=spans[i];
    if (open) continue;
    const count=i+1-start, offset=first[start];
    const at=start;
    start=i+1;
    if (count<20 || fibers[at*4+3]<=30) continue;
    const sides = indices[offset+2]-at;
    const rings = count/sides;
    if (sides<4 || sides>6 || !Number.isInteger(rings) || rings<7) continue;
    const path=[], widths=[];
    for (let j=0; j<rings; j++) {
      const ring = Array.from({length:sides}, (_,k) => head(p, 3*(at+j*sides+k)));
      const center = ring.reduce((a,b)=>add(a,b,1/sides),[0,0,0]);
      path.push(center);
      const radius = ring.reduce((s,v)=>s+Math.hypot(...sub(v,center)),0)/sides;
      widths.push(radius*(1.17-.65*(j/(rings-1))**4));
    }
    const amount = appearance?.hair==="crop" ? 1.25 : .57;
    sweepLock(p,normals,fibers,at,sides,wave(path,at,amount),widths);
  }
}
