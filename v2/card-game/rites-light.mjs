import { paintVertex, paintFragment } from "./render/paint.mjs";

const camera = `
uniform vec3 eye;
uniform mat3 basis;
uniform vec2 scale;
vec4 project(vec3 p){
  vec3 v = (p-eye)*basis;
  return vec4(v.xy*scale,v.z*1.001177-.100059,v.z);
}
`;
export const vertex = `#version 300 es
precision highp float;
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=2) in vec3 color;
layout(location=3) in vec4 joints;
layout(location=4) in vec4 weights;
layout(location=5) in vec2 texcoord;
layout(location=8) in vec4 fibre;
uniform int part;
uniform mat4 bones[48];
uniform mat3 rotate;
uniform vec3 root;
out vec3 point,n,base;
out vec4 fibers;
out vec2 st;
${camera}
${paintVertex}
void main(){
  n=normal;
  base=color;
  point=position;
  st=texcoord;
  fibers=vec4(0.);
  shellDir=vec3(0.);
  paintCoordinates();
  if(part>=0){
    ivec4 j=ivec4(joints);
    mat4 skin=bones[j.x]*weights.x+bones[j.y]*weights.y+bones[j.z]*weights.z+bones[j.w]*weights.w;
    point=root+rotate*(skin*vec4(position,1.)).xyz;
    n=rotate*mat3(skin)*normal;
    fibers=vec4((rotate*mat3(skin)*fibre.xyz)*basis,fibre.w);
    shellDir=rotate*mat3(skin)*headOffset();
  }
  gl_Position=project(point);
}`;

export const fragment = `#version 300 es
precision highp float;
precision highp int;
in vec3 point,n,base;
in vec4 fibers;
in vec2 st;
out vec4 pixel;
uniform vec4 shadows[8];
uniform int part;
uniform bool reposed;
uniform vec3 eye;
uniform mat3 basis;
uniform vec2 scale;
uniform sampler2D paint;
uniform vec4 flare;
uniform float tide, court;
const vec3 honey=vec3(1.,.62,.23);
const int quality=2;
vec2 view;
float spot(vec2 v){return exp(-dot(v,v));}
${paintFragment}
float fire(vec3 d){
  return 1./(1.+2.*dot(d,d));
}
void main(){
  vec3 V=eye-point;
  vec3 N=normalize(n);
  vec3 l=flare.xyz-point;
  float hot=flare.w/(1.+dot(l,l)*3.);
  float firelight=fire(vec3(abs(point.x),point.yz)-vec3(2.52,1.45,-2.55))*court;
  vec3 rgb;
  if(part>=0) {
    view=vec2(scale.y/max(.01,length(V)),1.);
    vec3 a=pow(max(vec3(.001),base*texture(paint,st).rgb),vec3(.455));
    if(reposed) a=dot(a,vec3(.26,.58,.16))*vec3(1.07,.83,.72);
    hairShell=(shellDir*basis)*vec3(1.,1.,-1.);
    rgb=painted((N*basis)*vec3(1.,1.,-1.),a,normalize(l)*basis,hot);
    float edge=pow(1.-min(1.,abs(dot(normalize(V),N))),2.);
    float rim=max(.0,dot(N,normalize(vec3(.55,.43,-1.))));
    rgb+=edge*(vec3(.97,.49,.18)*rim+vec3(.12,.18,.32));
    rgb+=hot*vec3(.63,.32,.09)*(.26+edge+.24*dot(N,normalize(l)));
    rgb+=firelight*honey*.28;
    rgb*=.81+.19*smoothstep(.0,.38,point.y);
    rgb=min(rgb,.76)+.24*max(rgb-.76,vec3(0.))/(.24+max(rgb-.76,vec3(0.)));
  } else {
    if(dot(N,V)<0.)N=-N;
    vec2 q=point.xz+vec2(.37,1.)*point.y;
    float brush=(texture(brushMap,q*.046).r-.5)*.16+(texture(brushMap,q*vec2(.23,.74)).r-.5)*.12;
    float key=dot(N,normalize(vec3(.56,.67,-.96)));
    vec3 cool=mix(vec3(.65,.56,.64),vec3(.43,.52,.79),dusk);
    vec3 warm=mix(vec3(1.22,.92,.73),vec3(.9,.93,1.06),dusk);
    float lit=.52*smoothstep(-.10,.06,key+brush)+.48*max(.0,key);
    float occlusion=1.;
    if(point.y<.05){
      for(int i=0;i<8;i++){
        vec4 s=shadows[i];
        occlusion*=1.-spot((point.xz-s.xy)*s.zw)*.66;
      }
    }
    vec3 light=mix(cool,warm,lit)+vec3(.11,.09,.08)*N.y;
    light+=firelight*vec3(1.2,.49,.12)+hot*honey;
    rgb=base*(light+brush)*(.64+.36*occlusion)*occlusion;
    float sheen=max(0.,dot(N,normalize(V/length(V)+vec3(.4,.65,-.72))));
    rgb+=pow(sheen,16.)*vec3(.29,.15,.074);
    if(max(base.r,base.b)>1.)rgb=base;
    vec3 haze=mix(vec3(1.,.68,.48),vec3(.29,.38,.59),dusk);
    rgb=mix(rgb,haze,1.-exp(-.039*max(0.,length(V)-3.6)));
  }
  if(court>.5){
    vec3 s=normalize(point-eye);
    vec3 torch=vec3(sign(s.x)*2.52,1.43,-2.55)-eye;
    float beam=length(cross(torch,s));
    rgb+=vec3(1.,.419,.07)*.67*exp(-beam*3.1)*smoothstep(-.3,.12,length(V)-length(torch));
  }
  if(tide!=0.){
    float line=point.y-abs(tide)+.034*sin(18.*point.x+12.*point.z);
    if(part>=0 && abs(line)<.21)rgb+=vec3(1.8,.91,.25)*exp(-32.*abs(line));
    if(line*sign(tide)<0.)discard;
  }
  pixel=vec4(rgb,clamp(.105*gl_FragCoord.w,.004,1.));
}`;

