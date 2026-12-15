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
  vec3 crests=pondWaves(q,t);
  float swell=crests.x,chop=crests.y,lace=crests.z;
  vec2 waves=vec2(noise(q.yx+t*.24)-.5,(swell-.5)*3.+chop-.5);
  vec2 sampleAt=clamp(uv+waves*lens.xy*(.005+.007*reach),.001,.999);
  float beyond=forwardDepth(texture(poolZ,sampleAt).r);
  vec4 reflectee=texture(poolPaint,sampleAt);
  vec3 base=sky(.1);
  if(beyond>plane && beyond<650.)base=reflectee.rgb;
  float glass=smoothstep(.30,.34,reflectee.a)*(1.-smoothstep(.375,.4,reflectee.a));
  float person=step(.61,reflectee.a);
  float silver=smoothstep(.75,.98,.57*swell+.28*chop+.22*lace);
  vec3 c=mix(water.rgb*(.68+.49*swell+.16*chop),base,.73-.24*reach+.11*person);
  c+=vec3(.27,.31,.36)*silver*(.44+water.w*.39);
  c+=air.rgb*.05*lace*smoothstep(.43,.68,chop);
  if(lantern.w>.5){
    vec3 ray=reflect(normalize(p-camera.xyz),vec3(0.,1.,0.));
    vec3 toLamp=lantern.xyz-p;
    float along=max(0.,dot(ray,toLamp));
    vec3 miss=toLamp-ray*along;
    float glint=exp(-dot(miss,miss)/(.025+.017*along*along));
    float depth=(beyond-plane)*length(p-camera.xyz)/max(.01,plane);
    glint*=smoothstep(-.35,0.,depth-along);
    c+=amber*glint*(.045+.33*smoothstep(.35,.76,.6*swell+.4*chop))/(1.+.17*along);
  }
  return mix(c,base+.17*vec3(.17,.45,.61)*swell,.48*glass);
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
  float tide=0.;
  vec2 fringe=vec2(0.);
  float rings=0.;
  if(mirrorDepth<0.){
    float phase=mirrorDepth+2.;
    tide=1.-smoothstep(.04,1.,abs(phase));
    vec2 aspect=vec2(params.x/params.y,1.);
    vec2 center=vec2(.5,lens.z-.13);
    vec2 v=(uv-center)*aspect;
    float r=length(v);
    float margin=length(vec2(v.x,max(0.,abs(v.y)-.147)));
    float outside=smoothstep(.104,.392,margin);
    float arc=r*34.+phase*11.+.65*sin(v.x*13.);
    float bend=tide*outside;
    float angle=bend*(.35*sin(phase*3.+r*3.)+.024*sin(arc));
    float pitch=1.+bend*(.44+.28*phase);
    vec2 turn=mat2(cos(angle),sin(angle),-sin(angle),cos(angle))*v;
    turn.y/=pitch;
    turn.x*=1.+.59*bend*turn.y;
    turn*=1.-bend*(.18+.024*sin(arc));
    turn.y+=.009*bend*sin(arc+v.x*5.);
    float inside=length(vec2(turn.x,max(0.,abs(turn.y)-.129)));
    uv=center+mix(v,turn,smoothstep(.085,.15,inside))/aspect;
    uv=abs(mod(uv+1.,2.)-1.);
    fringe=.009*bend*v/max(.01,r)/aspect;
    rings=bend*pow(.5+.5*cos(arc),8.);
  }
  vec2 ray=(uv-vec2(.5,lens.z))/lens.xy;
  vec3 rd=vec3(ray,-1.);
  float cy=cos(camera.w),sy=sin(camera.w);
  rd.xz=mat2(cy,sy,-sy,cy)*rd.xz;
  float z=forwardDepth(texture(castZ,uv).r);
  float plane=rd.y<-.0001 ? -camera.y/rd.y : 1e6;
  vec4 sampleColor=texture(castPaint,uv);
  vec3 c=sampleColor.rgb;
  bool actor=sampleColor.a>.6;
  if(mirrorDepth<0. && sampleColor.a>.26 && sampleColor.a<.38 && plane<180.){
    vec3 pool=reflection(uv,camera.xyz+rd*plane,plane);
    c=mix(pool,c,(sampleColor.a-.27)*8.4);
  }else if(water.w>=0. && plane<z && plane<180.){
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
  if(tide>0.){
    vec3 echo=vec3(texture(castPaint,uv+fringe).r,c.g,texture(castPaint,uv-fringe).b);
    c=mix(c,echo,(actor?.14:.58)*tide);
    c+=vec3(.105,.46,.54)*rings*(.37+.42*c.g);
    c+=vec3(.029,.052,.115)*tide*(1.-c);
    c+=vec3(.236,.064,.18)*tide*abs(c.r-c.b);
  }
  float vignette=dot(uv-.5,uv-.5);
  c*=1.035-.41*vignette;
  c+=(hash(gl_FragCoord.xy)-.5)*.014;
  float blur=.18*smoothstep(10.,42.,z)+.53*(1.-smoothstep(1.1,3.,z));
  frag=vec4(c,params.w>1.5 && !actor ? blur : 1.);
}
