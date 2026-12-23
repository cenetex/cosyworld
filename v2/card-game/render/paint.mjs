import { hairPaint } from "./hair-paint.mjs";
import { inks, panelEnds, scalpInk } from "./portrait-ink.mjs";
const tileSize = 256;
export function brushTile() {
  const tile = new Uint8Array(tileSize * tileSize);
  let seed = 521;
  for (let i = 0; i < tile.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    tile[i] = seed >>> 24;
  }
  return tile;
}

export function brush(gl, uniforms) {
  gl.activeTexture(gl.TEXTURE3);
  const tile = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tile);
  gl.texImage2D(
    gl.TEXTURE_2D,
    0,
    gl.R8,
    tileSize,
    tileSize,
    0,
    gl.RED,
    gl.UNSIGNED_BYTE,
    brushTile(),
  );
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(
    gl.TEXTURE_2D,
    gl.TEXTURE_MIN_FILTER,
    gl.LINEAR_MIPMAP_LINEAR,
  );
  gl.uniform1i(uniforms.brushMap, 3);
  gl.activeTexture(gl.TEXTURE0);
  return tile;
}

export { panelEnds };
export const paintVertex = `
layout(location=6) in vec3 restPosition;
layout(location=7) in vec4 details;
layout(location=9) in vec4 lanes;
out vec4 lane;
uniform int vertexOffset;
out vec2 mark;
flat out int field;
flat out float years;
out vec3 paper;
flat out int panel;
out vec3 shellDir;
vec3 headOffset(){return 100.*restPosition-vec3(-7.90465,163.98259,.22925);}
void paintCoordinates(bool body){
  mat3 face=mat3(.852088,.031995,-.522420,
                -.099947,.989709,-.102404,
                 .513767,.139472,.846517);
  paper=(100.*restPosition-vec3(-7.90465,163.98259,.22925))*face;
  mark=details.xy/255.;
  lane=body?lanes:vec4(0.);
  field=int(details.z);
  years=details.w/255.;
  panel=0;
  if(!body) return;
  int id=gl_VertexID+vertexOffset;
  if(id<${panelEnds.skin}) panel=1;
  else if(id<${panelEnds.lips}) panel=2;
  else if(id<${panelEnds.eyes}) panel=3;
  else if(id<${panelEnds.lids}) panel=4;
  else{
    vec3 cloth=100.*restPosition;
    float x=abs(cloth.x-1.8);
    float hem=cloth.y-50.-.31*cloth.z;
    float shoulder=147.-.37*x-cloth.y;
    mark=vec2(x-.62*cloth.z,min(hem,shoulder));
  }
}
void paintCoordinates(){paintCoordinates(part==0);}
`;

