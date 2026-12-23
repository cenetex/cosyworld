#version 300 es
precision highp float;
#include "common.glsl"
uniform highp sampler2D castPaint,castZ,poolPaint,poolZ;
out vec4 frag;
float forwardDepth(float z){return .1/max(.000001,1.-z);}
vec3 sky(vec3 rd){
  float rise=rd.y;
  vec3 high=air.rgb*vec3(.4,.51,.81);
  vec3 c=mix(air.rgb,high,smoothstep(0.,.4,rise));
  float horizon=1.-smoothstep(.0,.34,rise);
  c=mix(c,vec3(1.,.65,.37),goldenHour()*horizon);
  return nightSky(skyWeather(c,rd),rd);
}
float motes(vec2 uv){
  vec2 q=uv*vec2(params.x/params.y,1.)*6.;
  float seed=hash(floor(q));
  vec2 orbit=vec2(sin(tm*.64+seed*47.),cos(tm*.45+seed*91.));
  vec2 offset=fract(q)-.5-.22*orbit-.33*(vec2(seed,hash(floor(q)+7.))-.5);
  float pulse=smoothstep(.36,.99,sin(tm*(.8+seed)+seed*57.));
  float r=length(offset);
  return pulse*(1.-smoothstep(.0,.016,r)+.25*(1.-smoothstep(.0,.06,r)));
}
float plume(vec3 source,vec2 ray,vec2 forward,float z,float height){
  vec3 v=source-camera.xyz;
  float depth=dot(v.xz,forward);
  if(depth<=.1 || depth>=z)return 0.;
  vec2 q=(ray*depth-vec2(dot(v.xz,vec2(-forward.y,forward.x)),v.y))/height;
  float h=q.y;
  if(h<=0. || h>=1. || abs(q.x)>.39)return 0.;
  float phase=tm+dot(source,vec3(3.1,5.7,2.3));
  float curl=smokeCurl(q*vec2(6.,4.)+source.xz,phase);
  float bend=.12*h*h+h*(.28*(curl-.5)+.052*sin(11.*h-phase*1.3));
  float width=.022+h*(.06+.12*curl);
  float ribbon=1.-smoothstep(.0,width,abs(q.x-bend));
  float lift=smoothstep(.0,.08,h)*(1.-smoothstep(.28,1.,h));
  return lift*ribbon*(.26+.74*smoothstep(.14,.79,curl))*smoothstep(0.,.14,z-depth);
}
vec3 glow(vec3 rd,float end,vec4 light,float k){
  vec3 v=light.xyz-camera.xyz;
  float r=length(v-rd*clamp(dot(v,rd),0.,end));
  return amber*light.w*(.27*exp(-r*12./k)+.053*exp(-r*3.9/k));
}
float shimmer(vec3 ray,vec3 toLamp,float depth){
  float along=max(0.,dot(ray,toLamp));
  vec3 miss=toLamp-ray*along;
  float glint=exp(-dot(miss,miss)/(.025+.017*along*along));
  return glint*smoothstep(-.35,0.,depth-along)/(1.+.17*along);
}
vec3 reflection(vec2 uv,vec3 p,vec3 rd,float rayLength,float plane,float z){
  vec2 q=(p.xz+anchor.xz)*vec2(1.85,10.);
  float t=tm*water.w;
  float reach=1.-smoothstep(8.,45.,plane);
  vec3 crests=pondWaves(q,t);
  float swell=crests.x,chop=crests.y,lace=crests.z;
  vec2 waves=vec2(noise(q.yx+t*.24)-.5,(swell-.5)*3.+chop-.5);
  vec2 sampleAt=clamp(uv+waves*lens.xy*(.005+.007*reach),.001,.999);
  float beyond=forwardDepth(texture(poolZ,sampleAt).r);
  vec4 reflectee=texture(poolPaint,sampleAt);
  rd*=sign(plane);
  vec3 ray=reflect(rd,vec3(0.,1.,0.));
  vec3 base=beyond>plane && beyond<650.?reflectee.rgb:sky(ray);
  float glass=smoothstep(.30,.34,reflectee.a)*(1.-smoothstep(.375,.4,reflectee.a));
  float person=step(.61,reflectee.a);
  float silver=smoothstep(.75,.98,.57*swell+.28*chop+.22*lace);
  float fresnel=.22+.78*pow(max(1e-5,1.-sat(-rd.y)),3.2);
  vec3 c=mix(water.rgb*(.68+.49*swell+.16*chop),base,mix(fresnel,.91,person*.48));
  c+=vec3(.27,.31,.36)*silver*(.44+water.w*.39);
  c+=air.rgb*.05*lace*smoothstep(.43,.68,chop);
  float depth=(beyond-plane)*(abs(plane)*rayLength)/max(.01,plane);
  float glint=lantern.w>.5?shimmer(ray,lantern.xyz-p,depth):0.;
  for(int i=16;i<24;i++){
    vec4 light=world[i];
    if(light.w<=0.)break;
    glint+=light.w*flicker(light)*shimmer(ray,light.xyz-p,depth);
  }
  c+=amber*glint*(.045+.33*smoothstep(.35,.76,.6*swell+.4*chop));
  if(water.w>0. && mirrorDepth>=0.){
    float contact=1.-smoothstep(.04,.65,z-plane);
    float foam=smoothstep(.42,.74,.44*chop+.38*lace+.18*swell);
    c=mix(c,air.rgb*vec3(.94,1.09,1.14),contact*(.055+.33*foam));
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
float backdropWeight(vec2 uv,float z,vec4 head){
  if(head.w<=0. || head.z<=0.)return 0.;
  float behind=smoothstep(.05,1.24,z-head.z);
  float scale=clamp(head.w,.26,1.35);
  vec2 offset=(uv-head.xy)*vec2(params.x/params.y,1.);
  offset.y+=.27*scale;
  offset.x-=.19*offset.y;
  vec2 span=vec2(.31,.18)+scale*vec2(.38,.58);
  vec2 p=offset/span;
  float field=1.-smoothstep(.04,1.84,dot(p,p));
  return behind*(.22+.78*field);
}
vec3 brushWash(vec3 c,vec3 at,float strength){
  vec2 p=vec2(at.x+.63*at.z,at.y+.39*at.z-.18*at.x);
  float ground=noise(p*vec2(1.7,3.9));
  float streak=noise(p*vec2(4.3,26.)+ground*2.7);
  float grain=.6*ground+.4*streak-.5;
  float value=dot(c,vec3(.30,.58,.12));
  float shadow=1.-smoothstep(.08,.53,value);
  float bright=smoothstep(.47,1.,value);
  vec3 tint=world[174].rgb;
  vec3 reflected=mix(tint,air.rgb,.32);
  vec3 wash=c*(1.-.24*bright)+reflected*shadow*.24;
  wash=mix(wash,tint,.24+.09*grain);
  wash+=grain*vec3(.094,.081,.068);
  return mix(c,wash,strength);
}
vec2 poolWeight(vec2 ray,float z,vec4 head,bool actor){
  if(head.w<=0. || head.z<=0.)return vec2(0.);
  vec2 axis=(head.xy-vec2(.5,lens.z))/lens.xy;
  float metres=clamp(head.w*head.z/lens.y,.68,2.3);
  vec3 delta=vec3(ray*z-axis*head.z,z-head.z)/metres;
  if(actor){
    vec3 shoulder=(delta+vec3(.035,.19,0.))*vec3(3.5,1.92,3.7);
    return vec2(.075*exp(-dot(shoulder,shoulder)),0.);
  }
  vec3 floorSpot=vec3(delta.x+.18*delta.z+.08,delta.y+.91,delta.z-.04);
  floorSpot*=vec3(1.54,4.6,1.85);
  float floorLight=.32*exp(-dot(floorSpot,floorSpot));
  vec2 beam=(ray-axis)*head.z/metres;
  beam.y+=.20;
  beam.x-=.34*beam.y;
  float low=smoothstep(.63,.85,-delta.y);
  beam*=vec2(mix(3.04,2.43,low),1.63);
  float spread=mix(.245,.28,low)*exp(-dot(beam,beam));
  float behind=smoothstep(-.12,.34,delta.z)*(1.-smoothstep(1.1,4.6,delta.z));
  float wall=spread*behind;
  return vec2(length(vec2(floorLight,wall)),low);
}
vec3 poolLight(vec3 c,vec3 at,vec2 ray,float z,bool actor){
  vec2 a=poolWeight(ray,z,world[172],actor);
  vec2 b=poolWeight(ray,z,world[173],actor);
  float gain=(a.x+b.x-a.x*b.x)*world[175].w;
  if(gain<.001)return c;
  float value=dot(c,vec3(.30,.58,.12));
  vec3 hue=world[175].rgb;
  if(actor)gain*=smoothstep(.065,.36,value);
  else{
    vec2 p=vec2(at.x-.31*at.y+.28*at.z,at.y+.57*at.z);
    float stroke=noise(p*vec2(1.9,4.7));
    float brush=noise(p*vec2(13.,1.7)+stroke*1.6);
    float low=dot(vec2(a.x,b.x),vec2(a.y,b.y))/(a.x+b.x);
    hue*=mix((.52+.76*c)*(.92+.16*brush),vec3(1.),low);
    gain*=(.9+.2*stroke)*(.69+.31*smoothstep(.02,.3,value));
    gain*=1.-.55*smoothstep(.52,.88,value);
  }
  return c+gain*hue*max(vec3(0.),1.-c);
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
    float ripple=.024*sin(arc);
    float angle=bend*(.35*sin(phase*3.+r*3.)+ripple);
    float pitch=1.+bend*(.44+.28*phase);
    float ca=cos(angle),sa=sin(angle);
    vec2 turn=mat2(ca,sa,-sa,ca)*v;
    turn.y/=pitch;
    turn.x*=1.+.59*bend*turn.y;
    turn*=1.-bend*(.18+ripple);
    turn.y+=.009*bend*sin(arc+v.x*5.);
    float inside=length(vec2(turn.x,max(0.,abs(turn.y)-.129)));
    uv=center+mix(v,turn,smoothstep(.085,.15,inside))/aspect;
    uv=abs(mod(uv+1.,2.)-1.);
    fringe=.009*bend*v/max(.01,r)/aspect;
    rings=bend*pow(.5+.5*cos(arc),8.);
  }
  vec2 ray=(uv-vec2(.5,lens.z))/lens.xy;
  vec3 view=vec3(ray,-1.);
  float cy=cos(camera.w),sy=sin(camera.w);
  view.xz=mat2(cy,sy,-sy,cy)*view.xz;
  float rayLength=length(view);
  vec3 rd=view/rayLength;
  float z=forwardDepth(texture(castZ,uv).r);
  float plane=view.y<-.0001 ? -camera.y/view.y : 1e6;
  vec4 sampleColor=texture(castPaint,uv);
  vec3 c=sampleColor.rgb;
  float skyCover=z>650.?sampleColor.a:0.;
  bool actor=z<=650. && sampleColor.a>.6;
  if(z<=650. && mirrorDepth<0. && sampleColor.a>.26 && sampleColor.a<.38 && plane<180.){
    vec3 pool=reflection(uv,camera.xyz+view*plane,rd,rayLength,plane,z);
    c=mix(pool,c,(sampleColor.a-.27)*8.4);
  }else if(water.w>=0. && plane<z && plane<180.){
    c=reflection(uv,camera.xyz+view*plane,rd,rayLength,plane,z);
    z=plane;
    actor=false;
  }else if(z>650.)c=sky(rd);
  else if(sampleColor.a>.2 && !actor && z<14. && params.w>1.5){
    float shade=contactShade(uv,z)*(1.-smoothstep(9.,14.,z));
    c*=1.-vec3(.22,.21,.19)*shade;
  }
  if(actor)c=c*(1.09-.081*c);
  if(skyCover>0.)c=mix(c,sampleColor.rgb*(1.09-.081*sampleColor.rgb),skyCover);
  float end=z*rayLength;
  if(lantern.w>.5)c+=glow(rd,end,lantern,.69);
  vec2 forward=vec2(sy,-cy);
  float smoke=0.;
  for(int i=16;i<24;i++){
    if(world[i].w<=0.)break;
    c+=glow(rd,end,world[i],1.08)*flicker(world[i]);
    smoke+=.29*sat(world[i].w)*plume(world[i].xyz,ray,forward,z,1.55+.58*world[i].w);
  }
  if(water.w>.9 && z>=10. && z<=650.){
    smoke+=.18*plume(vec3(-14.89,4.76,-23.3),ray,forward,z,5.6);
    smoke+=.16*plume(vec3(-11.16,5.32,-23.3),ray,forward,z,6.3);
    smoke+=.19*plume(vec3(3.76,5.28,-23.3),ray,forward,z,5.9);
  }
  c=mix(c,mix(vec3(.94,.89,.82),vec3(.57,.56,.61),night),sat(smoke));
  if(night>.25 && !actor && mirrorDepth>=0. && z<650.)
    c+=amber*.57*motes(uv)*smoothstep(.25,.85,night);
  if(night<.35 && !actor && mirrorDepth>=0. && z<650.)
    c+=vec3(1.,.81,.43)*.10*motes(uv*1.62)*(1.-smoothstep(.0,.35,night))*smoothstep(1.,6.,z);
  if(tide>0.){
    vec3 echo=vec3(texture(castPaint,uv+fringe).r,c.g,texture(castPaint,uv-fringe).b);
    c=mix(c,echo,(actor?.14:.58)*tide);
    c+=vec3(.105,.46,.54)*rings*(.37+.42*c.g);
    c+=vec3(.029,.052,.115)*tide*(1.-c);
    c+=vec3(.236,.064,.18)*tide*abs(c.r-c.b);
  }
  if(!actor && z<650. && mirrorDepth>=0.){
    float mid=smoothstep(3.,6.,z)*(1.-smoothstep(12.,18.,z));
    c+=.04*mid*c*(1.-c)*(1.-night);
    vec3 veil=mix(air.rgb*vec3(.88,.92,1.08)+vec3(.05,.05,.08),air.rgb*vec3(.5,.56,.82),night);
    c=mix(c,veil,.24*smoothstep(18.,60.,z)*(1.-skyCover)*(1.-.5*night));
  }
  float vignette=dot(uv-.5,uv-.5);
  c*=1.035-.41*vignette;
  vec2 f=gl_FragCoord.xy;
  float tooth=.5*noise(f*.23)+.3*noise(f*.071+7.)+.2*noise(f*vec2(.93,.11))-.5;
  float light=smoothstep(.55,.95,dot(c,vec3(.299,.587,.114)));
  c=mix(c,c*vec3(1.025,1.,.955),.5*light)+tooth*(actor?.012:.036);
  float blur=.18*smoothstep(10.,42.,z)+.53*(1.-smoothstep(1.1,3.,z));
  if(world[174].w>0. && !actor && z<650. && mirrorDepth>=0. && (water.w<0. || z<plane)){
    float field=max(backdropWeight(uv,z,world[172]),backdropWeight(uv,z,world[173]));
    float wash=field*world[174].w*(1.-smoothstep(46.,110.,z));
    if(wash>.001){
      c=brushWash(c,camera.xyz+anchor+view*z,wash);
      float rest=wash*smoothstep(.5,1.,world[174].w);
      c=mix(vec3(dot(c,vec3(.3,.58,.12))),c,1.-.3*rest)*(1.-.34*rest);
      blur=mix(blur,mix(.62,.8,rest),wash);
    }
  }
  if(world[175].w>0. && mirrorDepth>=0. && z<80. && (water.w<0. || z<plane) &&
    (actor || (sampleColor.a>.4 && sampleColor.a<.53) || abs(sampleColor.a-.25)<.009)){
    c=poolLight(c,camera.xyz+anchor+view*z,ray,z,actor);
  }
  frag=vec4(c,params.w>1.5 && !actor ? mix(blur,1.,skyCover) : 1.);
}
