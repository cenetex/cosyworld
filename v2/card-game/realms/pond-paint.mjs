import { waveShader } from "./ocean.mjs";
const identity = new Float32Array([1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1]);
import { amber, skyPalette } from "../stage-palette.mjs";
import { link, prelink } from "../render/tracing.mjs";
import { brush as loadBrush } from "../render/paint.mjs";
import { flameLights, nearFlames, shade, sunMap } from "./stage-shadows.mjs";
import { constellations } from "./constellations.mjs";
import { realmSky } from "./realm-sky.mjs";
import { stageLighting } from "./stage-meta.mjs";
import { limbNames, stir } from "../render/rest-life.mjs";
const emptySky = new Float32Array(548);
emptySky[0] = -1;
const daylight = skyPalette([1, 1, 1], 0, false, false);
const common = `
precision highp float;
uniform vec4 eye,frame;
uniform float clock,glow,mirror,haze,breath;
uniform int realm;
uniform float darkness,warmth;
uniform vec3 sunlight,air,water,origin,placeOffset;
uniform vec4 partPose,wick;
uniform mat4 hull;
uniform bool living;
uniform float lift;
uniform vec4 joints[22];
vec3 bend(vec3 q,int part,float lag){
  vec4 pivot=joints[2*part-2],turn=joints[2*part-1];
  vec3 v=q-pivot.xyz;
  float far=length(v),k=pivot.w>0.?smoothstep(0.,pivot.w,far):1.;
  vec3 a=turn.xyz*k;
  if(lag>0.)a=vec3(.35*turn.z*sin(turn.x-lag*far),turn.y*sin(turn.x-lag*far),0.)*k;
  v.y*=turn.w;
  if(part==4)v.xz*=1.+.09*(1.-turn.w);
  vec3 c=cos(a),s=sin(a);
  v.yz=vec2(v.y*c.x-v.z*s.x,v.z*c.x+v.y*s.x);
  v.xz=vec2(v.x*c.y+v.z*s.y,v.z*c.y-v.x*s.y);
  v.xy=vec2(v.x*c.z-v.y*s.z,v.y*c.z+v.x*s.z);
  return pivot.xyz+v;
}
vec3 place(vec3 q,float limb){
  if(living){
    int part=int(limb+.5);
    if(part==2)q=bend(q,2,2.4);
    else if(part>0){
      if(part!=1)q=bend(q,part,0.);
      if(part!=3 && part<9)q=bend(q,1,0.);
    }
    q.y+=lift*smoothstep(.05,.3,q.y);
  }
  q.y+=breath*smoothstep(.03,.78,q.y);
  float c=cos(partPose.w),s=sin(partPose.w);
  return (hull*vec4(vec3(c*q.x+s*q.z,q.y,c*q.z-s*q.x)+partPose.xyz,1.)).xyz;
}
vec4 clip(vec3 p){
  vec3 a=p-eye.xyz;
  float c=cos(eye.w),s=sin(eye.w);
  float d=a.x*s-a.z*c;
  return vec4((2.*frame.z-1.)*d+2.*frame.x*(a.x*c+a.z*s)/frame.w,
    (1.-2.*frame.y)*d+2.*frame.x*a.y, d-.2,d);
}
vec3 unit(vec3 v,vec3 f){float l=dot(v,v);return l>1e-12?v*inversesqrt(l):f;}
float rand(vec2 p){vec3 a=fract(p.xyx*.1031);a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);}
float noise(vec2 p){
  vec2 i=floor(p),f=smoothstep(0.,1.,fract(p));
  return mix(mix(rand(i),rand(i+vec2(1,0)),f.x),mix(rand(i+vec2(0,1)),rand(i+1.),f.x),f.y);
}
`;
const model =
  `#version 300 es
` +
  common +
  `
layout(location=0) in vec3 position;
layout(location=1) in vec3 pigment;
layout(location=2) in float kind;
layout(location=3) in vec4 flesh;
uniform float outline;
out vec3 world,col,skin;
flat out float mat;
void main(){
  float limb=flesh.w*127.;
  world=place(position,limb);
  skin=vec3(0.);
  if(living){
    skin=normalize(place(position+.004*flesh.xyz,limb)-world);
    if(outline>0.){
      float d=max(.3,dot(world-eye.xyz,vec3(sin(eye.w),0.,-cos(eye.w))));
      world+=skin*(kind==3.?-.02:outline*min(.012,.0011*d+.0012));
    }
  }
  if(kind==16.)world.y+=${waveShader};
  col=pigment;
  mat=kind;
  vec3 at=position+origin;
  float height=max(0.,position.y-placeOffset.y);
  if(kind==5.)world.x+=.016*sin(clock*1.1+at.z*9.+at.x)*height;
  if(kind==2.)world.xz+=.009*vec2(sin(clock*1.3+at.x*3.),cos(clock*.9+at.z*4.))*height;
  if(kind>=10. && kind<=12.)mat=4.;
  if(kind==10.){
    float swing=sin(clock*1.17+at.z*.7+at.x*.41);
    world.x+=.071*swing*max(0.,3.8-height);
    col*=.93+.18*sin(clock*1.45+at.y*2.+at.z);
  }
  if(kind==11.)col*=.92+.23*cos(clock*.86+at.y*1.45+at.x*.24);
  if(kind==12.){
    world+=vec3(.12*sin(clock+at.z),.19*cos(.7*clock+at.x),.08*sin(.9*clock+at.x));
    col*=.91+.24*sin(clock*2.+at.x);
  }
  if(kind==13.){
    float plume=max(0.,height-5.92);
    world.x+=plume*(.19+.077*sin(clock*1.4-2.7*plume+at.z));
    world.y+=.045*plume*sin(clock*1.6-plume*3.);
  }
  if(kind==14.){
    float t=clock*.72+at.z*1.84;
    world.xy+=vec2(.26*sin(2.*t),.48*cos(t));
  }
  if(kind==15.){
    float t=clock*.24+at.z;
    world.xz+=vec2(2.2*sin(t),1.7*cos(t));
    world.y+=.32*sin(2.*t);
  }
  vec3 p=world;
  p.y*=mirror;
  gl_Position=clip(p);
}`;

