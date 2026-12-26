import { mix, smooth } from "./math.mjs";

const hours = [[0, 1], [4, .92], [6, 0], [15.5, 0], [18, .8], [20, 1], [24, 1]];

export const dayMist = { coast: 1, river: .9, open: .75, grove: .6, court: .3 };

export function fogAt(hour) {
  const h = ((hour % 24) + 24) % 24;
  const at = hours.findLastIndex(([start]) => start <= h);
  const [from, thick] = hours[at], [to, next] = hours[at + 1];
  return mix(thick, next, smooth((h - from) / (to - from)));
}

export function fogBetween(from, to, t) {
  const passed = (to.hour - from.hour + 36) % 24 - 12;
  const { sky = true, tidal = false } = t < .5 ? from : to;
  return { hour: from.hour + passed * smooth(t), mist: mix(from.mist, to.mist, smooth(t)), sky, tidal: tidal && sky };
}

const seaLevel = .18, tideRise = 3.9, person = 1.8;
const within = v => Math.min(1, Math.max(0, v));

export function tideAt(hour, height) {
  const surface = seaLevel + tideRise * fogAt(hour);
  const above = height - (surface - person);
  return { surface, sunk: Math.max(0, above), clear: smooth(within(above / person)), drown: within(-above / 1.6) * fogAt(hour) };
}

export function fogView({ hour = 12, time = 0, sky = true, star, camera, projection, origin = [0, 0, 0], tidal = false, lights = [], beacons = [], mist = 0, air = [.7, .78, .9] }) {
  const lamps = new Float32Array(32);
  const far = ([x, , z]) => star ? Math.hypot(x - star.x, z - star.z) : 0;
  const lit = [...lights].filter(lamp => lamp[3] > 0).sort((a, b) => far(a) - far(b)).slice(0, 8);
  lit.forEach((lamp, i) => lamps.set(lamp, 4 * i));
  const signs = new Float32Array(8), [ex, ey, ez, yaw] = camera;
  beacons.slice(0, 2).forEach(([x, y, z, power], i) => {
    const ahead = Math.sin(yaw) * (x - ex) - Math.cos(yaw) * (z - ez), aside = Math.cos(yaw) * (x - ex) + Math.sin(yaw) * (z - ez);
    if (ahead > 1) signs.set([.5 + projection[0] * aside / ahead, projection[2] + projection[1] * (y - ey) / ahead, ahead, power * within(2 * fogAt(hour))], 4 * i);
  });
  const feet = star?.y ?? camera[1] - 1.7;
  const tide = tidal ? tideAt(hour, feet + origin[1]) : { surface: feet, sunk: 0, clear: 0, drown: 0 };
  return {
    fog: [fogAt(hour), time, +sky, feet],
    eye: [camera[0], camera[1], camera[2], camera[3]],
    lens: projection,
    origin: [origin[0], origin[2], tidal ? seaLevel - origin[1] : -99],
    tide: [feet - tide.sunk, tidal ? tide.surface - origin[1] : feet, tide.clear, tide.drown],
    lamps,
    beacons: signs,
    mist: [...air.slice(0, 3).map((v, i) => mix(v, [1, .95, .86][i], .75)), mist],
    star: star ? [star.x, star.y, star.z, 1] : [0, 0, 0, 0],
  };
}

export const fogUniforms = ["fog", "eye", "lens", "origin", "lamps", "steps", "mist", "star", "tide", "beacons"];

export function setFog(gl, at, view, weak) {
  gl.uniform4fv(at.fog, view?.fog ?? [0, 0, 0, 0]);
  gl.uniform4fv(at.mist, view?.mist ?? [0, 0, 0, 0]);
  gl.uniform4fv(at.star, view?.star ?? [0, 0, 0, 0]);
  if (!view) return;
  gl.uniform4fv(at.eye, view.eye);
  gl.uniform4fv(at.tide, view.tide);
  gl.uniform3fv(at.lens, view.lens);
  gl.uniform3fv(at.origin, view.origin);
  gl.uniform1i(at.steps, weak ? 4 : 6);
  gl.uniform4fv(at.lamps, view.lamps);
  gl.uniform4fv(at.beacons, view.beacons);
}

