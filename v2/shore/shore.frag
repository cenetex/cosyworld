#version 300 es
precision highp float;
// Resolution, elapsed view time and quality. No game clock ticks in this pass.
uniform vec4 params;
uniform vec4 art, anchor;
uniform highp sampler2D landscape;
uniform vec4 traveller, pip, keeper; // world foot position and silhouette height
uniform vec4 soles[6];
uniform vec4 lantern; // wick position and visibility
uniform vec4 camera; // eye.xyz and yaw
uniform vec4 scene;  // night, visible lamp, known station, signed route preview
uniform vec4 paths;  // mirror (hidden, shut, open), back path, hour, cast floor
uniform highp sampler2D castPaint, castZ, poolPaint, poolZ;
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
  float star = (exp(-d*d*320.) + .18 * rays) * (.89 + .11 * sin(id * 375. + tm * .63));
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
  vec2 clouds=vec2(angle,hy*1.7 + .16*sin(angle*4.3+.5));
  float veil=fbm(clouds*4.6 + vec2(tm*.002,1.7));
  float dust=fbm(clouds*15. + vec2(veil*1.16,veil*2.31));
  float wisp=noise(clouds*vec2(23.,87.) + 3.4*dust);
  float nebula=.72*veil+.39*dust+.068*wisp;
  vec3 zenith=mix(vec3(.005,.009,.035),vec3(.014,.014,.054),day);
  vec3 rose=mix(vec3(.083,.089,.18),vec3(.162,.088,.131),day);
  float horizon=exp(-hy*6.);
  vec3 c=mix(zenith,rose,horizon);
  c+=vec3(.044,.041,.097)*smoothstep(.33,.66,nebula);
  c+=(stars(uv,92.,.86)*.61 + stars(uv,34.,.91)*1.08)*smoothstep(.07,.23,hy);
  float aa = 1.15 / max(320.,params.y);
  vec2 solar = vec2(.16, .132);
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
  float bankHeight=.131+.063*sin(5.1*angle+2.5)+.038*cos(angle*11.);
  float billow=nebula+.18*exp(-abs(hy-bankHeight)*9.);
  float silver=exp(-abs(billow-.658)*19.)*(.24+.81*dust);
  float light=exp(-length(p)*5.);
  vec3 cloud=vec3(.013,.021,.061)*(.65+veil)+rose*horizon*.56;
  cloud+=mix(vec3(.055,.061,.155),vec3(.31,.119,.133),light)*silver;
  float cloudCover=smoothstep(.57,.69,billow)*smoothstep(.056,.103,length(p));
  c=mix(c,cloud,cloudCover*.86);

  float wall=smoothstep(.07,.55,abs(angle-solar.x));
  for(int i=0; i<4; i++){
    float layer=float(i);
    float x=angle*(3.4+layer*2.2)+layer*28.;
    float ridge=fbm(vec2(x,layer+7.));
    float slope=.073-.026*layer+(.27-.041*layer)*(ridge-.5);
    slope+=wall*(.17-.031*layer)+.016*sin(x*4.1);
    slope*=.57+.43*wall;
    float h=hy-slope;
    vec3 tone=mix(vec3(.064,.061,.146),vec3(.003,.012,.031),layer/3.);
    tone+=day*vec3(.052,.019,.048)*pow(1.-layer/3.,2.);
    tone+=vec3(.078,.094,.16)*smoothstep(.0,.068,-h)*(.12+veil+.31*wisp);
    if (abs(h)<.062) h+=.009*(noise(vec2(x*38.,layer))-.5);
    float cover=1.-smoothstep(-aa,aa,h);
    if(i>0 && h>-.003 && h<.057){
      float seed=floor(x*9.);
      float tree = pine(vec2(x*9.,h/(.018+.011*layer)),layer);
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
// On the walk, carry the brushwork from the lower part of the nearest
// painting across the path, platform and paving in world coordinates.
vec3 pathPaint(vec3 c,vec3 p){
  if(art.x<.5 || art.y>=.5) return c;
  vec2 coord=p.xz*vec2(.17,.41);
  float worn=noise(p.xz*2.8);
  coord+=vec2(.017,.036)*(worn-.5);
  vec2 tile=1.-abs(mod(coord,2.)-1.);
  vec2 low=art.x<1.5?vec2(.235,.775):vec2(.13,.768);
  vec2 high=art.x<1.5?vec2(.68,.97):vec2(.865,.976);
  vec3 paint=texture(landscape,mix(low,high,tile)).rgb;
  float gray=dot(paint,vec3(.32,.52,.16));
  float wash=clamp(gray/(art.x==2.?.298:.22),.29,1.69);
  vec3 detail=c*wash*wash+paint*gray*.065;
  float weight=1.-smoothstep(.38,.5,art.y);
  return mix(c,detail,weight*(.48+.23*worn));
}
vec3 shade(vec3 ro, vec3 rd, vec2 hit) {
  float t = hit.y>0. ? hit.x : 56.;
  vec3 p = ro + rd * t;
  vec3 c = hit.y > 0. ? (t>29.?vec3(.022,.026,.039):surface(p, rd, hit.y)) : sky(rd);
  if(hit.y>0. && hit.y<=2. && p.y<.65) c=pathPaint(c,p);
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
    c+=halo(ro,rd,t,vec3(-6.67,1.44,2.84),amber,.52);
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
  float wind=sin(tm*.72+seed*5.9)*p.y*p.y*.023;
  float brightness=mix(.83,.53,scene.x);
  for(int i=0;i<17;i++){
    float index=float(i);
    float roll=hash(vec2(seed,index));
    float lean=hash(vec2(index,seed+.42))-.5;
    bool spike=(i%5)==0;
    float height=spike ? .61+.51*roll+.14*seed : .39+.66*roll;
    float f=p.y/height;
    if(f>1.45) continue;
    float arc=spike ? .24*f+.35*f*f : .28*f+1.11*f*f;
    float x=p.x-lean*(.72+arc)-wind-(seed-.5)*.18*f;
    float w=(.024+.028*roll)*(1.-sat(f))+.002;
    vec3 leaf=mix(vec3(.009,.014,.023),vec3(.067,.046,.021),roll);
    leaf*=.54+.67*f;
    leaf+=vec3(.157,.104,.046)*stroke(x+w*.7,.003,aa)*f;
    float alpha=1.-smoothstep(-aa,aa,max(abs(x)-(spike?.006:w),p.y-height));
    if(spike){
      float tuft=(p.y-height)*3.4;
      float bend=(.31+abs(lean))*sign(lean);
      x-=bend*.21*sat(tuft)*sat(tuft);
      float feather=fract(19.*tuft-abs(x)*34.+roll+.27*noise(p*81.));
      float spread=(.037+.023*roll)*(1.-sat(abs(tuft-.33)*1.65));
      float edge=abs(x)-spread*(.39+.65*feather);
      vec3 straw=mix(vec3(.073,.036,.022),vec3(.31,.19,.103),
                     sat(.36*feather+.63*tuft-.1+abs(x)*9.));
      float blade=(1.-smoothstep(-aa,aa,edge))*sat(spread*121.);
      leaf=mix(leaf,straw,blade);
      alpha=max(alpha,blade);
      float bulb=length(vec2(x,p.y-height-.19));
      c+=amber*(.29+.52*roll)*(.091*exp(-bulb*78.)+.013*exp(-bulb*12.));
    }
    c=mix(c,leaf*brightness,alpha);
  }
  return c;
}
// The skinned mesh projection encodes 1 - .1 / forward in hardware Z.
// Convert that to metres along each ray before comparing with the solids.
float eyeDepth(float z) { return .1 / max(1.-z,.00001); }
vec3 filmLight(vec3 color) {
  return pow(color,vec3(1.54))*(.58+.56*color*color*color);
}
#include "painting.glsl"
void main() {
  // Share this projection with shore-route.mjs when the hand rises.
  float frame = clamp(paths.w * 1.16, .55, 1.) * params.y;
  vec2 uv = (gl_FragCoord.xy - params.xy * vec2(.5, 1.)) / frame;
  uv.y += .5;
  vec3 ro = camera.xyz;
  float portrait = smoothstep(.0, 1., 1.35 - params.x / frame);
  float lens = mix(1.02, .58, portrait);
  vec3 rd = normalize(vec3(uv.x, uv.y - mix(.095+.055*smoothstep(8.,12.42,ro.z),.008,portrait), -lens));
  float yaw = camera.w;
  rd.xz = mat2(cos(yaw), sin(yaw), -sin(yaw), cos(yaw)) * rd.xz;
  float wt = rd.y < 0. ? min(44., -ro.y / rd.y) : 44.;
  vec2 pixel = gl_FragCoord.xy / params.xy;
  vec2 forward = vec2(sin(yaw),-cos(yaw));
  vec2 right = vec2(cos(yaw),sin(yaw));
  float viewZ = dot(rd.xz,forward);
  float actor = eyeDepth(texture(castZ,pixel).r)/viewZ;
  vec2 hit = march(ro, rd, min(26., wt), 88);
  // A ray that missed the bounded solids only sees water inside the pond.
  // Finish grazing rays analytically on the forest floor.
  if (hit.y == 0. && rd.y < 0.) {
    float land = (ro.y-.32)/-rd.y;
    if (land>25. || bank(ro.xz+rd.xz*land)>.0) hit=vec2(min(land,62.),1.);
  }
  vec4 pigment=landscapeAt(ro,rd,frame,lens,portrait);
  bool inlet=hit.y==0. && rd.y<0. && ro.z+rd.z*wt>7.1;
  if(inlet || (hit.y==12. && ro.z+rd.z*hit.x>7.1))pigment.a=0.;
  vec3 c;
  if(pigment.a>=.999)
    c=pigment.rgb;
  else if (hit.y == 0. && rd.y < 0.) {
    vec3 p;
    // A grazing ray must tend to the far bank with a vanishing footprint
    // for the waves. A fixed distance cap stretches ripples into vertical bars.
    float reach = -ro.y / rd.y;
    p = ro + rd * min(118.,reach);
    float nearField = 1.-smoothstep(12.,54.,reach);
    vec2 q = p.xz * vec2(1.47, 8.8);
    float ripple = fbm(q + vec2(tm * .25, tm * .4));
    float fine = noise(q * vec2(5., 7.) - tm * .6);
    vec2 slope = vec2((noise(q.yx + tm * .26) - .5) * .019,
                (ripple - .48) * .066 + (fine - .5) * .013*nearField);
    vec3 n = normalize(vec3(slope.x*nearField,1.,slope.y*nearField));
    vec3 rr = reflect(rd, n);
    rr.y = max(rr.y, .001);
    vec3 ref;
    float silhouette=0.;
    if (wt < (params.w > 1.5 ? 23. : 10.)) {
      vec3 start=p+vec3(0,.002,0);
      vec2 bounce=march(start,rr,26.,params.w>1.5?62:32);
      ref=shade(start,rr,bounce);
      // Mirror the eye across y=0. Reproject the wave-perturbed ray and
      // reject samples in front of the waterline or behind the far bank.
      float rz=max(.01,dot(rr.xz,forward));
      vec2 bend=vec2(dot(rr.xz,right),-rr.y)/rz-vec2(dot(rd.xz,right),rd.y)/viewZ;
      vec2 sampleAt=pixel+bend*lens*frame*.51/params.xy;
      if(all(greaterThan(sampleAt,vec2(0.)))&&all(lessThan(sampleAt,vec2(1.)))){
        float beyond=(eyeDepth(texture(poolZ,sampleAt).r)-reach*viewZ)/rz;
        if(beyond>.0 && beyond<bounce.x){
          vec4 model=texture(poolPaint,sampleAt);
          silhouette=model.a;
          ref=mix(ref,filmLight(model.rgb)*vec3(3.27,2.81,2.01),model.a);
        }
      }
    } else
      ref = woodland(sky(rr),p,rr,50.);
    float fres = .32 + .52 * pow(1. - sat(-dot(rd, n)), 4.);
    c = vec3(.004, .018, .034) * (.34 + ripple) +
        ref * vec3(.49, .79, 1.) * fres;
    c+=vec3(.067,.15,.284)*pow(sat(dot(rr,normalize(moon))),187.);
    float edge=abs(bank(p.xz));
    float lace=noise(p.xz*vec2(23.,31.)+tm*.15);
    float run=abs(edge-.056-.041*lace-.015*sin(p.x*9.+tm*1.3));
    c+=vec3(.13,.24,.28)*exp(-run*51.)*(.4+.6*lace);
    c+=vec3(.08,.125,.165)*smoothstep(.54,.88,ripple+.16*fine)*exp(-edge*1.97);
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
    c=mix(c,vec3(.034,.067,.135),.5*smoothstep(13.,56.,reach));
    vec3 pool=mix(vec3(.31,.31,.34),vec3(.48,.44,.39),ripple);
    c*=mix(pool,vec3(.86,.83,.88),silhouette);
    c+=vec3(.009,.006,.003)*smoothstep(.67,.95,lace)*exp(-edge*7.);
  } else
    c = shade(ro, rd, hit);
  if(pigment.a<.999 && hit.y>0.){
    float ink=dot(c,vec3(.3,.55,.15));
    c=mix(c,ink*vec3(.94,.97,1.05),.16)*(.72-.18*smoothstep(.13,.61,ink));
  }
  c=mix(c,pigment.rgb,pigment.a);
  float depth=hit.y>0. ? hit.x : wt;
  bool visible=actor<depth;
  if(visible){
    vec4 body=texture(castPaint,pixel);
    c=mix(c,filmLight(body.rgb),body.a);
    depth=actor;
  }
  if(lantern.w>.5) c+=halo(ro,rd,depth,lantern.xyz,amber,.29);
  if (ro.y < 2.15 || rd.y < 0.) {
    c=reeds(c,ro,rd,depth,vec2(-3.42,8.05),.61);
    c=reeds(c,ro,rd,depth,vec2(-2.96,8.02),.31);
    c=reeds(c,ro,rd,depth,vec2(-1.46,7.63),.13);
    c=reeds(c,ro,rd,depth,vec2(.88,7.73),.47);
    c=reeds(c,ro,rd,depth,vec2(1.44,8.01),.69);
    c=reeds(c,ro,rd,depth,vec2(-1.64,7.62),.187);
    c=reeds(c,ro,rd,depth,vec2(-2.61,7.53),.31);
    c=reeds(c,ro,rd,depth,vec2(.71,7.49),.28);
    c=reeds(c,ro,rd,depth,vec2(.32,7.57),.16);
    c=reeds(c,ro,rd,depth,vec2(1.42,7.77),.35);
    c=reeds(c,ro,rd,depth,vec2(-.07,7.75),.23);
  }
  if(pigment.a<.99){
    vec3 base=c;
    c=reeds(c,ro,rd,depth,vec2(6.42,-3.49),.8);
    c=reeds(c,ro,rd,depth,vec2(6.51,-2.89),1.06);
    c=reeds(c,ro,rd,depth,vec2(6.25,-1.92),.74);
    c=reeds(c,ro,rd,depth,vec2(6.22,.18),.92);
    c=reeds(c,ro,rd,depth,vec2(6.05,.73),.78);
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
    c=reeds(c,ro,rd,depth,vec2(-1.54,4.17),.72);
    c=reeds(c,ro,rd,depth,vec2(-2.64,3.74),.79);
    c=reeds(c,ro,rd,depth,vec2(-12.94,-5.84),1.12);
    c=reeds(c,ro,rd,depth,vec2(-12.52,-6.22),.93);
    c=reeds(c,ro,rd,depth,vec2(-8.54,-6.71),1.06);
    c=mix(c,base,pigment.a);
  }
  c *= max(.61, 1.02 - .18 * dot(uv, uv));
  c = c * (2.51 * c + .03) / (c * (2.43 * c + .59) + .14);
  c = pow(clamp(c, 0., 1.), vec3(1. / 2.2));
  c += (hash(gl_FragCoord.xy) - .5) * .013;
  float focus=abs(uv.y+.062);
  float blur=max(.51*smoothstep(.21,.50,focus),1.-smoothstep(1.15,3.2,depth));
  frag = vec4(c, params.w>1.5 ? (visible ? .0 : blur*(1.-.78*pigment.a)) : 1.);
}
