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
#include "terrain.glsl"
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
// Tangent-plane eclipse and a broken corona.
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
  float r = length(p), dist = r - .067;
  float a = atan(p.y,p.x);
  vec3 gold = vec3(1.,.48,.135);
  vec3 pearl = vec3(1.,.78,.44);
  float corona = fbm(p * 23. + tm * .022);
  float sun = .54 + .46 * cos(a - .46);
  vec3 color = bg + vec3(1.,.29,.125) * exp(-max(0.,dist)*18.) *
               (.17+.83*sun) * (corona + .16);
  vec3 disc = vec3(.014,.009,.045) + vec3(.043,.017,.055) * corona
            + vec3(.154,.03,.041)*pow(sat(r/.067),7.) * (.33+sun);
  color = mix(disc,color,smoothstep(-aa,aa,dist));
  float ring = stroke(dist, .0016 + .003*sun*sun, aa);
  color += gold * (sun+.09) * (ring*2. + 1.9 * exp(-abs(dist)*158.));
  color += pearl * pow(sun,13.) * stroke(dist,.002,aa);
  return color;
}

float pine(vec2 p, float tier) {
  float column = floor(p.x);
  float seed = hash(vec2(column, tier));
  float size = .44 + .63*seed;
  vec2 t = vec2(abs(fract(p.x)-.5),p.y/size);
  float wave = fract(t.y*7. + seed*.44);
  float spread = (.238 + .216 * wave + .072*sin(123.*p.y+seed*60.)) * (1.-t.y);
  return (1.-smoothstep(spread-.025,spread+.025,t.x))*step(t.y,1.);
}