export const paintFragment = `
in vec2 mark;
flat in int field;
flat in float years;
in vec3 paper;
flat in int panel;
in vec3 shellDir;
vec3 hairShell=vec3(0.);
uniform sampler2D brushMap;
uniform float dusk, closeup, keySide;
in vec4 lane;

vec2 dryBrush(){
  vec2 q=paper.xy+paper.z*vec2(.63,-.37);
  float wash=texture(brushMap,q*vec2(.007,.013)).r-.5;
  vec2 curl=mat2(.79,-.61,.61,.79)*q;
  curl.y+=.25*sin(.84*curl.x+.25*curl.y)+.15*wash;
  float pigment=texture(brushMap,curl*vec2(.015,.060)).r-.5;
  float near=1.-smoothstep(.18,.55,length(fwidth(paper.xy)));
  return vec2(wash,.86*pigment)*near;
}

vec3 features(vec3 a){
  vec2 q=mark*2.-1.;
  float x=abs(q.x);
  vec3 plum=vec3(.106,.062,.136);
  if(field==${inks.iris}){
    float r=length(q);
    vec3 hue=a/max(.12,max(a.r,max(a.g,a.b)));
    float arc=1.-smoothstep(.05,.115,abs(r-.801));
    float crescent=smoothstep(.02,.64,-q.y+.13*q.x)*(1.-smoothstep(.79,.96,r));
    vec3 c=mix(plum,a*.96,.42+.58*smoothstep(.12,.56,-q.y));
    c=mix(c,.11+hue*vec3(1.04,1.12,1.2),crescent*(.62+.34*arc));
    c*=1.-.38*smoothstep(.28,.72,q.y+.08*x);
    c+=vec3(.25,.2,.1)*crescent*arc;
    c*=1.-.45*smoothstep(.1,.6,q.y);
    c=mix(c,plum,.89*smoothstep(.83,.97,r));
    return c+vec3(.078,.096,.16)*smoothstep(.22,.38,q.y)*(1.-smoothstep(.5,.64,q.y+.14*q.x));
  }
  if(field==${inks.pupil}){
    float sky=smoothstep(.22,.38,q.y)*(1.-smoothstep(.6,.85,q.y+.19*q.x));
    float pane=spot((q-vec2(-.36,.38))/vec2(.38,.24));
    return mix(vec3(.048,.022,.04),vec3(.12,.08,.12),sky)+vec3(.16,.13,.12)*pane;
  }
  if(field==${inks.spark}) return mix(vec3(1.,.93,.69),vec3(1.,1.,1.),smoothstep(-.5,.42,q.y));
  if(field==${inks.white}){
    float shade=smoothstep(-.06,.4,q.y+.63*x*x);
    vec3 ivory=mix(.6*a+vec3(.4,.36,.29),.5*a+vec3(.2,.13,.13),shade);
    return ivory*(1.-.34*smoothstep(.2,.8,q.y));
  }
  if(field==${inks.lash}) return mix(vec3(.065,.036,.085),vec3(.23,.102,.127),.57*x);
  if(field==${inks.waterline})return mix(vec3(.52,.27,.26),vec3(.82,.53,.46),1.-x);
  if(field==${inks.crease})return a*vec3(.98,.9,.87);
  if(field==${inks.brow})return a*vec3(.79,.72,.87)+.027;
  if(field==${inks.mouth})return mix(vec3(.174,.076,.107),vec3(.5,.153,.19),smoothstep(.44,.93,-q.y)*(1.-x));
  if(field==${inks.teeth})return mix(a,vec3(.58,.255,.205),.19+.55*x);
  if(field==${inks.upperLip})return a*vec3(1.12,1.22,1.28);
  if(field==${inks.lowerLip})return a*vec3(1.08,1.09,1.13)+vec3(.082,.032,.031)*(1.-x);
  return vec3(1.,.747,.577);
}

vec3 painted(vec3 N,vec3 albedo,vec3 L,float falloff){
  vec2 fleck=quality>0?dryBrush():vec2(0.);
  vec2 footprint=fwidth(mark);
  vec3 sun=normalize(mix(vec3(.62*keySide,.74,.53),vec3(.78*keySide,.65,.33),dusk));
  vec3 key=mix(vec3(1.01,.93,.86),vec3(.81,.89,1.07),dusk);
  vec3 shade=mix(vec3(.66,.56,.69),vec3(.44,.46,.76),dusk);
  vec3 bounce=mix(vec3(.93,.51,.32),vec3(.22,.77,1.),dusk);
  float facing=abs(N.z);
  float ndl=dot(N,sun)+.08*fleck.x+.14*fleck.y;
  float planeLight=smoothstep(-.27,.09,ndl);
  float edge=1.-smoothstep(.06,.3,facing);
  float rake=smoothstep(.49,.79,ndl)*(1.-smoothstep(.025,.48,facing));
  float dry=.038*fleck.x+.086*fleck.y;
  vec3 light=mix(shade,key,.77*planeLight+.23*max(0.,ndl));
  vec3 c=albedo*light;
  if(panel==1||panel==4){
    vec3 egg=dot(hairShell,hairShell)>.01 ? normalize(hairShell*vec3(1.,.72,1.)) : N;
    vec3 F=normalize(mix(N,egg,.94)+vec3(0.,0.,.001));
    ndl=dot(F,normalize(vec3(.6*keySide,.42,.72)));
    vec2 q=vec2(abs(paper.x),paper.y);
    float cheek=smoothstep(1.,7.,paper.z);
    bool bare=field==${scalpInk};
    float fringe=bare ? 0. : smoothstep(1.7,4.6,q.y+.3*q.x-.22*sin(1.14*paper.x+1.3));
    float jaw=smoothstep(8.1,8.9,-q.y+.44*q.x-.32*paper.z);
    vec2 anchor=-10.*mark;
    float baseY=q.y-anchor.x+.78-.13*q.x*q.x;
    float across=paper.x+.42*keySide;
    float nose=smoothstep(.3,.62,spot(vec2(across/1.25,(baseY+.12)/.36)));
    float lip=smoothstep(.3,.7,spot(vec2(q.x/.95,(q.y-anchor.y+.55)/.2)));
    float turned=1.-smoothstep(-.03,.07,ndl);
    float contour=max(max(turned,.62*fringe),.9*jaw);
    if(panel==1) contour=max(contour,max(.85*nose,.65*lip));
    vec3 warmth=mix(vec3(1.09,.98,.87),vec3(.76,.67,.71),dusk);
    vec3 shadow=mix(vec3(.76,.55,.52),vec3(.35,.31,.48),dusk);
    c=albedo*mix(warmth*(.95+.07*ndl),shadow,contour);
    if(bare){
      vec3 scalp=albedo*mix(warmth,light,.73)+.14*albedo*max(0.,ndl);
      c=mix(c,scalp,smoothstep(2.3,5.8,q.y));
    }
    float blush=spot((q-vec2(4.1,-2.5))/vec2(2.2,1.25))*cheek+.55*spot((paper.xy-vec2(0.,anchor.x+.9))/vec2(1.1,.8))*cheek;
    c*=mix(vec3(1.),vec3(1.03,.74,.66),.62*min(1.,blush));
    if(years>0. && panel==1){
      float drop=(anchor.x-1.1-q.y)/(anchor.x-anchor.y+1.1);
      float smileLine=abs(q.x-1.5-1.05*sqrt(clamp(drop,0.,1.)))/(.1+.16*drop);
      float laugh=(1.-smoothstep(.5,1.3,smileLine))*smoothstep(-.02,.2,drop)*(1.-smoothstep(.38,.82,drop));
      float bag=(1.-smoothstep(.05,.16,abs(q.y+2.75-.07*(q.x-3.2)*(q.x-3.2))))*smoothstep(1.6,2.4,q.x)*(1.-smoothstep(3.7,4.7,q.x));
      float worry=(1.-smoothstep(.05,.17,abs(abs(q.y-2.35+.05*q.x*q.x-.12*sin(1.7*paper.x))-.42)))*(1.-smoothstep(1.4,3.1,q.x));
      c*=mix(vec3(1.),vec3(.62,.44,.42),years*cheek*max(.5*laugh,max(.3*bag,.42*worry)));
      c=mix(c,c*vec3(.93,.86,.85),years*cheek*smoothstep(.2,1.,spot((q-vec2(3.1,anchor.y+.6))/vec2(1.6,1.7))));
    }
    float outline=(1.-smoothstep(.04,.2,facing))*smoothstep(2.88,4.1,-q.y+.12*q.x);
    c=mix(c,albedo*vec3(.47,.275,.3),.72*outline);
    edge*=.33;
    rake=0.;
    dry=0.;
  }else if(panel==2||panel==3){
    return features(albedo)*mix(vec3(1.,.984,.965),vec3(.89,.94,1.03),dusk);
  }else if(fibers.w>0.){
    ${hairPaint}
  }else if(fibers.w<0.){
    // Cloth: matte fabric. A soft terminator on the smooth normal, a darker band
    // for deep folds and a faint cool bounce in shadow; no sheen on crests.
    ndl=dot(N,sun);
    float aa=clamp(fwidth(ndl),.012,.14);
    float lit=smoothstep(-.3-aa,.22+aa,ndl);
    float fold=smoothstep(-.78-aa,-.38+aa,ndl);
    float dark=(1.-smoothstep(.22,.53,max(albedo.r,albedo.g)))*
               (1.-smoothstep(.08,.32,abs(albedo.r-albedo.b)));
    vec3 dye=mix(albedo,albedo*mix(vec3(.88,.95,1.14),mix(vec3(.74,.69,.7),vec3(.68,.73,.9),dusk),closeup),dark);
    vec3 shadow=mix(vec3(.6,.52,.64),vec3(.46,.47,.68),dusk);
    vec3 crease=shadow*vec3(.8,.77,.86);
    c=dye*mix(mix(crease,shadow,fold),key,lit);
    c+=(1.-.7*closeup)*vec3(.03,.04,.07)*(1.-lit)*smoothstep(.34,.75,N.x);
    float crest=0.;
    if(quality>0 && fibers.w<-.95 && abs(mark.y)<4.){
      float v=abs(mark.y);
      float u=abs(fract(mark.x*.11)-.5);
      float px=clamp(.5*footprint.y,.16,2.);
      float warmDye=smoothstep(.16,.48,albedo.r-albedo.b);
      float knot=mix(4.8*u+v,2.*max(4.*u,v),.58*warmDye);
      float stitch=1.-smoothstep(.24,.24+px,abs(knot-1.96));
      float trim=1.-smoothstep(.24,.24+px,abs(v-2.82));
      float fade=1.-smoothstep(.6,3.8,footprint.x+footprint.y);
      float gold=max(trim,stitch*fade)*(.58/(.58+px));
      vec3 metal=mix(vec3(1.,.69,.3),vec3(.57,.92,.98),smoothstep(.2,.46,albedo.b-albedo.r));
      vec3 thread=mix(metal,vec3(1.,.93,.73),crest);
      c=mix(c,thread*(.57+.43*lit),gold*.72);
    }
    float grit=texture(brushMap,paper.xy*.0026+paper.z*vec2(.0021,-.0013)).r;
    float blotch=.5*texture(brushMap,mat2(.0031,.0022,-.0045,.0062)*paper.xy+paper.z*.0031).r+.5*texture(brushMap,mat2(.0061,-.0092,.0043,.0028)*paper.xy-paper.z*.004).r;
    float worn=closeup*smoothstep(.3,.8,blotch);
    float crestLight=smoothstep(.1,.9,ndl)*(1.-smoothstep(.3,.8,facing));
    c+=dark*worn*crestLight*mix(vec3(.3,.18,.085),vec3(.09,.11,.17),dusk);
    c*=1.-.16*dark*closeup*smoothstep(.7,.2,blotch);
    float weave=abs(fract((paper.x+.8*paper.y+.5*paper.z)*.9+1.6*grit)-.5);
    float pitch=.9*length(fwidth(paper));
    float hatch=closeup*(1.-smoothstep(.1,.1+pitch+.05,weave))*(1.-smoothstep(.12,.4,pitch));
    c*=1.-.34*hatch*(1.-smoothstep(.0,.6,lit))*smoothstep(.4,.6,grit);
    dry=0.;
    edge*=.5;
    rake*=.5;
  }else if(part==0){
    float jaw=smoothstep(-15.3,-14.1,paper.y+.43*abs(paper.x)-.6*paper.z);
    float skin=smoothstep(.09,.2,albedo.r-albedo.b)*smoothstep(.36,.42,albedo.b/max(.05,albedo.r))*(1.-smoothstep(-2.,2.,paper.y));
    float neck=smoothstep(-34.,-27.,paper.y)*(1.-smoothstep(-4.,0.,paper.y))*
               (1.-smoothstep(12.,17.,abs(paper.x)))*smoothstep(.09,.2,albedo.r-albedo.b);
    vec3 warmth=mix(vec3(1.09,.98,.87),vec3(.76,.67,.71),dusk);
    vec3 shadow=mix(vec3(.76,.55,.52),vec3(.35,.31,.48),dusk);
    float turned=1.-smoothstep(-.1,.14,ndl);
    c=mix(c,albedo*mix(warmth,shadow,max(.75*turned,jaw)),max(neck,.8*skin));
    dry*=1.-max(skin,neck);
  }else if(part==1){
    c=albedo*(key+.18*smoothstep(.54,.82,ndl));
    dry*=.31;
    edge*=.48;
  }
  c+=honey*falloff*(.04+.7*max(dot(N,L),0.))*albedo;
  c*=mix(vec3(1.),vec3(.52,.40,.57),edge);
  return c+bounce*(.24*rake)+dry;
}
`;
