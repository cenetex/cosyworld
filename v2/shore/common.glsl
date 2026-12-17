uniform vec4 world[175];
#define anchor world[34].xyz
#define sunlight world[33].rgb
#define paintedSky world[33].w
#define params world[0]
#define camera world[1]
#define lens world[2]
#define night world[3].x
#define lantern world[7]
#define water world[14]
#define air world[15]
#define tm params.z
const vec3 amber=LAMP_COLOR;
#define mirrorDepth world[3].w
float sat(float x){return clamp(x,0.,1.);}
float goldenHour(){return sat(sunlight.r-sunlight.b);}
float flicker(vec4 light){
  float phase=dot(light.xyz+anchor,vec3(3.1,5.7,2.3))+tm;
  return 1.+.036*sin(phase*4.3)+.019*sin(phase*9.7);
}
float hash(vec2 p) {
  vec3 p3=fract(p.xyx*.1031);
  p3+=dot(p3,p3.yzx+33.33);
  return fract((p3.x+p3.y)*p3.z);
}
float noise(vec2 p) {
  vec2 i=floor(p), f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
vec4 houseData(int i){return world[36+i];}
CONSTELLATIONS
vec3 nightSky(vec3 c,vec3 rd){
  if(night<=.37 || rd.y<=.12)return c;
  vec2 view=vec2(atan(rd.x,-rd.z),rd.y/max(.01,length(rd.xz)));
  return velvet(c,view,world[35],night,tm,params.x/params.y,1./(params.y*lens.y));
}
float smokeCurl(vec2 q,float t){
  q.y-=t*.56;
  q.x+=.34*sin(q.y*2.3+.28*t);
  float curl=noise(q);
  return .68*curl+.32*noise(q*2.13+vec2(1.7*curl,.16*t));
}
float aerialBand(float d,float y,float airW){
  float low=1.-smoothstep(.3,6.,y);
  float veil=.08*smoothstep(0.,10.,d)+(.58+.22*low)*smoothstep(10.,26.,d);
  return min(.46,.56*airW*veil+(.15+.12*airW)*smoothstep(24.,44.,d));
}
vec3 pondWaves(vec2 q,float t){
  return vec3(noise(q+vec2(t*.18,t*.48)),noise(q*vec2(3.1,2.6)-t*.6),noise(q*vec2(9.4,13.3)+t));
}
vec3 skyWeather(vec3 c,vec3 rd){
  float rise=rd.y;
  vec2 dome=rd.xz/max(.16,.16+rise);
  vec2 drift=dome*vec2(1.8,2.6)+vec2(.025*tm,0.);
  float curl=noise(drift);
  float billow=.64*curl+.25*noise(drift*2.7+.6*curl)+.11*noise(drift*vec2(4.,12.)+curl);
  float cloud=smoothstep(.471,.522,billow);
  vec3 pearl=mix(vec3(.75,.698,.773),vec3(1.,.94,.76),smoothstep(.49,.61,billow));
  float horizon=1.-smoothstep(.0,.25,rise);
  c=mix(c,vec3(1.,.734,.47),horizon*.58*(1.-night));
  c=mix(c,mix(pearl,air.rgb,night),cloud*(.77-.62*night));
  if(night>.25 && rise>.04){
    vec2 stars=dome*18.;
    float seed=hash(floor(stars));
    float point=1.-smoothstep(.015,.115,length(fract(stars)-.5));
    float sparkle=.54+.18*sin(tm*(1.2+seed)+seed*730.);
    c+=point*step(.975,seed)*sparkle*(1.-cloud)*smoothstep(.0,.34,rise)*smoothstep(.25,.85,night);
  }
  return c;
}