const paint =
  `#version 300 es
` +
  common +
  `
${shade}
uniform float outline;
in vec3 world,col,skin;
flat in float mat;
vec3 flagstones(vec3 c, vec3 base, vec3 local, vec2 site, vec2 a, float light, float near){
  vec2 town=floor(site*2.+.5);
  float key=rand(town*.013+.31);
  vec2 cell=floor(a), g=local.xz;
  float pick=rand(cell+town*.37);
  vec3 tint=pick<.17?vec3(1.02,.87,.78):pick>.84?vec3(.87,.91,.95):vec3(1.);
  c*=mix(vec3(1.),tint,near);
  float wear=noise(g*1.3+key*9.)+.5*noise(g*4.1+key*5.);
  c*=1.-.2*near*smoothstep(.78,1.12,wear);
  vec2 seam=(.5-abs(fract(a)-.5))*vec2(1.19,.72);
  float edge=min(seam.x,seam.y);
  float side=smoothstep(.35,2.3,abs(local.x+.35));
  float creep=noise(g*2.1+key*17.)+.3*noise(g*13.)+.22*side;
  float tuft=(1.-smoothstep(.02,.045+.09*noise(g*9.),edge))*smoothstep(.76,.96,creep);
  vec3 green=mix(vec3(.2,.27,.13),vec3(.52,.54,.22),noise(g*31.))*(.7+.45*light);
  c=mix(c,green,.75*near*tuft*smoothstep(0.,.75,haze));
  float grit=smoothstep(.74,.84,noise(g*vec2(19.,27.)+key*3.))*smoothstep(.4,.75,noise(g*1.9+key*11.)+.2*side);
  c*=1.-.22*near*grit;
  float chip=smoothstep(.8,.88,noise(g*vec2(23.,31.)+key*29.))*smoothstep(.55,.8,noise(g*2.4));
  c+=vec3(.14,.11,.06)*near*chip*light;
  if(base.r-base.b<.26 && rand(town*7.31+113.7)<.5){
    float design=floor(rand(town.yx*1.7+19.3)*3.);
    float depth=rand(town*2.3+7.1);
    float z=depth<.33?-1.35:depth<.66?-.85:2.2;
    float v=(local.z-z)/(z<0.?.48:.34);
    float band=step(abs(v-.5),.5);
    for(int i=0;i<6;i++){
      if(i>=propCount)break;
      vec4 foot=contacts[i];
      if(abs(foot.w-.72)>.001)band*=smoothstep(.6,.95,length((world.xz-foot.xz)*vec2(1.,.8)));
    }
    float run=local.x/.42+key*4.;
    float u=abs(fract(run)-.5);
    float diamond=u*1.15+abs(v-.5);
    float rule=step(abs(abs(v-.5)-.42),.055);
    float motif=design<.5?max(step(diamond,.2),step(abs(diamond-.4),.045)*step(abs(v-.5),.33)):
      design<1.5?step(abs(v-.5-.2*sin(run*6.28318)),.085):step(abs(abs(v-.5)-.17),.055);
    vec3 field=key<.34?vec3(.66,.3,.22):key<.67?vec3(.21,.37,.53):vec3(.34,.4,.32);
    vec3 inlay=mix(field,vec3(.92,.8,.58),max(rule,motif))*(.62+.5*light)*(1.-.22*smoothstep(.7,1.1,wear));
    c=mix(c,inlay,.82*band*near*(1.-.7*grit));
  }
  return c;
}
vec3 starFloor(vec3 c, vec2 p, vec2 world, float near){
  float r=length(p);
  float ring=floor(r/.46);
  float turn=atan(p.y,p.x)*(1./6.28318)*(10.+ring*5.)+.37*ring;
  float pick=rand(vec2(ring,floor(turn))+.5);
  c*=1.+near*.3*(pick-.5);
  float joint=min((.5-abs(fract(r/.46)-.5))*.46,(.5-abs(fract(turn)-.5))*r*6.28318/(10.+ring*5.));
  c=mix(c,vec3(.07,.06,.14),.55*near*(1.-smoothstep(.006,.018,joint))*step(.4,r));
  float cloud=noise(world*1.1)+.5*noise(world*2.9);
  float vein=1.-smoothstep(.0,.05,abs(noise(world*1.7+cloud)-.5));
  c=mix(c,vec3(.42,.46,.78),.3*near*vein*smoothstep(.45,.9,cloud));
  c+=vec3(.05,.015,.09)*near*smoothstep(.75,1.1,cloud);
  vec2 q=world*7.;
  vec2 star=floor(q), off=fract(q)-.5-.5*(vec2(rand(star+2.),rand(star+5.))-.5);
  float dot1=(1.-smoothstep(.04,.13,length(off)))*step(.86,rand(star+9.));
  c=mix(c,vec3(.75,.84,1.),.75*near*dot1);
  return c;
}
uniform sampler2D brushMap;
uniform bool preview,figure;
uniform float visibility;
uniform int lightCount;
uniform vec4 lights[4];
uniform float inside;
uniform vec4 focal,panes[2];
uniform vec2 paneSize[2];
float windowLight(vec3 p, vec3 n, float rise){
  float lit=0.;
  for(int i=0;i<2;i++){
    vec4 pane=panes[i];
    float t=p.z-pane.z;
    if(pane.w<=0. || t<.12 || dot(n,vec3(.2,rise,-1.))<=.05)continue;
    vec2 q=p.xy+vec2(.2,rise)*t-pane.xy, size=paneSize[i];
    float inside=(1.-smoothstep(size.x-.06,size.x+.06,abs(q.x)))*(1.-smoothstep(size.y-.06,size.y+.06,abs(q.y)));
    float bars=smoothstep(.025,.07,abs(q.x))*smoothstep(.025,.07,abs(q.y));
    lit=max(lit,inside*(.35+.65*bars));
  }
  return lit;
}
out vec4 pixel;
void main(){
 if(visibility<1. && visibility<=fract(52.982*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715)))))discard;
 if(outline>0.){
   if(mat==3. || dot(skin,eye.xyz-world)>0.)discard;
   pixel=vec4(mix(col*vec3(.2,.15,.2),vec3(.09,.05,.08),.35)*(1.-.4*darkness),.55);
   return;
 }
 vec3 rest=transpose(mat3(hull))*(world-hull[3].xyz);
 vec3 at=rest+origin;
 vec3 local=rest-placeOffset;
 vec3 n=unit(living?skin:cross(dFdx(world),dFdy(world)),vec3(0,1,0));
 vec3 toEye=unit(eye.xyz-world,vec3(0,1,0));
 if(mat==16.) {
   vec2 p=local.xz;
   vec2 drift=p+vec2(1.1,-.28)*clock;
   float chop=noise(drift*vec2(3.8,13.));
   float lace=noise(drift*vec2(1.4,5.))*.65+chop*.35;
   vec3 normal=normalize(n*sign(n.y)+vec3(.045*(chop-.5),0.,.16*(lace-.5)));
   float shimmer=pow(1.-clamp(dot(normal,toEye),0.,1.),3.);
   float flash=dot(reflect(-toEye,normal),normalize(vec3(-.23,.3,-.92)));
   float hullEdge=length(vec2(.21*p.x,.62*p.y));
   float wash=1.-smoothstep(.03,.18,abs(hullEdge-1.04));
   float trail=max(0.,-p.x-3.);
   float wake=smoothstep(0.,2.,trail)*(1.-smoothstep(2.,15.,trail))*
     (1.-smoothstep(.07,.78,abs(abs(p.y)-1.12-.22*trail)));
   vec3 tint=mix(col,vec3(.16,.53,.55),clamp(.35+local.y+normal.z,0.,1.));
   tint*=.74+.26*smoothstep(1.,1.33,hullEdge);
   tint=mix(tint,air,.7*shimmer);
   float foam=smoothstep(.48,.84,lace+.22*max(wake,wash))*max(wash,wake);
   tint=mix(tint,vec3(.83,.95,.88),foam);
   tint+=vec3(1.,.85,.64)*smoothstep(.982,1.,flash)*smoothstep(.21,.73,chop);
   pixel=vec4(mix(tint*sunlight,air,smoothstep(9.,55.,length(p))),.5);
   return;
 }
 vec3 axis=abs(n);
 bool prop=preview||mat==7.;
 bool timber=mat==1.||mat==8.;
 bool foliage=mat==2.;
 bool soft=mat==17.;
 if(foliage)n=unit(mix(n,vec3(sin(at.x*.9)*.35,.86,cos(at.z*.9)*.35),.65),vec3(0.,1.,0.));
 vec2 uv=axis.y>.64?at.xz:(axis.x>axis.z?at.zy:at.xy);
 uv*=preview?2.:prop?5.:1.;
 float d=1./gl_FragCoord.w;
 float gold=realm==0||realm==3?0.:smoothstep(.1,.36,warmth)*(1.-smoothstep(.3,.75,darkness));
 float sun=dot(n,normalize(mix(vec3(-.514,.731,.450),vec3(-.82,.34,.45),gold)));
 float broad=texture(brushMap,uv*vec2(2.7,4.8)/256.).r;
 vec2 drag=timber?(mat==8.?uv.yx:uv):mat2(.92,-.39,.39,.92)*uv;
 drag.y+=(timber?.012:.026)*sin(drag.x*6.+drag.y*2.)+.051*broad;
 float grain=texture(brushMap,drag*vec2(7.,39.)/256.).r;
 float dry=texture(brushMap,drag*vec2(24.,113.)/256.).r;
 if(!prop && (timber || foliage || ((mat<.5 || soft) && local.y<.66 && axis.y>.64))){
   float fade=smoothstep(5.,14.,d);
   grain=mix(grain,.5,fade);
   dry=mix(dry,.5,fade);
 }
 if(living){
   grain=mix(.5,grain,.25);
   dry=mix(.5,dry,.25);
 }
 float phase=dot(at,vec3(12.,-9.,6.))+.24*broad;
 float hatchWidth=fwidth(phase);
 float daub=.52*(living?mix(.5,broad,.3):broad)+.31*grain+.17*dry;
 float snow=mat<.5?smoothstep(.5,.62,min(col.r,min(col.g,col.b)))*smoothstep(-.02,.06,col.b-col.r):0.;
 bool paved=realm!=0 && realm!=3 && mat<.5 && axis.y>.64 && local.y<.68;
 float key=sun+.28*(daub-.5);
 float light=.57*smoothstep(-.46,-.19,key)+.43*smoothstep(.16,.48,key);
 if(living)light=.62*smoothstep(-.16,-.09,key)+.38*smoothstep(.3,.42,key);
 vec3 c=col*mix(living?vec3(.6,.57,.72):vec3(.74,.74,.85),vec3(1.15,1.08,.97),light);
 if(!prop)c+=col*vec3(.095,.04,-.018)*(1.-smoothstep(.0,.17,abs(key)));
 if(paved){
   bool slabbed=realm<3 && col.r-col.b<.38 && col.r-col.b>.1;
   float row=(3.36-local.z)/.72;
   vec2 a=(slabbed?vec2(local.x/1.19+.5*mod(floor(row),2.)+.5,row):at.xz*vec2(1.08,1.67))+.02*(broad-.5);
   if(!slabbed)a.x+=.5*mod(floor(a.y),2.);
   float calm=smoothstep(5.5,13.,d);
   vec2 seam=.5-abs(fract(a)-.5);
   float edge=min(seam.x,seam.y);
   float aa=max(fwidth(edge),.002);
   float crack=1.-smoothstep(.0,.008+aa,edge-.004);
   float bevel=1.-smoothstep(.0,.008+aa,abs(edge-.021));
   crack*=1.-calm;
   bevel*=1.-calm;
   float speck=mix(rand(floor(a)+3.),.5,calm);
   vec2 face=fract(a)-.5;
   float lip=(seam.x<seam.y?face.x:-face.y)*1.98;
   float worn=smoothstep(.31,.49,length(face)*.73+.109*grain);
   vec3 stone=c*(.93+.14*rand(floor(a))+.104*(grain-.5));
   stone*=1.+lip*bevel*.12-worn*speck*.16;
   stone+=vec3(.027,.003,-.024)*(speck-.5);
   stone+=vec3(.12,.1,.065)*bevel*(1.-crack)*light;
   stone=mix(stone,stone*vec3(.62,.58,.6),crack);
   c=mix(c,stone,.78*(1.-.8*snow)*(1.-smoothstep(9.,18.,d)));
   if(slabbed && local.y>.6)c=flagstones(c,col,local,at.xz-local.xz,a,light,1.-smoothstep(8.,14.,d));
 }
 if(realm==3 && (mat<.5 || mat==6.) && axis.y>.9 && local.y>.6 && local.y<.68)
   c=starFloor(c,local.xz,at.xz,1.-smoothstep(8.,14.,d));
 if(soft){
   float near=1.-smoothstep(8.,20.,d);
   float patchy=noise(uv*1.35+.9*broad)+.45*noise(uv*3.7);
   c*=mix(vec3(.8,.84,.9),vec3(1.11,1.07,.9),smoothstep(.45,1.,patchy));
   float tuft=smoothstep(.56,.72,noise(uv*vec2(13.,27.))+.5*(grain-.5));
   float fleck=smoothstep(.66,.8,noise(uv*31.+7.));
   c*=1.+near*(.12*fleck-.14*tuft);
 }
 float stroke=smoothstep(.55,.73,daub)-smoothstep(.56,.78,1.-daub);
 c+=(.043+.116*col)*(.55*stroke+.36*(grain-.5)+.35*(dry-.5))*vec3(1.,.85,.67);
 if(foliage){
   float leaf=smoothstep(.417,.573,.59*broad+.41*grain+.085*n.y);
   float crown=(smoothstep(-.12,.02,key)+smoothstep(.3,.42,key)+.5*smoothstep(.62,.72,key+.1*leaf))/2.5;
   c*=mix(vec3(.38,.6,.86),vec3(1.18,1.26,.92),.45*leaf+.55*crown);
   float rim=1.-smoothstep(.05,.63,abs(dot(n,toEye)));
   c+=vec3(.18,.17,.05)*smoothstep(.612,.723,daub+.104*rim+.073*sun);
   c+=vec3(.16,.15,.06)*rim*rim*smoothstep(-.3,.2,-sun);
   c*=mix(vec3(.81,.88,.96),vec3(1.12,1.05,.96),light);
 }
 if(timber){
   c+=vec3(.094,.063,.029)*smoothstep(.54,.81,grain+.22*(broad-.5));
   float rings=noise(vec2(drag.x*.9,drag.y*11.+broad*.8));
   c*=.72+.19*smoothstep(.21,.43,grain)+.16*rings;
 }
 if(prop){
   vec3 view=toEye;
   float edge=1.-smoothstep(.06,.47,abs(dot(view,n)));
   float glint=dot(n,unit(view+normalize(vec3(-.54,.77,.36)),n));
   if(living){edge*=.55;glint=0.;}
   c+=edge*mix(vec3(.065,.064,.14),vec3(.26,.137,.048),light);
   c+=vec3(.29,.213,.128)*smoothstep(.91,.985,glint+.065*(grain-.5));
   if(figure){
     c*=mix(vec3(1.),sunlight,.38);
     c+=air*edge*(.07+.13*darkness)*smoothstep(-.3,.7,n.y);
     c*=mix(vec3(.67,.71,.81),vec3(1.),smoothstep(.0,.24,local.y));
   }
 }
 if(mat>2.5&&mat<3.5)c=col*(.24+.89*glow);
 if(mat==4.)c=col*(1.09+.16*daub)*(1.+.05*sin(clock*7.3+at.x*11.)+.03*sin(clock*13.+at.z*9.));
 if(realm==0 && mat<.5){
   vec3 pane=vec3(clamp(world.x,-6.15,-2.54),1.8,-3.94)-world;
   c+=vec3(.25,.085,.031)*exp(-1.83*dot(pane,pane));
 }
 if(castShadows && (mat<2.5||mat>4.5) && mat!=9.){
   float shadow=shadowAt(rest,n,grain);
   vec3 cool=vec3(.53,.58,.88);
   float tone=shadow*(.9+.1*grain)*(1.-.68*darkness);
   float hatch=fract(phase);
   float line=1.-smoothstep(.015,.18,abs(hatch-.5));
   line=mix(line,.195,smoothstep(.22,.65,hatchWidth));
   tone+=shadow*line*.21*(1.-smoothstep(6.,12.,d));
   c*=mix(vec3(1.),cool,min(1.,tone));
 }
 if(realm!=0 && !prop && mat<2.5 && axis.y<.4){
   float base=(1.-smoothstep(.65,1.7,local.y))*step(.65,local.y);
   c*=1.-vec3(.3,.27,.16)*base*base;
 }
 if(propCount>0 && mat!=7. && axis.y>.46){
   float occlusion=contact(world)*smoothstep(.46,.85,axis.y);
   float standing=0.;
   for(int i=0;i<6;i++){
     if(i>=propCount)break;
     vec4 foot=contacts[i];
     if(foot.w<.6 || abs(world.y-foot.y)>.12)continue;
     standing=max(standing,1.-smoothstep(.12,.62,length((world.xz-foot.xz)*vec2(1.,1.5))));
   }
   c*=1.-vec3(.67,.62,.51)*max(occlusion,.55*standing*smoothstep(.46,.85,axis.y));
 }
 if(realm==0 && !preview && (mat<2.5||mat>4.5)){
   float bank=1.-smoothstep(.06,1.85,abs(world.y));
   float bounce=bank*(.13+.87*max(0.,-n.y));
   c+=(.28+.52*c)*mix(water,air,.34)*bounce*(.34+.14*broad);
 }
 if(realm!=0 && realm!=3 && (mat<2.5 || mat>4.5))c*=sunlight;
 if(wick.w>.5&&(mat<2.5||mat>4.5)){
   vec3 v=wick.xyz-world;
   float r2=dot(v,v);
   float facing=dot(v,n)*inversesqrt(.002+r2);
   float edge=1.-smoothstep(.04,.48,abs(dot(toEye,n)));
   float spill=.22+.57*max(0.,facing)+.21*edge*smoothstep(-.48,.28,facing);
   c+=glow*${amber}*spill/(.85+4.*r2);
 }
 if(mat==13.){
   float top=smoothstep(6.1,7.75,local.y);
   if(top>.98||noise(at.xy*5.-vec2(clock*.7,clock*2.))<.07+.49*top)discard;
   c=mix(c,air,.36+.55*top);
 }
 float mist=smoothstep(5.,32.,d);
 if(realm==3) {
   c=mix(c,vec3(.195,.136,.323),.52*mist);
 } else if(realm!=0){
   float warm=smoothstep(.15,.55,sun);
   c*=mix(vec3(.89,.915,1.06),vec3(1.12,1.035,.89),warm);
   if(!prop && mat<.5){
     float plane=smoothstep(.454,.536,daub+.089*key);
     c+=vec3(.09,.048,-.028)*(plane-.5)*sunlight;
   }
   if((mat<.5 || soft) && local.y<.66){
     vec2 ground=at.xz+vec2(at.z*.54,0.);
     float patchiness=noise(ground*.78)+.39*noise(ground*3.3)+.15*broad;
     float shade=.63*(1.-smoothstep(.38,.61,patchiness));
     shade=max(shade,.5*smoothstep(1.45,3.51,abs(local.x+local.z*.54)));
     c*=mix(vec3(.98,.978,.97),vec3(.65,.73,.96),shade*.83*(1.-snow));
   }
   c=mix(c,air*vec3(.68,.76,.83),.36*(realm>=4?smoothstep(6.,28.,d):mist));
 } else c=mix(c,vec3(.245,.36,.51),.77*mist);
 for(int i=0;i<lightCount;i++){
   vec3 v=lights[i].xyz-rest;
   float r2=dot(v,v);
   float reach=1.-smoothstep(1.,5.+9.*darkness,r2);
   float bounce=.28+.72*max(0.,dot(n,v)*inversesqrt(r2+.02));
   float breathe=1.+.06*sin(clock*4.3+(lights[i].x+origin.x)*7.)+.04*sin(clock*9.1+(lights[i].z+origin.z)*5.);
   float fire=lights[i].w*breathe*(mat==4.?.27:bounce)*(1.+1.3*darkness)*reach/(.42+r2);
   c+=vec3(1.,.47,.12)*(.28+.48*c)*fire*(.87+.26*daub);
 }
 vec3 facing=n*sign(dot(n,toEye));
 bool set=realm!=0 && !prop && (mat<2.5 || mat>4.5);
 bool indoors=inside>.5;
 if(set && indoors && darkness>0.)c*=mix(vec3(1.),vec3(.8,.84,.99),darkness);
 if(set && focal.w>0.){
   vec2 off=(local.xz-focal.xy)*vec2(.85,1.);
   float pool=1.-smoothstep(focal.z*.55,focal.z*1.45,length(off)+.35*(broad-.5));
   float strength=focal.w*(1.-.2*darkness);
   vec3 dim=realm==3?vec3(.66,.6,.8):mix(vec3(.66,.68,.84),vec3(.82,.84,.95),darkness);
   if(!indoors && realm!=3)dim=vec3(1.);
   if(indoors && panes[0].w<=0.)dim=mix(dim,vec3(1.),.7);
   vec3 sunPool=indoors?vec3(1.2,1.11,.93):vec3(1.14,1.07,.93);
   vec3 warmPool=realm==3?vec3(1.12,1.14,1.3):mix(sunPool,realm==2?vec3(2.1,1.55,1.):vec3(1.5,1.7,2.),darkness);
   c*=mix(vec3(1.),mix(dim,warmPool,pool),strength);
 }
 if(set && panes[0].w>0.){
   float night=smoothstep(.35,.8,darkness);
   float beam=windowLight(local,facing,mix(mix(.55,.38,gold),.75,night));
   vec3 glow2=mix(mix(vec3(1.85,1.62,1.15),vec3(2.1,1.35,.66),gold),vec3(1.05,1.45,2.2),night);
   c=c*mix(vec3(1.),glow2,beam)+mix(vec3(.11,.075,.01),vec3(.01,.035,.08),night)*beam;
 }
 float lampShare=max(darkness,indoors?.6:0.);
 if(realm!=0 && lampShare>0. && (mat<2.5 || mat>4.5))
   c=flamePools(c,rest,facing,daub,lampShare*(1.+.07*sin(clock*5.3+at.x*2.)));
 if(set && gold>0.){
   float lit=smoothstep(.05,.5,dot(facing,vec3(-.82,.34,.45)));
   c*=mix(vec3(1.),mix(indoors?vec3(.82,.72,.95):vec3(.98,.9,1.04),vec3(1.38,1.1,.74),lit),gold*(indoors?.45:1.));
 }
 if(!prop && realm!=3){
   float farMix=smoothstep(12.,36.,d);
   vec3 distant=mix(c,vec3(dot(c,vec3(.25,.62,.13))),.38);
   c=mix(c,mix(distant,air*vec3(.68,.81,.95),.34),farMix);
 }
 if(set && realm!=3 && haze>0.){
   vec3 veil=mix(air*vec3(.98,1.,1.04),vec3(.93,.93,.95)*sunlight,.3*(1.-darkness));
   c=mix(c,veil,.5*smoothstep(9.,22.,d)*min(1.,haze)*(1.-.45*darkness));
 }
 float density=realm==3?.82:haze;
 bool pool=axis.y>.9 && local.y<.42;
 if(density>0. && d>3.8 && mirror>0. && !prop && !pool && (mat<2.5 || mat>4.5)){
   vec2 stream=at.xz*vec2(.24,.19)+vec2(clock*.017,0.);
   float curl=noise(stream);
   float lace=noise(stream*vec2(2.4,3.6)+vec2(curl,-clock*.014));
   float drift=.7*curl+.3*lace;
   float height=local.y-.75*drift;
   float bank=1.-smoothstep(.15,1.42,abs(height-.37));
   float wisp=1.-smoothstep(.04,.62,abs(height-1.35-.44*lace));
   float middle=smoothstep(3.8,9.5,d)*(1.-smoothstep(14.,31.,d));
   float layers=(.29*bank+.13*wisp)*(.44+drift)*middle;
   float aerial=.19*smoothstep(5.8,13.,d)*(1.-.32*darkness);
   vec3 pearl=mix(vec3(.91,.90,.845),vec3(1.,.765,.455),clamp(.28*sun+warmth,0.,1.));
   vec3 lunar=mix(vec3(.35,.427,.61),vec3(.587,.545,.762),drift);
   vec3 vapor=realm==3?mix(vec3(.244,.35,.59),vec3(.485,.61,.745),drift):mix(pearl,lunar,darkness);
   c=mix(c,realm==3?vapor:mix(air,vapor,.44),density*aerial);
   c=mix(c,vapor,density*layers);
 }
 if(realm!=0 && foliage && col.g>col.r)c.r=mix(c.r,min(c.r,c.g*.76),smoothstep(.35,.7,c.g));
 float peak=max(c.r,max(c.g,c.b));
 float knee=foliage?.56:.7;
 if(realm!=0 && peak>knee && (mat<2.5 || mat>4.5)){
   float over=peak-knee;
   c*=(knee+(1.-knee)*over/(over+1.2*(1.-knee)))/peak;
   float luma=dot(c,vec3(.3,.56,.14));
   c=mix(c,luma*vec3(1.08,.99,.86),(foliage?.12:.3)*smoothstep(0.,.5,over));
 }
 if(mirror<0.){
   float t=gl_FragCoord.y;
   float glint=sin(t*1.1+clock*1.24+.007*gl_FragCoord.x);
   if(noise(vec2(gl_FragCoord.x*.034,t*.49-clock*.76))>.737)discard;
   c=mix(vec3(.034,.082,.162),c*vec3(.83,.98,1.15),.47+.094*glint);
 }
 pixel=vec4(c,prop?.55:.5);
}`;