vec3 sky(vec3 d) {
  float hy=max(d.y,0.), angle = atan(-d.z,-d.x)-PI*.5;
  float day=1.-scene.x;
  vec2 uv=vec2(angle,hy);
  vec2 clouds=vec2(d.x + .52*d.z,hy * 2.5);
  float veil = fbm(clouds*4.3 + vec2(tm*.007,1.7));
  float dust = fbm(clouds * 12. + veil*1.55 + vec2(tm*.012,0.));
  float nebula = sat((veil*.87 + .44*dust - .38) * 2.75);
  vec3 zenith=mix(vec3(.006,.005,.037), vec3(.018,.014,.074),day);
  vec3 rose= mix(vec3(.084,.055,.21),vec3(.178,.089,.141),day);
  float horizon = exp(-hy*6.);
  vec3 c = mix(zenith,rose,horizon);
  c += vec3(.049,.033,.073) * nebula * (1.-.55*horizon);
  c += mix(vec3(.02,.06,.18),vec3(.134,.068,.097),day) * pow(nebula,3.) *
    exp(-abs(hy - .15 - sin(angle*3.2)*.07)*8.);
  c += (stars(uv,92.,.84)*1.7 + stars(uv,29.,.88)*2.25)*smoothstep(.07,.23,hy);
  float aa = 1.15 / max(320.,params.y);
  vec2 solar = vec2(.241, .10);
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
  float fog = smoothstep(.42,.78,veil+.22*dust) * exp(-hy*7.);
  c=mix(c,rose*.61 + vec3(.064,.089,.15),fog*.6);

  for(int i=0; i<4; i++){
    float layer=float(i);
    float x=angle*(3.4+layer*2.2)+layer*28.;
    float ridge=fbm(vec2(x,layer+7.));
    float slope=.113-.034*layer+(.22-.043*layer)*(ridge-.54)+.036*sin(x*.83);
    slope*=.65+.35*smoothstep(.12,.43,abs(d.x-.16));
    slope*= .62+.38*smoothstep(.085,.32,abs(d.x-.45));
    float h=hy-slope;
    vec3 tone=mix(vec3(.117,.087,.20),vec3(.004,.014,.046),layer/3.);
    tone+=day*vec3(.061,.03,.051)*pow(1.-layer/3.,2.);
    tone+=vec3(.067,.093,.176)*exp(-abs(h)*38.)*(.24+ridge);
    float cover=1.-smoothstep(-aa,aa,h);
    if(i>0){
      float seed=floor(x*5.);
      float tree = pine(vec2(x*5.,h/(.02+.018*layer)),layer);
      cover=max(cover,tree);
      tone*=.69+.33*hash(vec2(seed,layer));
    }
    c=mix(c,tone,cover);
  }
  c+=vec3(.021,.049,.087)*(1.+.18*sin(angle*21.))*exp(-hy*61.);
  return c;
}
#include "forest.glsl"
#include "materials.glsl"
vec3 halo(vec3 ro, vec3 rd, float t, vec3 loc, vec3 col, float size) {
  vec3 pos = loc - ro;
  float h = clamp(dot(pos, rd), .0, t);
  float d = length(pos - rd * h);
  return col * (.58 * exp(-d * 4. / size) + .09 * exp(-d / size * 1.47));
}
vec3 shade(vec3 ro, vec3 rd, vec2 hit) {
  float t = hit.y>0. ? hit.x : 56.;
  vec3 p = ro + rd * t;
  vec3 c = hit.y > 0. ? (t>29.?vec3(.022,.026,.039):surface(p, rd, hit.y)) : sky(rd);
  if (hit.y > 0.) {
    float haze=smoothstep(5.,31.,t);
    c=mix(c,vec3(.053,.071,.127),.64*haze);
  }
  c=woodland(c,ro,rd,t);
  if(scene.z>.5) {
    for(int i=0;i<4;i++){
      vec3 lamp=vec3(-5.69,2.25,-5.-4.*float(i));
      c+=halo(ro,rd,t,lamp,amber,.67);
    }
    c+=halo(ro,rd,t,vec3(-4.85,1.89,4.46),amber,.87);
    c+=halo(ro,rd,t,vec3(-6.67,1.95,2.84),amber,.81);
    c+=halo(ro,rd,t,vec3(-7.43,2.68,-3.98),amber*.38,1.45);
    if(paths.y>.5)c+=halo(ro,rd,t,vec3(-9.45,2.77,-7.36),amber,.77);
  }
  if(paths.x>1.5)c+=halo(ro,rd,t,mirrorAt,vec3(.032,.38,.78),2.16)*.21;
  return c;
}
// Each tuft stands at a fixed position on the water. Intersect the plane
// facing the eye, then draw the curved blades only inside its footprint.
vec3 reeds(vec3 c, vec3 ro, vec3 rd, float t, vec2 root, float size) {
  vec2 to=root-ro.xz;
  float len=length(to);
  vec2 axis=to/max(.001,len);
  float along=dot(axis,rd.xz);
  float d=len/max(.001,along);
  if(d>t || along<.05) return c;
  vec2 side=vec2(-axis.y,axis.x);
  vec2 p=vec2(dot(rd.xz,side)*d, ro.y+rd.y*d)/size;
  if(abs(p.x)>1.24 || p.y<0. || p.y>1.64) return c;
  float aa=max(.003,1.27*d/(size*params.y));
  float seed=hash(root);
  float wind=sin(tm*1.14+seed*5.9)*p.y*p.y*.048;
  float brightness=mix(1.,.53,scene.x);
  for(int i=0;i<17;i++){
    float index=float(i);
    float roll=hash(vec2(seed,index));
    float lean=hash(vec2(index,seed+.42))-.5;
    bool spike=(i%5)==0;
    float height=spike ? .91+.48*roll : .48+.59*roll;
    float f=p.y/height;
    float arc=spike ? .39*f : 1.22*f*f;
    float x=p.x-lean*(.93+arc)-wind;
    float w=(.018+.056*roll)*(1.-sat(f))+.002;
    vec3 leaf=mix(vec3(.013,.012,.018),vec3(.093,.058,.031),roll);
    leaf*=.75+.6*f;
    leaf+=vec3(.183,.12,.066)*stroke(x+w*.7,.0045,aa)*f;
    float alpha=1.-smoothstep(-aa,aa,max(abs(x)-(spike?.009:w),p.y-height));
    if(spike){
      float tip=length(vec2(x,(p.y-height)*.24));
      float edge=tip-.029;
      vec3 reed=mix(vec3(.088,.031,.039),vec3(.219,.116,.072),
                    smoothstep(-.018,.013,x));
      float bulb=length(vec2(x,p.y-height-.104));
      leaf=mix(leaf,reed,1.-smoothstep(-aa,aa,edge));
      alpha=max(alpha,1.-smoothstep(-aa,aa,edge));
      c+=amber*(.4+.6*roll)*(.32*exp(-bulb*78.)+.068*exp(-bulb*12.));
    }
    c=mix(c,leaf*brightness,alpha);
  }
  return c;
}
void main() {
  // Share this projection with shore-route.mjs when the hand rises.
  float frame = clamp(paths.w * 1.16, .55, 1.) * params.y;
  vec2 uv = (gl_FragCoord.xy - params.xy * vec2(.5, 1.)) / frame;
  uv.y += .5;
  float g = camera.x;
  vec3 ro = camera.xyz;
  float portrait = smoothstep(.0, 1., 1.35 - params.x / frame);
  float lens = mix(1.02, .58, portrait);
  vec3 rd = normalize(vec3(uv.x, uv.y - mix(.095,.008,portrait), -lens));
  float yaw = camera.w;
  rd.xz = mat2(cos(yaw), sin(yaw), -sin(yaw), cos(yaw)) * rd.xz;
  float wt = rd.y < 0. ? min(44., -ro.y / rd.y) : 44.;
  vec2 hit = march(ro, rd, min(26., wt), 88);
  // A ray that missed the bounded solids only sees water inside the pond.
  // Finish grazing rays analytically on the forest floor.
  if (hit.y == 0. && rd.y < 0.) {
    float land = (ro.y-.32)/-rd.y;
    if (land>25. || bank(ro.xz+rd.xz*land)>.0) hit=vec2(min(land,62.),1.);
  }
  vec3 c;
  if (hit.y == 0. && rd.y < 0.) {
    vec3 p;
    // A grazing ray must tend to the far bank with a vanishing footprint
    // for the waves. A fixed distance cap stretches ripples into vertical bars.
    float reach = -ro.y / rd.y;
    p = ro + rd * min(118.,reach);
    float nearField = 1.-smoothstep(12.,54.,reach);
    vec2 q = p.xz * vec2(.93, 5.8);
    float ripple = fbm(q + vec2(tm * .25, tm * .4));
    float fine = noise(q * vec2(5., 7.) - tm * .6);
    vec2 slope = vec2((noise(q.yx + tm * .26) - .5) * .019,
                (ripple - .48) * .066 + (fine - .5) * .013*nearField);
    vec3 n = normalize(vec3(slope.x*nearField,1.,slope.y*nearField));
    vec3 rr = reflect(rd, n);
    rr.y = max(rr.y, .001);
    vec3 ref;
    if (wt < (params.w > 1.5 ? 23. : 10.))
      ref = shade(p + vec3(0, .002, 0), rr,
                  march(p + vec3(0, .002, 0), rr, 26., params.w > 1.5 ? 62 : 32));
    else
      ref = woodland(sky(rr),p,rr,50.);
    float fres = .29 + .58 * pow(1. - sat(-dot(rd, n)), 4.);
    c = vec3(.004, .018, .034) * (.34 + ripple) +
        ref * vec3(.49, .79, 1.) * fres;
    c+=vec3(.067,.15,.284)*pow(sat(dot(rr,normalize(moon))),187.);
    float edge=abs(bank(p.xz));
    c+=vec3(.056,.087,.104)*exp(-edge*9.)*(.31+.7*ripple);
    c+=vec3(.019,.044,.052)*exp(-edge*.58)*smoothstep(.28,.81,ripple);
    if (paths.x > 1.5)
      c += .033 * exp(-abs(p.x - mirrorAt.x) * 1.9) * vec3(.09, .76, 1.);
    float glitter = smoothstep(.652,.775,ripple+.06*fine);
    float gleam=glitter*nearField*(.16+1.1*pow(sat(dot(rr, normalize(moon))), 66.));
    c += vec3(.14,.32,.47)*gleam;
    // Scattered raindrop rings catch the light along the banks.
    vec2 drop = p.xz * .79;
    vec2 cell = floor(drop);
    float phase=fract(tm*.32+hash(cell));
    float ring=length(fract(drop)-vec2(.24,.36)-.33*vec2(hash(cell+17.),hash(cell+9.)));
    float radius=phase*.235;
    float wave=stroke(ring-radius,.002,.009)+.6*stroke(ring-.72*radius,.002,.01);
    c+=vec3(.12,.28,.31)*nearField*wave*sin(phase*PI)*smoothstep(.69,.95,hash(cell+36.));
    c = mix(c, vec3(.034,.067,.135), .5*smoothstep(13.,56.,reach));
  } else
    c = shade(ro, rd, hit);
  float depth=hit.y>0. ? hit.x : wt;
  c=reeds(c,ro,rd,depth,vec2(-2.29,3.87),1.13);
  c=reeds(c,ro,rd,depth,vec2(1.57,4.87),.62);
  c=reeds(c,ro,rd,depth,vec2(2.19,4.54),.51);
  c=reeds(c,ro,rd,depth,vec2(4.18,6.01),.93);
  c=reeds(c,ro,rd,depth,vec2(-1.76,3.32),.83);
  c=reeds(c,ro,rd,depth,vec2(3.47,5.14),1.02);
  c=reeds(c,ro,rd,depth,vec2(3.89,5.86),1.26);
  c=reeds(c,ro,rd,depth,vec2(4.97,4.01),1.14);
  c=reeds(c,ro,rd,depth,vec2(-1.85,-1.17),1.16);
  c=reeds(c,ro,rd,depth,vec2(-1.52,-2.64),1.31);
  c=reeds(c,ro,rd,depth,vec2(-12.86,-5.94),1.22);
  c=reeds(c,ro,rd,depth,vec2(-12.21,-6.12),1.14);
  c=reeds(c,ro,rd,depth,vec2(-8.54,-6.71),1.22);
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
  float focus=abs(uv.y+.062);
  float blur=max(.51*smoothstep(.21,.50,focus),1.-smoothstep(1.15,3.2,depth));
  frag = vec4(c, params.w>1.5 ? blur : 1.);
}
