const tau = 2 * Math.PI;
const { sin, cos, max, min, abs } = Math;
const clamp = x => min(1, max(0, x));
const polar = (a, r, y) => [sin(a)*r, y, -cos(a)*r];
const tone = (hex, gain) => [16, 8, 0].map(k => (hex >> k & 255) * gain / 255);

// Keep the valley open to the setting sun. Further ridges are pushed into violet.
function valley(mesh, rand) {
  for (const [radius, ink, shift] of [[43,0x847992,.32],[26,0x57516c,-.6],[15,0x574851,1.2]]) {
    let first, previous;
    for (let i = 0; i <= 112; i++) {
      const a = i*tau/112;
      const valley = clamp((1-cos(a-.38))*3.5);
      const ridge = .16 + .05*sin(7*a+shift*6) + .04*sin(12*a+shift) + .07*rand();
      const h = radius*(valley*ridge + .025 + .04*rand()) - .55;
      const row = i===112 ? first : [
        polar(a, radius*(1+.08*rand()), h),
        polar(a, radius*(.81+.16*rand()), h*.56-.43),
        polar(a, radius*(.65+.18*rand()), h*.22-1),
        polar(a, radius*.62,-6),
      ];
      if (!i) first = row;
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
  else { clearing(mesh,rand); wilds(mesh,rand); }
}
function cypress(mesh, x, y, z, h) {
  const p = f => [x+.034*f*h,y+h*f,z];
  mesh.rod(p(0),p(.32),.045*h,.023*h,0x442c32,6);
  for (const [a,b,r,s,color] of [[.17,.4,.036,.102,0x212a32],[.4,.68,.102,.067,0x253731],[.68,1,.067,.002,0x445039]])
    mesh.rod(p(a),p(b),h*r,h*s,color,7);
}

function olive(mesh, rand) {
  const trunk = [-2.48,height(-2.48,-1.8)-.17,-1.8];
  function branch(a,b,r,s,depth) {
    mesh.rod(a,b,r,s,tone(0x4d3126,.8+.31*rand()),depth>2 ? 9 : 5);
    if (!depth) return;
    const [u,v,w] = b.map((x,i)=>x-a[i]);
    for (const side of [-1,1]) {
      const k = .51 + .39*rand(), bend = side*(.48+.36*rand());
      const len = .16*depth;
      const next = [b[0]+k*(u*cos(bend)-v*sin(bend)),b[1]+k*(u*sin(bend)+v*cos(bend)),
        b[2]+w*.47+len*(rand()-.5)];
      branch(b,next,s,.52*s,depth-1);
      if (depth===1 && rand()<.31) {
        const [x,y,z] = next;
        for (let i=0; i<6; i++) {
          const a = tau*i/6;
          mesh.tri(next,[x+.032*sin(a),y+.076,z+.035*cos(a)],
            [x+.14*cos(a),y+.21*rand(),z-.11*sin(a)],i%2 ? 0x99642c : 0xbf8639);
        }
      }
    }
  }
  for (let i=0; i<9; i++) {
    const a = tau*i/9, x=trunk[0]+.91*cos(a), z=trunk[2]+.94*sin(a);
    mesh.rod([trunk[0],trunk[1]+.4,trunk[2]],[x,height(x,z)-.1,z],.25,.054,0x4a2d1e,6);
  }
  const elbow = [-2.86,1.02,-1.72], crown = [-2.21,1.85,-1.78];
  branch(trunk,elbow,.52,.36,0);
  branch(elbow,crown,.365,.29,0);
  branch(elbow,[-3.58,1.67,-2.03],.25,.13,4);
  branch(crown,[-2.56,2.72,-1.58],.2,.11,5);
  const perch = [-1.28,2.08,-2.06];
  branch(crown,perch,.24,.136,0);
  branch(perch,[-.58,2.57,-2.3],.14,.08,4);
  branch(perch,[-.35,2.13,-2.35],.087,.047,3);
  for (const [x,y,z] of [[-1.34,2.2,-2.03],[-.61,2.62,-2.31]]) {
    mesh.ball([x,y+.091,z],[.12,.094,.076],0x201926,7,4);
    mesh.ball([x+.068,y+.185,z],[.064,.072,.069],0x161624,7,4);
    mesh.rod([x-.026,y+.1,z],[x-.235,y-.01,z],.064,.017,0x171727,5);
    mesh.rod([x+.105,y+.195,z],[x+.216,y+.178,z],.033,.004,0x221b29,5);
    for(const dz of [-.027,.027]) mesh.rod([x,y+.07,z+dz],[x+.023,y-.11,z+dz],.01,.009,0x291f20,4);
  }
}

function wilds(mesh, rand) {
  olive(mesh,rand);
  for (let j=0; j<50; j++) {
    const [x,,z] = polar(j*2.4,6+rand()*5,0);
    if (z<0 && abs(x+z*.32)<5) continue;
    cypress(mesh,x,height(x,z)-.42,z,1.8+2.1*rand());
  }
  for (let i=0; i<270; i++) {
    const a = i*2.4, r = i<155 ? 2.8 + 3.35*rand() : .55+2.21*rand();
    const [x,,z] = polar(a,r,0);
    const k = (.09+rand()**2*.46)*(r<2.8 || path(x,z)>.55 ? .065 : 1);
    mesh.ball([x,height(x,z)-.09*k,z],[k,k*(.32+.65*rand()),k*.8],
      tone(i%2 ? 0x725446 : 0x644d45,.75+.61*rand()),6,3);
  }
  for (let j=0; j<950; j++) {
    const radius = 2.16+rand()*3.9;
    const [x,,z] = polar(j*2.4,radius,0);
    if ((z>1.5 && abs(x)<1.65) || path(x,z)>.54) continue;
    const y = height(x,z), h = (.16+.31*rand())*clamp(radius-1.91);
    for (let i=0; i<9; i++) {
      const u = cos(i*2.4)*rand(), v = sin(i*2.4)*rand();
      const base = [x+u*.08,y-.07,z+v*.08];
      const mid = [x+u*h*.49,y+h*(.22+.49*rand()),z+v*h*.44];
      const edge = [mid[0]+.033,mid[1],mid[2]+.013];
      mesh.tri(base,mid,edge,tone(j%3 ? 0x635234 : 0x696033,.71+.59*rand()));
      mesh.tri(mid,edge,[x+u*h,y+h*(.57+rand()*.46),z+v*h],tone(j%3 ? 0xde9f46 : 0xaf953c,.69+.48*rand()));
    }
    if (j%4) continue;
    const bloom = [x,y+h,z];
    for (let i=0; i<5; i++) {
      const a = tau*i/5;
      const petal = dir => [x+.049*cos(dir),y+h+.023+cos(dir)*.023,z+.049*sin(dir)];
      mesh.tri(bloom,petal(a-.78),petal(a+.78),j%3 ? 0xdf552e : 0xffdda0);
    }
  }
}
