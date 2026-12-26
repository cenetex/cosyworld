const trains = [[.34,.17,.156],[-.25,.58,.079],[.8,-.44,.042],[1.3,.92,.021]]
  .map(([x,z,a]) => [x,z,a,Math.sqrt(9.81 * Math.hypot(x,z))]);

export function swell(x, z, time) {
  let height = 0;
  for (const [u,v,a,w] of trains) height += a * Math.sin(u*x + v*z - w*time);
  return height;
}

export const waveShader = trains.map(([u,v,a,w]) =>
  `${a}*sin(dot(vec2(${u},${v}),position.xz)-${w}*clock)`).join("+");

export function ocean({ quad }, night) {
  const tone = night ? "#11263f" : "#14516a";
  const axis = i => .31*i + .003*Math.sign(i)*Math.max(0, Math.abs(i)-18)**3;
  for (let i=-44; i<44; i++) for (let j=-44; j<26; j++) {
    const a = axis(i), b = axis(i+1), z = axis(j), w = axis(j+1);
    quad([a,.12,w], [b,.12,w], [b,.12,z], [a,.12,z], tone, 16);
  }
}

export function floatHull({ offset, pin, id }, time, [east, up, south] = [0, 0, 0]) {
  const bow = swell(3.6,0,time), stern = swell(-3.6,0,time);
  const port = swell(0,-1.4,time), starboard = swell(0,1.4,time);
  const response = pin ? .22 : .86;
  const pitch = Math.atan((bow-stern)/7.2) * response;
  const roll = Math.atan((starboard-port)/2.8) * response;
  const c = Math.cos(pitch), s = Math.sin(pitch), u = Math.cos(roll), v = Math.sin(roll);
  const [x,y,z] = pin ?? offset;
  const rise = pin ? 0 : (bow + stern + port + starboard + 2*swell(0,0,time))/6;
  const matrix = new Float32Array([
    c,s,0,0, -s*u,c*u,-v,0, -s*v,c*v,u,0,
    x-c*x+s*(u*y+v*z)+east, y+rise-s*x-c*(u*y+v*z)+up, z+v*y-u*z+south, 1,
  ]);
  return { matrix, id, offset, pin };
}

export function afloat({ matrix: m }, [x,y,z]) {
  return [0,1,2].map(i => m[i]*x + m[i+4]*y + m[i+8]*z + m[i+12]);
}

// The ship's own lanterns travel with her; lights ashore stay where they are.
export function carried(deck, lights) {
  const { offset: [x,,z] } = deck;
  return lights.map(light => Math.abs(light[0]-x) < 5.2 && Math.abs(light[2]-z) < 1.9 ?
    [...afloat(deck, light), light[3]] : light);
}

export function deckPoint(deck, p) {
  if (!deck) return p;
  const [x,y,z] = afloat(deck, [p.x,p.y,p.z]);
  return { ...p, x,y,z };
}
