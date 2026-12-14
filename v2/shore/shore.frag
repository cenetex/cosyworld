#version 300 es
precision highp float;
#include "common.glsl"
uniform highp sampler2D castPaint,castZ,poolPaint,poolZ;
out vec4 frag;
float forwardDepth(float z){return .1/max(.000001,1.-z);}
vec3 sky(float rise){
  vec3 high=air.rgb*vec3(.4,.51,.81);
  return mix(air.rgb,high,smoothstep(0.,.4,rise));
}
vec3 glow(vec3 rd,float end,vec4 light,float k){
  vec3 v=light.xyz-camera.xyz;
  float r=length(v-rd*clamp(dot(v,rd),0.,end));
  return amber*light.w*(.27*exp(-r*12./k)+.053*exp(-r*3.9/k));
}
vec3 reflection(vec2 uv,vec3 p,float plane){
  vec2 q=p.xz*vec2(1.85,10.);
  float t=tm*water.w;
  float reach=1.-smoothstep(8.,45.,plane);
  float swell=noise(q+vec2(t*.18,t*.48));
  float chop=noise(q*vec2(3.1,2.6)-t*.6);
  float lace=noise(q*vec2(9.4,13.3)+t);
  vec2 waves=vec2(noise(q.yx+t*.24)-.5,(swell-.5)*3.+chop-.5);
  vec2 sampleAt=clamp(uv+waves*lens.xy*(.005+.007*reach),.001,.999);
  float beyond=forwardDepth(texture(poolZ,sampleAt).r);
  vec4 reflectee=texture(poolPaint,sampleAt);
  vec3 base=sky(.1);
  if(beyond>plane && beyond<650.)base=reflectee.rgb;
  float person=step(.61,reflectee.a);
  float silver=smoothstep(.75,.98,.57*swell+.28*chop+.22*lace);
  vec3 c=mix(water.rgb*(.68+.49*swell+.16*chop),base,.73-.24*reach+.11*person);
  c+=vec3(.27,.31,.36)*silver*(.44+water.w*.39);
  c+=air.rgb*.05*lace*smoothstep(.43,.68,chop);
  return c;
}
// Trace short rays through the existing depth buffer. Keep the shade at
// contact points and ignore silhouettes too far in front of the surface.
float contactShade(vec2 uv,float z){
  vec2 toward=vec2(-.73,1.)*lens.xy;
  float shade=0.;
  for(int i=1;i<=8;i++){
    float t=.007*float(i*i);
    vec2 probe=uv+t*toward/z;
    float gap=z-forwardDepth(texture(castZ,probe).r);
    float cover=smoothstep(.014,.043,gap)*(1.-smoothstep(.35,.86,gap));
    shade+=cover*(1.-1.9*t);
  }
  return 1.-exp(-.46*shade);
}
void main(){
  vec2 uv=gl_FragCoord.xy/params.xy;
  vec2 ray=(uv-vec2(.5,lens.z))/lens.xy;
  vec3 rd=vec3(ray,-1.);
  float cy=cos(camera.w),sy=sin(camera.w);
  rd.xz=mat2(cy,sy,-sy,cy)*rd.xz;
  float z=forwardDepth(texture(castZ,uv).r);
  float plane=rd.y<-.0001 ? -camera.y/rd.y : 1e6;
  vec4 sampleColor=texture(castPaint,uv);
  vec3 c=sampleColor.rgb;
  bool actor=sampleColor.a>.6;
  if(water.w>=0. && plane<z && plane<180.){
    c=reflection(uv,camera.xyz+rd*plane,plane);
    z=plane;
    actor=false;
  }else if(z>650.)c=sky(rd.y);
  else if(sampleColor.a>.4 && !actor && z<14. && params.w>1.5){
    float shade=contactShade(uv,z)*(1.-smoothstep(9.,14.,z));
    c*=1.-vec3(.335,.284,.193)*shade;
  }
  if(actor)c=c*(1.09-.081*c);
  float end=z*length(rd);
  rd=normalize(rd);
  if(lantern.w>.5)c+=glow(rd,end,lantern,.69);
  for(int i=16;i<24;i++){
    if(world[i].w<=0.)break;
    c+=glow(rd,end,world[i],1.08);
  }
  float vignette=dot(uv-.5,uv-.5);
  c*=1.035-.41*vignette;
  c+=(hash(gl_FragCoord.xy)-.5)*.014;
  float blur=.18*smoothstep(10.,42.,z)+.53*(1.-smoothstep(1.1,3.,z));
  frag=vec4(c,params.w>1.5 ? (actor?0.:blur):1.);
}