export const screen = `#version 300 es
precision highp float;
out vec2 uv;
void main(){
  uv=vec2(gl_VertexID==1?2.:0.,gl_VertexID==2?2.:0.);
  gl_Position=vec4(2.*uv-1.,0.,1.);
}`;

export const sky = `#version 300 es
precision highp float;
in vec2 uv;
out vec4 pixel;
uniform sampler2D brushMap;
uniform float dusk;
${camera}
void main(){
  vec3 r=normalize(basis*vec3((uv*2.-1.)/scale,1.));
  float sun=length(r-normalize(vec3(.4,.125,-1.)));
  vec3 c=mix(vec3(1.,.61,.38),vec3(.26,.32,.60),dusk);
  c=mix(c,mix(vec3(.25,.21,.44),vec3(.025,.044,.147),dusk),smoothstep(-.06,.52,r.y));
  vec2 q=r.xz/(.19+max(.0,r.y))*.016;
  float cloud=texture(brushMap,q).r+.52*texture(brushMap,q*2.9).r+.26*texture(brushMap,q*9.).r;
  c+=vec3(.21,.096,.10)*smoothstep(.89,1.32,cloud)*(.97-.73*dusk);
  c+=vec3(1.,.56,.2)*(1.-dusk)*(.62*exp(-sun*4.)+1.5*(1.-smoothstep(.043,.046,sun)));
  pixel=vec4(c,0.);
}`;

export const finish = `#version 300 es
precision highp float;
in vec2 uv;
out vec4 pixel;
uniform sampler2D frame;
uniform vec2 px;
uniform float focus;
uniform vec4 glow;
void main(){
  vec4 c=texture(frame,uv);
  float z=c.a;
  float size=smoothstep(.007,.049,abs(z-focus));
  vec3 color=c.rgb;
  vec3 blur=vec3(0.);
  vec2 disk=vec2(1.,0.);
  float ink=0.;
  for(int i=0;i<10;i++){
    vec4 tap=texture(frame,uv+disk*px*(.82+size*sqrt(float(i))*2.13));
    color+=tap.rgb;
    ink=max(ink,abs(tap.a-z));
    vec3 halo=texture(frame,uv+disk*px*(3.+float(i)*1.7)).rgb;
    blur+=max(halo-.78,vec3(.0));
    disk=mat2(-.737,.675,-.675,-.737)*disk;
  }
  vec3 rgb=mix(c.rgb,color/11.,.24+.75*size);
  rgb*=1.-.29*smoothstep(.009,.023,ink)*(1.-size);
  vec2 delta=(uv-glow.xy)*vec2(px.y/px.x,1.);
  rgb+=glow.z*vec3(1.,.54,.13)*exp(-glow.w*dot(delta,delta));
  rgb+=.12*blur;
  vec2 edge=uv-.5;
  rgb=rgb*(1.06-.68*dot(edge,edge))+vec3(.0,.004,.021);
  pixel=vec4(rgb,1.);
}`;
