#version 300 es
precision highp float;
// Resolution, elapsed view time and quality. No game clock ticks in this pass.
uniform vec4 params;
uniform vec4 camera; // eye.xyz and yaw
uniform vec4 scene;  // night, visible lamp, known station, signed route preview
uniform vec4 paths;  // mirror (hidden, shut, open), back path, hour, cast floor
out vec4 frag;
#define tm params.z
const float PI = 3.141593;
const vec3 amber = vec3(1., .41, .09), moon = vec3(-.362, .278, -.889);
const vec3 center = vec3(2.95, 0., -6.05);
float sat(float f) { return clamp(f, 0., 1.); }
float hash(vec2 p) {
  vec3 p3 = fract(p.xyx * .1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x),
             mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y);
}
float fbm(vec2 p) {
  float a = .55, f = 0.;
  for (int i = 0; i < 4; i++) {
    f += a * noise(p);
    p = mat2(1.7, -1.2, 1.2, 1.7) * p + 2.125;
    a *= .49;
  }
  return f;
}
float box(vec3 p, vec3 b) {
  vec3 d = abs(p) - b;
  return max(max(d.x, d.y), d.z);
}

vec2 closest(vec2 a, vec2 b) { return a.x < b.x ? a : b; }
vec3 lantern(float z, float side) {
  return vec3(1.42 - .225 * z + side * (z > 1. ? 1.03 : 2.85), 1.91, z);
}
vec3 post(vec3 p) {
  float z = clamp(floor(p.z / 3.35 + .5), -1., 1.) * 3.35;
  return lantern(z, p.x < 1.42 - .225 * z ? -1. : 1.);
}
vec2 field(vec3 p) {
  vec3 u = p - center;
  // Wooden landings put a continuous floor below the three cast positions.
  vec2 hit = vec2(box(p - vec3(0., .31, 7.46), vec3(6.13, .14, 3.79)), 2.);
  vec3 edge = vec3(abs(p.x) - 5.82, p.y - .51, p.z - 4.14);
  edge.z -= clamp(floor(edge.z * .5 + .5), 0., 3.) * 2.;
  hit = closest(hit, vec2(box(edge, vec3(.13, .86, .13)), 6.));
  if (scene.z > .5) {
    hit = closest(hit,
                  vec2(box(u - vec3(0., .36, 1.31), vec3(4.85, .15, 4.99)), 2.));
    if (paths.y > .5) {
      hit = closest(
          hit, vec2(box(u - vec3(0., .36, -3.92), vec3(5.98, .15, 4.76)), 2.));
      hit = closest(
          hit, vec2(box(u - vec3(4.38, .36, 0.), vec3(1.68, .15, 4.84)), 2.));
    }
    float roof = 4.67 - abs(u.x) * .56;
    float wall =
        max(box(u - vec3(0, 1.5, 0), vec3(2.74, 3.35, 1.5)), (u.y - roof) * .8);
    hit = closest(hit, vec2(wall, 3.));
    hit = closest(hit, vec2(max(abs(u.y - roof) * .8 - .122,
                                max(abs(u.x) - 3.15, abs(u.z) - 1.94)),
                            4.));
    hit = closest(
        hit, vec2(box(u - vec3(1.65, 3.58, -.4), vec3(.225, .81, .22)), 4.));
    vec3 col = vec3(abs(u.x) - 2.6, u.y - 1.55, u.z - 2.06);
    hit = closest(hit, vec2(box(col, vec3(.085, 1.19, .085)), 6.));
    hit = closest(
        hit, vec2(box(u - vec3(0, 2.68, 1.74), vec3(3.19, .075, .56)), 4.));
  }
  if (scene.z > .5) {
    vec3 board = p - vec3(1.42 - .225 * p.z, .34, 1.);
    vec3 piling = vec3(abs(u.x) - 4.66, p.y - .4, u.z - 5.98);
    hit = closest(hit, vec2(box(piling, vec3(.135, .79, .135)), 6.));
    hit = closest(hit, vec2(box(board, vec3(1.105, .115, 5.1)) * .94, 2.));
    vec3 l = p - post(p);
    float pillar = box(l + vec3(0, .98, 0), vec3(.065, .806, .065));
    pillar = min(pillar, box(l + vec3(0, .24, 0), vec3(.13, .048, .13)));
    pillar = min(pillar, box(l - vec3(0, .236, 0), vec3(.175, .038, .175)));
    pillar = min(pillar, max((abs(l.x) + abs(l.z) + l.y - .5) * .52,
                             abs(l.y - .348) - .09));
    hit = closest(hit, vec2(pillar, 6.));
    hit = closest(hit, vec2(box(l, vec3(.124, .215, .124)), 5.));
  }
  if (paths.x > .5) {
    vec3 r = p - vec3(-3.75, 1.45, -2.45);
    float fr =
        max(abs(max(abs(r.x) - .81, abs(r.y) - 1.45)) - .047, abs(r.z) - .067);
    hit = closest(hit, vec2(fr, 7.));
    hit = closest(hit, vec2(box(r, vec3(.77, 1.44, .023)), 8.));
  }
  return hit;
}
vec2 march(vec3 ro, vec3 rd, float end, int steps) {
  float t = .016;
  for (int i = 0; i < 88; i++) {
    if (i >= steps || t >= end)
      break;
    vec3 p = ro + rd * t;
    if (p.y > 5.25 && rd.y > 0.)
      break;
    vec2 f = field(p);
    if (f.x < .00055 * (t + .4))
      return vec2(t, f.y);
    t += f.x * .92;
  }
  return vec2(end, 0.);
}
vec3 norm(vec3 p) {
  vec2 e = vec2(.0018, -.0018);
  return normalize(e.xyy * field(p + e.xyy).x + e.yyx * field(p + e.yyx).x +
                   e.yxy * field(p + e.yxy).x + e.xxx * field(p + e.xxx).x);
}
float shadow(vec3 origin, vec3 dir, float end) {
  float t = .015, vis = 1.;
  for (int i = 0; i < 28; i++) {
    if (t >= end)
      break;
    float d = field(origin + t * dir).x;
    if (d < .0015)
      return .06;
    vis = min(vis, 9. * d / t);
    t += max(.009, d * .88);
  }
  return clamp(vis, .06, 1.);
}
// Tangent-plane eclipse with an hour dial and a thinner, inclined brass orbit.
float stroke(float x, float width, float aa) {
  return 1. - smoothstep(width - aa, width + aa, abs(x));
}
vec3 stars(vec2 uv, float scale, float density) {
  vec2 cell = floor(uv * scale), f = fract(uv * scale) - .5;
  float id = hash(cell);
  f += .46 * (vec2(hash(cell + 7.), hash(cell - 23.)) - .5);
  float d = length(f);
  float rays = exp(-28. * min(abs(f.x), abs(f.y))) * exp(-9. * d);
  float star = (exp(-d*d*235.) + .58 * rays) * (.75 + .25 * sin(id * 375. + tm * 1.5));
  return mix(vec3(.52,.92,1.), vec3(1.,.58,.28), hash(cell + 34.)) *
         star * smoothstep(density,1.,id);
}
vec3 eclipse(vec2 p, vec3 bg, float aa) {
  float r = length(p), dist = r - .106;
  float a = atan(p.y,p.x);
  vec3 gold = vec3(1.,.48,.135);
  vec3 pearl = vec3(1.,.78,.44);
  float corona = fbm(p * 23. + tm * .022);
  float sun = .54 + .46 * cos(a - .46);
  vec3 color = bg + vec3(1.,.29,.125) * exp(-max(0.,dist)*18.) *
               (.17+.83*sun) * (corona + .16);
  vec3 disc = vec3(.014,.009,.045) + vec3(.043,.017,.055) * corona
            + vec3(.154,.03,.041)*pow(sat(r/.106),7.) * (.33+sun);
  color = mix(disc,color,smoothstep(-aa,aa,dist));
  float ring = stroke(dist, .0016 + .003*sun*sun, aa);
  color += gold * (sun+.09) * (ring*2. + 1.9 * exp(-abs(dist)*158.));
  color += pearl * pow(sun,13.) * stroke(dist,.002,aa);
  float etching = stroke(r-.143,.00054,aa)*.45 + stroke(r-.157,.0007,aa)*.38;
  float tick = cos(a*60.+paths.z*.523599);
  etching += stroke(r-.15,.003,aa) * smoothstep(.88,1.,tick)*.67;
  etching += stroke(r-.150,.0075,aa) * smoothstep(.991,1.,cos(a*12.));
  vec2 orbit = mat2(.955,-.296,.296,.955) * p;
  orbit.y *= 3.85;
  float side = step(0.,dist) + (1.-step(0.,dist))*step(orbit.y,0.);
  etching += side * stroke(length(orbit)-.209,.0017,aa*2.);
  color += gold * etching;
  vec2 q = p - vec2(.184,.031);
  color += pearl * (.89*stroke(length(q),.006,aa) + .07*exp(-length(q)*72.));
  return color;
}