export const blackFog = `
uniform vec3 lens, origin;
uniform vec4 fog, eye;
uniform vec4 lamps[8], beacons[2];
uniform vec4 mist, star, tide;
uniform int steps;

vec3 placeOf(vec2 spot,float m){
  vec2 ray=(spot-vec2(.5,lens.z))/lens.xy;
  float d=min(m,160.);
  return vec3(eye.x+d*(sin(eye.w)+cos(eye.w)*ray.x),eye.y+d*ray.y,eye.z+d*(sin(eye.w)*ray.x-cos(eye.w)));
}
float lamplit(vec3 p){
  float held=0.;
  if(fog.x>0.)for(int i=0;i<8;i++){
    if(lamps[i].w<=0.)continue;
    vec3 arm=lamps[i].xyz-p;
    float reach=2.4+2.*min(2.,lamps[i].w)+.8*tide.w;
    held=max(held,min(1.,lamps[i].w)*exp(-dot(arm,arm)/(reach*reach)));
  }
  return held;
}
float roll(vec2 p){return .62*noise(p)+.38*noise(p*2.3+7.1);}
float tendril(vec2 way,float t){
  vec2 q=vec2(way.x*4.2,way.y*2.1-t);
  q+=1.7*vec2(roll(q*.9+t),roll(q*.9+vec2(5.2,-t)))-.85;
  q+=.55*vec2(noise(q*2.7-t),noise(q*2.7+vec2(3.1,t)))-.27;
  float strand=1.-abs(2.*roll(q*1.3)-1.);
  float wisp=1.-abs(2.*noise(q*4.6+vec2(t,-2.*t))-1.);
  return smoothstep(.42,1.,strand*.86+.2*wisp+.1*(noise(q*17.)-.5));
}
float glints(vec2 p,float t){
  vec2 uv=p*vec2(26.,24.),cell=floor(uv),r=fract(uv)-vec2(.2+.6*hash(cell),.2+.6*hash(cell+41.));
  float rare=hash(cell+7.),d=length(r);
  float cross=exp(-46.*min(abs(r.x),abs(r.y))-9.*d);
  return step(.8,rare)*(.55+.45*sin(t*(24.+30.*rare)+rare*90.))*(exp(-260.*d*d)+.5*exp(-15.*d)+.7*cross)*smoothstep(.8,1.,rare+.06);
}
vec3 stars(vec2 at,float t){
  vec3 lit=vec3(0.);
  for(int i=0;i<2;i++){
    vec2 p=at*(1.+1.15*float(i))+7.3*float(i);
    lit+=mix(vec3(.72,.84,1.),vec3(1.,.86,.62),hash(floor(p*vec2(26.,24.))+3.))*glints(p,t)*(1.-.45*float(i));
  }
  return lit;
}
vec3 curtained(vec3 heaven,vec2 at,vec2 stood,float t){
  float risen=fog.x*fog.x;
  vec3 deep=vec3(.02,.014,.038);
  vec3 seen=vec3(0.);
  float clear=1.;
  int count=steps>4?7:5;
  for(int i=count-1;i>=0&&clear>.05;i--){
    float f=float(i),near=f/float(count-1);
    float way=mod(f,2.)*2.-1.;
    float x=at.x*(1.+.12*f)+dot(stood,vec2(.02,.014))*(1.+2.2*near)+way*t*(.05+.09*near)+f*3.71;
    vec2 q=vec2(x*mix(3.6,1.9,near),at.y*1.5-t*(.5+.5*near));
    float sway=roll(q*vec2(1.,.9)+f*5.)-.5;
    float hang=x*mix(3.2,1.7,near)+.34*sway;
    float drawn=noise(vec2(hang,f*7.+.4*t));
    float billow=roll(q*vec2(2.4,3.1)+vec2(1.3*sway,f));
    float puff=1.-abs(2.*noise(q*vec2(5.3,6.7)+sway)-1.);
    float top=risen*(mix(.42,.05,near)+mix(1.15,.58,near)*smoothstep(.36,.8,drawn)+.24*billow+.07*puff-.15);
    float into=top-at.y,cover=smoothstep(0.,mix(.16,.028,sqrt(near)),into);
    if(cover<=0.)continue;
    float pleat=x*mix(27.,13.,near)+3.6*sway+1.7*billow+at.y*way*1.1;
    float fold=pow(.5+.5*sin(pleat+.8*sin(pleat*.53+f)),1.6);
    float here=smoothstep(0.,.6,near+.12);
    vec3 cloth=mix(vec3(.105,.077,.185),vec3(.036,.026,.063),near)*(.42+1.05*fold*(.5+.5*billow));
    cloth+=(exp(-into*mix(20.,52.,near))+.4*exp(-into*9.))*(.35+.65*puff)*mix(vec3(.2,.165,.38),vec3(.16,.125,.32),near);
    cloth=mix(deep*1.3,cloth,here);
    cover*=mix(.7,1.,near);
    seen+=clear*cover*cloth;
    clear*=1.-cover*(1.-mix(.3,.1,near));
  }
  return seen+clear*mix(heaven,deep+heaven*.3,risen)+stars(at,t)*risen*smoothstep(.02,.18,at.y);
}
vec2 roil(vec3 from,vec3 ray,float d,float t){
  float clear=1.,sheen=0.;
  for(int i=0;i<steps;i++){
    float u=(float(i)+.5)/float(steps),s=2.6+30.*u*u,span=30./float(steps)*(.35+2.*u);
    float inside=clamp((d-s)/span+.5,0.,1.);
    if(inside<=0.)break;
    vec3 p=from+ray*s;
    if(p.y>tide.x+fog.x*(3.4+.7*tide.w)+.4)continue;
    vec2 q=(p.xz+origin.xy)*.55;
    q+=1.3*vec2(noise(q*.7+t),noise(q*.7+vec2(8.3,-t)))-.65;
    float swell=roll(q+vec2(0.,1.4*t));
    float top=tide.x+fog.x*(.25+2.5*swell*swell+.02*s+.6*tide.w*swell);
    float thick=smoothstep(.4,-.25,p.y-top)*smoothstep(.2,.52,swell)*smoothstep(-1.2,-.3,p.y-tide.x);
    float gone=1.-exp(-thick*inside*span*mix(.25,.8,fog.x));
    sheen+=clear*gone*smoothstep(-.75,.35,p.y-top)*smoothstep(.3,.7,noise(q*2.4+p.y*1.7-t));
    clear*=1.-gone;
  }
  return vec2(1.-clear,sheen);
}
vec3 staged(vec3 seen,vec3 p,float m,float figure,bool far){
  if(star.w<=0.||far)return seen;
  float subject=(star.x-eye.x)*sin(eye.w)-(star.z-eye.z)*cos(eye.w);
  float dark=mix(.42,.7,fog.x);
  float front=smoothstep(subject*.92,subject*.3,m);
  vec2 off=p.xz-star.xz;
  float pool=exp(-dot(off,off)/34.);
  seen*=1.-dark*front*(1.-figure);
  seen*=1.+(.1+.1*fog.x)*pool*(1.-front)*(1.-figure);
  if(figure>.01){
    seen*=1.+.22*figure*fog.x;
    vec3 n=normalize(cross(dFdx(p),dFdy(p)));
    float height=clamp((p.y-star.y)/1.8,0.,1.);
    float under=smoothstep(.35,-.6,n.y)*(1.-.75*height);
    vec3 warm=mix(vec3(1.,.93,.8),vec3(1.,.66,.36),fog.x);
    seen+=figure*under*warm*mix(.055,.13,fog.x)*(.35+seen);
  }
  return seen;
}
vec3 hazed(vec3 seen,vec3 p,float m,float ground,float figure){
  float strength=mist.w*(1.-smoothstep(0.,.5,fog.x))*(1.-figure);
  if(strength<=0.||m>400.)return seen;
  vec2 at=p.xz+origin.xy;
  float cloud=smoothstep(.42,.68,roll(at*.055+fog.y*vec2(.012,.004)));
  seen*=1.-.11*cloud*ground*strength;
  float bank=smoothstep(.36,.66,roll(at*vec2(.05,.13)+fog.y*vec2(.018,0.)));
  float low=smoothstep(1.5,-1.8,p.y-fog.w)*smoothstep(9.,24.,m);
  float feet=smoothstep(16.,44.,m)*smoothstep(4.5,.5,abs(p.y-fog.w-1.6-2.4*bank));
  return mix(seen,mist.rgb,strength*max(low*.5*bank,feet*.62*bank));
}
vec2 brine(vec2 pc,vec2 ray,float m,float t){
  float risen=0.,sheen=0.,early=pow(fog.x,.4);
  if(origin.z<-9.)return vec2(0.);
  if(eye.y+min(m,90.)*ray.y-origin.z>47.)return vec2(0.);
  float side=pc.x+size.x*.05*(roll(pc/size.y*9.+t)-.5);
  for(int i=0;i<2*steps;i++){
    float f=(float(i)+.5)/float(2*steps);
    vec2 q=vec2(side,size.y*(lens.z-.004-.24*f*f));
    float d=metres(q);
    if(d>400.||abs(eye.y+d*(q.y/size.y-lens.z)/lens.y-origin.z)>.14)continue;
    float up=eye.y+min(d,m)*ray.y-origin.z;
    if(up>early*(.8+min(d,60.)*.3)*1.7)continue;
    vec2 at=vec2((eye.w+atan(ray.x))*11.,up*.2-1.3*t);
    at+=1.2*vec2(noise(at*1.4+t),noise(at*1.4+vec2(6.1,-t)))-.6;
    float plume=roll(at);
    float top=early*(.8+min(d,60.)*.3)*plume*1.7;
    float body=smoothstep(top,top*.3,up)*smoothstep(.25,.55,plume+.3*early)*smoothstep(-.03,.01,(pc.y-q.y)/size.y);
    risen=max(risen,body);
    sheen=max(sheen,body*(1.-body)*4.*noise(at*3.1));
  }
  return vec2(risen,sheen)*smoothstep(0.,.35,early);
}
vec3 beaconed(vec2 spot,float m){
  vec3 light=vec3(0.);
  for(int i=0;i<2;i++){
    vec4 b=beacons[i];
    if(b.w<=0.||m<b.z-7.)continue;
    float off=length((spot-b.xy)*size)/size.y,core=max(.0046,.8/b.z);
    float waver=1.+.09*sin(fog.y*5.3+b.z)+.05*sin(fog.y*12.1);
    light+=b.w*waver*(exp(-off*off/(core*core))*vec3(1.,.74,.36)+.34*exp(-off/(4.2*core))*vec3(1.,.46,.13));
  }
  return light;
}
vec3 blackened(vec3 seen,vec2 spot,float m,bool sky,float figure,float held){
  if(fog.x<=.001)return seen;
  float t=fog.y*.05;
  vec2 ray=(spot-vec2(.5,lens.z))/lens.xy;
  float plain=(eye.y-fog.w)/max(.001,-ray.y);
  if(sky&&plain<90.){sky=false;m=plain;}
  vec2 ahead=vec2(sin(eye.w),-cos(eye.w)),side=vec2(cos(eye.w),sin(eye.w));
  vec2 way=ahead+side*ray.x;
  float d=min(m,160.);
  vec3 p=placeOf(spot,m);
  float glow=dot(seen,vec3(.3,.56,.14)),cap=mix(mix(1.,.2,fog.x),1.,smoothstep(.85,1.,fog.x));
  if(sky&&glow>cap)seen*=mix(vec3(1.),cap/glow*vec3(1.08,.88,1.12),.85*smoothstep(0.,.3,fog.x));

  vec2 mass=roil(vec3(eye.x,eye.y,eye.z),vec3(way.x,ray.y,way.y),d,1.6*t);
  float low=mass.x;

  bool wet=!sky&&abs(p.y-origin.z)<.14;
  if(wet)seen=mix(seen,dot(seen,vec3(.3,.55,.15))*vec3(.92,.2,.36),.8*pow(fog.x,.4));
  vec2 sea=brine(spot*size,ray,m,t);

  vec2 bearing=vec2(eye.w+atan(ray.x)+.07*(eye.x+origin.x)+.05*(eye.z+origin.y),ray.y);
  float strand=tendril(bearing,t);
  float edge=mix(130.,mix(17.,30.,tide.z),fog.x)*(.7+.75*roll(bearing*vec2(5.,2.4)+vec2(0.,-t)));
  float wall=fog.x*smoothstep(edge*.45,edge*1.7,d)*(sky?0.:1.);
  float reach=.33*fog.x+1.15*sqrt(fog.x)*strand;
  if(sky)seen=mix(seen,curtained(seen,vec2(eye.w+atan(ray.x),ray.y),vec2(eye.x+origin.x,eye.z+origin.y),t),fog.z);
  float climb=fog.z*smoothstep(0.,.2,reach-max(0.,ray.y));
  wall*=mix(.62,1.,max(climb,1.-fog.z));
  float crest=tide.y+1.6*(roll(bearing*vec2(9.,3.)+vec2(0.,-t))-.5);
  wall*=1.-.72*tide.z*smoothstep(crest-.4,crest+2.6,p.y)*(1.-.65*smoothstep(95.,150.,d));
  wall=max(wall,sky?0.:.96*tide.z*fog.x*smoothstep(crest+.5,crest-.9,p.y)*smoothstep(7.,16.,d));
  float dark=max(sky?0.:wall*.93,max(sea.x*.95*(1.-figure*smoothstep(20.,8.,m)),low*mix(.94,.8*smoothstep(1.,.15,p.y-tide.x),figure)));

  vec2 near=p.xz-star.xz;
  dark*=1.-.5*star.w*exp(-dot(near,near)/16.);
  dark*=1.-mix(.88,1.,tide.w)*held;
  dark*=1.-.8*smoothstep(.72,.95,seen.r)*smoothstep(.12,.3,seen.r-seen.b)*smoothstep(.6,.95,fog.x)*smoothstep(.15,mix(.6,.3,tide.w),p.y-fog.w);
  float rim=dark*(1.-dark)*4.;
  vec3 night=vec3(.012,.009,.022)+rim*(.35+.65*strand)*vec3(.045,.022,.085)+held*vec3(.16,.075,.02)
    +(mass.y+.5*sea.y)*(vec3(.105,.082,.17)+held*vec3(.5,.27,.08));
  return mix(seen,night,clamp(dark,0.,1.))+beaconed(spot,m);
}
`;
