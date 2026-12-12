const shared = `#version 300 es
precision highp float;
precision highp int;
uniform vec4 view;
uniform vec3 lamp;
uniform float turn,lit,time;
uniform int part,room;
vec3 rotateY(vec3 v){
  v.xz=mat2(cos(turn),-sin(turn),sin(turn),cos(turn))*v.xz;
  return v;
}
vec2 screen(vec3 p){
  return view.zw+vec2(p.x/view.y,-p.y+.058*p.z)*view.x;
}
`;
export const vertex =
  shared +
  `
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=2) in vec3 color;
layout(location=3) in vec4 joints;
layout(location=4) in vec4 weights;
uniform mat4 bones[21];
out vec3 p,n,base;
out vec2 uv;
void main(){
  if(part<0){
    uv=vec2(gl_VertexID==1?2.:0.,gl_VertexID==2?2.:0.);
    gl_Position=vec4(uv*vec2(2.,-2.)+vec2(-1.,1.),.99,1.);
    return;
  }
  mat4 skin=mat4(1.);
  if(part<2){
    ivec4 j=ivec4(joints);
    skin=bones[j.x]*weights.x+bones[j.y]*weights.y+bones[j.z]*weights.z+bones[j.w]*weights.w;
  }
  p=rotateY((skin*vec4(position,1.)).xyz);
  if(part==2) p+=lamp;
  n=rotateY(mat3(skin)*normal);
  base=color;
  uv=screen(p);
  gl_Position=vec4(uv*vec2(2.,-2.)+vec2(-1.,1.),-p.z*.83,1.);
}`;

export const fragment =
  shared +
  `
in vec3 p,n,base;
in vec2 uv;
out vec4 pixel;
uniform sampler2D art, beyond;
uniform vec2 ripple;
uniform float age;
const vec3 honey=vec3(1.,.57,.22);
float spot(vec2 v){return exp(-dot(v,v));}
float noise(vec2 v){return fract(sin(dot(v,vec2(45.521,91.487)))*1847.63);}
vec2 plane(vec2 a){return a*vec2(view.y,1.);}
vec3 landscape(vec2 light){
  vec2 scale=min(vec2(1.),vec2(view.y/1.77778,1.77778/view.y));
  vec2 q=uv*scale+vec2(room==0?.681:.444,.012)*(1.-scale);
  vec2 glow=plane(uv-light);
  vec2 door=room==0?vec2(.721,.18):vec2(.536,.333);
  vec2 at=(q-door)/(room==0?vec2(.03,.122):vec2(.046,.19));
  float d=length(at), openDoor=room==0?lit:1.-lit;
  float wisps=sin(q.y*90.+.64*time+sin(q.x*36.+q.y*103.));
  float band=sin(482.*q.y+4.*wisps+1.6*sin(33.*q.x+time)+time)*.5+.5;
  float pool=room==0?smoothstep(.316,.398,q.y)*(1.-smoothstep(.60,.696,q.y))*smoothstep(.12,.38,q.x):0.;
  float wave=length(plane(uv-ripple))-.145*age;
  float crest=sin(339.*wave)*exp(-abs(wave)*54.-age*1.2)*pool;
  q.y+=pool*.0017*band+.005*crest;
  vec3 c=texture(art,q).rgb;
  if(room==0){
    c=c*vec3(1.13,1.34,1.69)+vec3(.012,.035,.062);
    c+=vec3(.07,.17,.23)*spot((q-vec2(.5,.34))/vec2(.54,.115))*(.68+.32*sin(q.x*28.+time*.35));
    float glint=spot(vec2((glow.x+.022*sin(q.y*178.+time)+.01*wisps)/.044,(q.y-.51)/.16));
    glint*=.35+.65*smoothstep(-.6,.5,sin(q.y*231.+time+q.x*57.));
    c+=lit*honey*pool*glint*(.17+.76*pow(band,4.))+.23*crest;
  }
  vec3 portal=texture(beyond,vec2(.51,.394)+at*vec2(.106,.279)).rgb;
  c=mix(c,portal+.05,openDoor*.9*(1.-smoothstep(.81,1.,d)));
  c+=openDoor*(room==0?honey:vec3(.49,.78,1.))*(.41*exp(-abs(d-1.)*25.)+.095*exp(-d*.86));
  vec2 feet=plane(uv-view.zw)/view.x;
  c*=1.-.76*spot(feet/vec2(.38,.046));
  for(int i=0;i<2;i++){
    vec3 boot=i==0?vec3(-.09,0.,.0245):vec3(.177,0.,-.0245);
    vec3 toe=i==0?vec3(-.066,0.,.076):vec3(.022,0.,.098);
    vec2 sole=screen(rotateY(boot)),front=screen(rotateY(boot+toe));
    c*=1.-.72*spot(plane(uv-sole)/view.x/vec2(.079,.019));
    c*=1.-.74*spot(plane(uv-front)/view.x/vec2(.09,.02));
  }
  c+=lit*honey*(.49*spot(glow/.056)+.17*spot(glow/.198));
  vec2 cell=plane(uv)*vec2(13.,9.);
  float seed=noise(floor(cell)), pulse=sin(seed*110.+time*1.34);
  vec2 dotPos=fract(cell)-.5-.32*sin(vec2(seed*31.+time*.42,seed*83.-time*.47));
  c+=honey*step(.68,seed)*(.55+.45*pulse)*(spot(dotPos/.019)+.12*spot(dotPos/.083));
  return c*(1.-.48*dot(uv-.5,uv-.5));
}
void main(){
  vec3 wick=lamp+vec3(0,.082,0);
  if(part<0){pixel=vec4(landscape(screen(wick)),1.);return;}
  vec3 N=normalize(n), L=wick-p;
  float r=length(L);
  float lambert=dot(N,normalize(L)), sun=dot(N,normalize(vec3(-.6,.9,.46)));
  float rim=pow(1.-abs(N.z),3.);
  float skin=part==0?smoothstep(1.35,1.5,p.y)*smoothstep(.09,.31,base.r-base.b):0.;
  float key=.33+.31*smoothstep(-.27-.21*skin,-.14+.33*skin,sun)+.35*max(sun,0.);
  vec3 sky=room==0?vec3(.71,.86,1.32):mix(vec3(.61,.72,1.),vec3(1.11,1.01,.96),lit);
  vec3 albedo=pow(max(base,vec3(.001)),vec3(.455));
  vec3 rgb=albedo*sky*key+vec3(.13,.27,.43)*rim*max(0.,sun+.2);
  float falloff=lit/(1.+6.*r*r);
  rgb+=honey*falloff*((.23+1.37*max(lambert,0.))*albedo+rim*.41);
  rgb+=vec3(.11,.18,.25)*max(N.y,0.)*rim*step(.2,p.y);
  if(part==0 && base.b>.5 && base.g>.53 && p.y>1.59) rgb+=vec3(.17,.15,.13);
  if(part>0) rgb+=honey*(.12+pow(max(0.,N.y),5.)*.52);
  if(part==2&&base.r>.88) rgb=mix(vec3(.19,.22,.25),albedo*1.26,lit);
  float gleam=spot(plane(uv-screen(wick))/.04);
  pixel=vec4(rgb+lit*honey*gleam*.39*step(p.z,wick.z+.14),1.);
}`;
