import { amber } from "../stage-palette.mjs";
import { brush, paintVertex, paintFragment } from "./paint.mjs";
import { weave } from "./weave.mjs";

const shared = `#version 300 es
precision highp float;
precision highp int;
uniform vec4 view,propView,effect;
uniform vec3 soles[4];
uniform vec3 lamp;
uniform float turn,lit,time,anime;
uniform int part,room,quality;
vec3 rotateY(vec3 v,float turn){
  v.xz=mat2(cos(turn),-sin(turn),sin(turn),cos(turn))*v.xz;
  return v;
}
vec2 prop(vec3 p){
  return propView.zw+vec2(p.x/view.y,-p.y+.058*p.z)*propView.x;
}
vec2 screen(vec3 p){
  return view.zw+vec2(p.x/view.y,-p.y+.058*p.z)*view.x;
}
`;
export const vertex =
  shared +
  `
${paintVertex}
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=2) in vec3 color;
layout(location=3) in vec4 joints;
layout(location=4) in vec4 weights;
layout(location=5) in vec4 fibre;
uniform mat4 bones[48];
uniform vec4 hem[8];
out vec4 fibers;
out vec3 warp;
out vec2 pattern;

float ring(int row, int x) {
  int index=row*8+(x%8);
  return hem[index/4][index%4];
}
float flutter(vec3 rest) {
  float u=atan(rest.x-.018,rest.z)*1.27323954+8.;
  float v=clamp((1.05-rest.y)*5.55,0.,3.);
  int x=int(u),y=min(2,int(v));
  return mix(mix(ring(y,x),ring(y,x+1),fract(u)),
             mix(ring(y+1,x),ring(y+1,x+1),fract(u)),v-float(y));
}
float bend(int upper, int lower){
  return smoothstep(.005,.4,1.-dot(bones[upper][1].xyz,bones[lower][1].xyz));
}
out vec3 p,n,base;
out float portrait;
out vec2 uv;
void main(){
  if(part<0){
    uv=vec2(gl_VertexID==1?2.:0.,gl_VertexID==2?2.:0.);
    gl_Position=vec4(uv*vec2(2.,-2.)+vec2(-1.,1.),.99,1.);
    return;
  }
  if(anime>.5) paintCoordinates();
  mat4 skin=mat4(1.);
  if(part<2){
    ivec4 j=ivec4(joints);
    skin=bones[j.x]*weights.x+bones[j.y]*weights.y+bones[j.z]*weights.z+bones[j.w]*weights.w;
  }
  float angle=part==2?propView.y:turn;
  vec3 body=position;
  fibers=vec4(0.);
  warp=vec3(0.);
  pattern=vec2(0.);
  if(part==0 && fibre.w<0. && fibre.z>0. && body.y<1.05){
    vec2 radial=body.xz-vec2(.018,0.);
    body.xz+=radial/max(length(radial),.01)*flutter(position)*fibre.z;
  }
  if(part==0 && (quality>0||anime>.5)){
    fibers.w=fibre.w;
    if(fibre.w>0.) fibers.xyz=rotateY(mat3(skin)*fibre.xyz,angle);
    if(fibre.w<0.&&anime<.5){
      fibers.x=dot(max(fibre.xy,vec2(0.)),vec2(bend(8,9),bend(12,13)))+
               dot(max(-fibre.xy,vec2(0.)),vec2(bend(15,16),bend(18,19)));
      warp=rotateY(mat3(skin)[1],angle);
      pattern=vec2(dot(position.xz,vec2(1.,.65)),position.y+position.z*.12)*5.;
    }
  }
  p=rotateY((skin*vec4(body,1.)).xyz,angle);
  if(part==2) p+=lamp;
  n=rotateY(mat3(skin)*normal,angle);
  base=color;
  portrait=part==0?smoothstep(1.455,1.56,position.y):0.;
  uv=part==2?prop(p):screen(p);
  gl_Position=vec4(uv*vec2(2.,-2.)+vec2(-1.,1.),-p.z*.83,1.);
}`;