const screen = `#version 300 es
out vec2 uv;
void main(){
 uv=vec2(gl_VertexID==1?2.:0.,gl_VertexID==2?2.:0.);
 gl_Position=vec4(uv*2.-1.,.9995,1.);
}`;
const sky =
  `#version 300 es
` +
  common +
  `
uniform sampler2D brushMap;
uniform float skyCover;
uniform vec4 astrology[137];
vec4 houseData(int i){return astrology[1+i];}
uniform float pixelAngle;
${constellations}
vec3 nightSky(vec3 c,vec2 p,float grade){
  return velvet(c,p,astrology[0],grade,clock,frame.w,pixelAngle);
}
${realmSky}
in vec2 uv;
out vec4 pixel;
void main(){
 vec2 p=(uv-vec2(frame.z,1.-frame.y))*vec2(frame.w,1.)/frame.x;
 float x=atan(p.x)+eye.w;
 if(realm!=0){
   vec2 view=vec2(x,p.y*cos(atan(p.x)));
   vec3 sky=realm==3?nightSky(heavens(view),view,1.):realm==6?sallow(view):realm>=4?highlands(view):aegean(view);
   pixel=vec4(mix(sky,air,realm==6?0.:max(0.,haze-.78)),skyCover);
   return;
 }
 float h=abs(p.y);
 float ripple=noise(vec2(x*23.,h*265.-clock*.5));
 if(p.y<0.)x+=(ripple-.5)*.067;
 float veil=noise(vec2(x*3.5,h*28.)+clock*.007)+.23*(skyBrush(vec2(x,h))-.5);
 vec3 c=mix(vec3(.55,.57,.68),vec3(.065,.133,.292),smoothstep(.0,.31,h+veil*.062));
 c=mix(c,vec3(.024,.041,.13),smoothstep(.17,.62,h));
 vec2 m=vec2(x-.106,h-.205);
 float r=length(m);
 c+=vec3(1.,.78,.41)*(.24*exp(-r*16.)+1.-smoothstep(.034,.035,r));
 vec2 cell=vec2(x,h)*95.;
 c+=vec3(.96,.88,.65)*step(.954,rand(floor(cell)))*(1.-smoothstep(.014,.118,length(fract(cell)-.5)));
 c=nightSky(c,vec2(x,h),darkness);
 float f=abs(noise(vec2(x*4.,2.))-.5);
 float ridge=.073+.175*f+.035*noise(vec2(x*39.,1.))+.012*noise(vec2(x*135.,1.));
 c=mix(c,vec3(.18,.246,.405)+.14*veil,1.-smoothstep(ridge,ridge+.0017,h));
 if(p.y<0.){
   c=mix(vec3(.028,.073,.143),c,.46+.11*ripple);
   c+=vec3(.25,.32,.39)*smoothstep(.74,.84,ripple);
 }
 pixel=vec4(c,skyCover);
}`;
const penVertex =
  `#version 300 es
` +
  common +
  `
layout(location=0) in vec3 a;
layout(location=1) in vec3 b;
layout(location=2) in vec3 pigment;
layout(location=3) in vec2 thickness;
layout(location=4) in float limb;
uniform vec2 size;
uniform float pressure;
out vec3 col;
out vec2 edge;
void main(){
  vec4 p=clip(place(a,limb)),q=clip(place(b,limb));
  if(min(p.w,q.w)<.11){gl_Position=vec4(0.,0.,2.,1.);return;}
  vec2 v=(q.xy/q.w-p.xy/p.w)*size;
  v/=max(.001,length(v));
  bool start=gl_VertexID==0||gl_VertexID==1||gl_VertexID==3;
  float signY=gl_VertexID==1||gl_VertexID==4||gl_VertexID==5?-1.:1.;
  float halfWidth=.5*pressure*(start?thickness.x:thickness.y);
  vec4 anchor=start?p:q;
  float off=signY*(halfWidth+.73);
  anchor.xy+=(vec2(-v.y,v.x)*off+(start?-.44:.44)*v)*2.*anchor.w/size;
  anchor.z-=.00017*anchor.w+.00092;
  gl_Position=anchor;
  edge=vec2(off,halfWidth);
  col=pigment*mix(vec3(1.),sunlight,.55);
}`;
const penFragment = `#version 300 es
precision highp float;
uniform float haze,visibility;
in vec3 col;
in vec2 edge;
out vec4 pixel;
void main(){
 float a=1.-smoothstep(edge.y-.64,edge.y+.64,abs(edge.x));
 float d=1./gl_FragCoord.w;
 float far=smoothstep(14.,28.,d);
 a*=(1.-.66*haze*smoothstep(5.8,11.5,d))*(1.-.78*far);
 float lit=smoothstep(.12,.42,dot(col,vec3(.3,.56,.14)));
 vec3 ink=mix(col,mix(vec3(.17,.12,.26),vec3(.27,.15,.08),lit),.5+.2*far);
 pixel=vec4(ink,a*visibility);
}`;
function upload(gl, data, layout, instanced = false, extra) {
  const vao = gl.createVertexArray(),
    buffer = gl.createBuffer();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
  const stride = layout.reduce((a, b) => a + b);
  let offset = 0;
  layout.forEach((n, i) => {
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i, n, gl.FLOAT, false, 4 * stride, 4 * offset);
    if (instanced) gl.vertexAttribDivisor(i, 1);
    offset += n;
  });
  const more = extra && gl.createBuffer();
  if (more) {
    const at = layout.length;
    gl.bindBuffer(gl.ARRAY_BUFFER, more);
    gl.bufferData(gl.ARRAY_BUFFER, extra, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(at);
    if (instanced) gl.vertexAttribPointer(at, 1, gl.UNSIGNED_BYTE, false, 0, 0);
    else gl.vertexAttribPointer(at, 4, gl.BYTE, true, 0, 0);
    if (instanced) gl.vertexAttribDivisor(at, 1);
  }
  gl.bindVertexArray(null);
  return {
    vao,
    count: data.length / stride,
    dispose() {
      gl.deleteVertexArray(vao);
      gl.deleteBuffer(buffer);
      if (more) gl.deleteBuffer(more);
    },
  };
}