float pine(vec2 p, float tier) {
  float column = floor(p.x);
  float seed = hash(vec2(column, tier));
  float size = .44 + .63*seed;
  vec2 t = vec2(abs(fract(p.x)-.5),p.y/size);
  float wave = fract(t.y*7. + seed*.44);
  float spread = (.32 + .16 * wave + .045*sin(93.*p.y+seed*60.)) * (1.-t.y);
  return (1.-smoothstep(spread-.025,spread+.025,t.x))*step(t.y,1.);
}

vec3 sky(vec3 d) {
  float hy=max(d.y,0.), angle = atan(d.x,-d.z);
  float day=1.-scene.x;
  vec2 uv=vec2(angle,hy);
  vec2 clouds=vec2(d.x + .52*d.z,hy * 2.5);
  float veil = fbm(clouds*4.3 + vec2(tm*.007,1.7));
  float dust = fbm(clouds * 12. + veil*1.55 + vec2(tm*.012,0.));
  float nebula = sat((veil*.87 + .44*dust - .38) * 2.75);
  vec3 zenith=mix(vec3(.006,.005,.037), vec3(.018,.014,.074),day);
  vec3 rose= mix(vec3(.084,.055,.21),vec3(.69,.24,.233),day);
  float horizon = exp(-hy*6.);
  vec3 c = mix(zenith,rose,horizon);
  c += vec3(.093,.044,.185) * nebula * (1.-.55*horizon);
  c += mix(vec3(.02,.06,.18),vec3(.34,.13,.18),day) * pow(nebula,3.) *
    exp(-abs(hy - .15 - sin(angle*3.2)*.07)*8.);
  c += (stars(uv,92.,.84)*1.7 + stars(uv,29.,.88)*2.25)*smoothstep(.07,.23,hy);
  float aa = 1.15 / max(320.,params.y);
  vec2 solar = vec2(.505, .196);
  vec3 axis=normalize(vec3(sin(solar.x),solar.y,-cos(solar.x)));
  vec3 side=vec3(cos(solar.x),0.,sin(solar.x));
  vec2 p=vec2(dot(d,side),dot(d,cross(side,axis)));
  if (dot(d,axis)>.86) c=eclipse(p,c,aa);
  else if(d.z>.5){
    vec2 second = vec2(d.x+.335,hy-.191);
    float r=length(second), edge=abs(r-.098);
    float crescent=smoothstep(.086,.091,length(second-vec2(.03,.024)));
    c+=vec3(.22,.62,1.)*((1.-smoothstep(.096,.099,r))*crescent + .23*exp(-10.*r));
    c+=vec3(.79,.53,.23)*(.43*stroke(r-.137,.0009,aa)+stroke(edge,.0006,aa));
  }
  float fog = smoothstep(.42,.78,veil+.22*dust) * exp(-hy*5.);
  c=mix(c,rose*.61 + vec3(.064,.089,.15),fog*.6);

  for(int i=0; i<4; i++){
    float layer=float(i);
    float x=angle*(3.4+layer*2.2)+layer*28.;
    float ridge=fbm(vec2(x,layer+7.));
    float slope=.147-.044*layer+(.22-.043*layer)*(ridge-.54)+.036*sin(x*.83);
    slope*=.65+.35*smoothstep(.12,.43,abs(d.x-.16));
    float h=hy-slope;
    vec3 tone=mix(vec3(.117,.087,.20),vec3(.004,.014,.046),layer/3.);
    tone+=day*vec3(.166,.062,.077)*pow(1.-layer/3.,2.);
    tone+=vec3(.067,.093,.176)*exp(-abs(h)*38.)*(.24+ridge);
    float cover=1.-smoothstep(-aa,aa,h);
    if(i>0){
      float seed=floor(x*5.);
      float tree = pine(vec2(x*5.,h/(.02+.018*layer)),layer);
      cover=max(cover,tree);
      tone*=.69+.33*hash(vec2(seed,layer));
    }
    c=mix(c,tone,cover);
    // The railway becomes an impossibly long arcade across the horizon.
    if(i==2 && scene.z>.5){
      float v=angle*9.8+.053*camera.x;
      float h0=.09+.024*sin(v*.82)+.05*smoothstep(.15,.91,abs(d.x));
      float rise=h0-hy;
      float arch=length(vec2(fract(v)-.5,max(0.,.465-rise*10.9)));
      float bridge=step(0.,rise)*smoothstep(.38,.407,arch);
      vec3 stone=vec3(.034,.024,.07)+.05*ridge;
      stone+=vec3(.38,.132,.05)*stroke(arch-.42,.014,.013)*step(rise,.09);
      c=mix(c,stone,bridge);
      c+=vec3(.72,.22,.049)*stroke(rise,.00063,aa)*.66;
      vec2 lamp=vec2((fract(v)-.5)*.10,rise+.003);
      c+=amber*(.8*exp(-length(lamp)*254.)+stroke(length(lamp),.001,aa));
    }
  }
  c+=vec3(.043,.101,.155)*(1.+.18*sin(angle*21.))*exp(-hy*61.);
  return c;
}
vec3 surface(vec3 p, vec3 dir, float m) {
  vec3 n = norm(p);
  vec3 albedo = vec3(.245, .121, .068), em = vec3(0.);
  vec3 u = p - center;
  float grain = fbm(vec2(p.x + p.z * .14, p.y * 8. + p.z * 3.) * vec2(2., 9.));
  vec3 lpos = post(p);
  if (m < 2.5) {
    albedo = vec3(.215, .106, .068) * (.47 + .68 * grain);
    float plank = floor(p.z * 3.07 + .5);
    float joint = abs(fract(.37 * p.x + hash(vec2(plank, .5))) - .5);
    albedo *= (.72 + .42 * hash(vec2(plank, 3.))) *
              mix(.48, 1., smoothstep(.0, .006, joint));
    albedo *= mix(.37, 1., smoothstep(.0, .04, abs(fract(p.z * 3.07) - .5)));
    if (joint < .042 && abs(abs(fract(p.z * 3.07) - .5) - .142) < .026)
      albedo *= .37;
  } else if (m < 3.5) {
    float x = abs(u.x), y = p.y;
    if (u.z < -1.45 && paths.y > .5) {
      // The staff door is tucked around the far side of the same building.
      float arch = length(vec2(u.x, max(0., y - 1.92)));
      albedo = vec3(.096, .07, .054) * (.44 + grain) *
               mix(.4, 1., smoothstep(.0, .045, abs(fract(y * 5.) - .5)));
      if (arch < .92)
        albedo = vec3(.055, .035, .024);
      if (arch < .815) {
        albedo = vec3(.016, .085, .126) * (.46 + grain) *
                 (.65 + .35 * smoothstep(0., .03, abs(fract(u.x * 6.) - .5)));
        if (arch > .78)
          em = vec3(.05, .32, .53);
        if (abs(length(vec2(u.x, y - 2.21)) - .32) < .03 && y < 2.13)
          em = vec3(.08, .44, .89);
        if (length(vec2(u.x + .57, y - 1.29)) < .07)
          em = vec3(.85, .53, .17);
      }
      if (abs(x - 1.83) < .41 && abs(y - 1.79) < .46) {
        albedo *= .19;
        if (abs(x - 1.83) > .025 && abs(y - 1.79) > .025)
          em = amber * 1.72;
      }
    }
    albedo *= .65 + .65 * grain;
    albedo *= mix(.4, 1., smoothstep(.0, .055, abs(fract(y * 6.) - .5)));
    if (u.z > 1.45) {
      float w = abs(x - 1.71);
      if (w < .6 && abs(y - 1.72) < .79) {
        albedo *= .36;
        if (w < .49 && abs(y - 1.72) < .664 && w > .022 &&
            abs(y - 1.78) > .03 && abs(y - 2.18) > .027)
          em = amber * (1.7 + 1.36 * grain + .92 * max(0., 2.1 - y));
      }
      if (x < .591 && y < 2.52) {
        albedo = vec3(.076, .033, .019) * (.7 + grain);
        if (x < .446 && x > .022 && abs(y - 1.93) < .36)
          em = amber * 1.35;
        if (length(vec2(x - .091, y - 1.41)) < .032)
          em = amber * 1.82;
        if (x < .36 && abs(y - 1.01) < .32)
          albedo *= 2.3;
      }
      if (abs(x - .71) < .055 || x > 2.54 || abs(y - 2.86) < .08)
        albedo *= .36;
      vec2 clock = vec2(u.x, y - 3.51);
      float r = length(clock);
      if (r < .463) {
        albedo = vec3(.044, .025, .017);
        float a = atan(clock.x, clock.y);
        float hour = paths.z * PI / 6.;
        if (r < .385 && !(r > .3 && cos(a * 12.) > .89) &&
            !(cos(a - hour) > .994 && r < .211) &&
            !(cos(a - .53) > .997 && r < .289) && r > .029)
          em = vec3(1.6, .97, .41);
      }
      if (abs(y - 2.565) < .021 && x < 2.65)
        em = amber * .56;
    }
  } else if (m < 4.5) {
    albedo = vec3(.065, .071, .094) * (.69 + grain) *
             (.73 + .27 * smoothstep(.0, .12, abs(fract(p.z * 5.) - .5)));
    if (abs(u.z - 1.94) < .018 && p.y < 4.6 && p.y > 3.0)
      albedo = vec3(.32, .14, .064);
  } else if (m < 5.5) {
    vec3 diff = abs(p - lpos);
    if (min(diff.x, diff.z) < .101 && diff.y < .192 &&
        abs(diff.y - .128) > .009)
      em = vec3(5., 2.69, .65) * (1.25 - .75 * diff.y);
    albedo *= .37;
  } else if (m < 6.5) {
    albedo = vec3(.105, .067, .046) * (.7 + grain);
  } else if (m < 7.5) {
    albedo = vec3(.29, .15, .055);
    em = vec3(.024, .073, .086);
  } else {
    vec3 v = vec3(p.x + 3.75, p.y - 1.45, p.z + 2.45);
    float edge = min(.77 - abs(v.x), 1.45 - abs(v.y));
    em = vec3(.005, .016, .042) +
         (.095 + .30 * fbm(v.xy * vec2(7., 1.1) + tm * .13)) *
             vec3(.031, .23, .45);
    vec3 other =
        sky(normalize(vec3(v.x * .32, .1 + abs(v.y - .22) * .305, -1.)));
    em += vec3(.6, .86, 1.) * other * (v.y > .22 ? .44 : .25);
    float cir = length(v.xy - vec2(-.04, .95));
    em += vec3(.78, .88, 1.) * (1. - smoothstep(.155, .16, cir));
    em += vec3(.1, .33, .51) * exp(-cir * 6.);
    em += vec3(.4, .52, .51) * smoothstep(.97, 1., hash(floor(v.xy * 48.))) *
          exp(-11. * length(fract(v.xy * 48.) - .5));
    em += vec3(.26, .67, .78) * exp(-max(.0, edge) * 64.);
    em += vec3(.16, .59, .66) * exp(-abs(v.x) * 10. - abs(v.y + .25) * 2.65);
    if (paths.x < 1.5)
      em = vec3(.018, .044, .086) + other * .18;
    albedo = vec3(.021);
  }
  vec3 L = lpos - p;
  if (m < 2.5)
    L.x += lpos.x < 1.42 - .225 * lpos.z ? .37 : -.37;
  float dist = length(L);
  L /= max(.001, dist);
  vec3 moonDir = normalize(moon);
  float vis = 1., moonvis = 1.;
  if (params.w > 2.5) {
    if (dot(n, L) > 0. && dist > .38)
      vis = shadow(p + n * .015, L, dist - .31);
    if (dot(n, moonDir) > 0.)
      moonvis = shadow(p + n * .015, moonDir, 9.);
  }
  float nL = max(0., dot(n, L)), nM = max(0., dot(n, moonDir));
  vec3 light = vec3(.072, .105, .23) * (.48 + sat(n.y * .5 + .5)) +
               moonvis * vec3(.22, .36, .64) * nM;
  float spec = pow(sat(dot(reflect(dir, n), L)), 23.) * .25;
  light += amber * (.31 + .69 * vis) * (nL + spec) * 3.14 / (.36 + dist * dist);
  if (m < 2.5) {
    vec3 other = L;
    other.x += L.x > 0. ? -1.42 : 1.42;
    light += .56 * amber / (1. + 5. * dot(other, other));
  }
  vec3 door = vec3(0.);
  for (int i = -1; i <= 1; i++) {
    vec3 dd = center + vec3(1.71 * float(i), 1.82, 1.84) - p;
    door +=
        amber * max(.0, dot(n, normalize(dd)) + .14) * 1.6 / (.8 + dot(dd, dd));
  }
  light += door;
  if (scene.z < .5)
    light = vec3(.14, .22, .35);
  light +=
      (1. - scene.x) * vec3(1.1, 1.05, .9) * (.38 + nM * .82 + max(0., n.y));
  light +=
      scene.y * amber * 4.9 / (.78 + dot(p - camera.xyz, p - camera.xyz) * .29);
  if (u.z < -1.46 && paths.y > .5)
    light += vec3(.16, .21, .38) * (.59 + grain);
  if (m < 2.5 && abs(scene.w) > .5) {
    float edge =
        p.z > -2.4 ? abs(abs(p.x + .225 * p.z - 1.42) - .87) : abs(u.x - 3.54);
    float mark = 1. - smoothstep(.014, .047, edge);
    em += amber * mark * (.61 + .36 * cos(p.z * 4. + scene.w * tm * 3.5));
  }
  em *= mix(.46, 1., scene.x);
  float ao = sat(field(p + n * .23).x / .22);
  return albedo * light * (.31 + .69 * ao) + em;
}
vec3 halo(vec3 ro, vec3 rd, float t, vec3 loc, vec3 col, float size) {
  vec3 pos = loc - ro;
  float h = clamp(dot(pos, rd), .0, t);
  float d = length(pos - rd * h);
  return col * (.58 * exp(-d * 4. / size) + .09 * exp(-d / size * 1.47));
}
vec3 shade(vec3 ro, vec3 rd, vec2 hit) {
  float t = hit.x;
  vec3 p = ro + rd * t;
  vec3 c = hit.y > 0. ? surface(p, rd, hit.y) : sky(rd);
  if (hit.y > 0.)
    c = mix(c, vec3(.053, .091, .172), .21 * (1. - exp(-.024 * t)));
  if (scene.z > .5)
    for (int i = -1; i <= 1; i++) {
      float z = 3.35 * float(i);
      for (int j = 0; j < 2; j++)
        c += halo(ro, rd, t,
                  lantern(z, j == 0 ? -1. : 1.),
                  amber, .77);
      c += halo(ro, rd, t, center + vec3(float(i) * 1.71, 1.76, 1.55),
                amber * .27, 1.65);
    }
  if (paths.x > 1.5)
    c += halo(ro, rd, t, vec3(-3.75, 1.47, -2.45), vec3(.056, .62, .91), 2.6) *
         .27;
  return c;
}
void main() {
  // Reframe over the dock when the hand rises. Continue the boards below
  // the players' feet, even while the cards cover most of the viewport.
  float frame = clamp(paths.w * 1.16, .39, 1.) * params.y;
  vec2 uv = (gl_FragCoord.xy - params.xy * vec2(.5, 1.)) / frame;
  uv.y += .5;
  float g = camera.x;
  vec3 ro = camera.xyz;
  float portrait = smoothstep(.0, 1., 1.35 - params.x / frame);
  float lens = mix(1.04, .67, portrait);
  vec3 rd = normalize(vec3(uv.x, uv.y - mix(.095,.008,portrait), -lens));
  float yaw = camera.w + .188 * portrait * (1.-smoothstep(3.,9.,abs(camera.x))) * smoothstep(4.,8.,camera.z);
  rd.xz = mat2(cos(yaw), sin(yaw), -sin(yaw), cos(yaw)) * rd.xz;
  float wt = rd.y < 0. ? min(44., -ro.y / rd.y) : 44.;
  vec2 hit = march(ro, rd, min(24., wt), 88);
  vec3 c;
  if (hit.y == 0. && rd.y < 0.) {
    vec3 p = ro + rd * wt;
    vec2 q = p.xz * vec2(1.6, 6.7);
    float ripple = fbm(q + vec2(tm * .25, tm * .4));
    float fine = noise(q * vec2(5., 7.) - tm * .6);
    vec3 n = normalize(vec3((noise(q.yx + tm * .26) - .5) * .048, 1.,
                            (ripple - .48) * .096 + (fine - .5) * .019));
    vec3 rr = reflect(rd, n);
    rr.y = max(rr.y, .001);
    vec3 ref;
    if (wt < (params.w > 1.5 ? 23. : 10.))
      ref = shade(p + vec3(0, .002, 0), rr,
                  march(p + vec3(0, .002, 0), rr, 26., params.w > 1.5 ? 62 : 32));
    else
      ref = sky(rr);
    float fres = .29 + .58 * pow(1. - sat(-dot(rd, n)), 4.);
    c = vec3(.004, .018, .034) * (.34 + ripple) +
        ref * vec3(.68, .81, .95) * fres;
    c += vec3(.18, .35, .59) * pow(sat(dot(rr, normalize(moon))), 184.);
    if (paths.x > 1.5)
      c += .033 * exp(-abs(p.x + 3.75) * 1.9) * vec3(.09, .76, 1.);
    c += vec3(.11, .13, .16) * smoothstep(11., 44., wt) * .37;
  } else
    c = shade(ro, rd, hit);
  for (int i = 0; i < 3; i++) {
    vec2 f = uv * (16. + float(i) * 7.) +
             vec2(2.4 + .6 * g * float(i) + .15 * sin(tm * .58 + float(i)),
                  sin(tm * .58 + uv.x * 3.) * .26);
    vec2 k = floor(f);
    float rnd = hash(k + float(i));
    vec2 pos = vec2(hash(k + 56.), hash(k + 27.)) * .63 + .18;
    float d = length(fract(f) - pos);
    float intensity = (.64 + .34 * sin(tm * 1.9 + rnd * 220.)) *
                      smoothstep(.92, 1., rnd) * smoothstep(-.33, -.14, uv.y) *
                      (1. - smoothstep(-.04, .12, uv.y));
    c += (1.2+scene.x) * intensity * vec3(1., .56, .125) *
         (.63 * exp(-d * 12.) + 2.4 * exp(-d * d * 1020.));
  }
  c *= max(.50, .99 - .227 * dot(uv, uv));
  c = c * (2.51 * c + .03) / (c * (2.43 * c + .59) + .14);
  c = pow(clamp(c, 0., 1.), vec3(1. / 2.2));
  c += (hash(gl_FragCoord.xy) - .5) * .013;
  frag = vec4(c, 1.);
}