export const fragment =
  shared +
  `
in vec4 fibers;
in vec3 warp;
in vec2 pattern;
uniform sampler2D weaveMap;
in vec3 p,n,base;
in float portrait;
in vec2 uv;
out vec4 pixel;
uniform sampler2D art, beyond;
uniform int company;
uniform vec2 marks[4];
uniform vec2 ripple;
uniform float age;
const vec3 honey=${amber};
float spot(vec2 v){return exp(-dot(v,v));}
float noise(vec2 v){return fract(sin(dot(v,vec2(45.521,91.487)))*1847.63);}
vec2 plane(vec2 a){return a*vec2(view.y,1.);}
${paintFragment}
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
  for(int i=0;i<4;i++){
    vec3 foot=rotateY(soles[i],turn);
    float pressure=exp(-22.*max(0.,foot.y));
    foot.y=0.;
    c*=1.-.72*pressure*spot(plane(uv-screen(foot))/view.x/vec2(.083,.019));
  }
  if(effect.y>=0.&&effect.y<.85){
    float phase=effect.y/.85;
    vec2 w=glow/propView.x;
    if(effect.z<.5){
      w.y+=.106+.28*phase;
      w.x+=sin(16.*w.y+10.*phase)*(.012+phase*.024)+phase*.09;
      c+=vec3(.48,.58,.65)*sin(3.14159*phase)*spot(w/vec2(.019+.053*phase,.09+.08*phase));
    }else{
      c+=honey*spot(w/(.089+.21*phase))*exp(-phase*8.);
      for(int j=0;j<9;j++){
        float a=2.4*float(j);
        vec2 spark=vec2(cos(a),sin(a))*phase*.205-vec2(0.,phase*.21);
        c+=honey*spot((w-spark)/.008)*(1.-phase);
      }
    }
  }
  c+=lit*honey*(.49*spot(glow/.056)+.17*spot(glow/.198));
  vec2 cell=plane(uv)*vec2(13.,9.);
  float seed=noise(floor(cell)), pulse=sin(seed*110.+time*1.34);
  vec2 dotPos=fract(cell)-.5-.32*sin(vec2(seed*31.+time*.42,seed*83.-time*.47));
  c+=honey*step(.68,seed)*(.55+.45*pulse)*(spot(dotPos/.019)+.12*spot(dotPos/.083));
  return c*(1.-.48*dot(uv-.5,uv-.5));
}
vec3 studio(vec2 glow){
  vec2 v=plane(uv-vec2(company>1?.5:view.z,.404));
  vec3 sky=vec3(.032,.071,.102)+vec3(.146,.293,.30)*spot(v/vec2(.48,.54));
  if(anime>.5){
    vec2 brushUV=mat2(.74,.68,-.68,.74)*v;
    float strokes=texture(brushMap,brushUV*vec2(1.1,4.)).r-.5;
    sky=sky*mix(vec3(.62,.92,1.),vec3(.49,.64,.93),dusk)+.024*strokes;
  }
  float dial=length(v);
  float ticks=pow(abs(cos(48.*atan(v.y,v.x))),36.);
  float thread=exp(-1100.*abs(dial-.316))+.47*exp(-950.*abs(dial-.328));
  if(company<=1) sky+=mix(vec3(.49,.367,.177),vec3(.88,.63,.23),anime)*(.55*thread+.47*ticks*spot(vec2((dial-.324)*146.,0.)));
  vec2 cell=uv*vec2(view.y,1.)*19.;
  float seed=noise(floor(cell));
  vec2 grain=fract(cell)-.5-.39*sin(vec2(seed*93.,seed*31.));
  sky+=honey*step(.74,seed)*(.28+.22*sin(time+seed*22.))*spot(grain/.018);
  for(int i=0;i<4;i++){
    if(i>=company) break;
    vec2 delta=plane(uv-marks[i])/view.x;
    sky+=vec3(.052,.069,.064)*spot(delta/vec2(.75,.12));
    sky*=1.-.78*spot(delta/vec2(.39,.037));
  }
  sky+=honey*lit*(.47*spot(glow/.065)+.14*spot(glow/.195));
  return sky+.021*(noise(gl_FragCoord.xy)-.5);
}
void main(){
  vec3 wick=lamp+vec3(0,.082,0);
  vec3 mist=vec3(.32,.42,.55);
  if(part<0&&room==2){pixel=vec4(studio(plane(uv-prop(wick))),1.);return;}
  if(part<0){pixel=vec4(mix(landscape(prop(wick)),mist,effect.x),1.);return;}
  vec3 N=normalize(n), L=wick-p;
  float r=length(L);
  if(anime>.5&&part<2){
    float glow=lit*effect.w/(1.+6.*r*r);
    vec3 ink=painted(N,pow(max(base,vec3(.001)),vec3(.455)),L/max(r,.0001),glow);
    pixel=vec4(mix(ink,mist,effect.x),1.);
    return;
  }
  if(quality>1 && fibers.w<-.01){
    vec3 V=warp-dot(warp,N)*N;
    V/=max(length(V),.0001);
    vec2 slope=textureLod(weaveMap,pattern,max(0.,log2(.68/view.x))).rg*2.-1.;
    N=normalize(N+(.018+.20*fibers.x)*(V*slope.y+cross(V,N)*slope.x));
  }
  float lambert=dot(N,normalize(L)), sun=dot(N,normalize(vec3(-.6,.9,.46)));
  float rim=pow(max(0.,1.-abs(N.z)),3.);
  float pigment=fibers.w>0.?0.:smoothstep(.09,.31,base.r-base.b);
  float skin=part==0?max(portrait,smoothstep(1.35,1.5,p.y))*pigment:0.;
  float key=.33+.31*smoothstep(-.27-.21*skin,-.14+.33*skin,sun)+.35*max(sun,0.);
  vec3 sky=room==0?vec3(.71,.86,1.32):mix(vec3(.61,.72,1.),vec3(1.11,1.01,.96),lit);
  if(room==2) sky=vec3(.99,1.03,1.16);
  vec3 albedo=pow(max(base,vec3(.001)),vec3(.455));
  vec3 rgb=albedo*sky*key+vec3(.13,.27,.43)*rim*max(0.,sun+.2);
  float falloff=lit*(part==2?1.:effect.w)/(1.+6.*r*r);
  rgb+=honey*falloff*((.23+1.37*max(lambert,0.))*albedo+rim*.41);
  rgb+=vec3(.11,.18,.25)*max(N.y,0.)*rim*step(.2,p.y);
  if(portrait>0.){
    vec3 moon=normalize(vec3(-.36,.78,.61));
    vec3 halfLight=normalize(moon+vec3(0.,0.,1.));
    float diffuse=smoothstep(-.39,.85,dot(N,moon));
    float highlight=pow(max(0.,dot(N,halfLight)),23.);
    float edgeLight=pow(1.-abs(N.z),2.)*max(0.,N.x+.24);
    vec3 tint=room==0?vec3(.83,.91,1.19):sky;
    vec3 face=albedo*tint*(.38+.62*diffuse);
    face+=honey*falloff*albedo*(.23+1.33*smoothstep(-.24,1.,lambert));
    face+=vec3(.065,.091,.111)*highlight+vec3(.23,.29,.41)*edgeLight;
    rgb=mix(rgb,face,.88*portrait*pigment);
    float sheen=highlight*(1.-smoothstep(.019,.074,max(base.r,base.b)));
    rgb+=vec3(.13,.16,.22)*sheen*portrait;
    rgb+=portrait*vec3(.22,.19,.17)*smoothstep(.45,.87,min(base.g,base.b));
  }
  if(room==2) rgb+=vec3(.45,.31,.16)*rim*max(0.,dot(N,vec3(.75,.55,-.5)));
  if(fibers.w>0.01){
    vec3 T=fibers.xyz-N*dot(N,fibers.xyz);
    float len=length(T);
    T/=max(len,.0001);
    vec3 keyDir=normalize(vec3(-.4,.88,.52));
    vec3 H=normalize(keyDir+vec3(0.,0.,1.));
    float d=dot(normalize(T+.19*N),H);
    float lobe=pow(max(0.,1.-d*d),8.);
    float soft=smoothstep(-.38,.88,dot(N,keyDir));
    float glint=lobe*smoothstep(.05,.34,len)*soft*min(1.,fibers.w*1.28);
    vec3 hcol=albedo*vec3(.84,.91,.98)*(.49+soft*.85);
    hcol+=honey*falloff*(.6+.4*lambert)*albedo;
    hcol+=vec3(.12,.15,.235)*rim*(.2+.8*soft);
    hcol+=vec3(.125,.155,.18)*glint;
    rgb=mix(rgb,hcol,.67)+vec3(.105,.122,.16)*pow(glint,2.6);
  }
  if(fibers.w<-.01) {
    vec3 kd=normalize(vec3(-.76,.64,.34));
    vec3 h=normalize(kd+vec3(0.,0.,1.));
    float nv=clamp(abs(N.z),.03,1.), nl=max(dot(N,kd),0.);
    float nh=clamp(dot(N,h),0.,1.);
    float a=2.6;
    float D=(2.+a)*pow(max(.0001,1.-nh*nh),.5*a)/6.2831853;
    float visibility=1./max(.01,4.*(nl+nv-nl*nv));
    vec3 velvet=vec3(.66,.74,.90)*D*visibility*nl*2.9;
    vec3 diffuse=albedo*vec3(.93,.96,1.08)*(.33+.68*smoothstep(-.52,.84,dot(N,kd)));
    diffuse+=honey*falloff*(.18+.84*max(lambert,0.))*albedo;
    rgb=mix(rgb,diffuse+velvet+rim*vec3(.076,.089,.14)+honey*falloff*.18*rim,-fibers.w*.73);
  }
  if(part>0) rgb+=honey*(.12+pow(max(0.,N.y),5.)*.52);
  if(part==2&&base.r>.88) rgb=mix(vec3(.19,.22,.25),albedo*1.26,lit);
  float gleam=spot(plane(uv-prop(wick))/.04);
  pixel=vec4(mix(rgb+lit*honey*gleam*.39*step(p.z,wick.z+.14),mist,effect.x),1.);
}`;

export function program(gl, capture = false) {
  const pipeline = gl.createProgram();
  for (const [kind, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ]) {
    const shader = gl.createShader(kind);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
      throw Error(gl.getShaderInfoLog(shader));
    gl.attachShader(pipeline, shader);
  }
  if (capture)
    gl.transformFeedbackVaryings(
      pipeline,
      ["gl_Position"],
      gl.INTERLEAVED_ATTRIBS,
    );
  gl.linkProgram(pipeline);
  if (!gl.getProgramParameter(pipeline, gl.LINK_STATUS))
    throw Error(gl.getProgramInfoLog(pipeline));
  gl.useProgram(pipeline);
  const uniforms = Object.fromEntries(
    Array.from(
      { length: gl.getProgramParameter(pipeline, gl.ACTIVE_UNIFORMS) },
      (_, i) => {
        const { name } = gl.getActiveUniform(pipeline, i);
        return [name.split("[")[0], gl.getUniformLocation(pipeline, name)];
      },
    ),
  );
  weave(gl, uniforms);
  brush(gl, uniforms);
  gl.uniform1i(uniforms.quality, 2);
  return uniforms;
}