const noPanes = new Float32Array(8);
const smoothstep = (from, to, x) => {
  const t = Math.min(1, Math.max(0, (x - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

export function packContacts(source, target) {
  let size = 0;
  for (let i = 0; i < source.length && size < target.length; i += 4) {
    if (!(source[i + 3] > 0)) continue;
    for (let j = 0; j < 4; j++) target[size++] = source[i + j];
  }
  return size / 4;
}

export function prepainter(gl) {
  prelink(gl, [screen, sky], [penVertex, penFragment], [model, paint]);
}

export function painter(gl) {
  prepainter(gl);
  const supports = new Float32Array(24);
  const skyPass = link(gl, screen, sky),
    lines = link(gl, penVertex, penFragment),
    solid = link(gl, model, paint);
  const tile = loadBrush(gl, { brushMap: gl.getUniformLocation(solid, "brushMap") });
  const shadows = sunMap(gl);
  const uniforms = new Map(
    [skyPass, lines, solid].map((p) => [
      p,
      Object.fromEntries(
        [
          "realm", "darkness", "warmth", "sunlight", "air", "water",
          "living", "lift", "joints[0]", "outline",
          "origin", "placeOffset", "partPose", "hull", "visibility", "skyCover",
          "astrology[0]", "pixelAngle", "brushMap",
          "haze",
          "preview",
          "figure",
          "lightCount",
          "lights[0]",
          "focal",
          "panes[0]",
          "paneSize[0]",
          "inside",
          "lowSun",
          "flames[0]",
          "lightCenter",
          "castShadows",
          "sunDepth",
          "contacts[0]",
          "propCount",
          "eye",
          "frame",
          "clock",
          "breath",
          "glow",
          "mirror",
          "wick",
          "pressure",
          "size",
        ].map((k) => [k, gl.getUniformLocation(p, k)]),
      ),
    ]),
  );
  const joints = new Float32Array(8 * limbNames.length);
  function bestir(u, life, still, talk, act) {
    gl.uniform1i(u.living, Number(!!life));
    if (!life) return;
    gl.uniform1f(u.lift, stir(life, performance.now() / 1000, joints, { still, talk, act }));
    gl.uniform4fv(u["joints[0]"], joints);
  }
  function mount({ vertices, strokes, flesh, limbs, life, count, lights }) {
    const faces = upload(gl, vertices, [3, 3, 1], false, flesh),
      edges = upload(gl, strokes, [3, 3, 3, 2], true, limbs);
    return {
      ...(life && { life }),
      faces,
      edges,
      lights,
      flames: lights?.length ? null : flameLights(vertices),
      count,
      dispose() {
        faces.dispose();
        edges.dispose();
      },
    };
  }
  function render(
    parts,
    camera,
    w,
    h,
    {
      origin = [0, 0, 0],
      realm = 0, astro,
      skyFrom = realm, skyTo = realm, skyMix = 1,
      palette = daylight,
      haze = 0,
      contacts,
      scenery = false,
      time = 0,
      breath = 0,
      glow = 1,
      wick = [0, 5, 0],
      finish = "trace",
      weight = 1,
      mirror = 1,
    },
    location = true,
  ) {
    const [ex, ey, ez, yaw, lens, horizon, cx] = camera;
    function use(program) {
      gl.useProgram(program);
      const u = uniforms.get(program);
      gl.uniform1i(u.realm, realm);
      gl.uniform3fv(u.origin, origin);
      gl.uniform1f(u.darkness, palette.sky);
      gl.uniform1f(u.warmth, palette.warmth);
      gl.uniform3fv(u.sunlight, realm && realm !== 3 ? palette.shade : [1, 1, 1]);
      gl.uniform3fv(u.air, palette.air, 0, 3);
      gl.uniform3fv(u.water, palette.water, 0, 3);
      gl.uniform1f(u.haze, haze);
      gl.uniform4f(u.eye, ex, ey, ez, yaw);
      gl.uniform4f(u.frame, lens, horizon, cx, w / h);
      gl.uniform1f(u.clock, time);
      gl.uniform1f(u.breath, breath);
      gl.uniform1f(u.glow, glow);
      if (wick) gl.uniform4f(u.wick, wick[0], wick[1], wick[2], 1);
      else gl.uniform4f(u.wick, 0, 0, 0, 0);
      return u;
    }
    gl.clearColor(0, 0, 0, 0);
    gl.disable(gl.BLEND);
    gl.disable(gl.CULL_FACE);
    gl.depthMask(true);
    const offset = [Math.round(ex + origin[0]) - origin[0], Math.round(ez + origin[2] - 5) - origin[2]];
    const lowSun = realm && realm !== 3 ?
      smoothstep(.1, .36, palette.warmth) * (1 - smoothstep(.3, .75, palette.sky)) : 0;
    const castShadows = scenery && shadows.render(parts, offset, 1 + 1.4 * lowSun);
    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D, tile);
    gl.bindSampler(3, null);
    shadows.bind();
    gl.activeTexture(gl.TEXTURE0);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LESS);
    gl.bindVertexArray(null);
    if (location) try {
      gl.depthMask(false);
      const sky = use(skyPass);
      gl.uniform1i(sky.brushMap, 3);
      gl.uniform1f(sky.pixelAngle, 1 / (h * lens));
      gl.uniform4fv(sky["astrology[0]"], astro ?? emptySky);
      function horizonPass(id, cover) {
        if (id < 0 || cover <= 0) return;
        gl.uniform1i(sky.realm, id);
        gl.uniform3fv(sky.sunlight, id && id !== 3 ? palette.shade : [1, 1, 1]);
        gl.uniform1f(sky.skyCover, cover);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
      if (skyFrom === skyTo || skyMix >= 1) horizonPass(skyTo, 1);
      else if (skyMix <= 0) horizonPass(skyFrom, 1);
      else if (skyFrom < 0 || skyTo < 0) {
        gl.depthMask(false);
        horizonPass(Math.max(skyFrom, skyTo), skyFrom < 0 ? skyMix : 1 - skyMix);
      } else {
        gl.depthMask(false);
        horizonPass(skyFrom, 1);
        gl.enable(gl.BLEND);
        gl.blendColor(0, 0, 0, skyMix);
        gl.blendFunc(gl.CONSTANT_ALPHA, gl.ONE_MINUS_CONSTANT_ALPHA);
        horizonPass(skyTo, 1);
        gl.disable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ZERO);
        gl.blendColor(0, 0, 0, 0);
      }
    } finally {
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    }
    const u = use(solid);
    gl.uniform1i(u.preview, Number(!location));
    gl.uniform1i(u.sunDepth,8);
    gl.uniform1i(u.castShadows,Number(castShadows));
    gl.uniform2fv(u.lightCenter,offset);
    gl.uniform1f(u.lowSun, 1 + 1.4 * lowSun);
    const count = contacts ? packContacts(contacts, supports) : 0;
    gl.uniform1i(u.propCount, count);
    if (count) gl.uniform4fv(u["contacts[0]"], supports, 0, count * 4);
    gl.uniform4fv(u["flames[0]"], nearFlames(parts, camera));
    const zeroPose = [0, 0, 0, 0];
    for (const direction of location && skyTo === 0 ? [-1, 1] : [mirror]) {
      gl.uniform1f(u.mirror, direction);
      for (const { faces, id, lights, matrix, visibility = 1, offset: site, realm: sky = realm, pose, breath: partBreath = breath, figure: partFigure = false, life, talk, act } of parts) {
        if (visibility <= 0 || (direction < 0 && sky !== 0)) continue;
        gl.uniform1f(u.visibility, visibility);
        gl.uniform1i(u.realm, sky);
        gl.uniform3fv(u.sunlight, partFigure || (sky && sky !== 3) ? palette.shade : [1, 1, 1]);
        gl.uniform1i(u.figure, Number(partFigure));
        gl.uniform1f(u.breath, partBreath);
        gl.uniform4fv(u.partPose, pose ?? zeroPose);
        gl.uniformMatrix4fv(u.hull, false, matrix ?? identity);
        if (site) gl.uniform3fv(u.placeOffset, site);
        else gl.uniform3f(u.placeOffset, 0, 0, 0);
        const mood = id && !matrix ? stageLighting(id) : null;
        if (mood) {
          gl.uniform4fv(u.focal, mood.focal);
          gl.uniform4fv(u["panes[0]"], mood.panes);
          gl.uniform2fv(u["paneSize[0]"], mood.paneSize);
          gl.uniform1f(u.inside, mood.inside);
        } else {
          gl.uniform1f(u.inside, 0);
          gl.uniform4f(u.focal, 0, 0, 0, 0);
          gl.uniform4fv(u["panes[0]"], noPanes);
        }
        gl.uniform1i(u.lightCount, lights?.length ? Math.min(4, lights.length / 4) : 0);
        if (lights?.length) gl.uniform4fv(u["lights[0]"], lights.subarray(0, 16));
        gl.bindVertexArray(faces.vao);
        bestir(u, life, !partBreath, talk, act);
        gl.drawArrays(gl.TRIANGLES, 0, faces.count);
        if (!life || direction < 0) continue;
        gl.uniform1f(u.outline, 1);
        gl.drawArrays(gl.TRIANGLES, 0, faces.count);
        gl.uniform1f(u.outline, 0);
      }
    }
    gl.bindVertexArray(null);
    if (finish !== "paint") {
      const pen = use(lines);
      gl.uniform1f(pen.pressure, weight * Math.max(0.76, h / 780));
      try {
        gl.depthMask(false);
        gl.colorMask(true, true, true, false);
        gl.uniform2f(pen.size, w, h);
        gl.enable(gl.BLEND);
        gl.blendFuncSeparate(
          gl.SRC_ALPHA,
          gl.ONE_MINUS_SRC_ALPHA,
          gl.ONE,
          gl.ONE_MINUS_SRC_ALPHA,
        );
        for (const { edges, matrix, visibility = 1, pose, breath: partBreath = breath, life, talk, act } of parts) {
          if (visibility <= 0) continue;
          bestir(pen, life, !partBreath, talk, act);
          gl.uniform1f(pen.breath, partBreath);
          gl.uniform4fv(pen.partPose, pose ?? zeroPose);
          gl.uniformMatrix4fv(pen.hull, false, matrix ?? identity);
          gl.uniform1f(pen.visibility, visibility);
          gl.bindVertexArray(edges.vao);
          gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, edges.count);
        }
      } finally {
        gl.bindVertexArray(null);
        gl.disable(gl.BLEND);
        gl.depthMask(true);
        gl.colorMask(true, true, true, true);
      }
    }
    return gl.canvas;
  }
  return {
    mount,
    render,
    dispose() {
      gl.deleteTexture(tile);
      shadows.dispose();
      for (const p of uniforms.keys()) gl.deleteProgram(p);
    },
  };
}
