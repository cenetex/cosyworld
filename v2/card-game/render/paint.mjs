import { hairPaint } from "./hair-paint.mjs";
import { glassInk, inks, panelEnds, scalpInk, plateInk } from "./portrait-ink.mjs";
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
flat out float years, flush;
out vec3 paper;
flat out int panel;
out vec3 shellDir;
vec3 headOffset(){return 100.*restPosition-vec3(-7.90465,163.98259,.22925);}
const mat3 face=mat3(.852088,.031995,-.522420,
              -.099947,.989709,-.102404,
               .513767,.139472,.846517);
void followSkin(vec3 moved,vec3 facing,vec3 toEye){
  if(panel==4) paper+=(moved-toEye*dot(moved,facing)/max(.3,dot(toEye,facing)))*face;
}
void paintCoordinates(bool body){
  paper=(100.*restPosition-vec3(-7.90465,163.98259,.22925))*face;
  mark=details.xy/255.;
  lane=body?lanes:vec4(0.);
  field=int(details.z);
  float man=mod(details.w,2.);
  years=(details.w-man)/254.;
  flush=mix(.62,.26,man);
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
flat in float years, flush;
in vec3 paper;
flat in int panel;
in vec3 shellDir;
vec3 hairShell=vec3(0.);
uniform sampler2D brushMap;
uniform float dusk, closeup, keySide, gape;
uniform vec2 noseEdge[10];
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

float deepSkin(vec3 a){return 1.-smoothstep(.34,.58,dot(a,vec3(.3,.55,.15)));}
float neckShade(vec3 p){
  float side=sqrt(p.x*p.x+7.)-2.65, back=max(0.,4.-p.z);
  return p.y-.3*side-.3*back*back/(back+3.);
}
vec3 skinTone(vec3 a){return a*mix(vec3(1.),vec3(1.04,1.16,1.16),deepSkin(a));}

vec3 platePaint(vec3 N,vec3 a,float lit,float sunken,float nick,float mirror){
  float warm=smoothstep(.08,.25,a.r-a.b);
  vec3 low=mix(mix(vec3(.4,.43,.56),vec3(.5,.35,.35),warm),vec3(.27,.31,.47),dusk);
  vec3 high=mix(vec3(1.02,1.01,.99),vec3(.77,.87,1.06),dusk);
  float sky=smoothstep(.3,.38,N.y+.22*keySide*N.x);
  float ground=smoothstep(-.52,-.44,N.y)*(1.-smoothstep(-.2,-.12,N.y));
  vec3 c=a*mix(low,high,lit)*(1.-.3*sunken);
  c*=1.+.17*sky*lit;
  c*=1.-.27*mirror*ground;
  c+=a*mix(vec3(.17,.1,.06),vec3(.03,.12,.2),dusk)*(1.-smoothstep(-.72,-.55,N.y));
  float shine=dot(N,normalize(vec3(.5*keySide,.5,.75)));
  c=mix(c,mix(mix(vec3(.97,.98,1.),vec3(1.,.92,.7),warm),vec3(.7,.86,1.),dusk),(.35+.5*max(a.g,.2))*smoothstep(.955,.972,shine));
  return mix(c,(c+a)*.72+.06,.5*nick);
}

vec3 features(vec3 a){
  vec2 q=mark*2.-1.;
  float x=abs(q.x);
  vec3 plum=vec3(.106,.062,.136);
  if(field==${inks.iris}){
    float r=length(q);
    vec3 hue=a/max(.12,max(a.r,max(a.g,a.b)));
    vec3 c=mix(a*1.36,hue*.75,.25)*mix(1.2,.94,smoothstep(-.75,.3,q.y));
    c*=mix(vec3(1.),vec3(.46,.4,.5),smoothstep(-.1,.65,q.y));
    return mix(c,mix(plum,a*.4,.45),smoothstep(.8,.95,r));
  }
  if(field==${glassInk}) return vec3(.075,.092,.135)+.05*max(0.,q.y);
  if(field==${inks.pupil}) return vec3(.07,.035,.06);
  if(field==${inks.spark}) return vec3(1.,.985,.94);
  if(field==${inks.white}){
    float shade=smoothstep(-.06,.4,q.y+.63*x*x);
    vec3 ivory=mix(.6*a+vec3(.42,.39,.34),.6*a+vec3(.26,.21,.23),shade);
    return ivory*(1.-.16*smoothstep(.3,.8,q.y));
  }
  if(field==${inks.lash}) return mix(vec3(.065,.036,.085),vec3(.23,.102,.127),.57*x);
  if(field==${inks.waterline})return mix(vec3(.52,.27,.26),vec3(.82,.53,.46),1.-x);
  if(field==${inks.crease})return a*vec3(.98,.9,.87);
  if(field==${inks.brow})return a*vec3(.8,.74,.76)+.02;
  if(field==${inks.mouth})return mix(vec3(.174,.076,.107),vec3(.5,.153,.19),smoothstep(.44,.93,-q.y)*(1.-x));
  if(field==${inks.teeth})return mix(mix(a,vec3(.58,.255,.205),.19+.55*x),vec3(.93,.89,.83)*(1.-.45*x*x),smoothstep(.03,.2,gape));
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
  float surface=panel==0 ? floor(127.*lane.w+.5) : 0.;
  bool garment=fibers.w<=0. && surface>.5;
  float hem=12.7*lane.x, fold=lane.y, grain=.5, speck=.5, pitch=1., fine=0., linen=0., lit=0., deep=0., wear=0.;
  vec3 fx=dFdx(paper), fy=dFdy(paper), tan=mix(vec3(.76,.55,.33),vec3(.42,.42,.56),dusk);
  vec2 cut=vec2(dFdx(hem),dFdy(hem)), weave=paper.xy;
  if(garment){
    vec3 side=abs(cross(fx,fy));
    if(side.x>max(side.y,side.z)) weave=paper.zy;
    else if(side.y>side.z) weave=paper.xz;
    grain=texture(brushMap,weave*.0052).r;
    speck=texture(brushMap,weave*.0173+.37).r;
    pitch=length(fwidth(paper));
    fine=closeup*(1.-smoothstep(.14,.5,pitch));
    ndl=dot(N,normalize(vec3(.72*keySide,.46,.52)));
    float shelter=1.-lane.z;
    float pale=min(albedo.r,min(albedo.g,albedo.b));
    linen=surface==2. ? smoothstep(.3,.4,pale)*smoothstep(.55,.65,pale/max(.05,max(albedo.r,albedo.g)))*
          (1.-smoothstep(.03,.12,albedo.b-albedo.g)) : 0.;
    float flesh=surface==32. ? 1. : 0.;
    float crumple=flesh>0. || surface>96.5 ? .52 : texture(brushMap,vec2(weave.x+.4*weave.y,weave.y)*vec2(.0019,.0008)+.21).r;
    lit=smoothstep(-.06*flesh,.15+.08*flesh,ndl-.3*fold-.5*shelter+.17*(1.-linen)*(crumple-.52));
    deep=max(smoothstep(.12,.55,fold),smoothstep(.45,.95,shelter));
    float low=1.-smoothstep(-95.,-45.,paper.y);
    wear=mix(.35,.9,low)*(1.-smoothstep(.2,mix(2.2,7.,low),hem))+mix(.1,.45,low)*smoothstep(.1,.6,-fold)+.6*(1.-smoothstep(-120.,-98.,paper.y))-.25*(1.-low);
    if(surface==64.) wear=.8*(1.-smoothstep(.1,2.,hem))+1.2*(1.-smoothstep(-156.,-148.,paper.y))*smoothstep(-.3,.3,N.y);
    dry=0.;
    edge*=.4;
    rake=0.;
  }
  if((panel==1||panel==4) && field==${plateInk}){
    vec2 q=vec2(abs(paper.x),paper.y);
    float width=.5*length(fwidth(paper.xy))+.045;
    float baseY=q.y+10.*mark.x+.78-.13*q.x*q.x;
    float nose=smoothstep(.3,.62,spot(vec2((paper.x+.2*keySide)/.98,(baseY+.08)/.18)));
    // Plates meet down the brow, across the forehead and from cheek to jaw.
    float brow=(1.-smoothstep(.02,width,q.x))*smoothstep(4.6,4.75,q.y);
    float crown=1.-smoothstep(.02,width,abs(q.y-4.7+.035*q.x*q.x));
    float cheek=(1.-smoothstep(.02,width,abs(q.x-4.7-.24*(q.y+4.))))*(1.-smoothstep(-2.7,-2.5,q.y));
    float seam=step(1.,paper.z)*max(max(brow,crown),cheek);
    float sunk=max(seam,.55*nose);
    float ndl=dot(N,normalize(vec3(.6*keySide,.42,.72)));
    c=platePaint(N,albedo,smoothstep(-.02,.06,ndl),0.,0.,.35)*(1.-.55*sunk);
    edge=.33*(1.-smoothstep(.02,.15,facing));
    rake=0.;
    dry=0.;
  }else if(panel==1||panel==4){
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
    float nose=smoothstep(.3,.62,spot(vec2((paper.x+.2*keySide)/.98,(baseY+.08)/.18)));
    float lip=smoothstep(.3,.7,spot(vec2(q.x/.95,(q.y-anchor.y+.55)/.2)));
    float turned=1.-smoothstep(-.03,.07,ndl);
    float contour=max(max(turned,.62*fringe),.9*jaw);
    contour=max(contour,max(.85*nose,.65*lip));
    vec3 warmth=mix(vec3(1.09,.98,.87),vec3(.76,.67,.71),dusk);
    vec3 shadow=mix(vec3(.76,.55,.52),vec3(.35,.31,.48),dusk);
    float deep=deepSkin(albedo);
    albedo=skinTone(albedo);
    shadow=mix(shadow,shadow*vec3(.95,1.1,1.12),deep);
    c=albedo*mix(warmth*(.95+.07*ndl),shadow,contour);
    if(bare){
      vec3 scalp=albedo*mix(warmth,light,.73)+.14*albedo*max(0.,ndl);
      c=mix(c,scalp,smoothstep(2.3,5.8,q.y));
    }
    float blush=spot((q-vec2(4.1,-2.5))/vec2(2.2,1.25))*cheek+.55*spot((paper.xy-vec2(0.,anchor.x+.9))/vec2(1.1,.8))*cheek;
    c*=mix(vec3(1.),mix(vec3(1.03,.74,.66),vec3(1.05,.99,.98),deep),flush*min(1.,blush));
    vec2 apple=mat2(.9,-.44,.44,.9)*(q-vec2(4.4,-2.1));
    float glow=spot(apple/vec2(2.1,1.))+.5*spot((paper.xy-vec2(1.6*keySide,4.4))/vec2(2.9,1.5));
    c*=1.+mix(vec3(.05),vec3(.25,.31,.43),deep)*glow*cheek*(1.-.8*contour);
    if(years>0.){
      float drop=(anchor.x-.75-q.y)/(anchor.x-anchor.y-.2);
      float side=q.x-1.5-1.75*pow(clamp(drop,0.,1.2),.85);
      float laugh=max(1.-smoothstep(.03,.13,abs(side)),.5*(1.-smoothstep(0.,.8,-side))*step(side,0.));
      laugh*=smoothstep(-.02,.3,drop)*(1.-smoothstep(.55,1.05,drop));
      float bag=(1.-smoothstep(.05,.16,abs(q.y+2.75-.07*(q.x-3.2)*(q.x-3.2))))*smoothstep(1.6,2.4,q.x)*(1.-smoothstep(3.7,4.7,q.x));
      float worry=(1.-smoothstep(.05,.17,abs(abs(q.y-2.35+.05*q.x*q.x-.12*sin(1.7*paper.x))-.42)))*(1.-smoothstep(1.4,3.1,q.x));
      vec2 corner=q-vec2(5.5,-.1);
      float reach=length(corner), fan=atan(corner.y,corner.x);
      float crow=(1.-smoothstep(.02,.1,reach*min(abs(fan+.5),abs(fan-.05))))*smoothstep(.6,.85,reach)*(1.-smoothstep(1.1,1.7,reach));
      c*=mix(vec3(1.),vec3(.62,.44,.42),years*cheek*max(max(.55*laugh,.4*crow),max(.3*bag,.18*worry)));
    }
    float bridge=min(1.,1.6*spot(vec2(q.x/1.9,(q.y-anchor.x+.1)/1.9)));
    float outline=(1.-bridge)*(1.-smoothstep(.04,.2,facing))*smoothstep(2.88,4.1,-q.y+.12*q.x);
    c=mix(c,albedo*vec3(.47,.275,.3),.72*outline);
    if(panel==1){
      float at=clamp((paper.y-anchor.x+1.1)/3.6,0.,1.)*9.;
      int row=min(int(at),8);
      vec2 far=mix(noseEdge[row],noseEdge[row+1],at-float(row));
      float reach=(paper.x-far.x)*sign(far.x);
      float slant=max(.22,facing);
      float pen=.052*far.y/slant, soft=.6*fwidth(paper.x)+.03;
      float line=smoothstep(-pen-soft,-pen+soft,reach)*(1.-smoothstep(pen-soft,pen+soft,reach));
      c=mix(c,albedo*shadow,.7*line*far.y);
    }
    edge=.33*(1.-bridge)*(1.-smoothstep(.02,.15,facing));
    rake=0.;
    dry=0.;
  }else if(panel==2||panel==3){
    return features(albedo)*mix(vec3(1.,.984,.965),vec3(.89,.94,1.03),dusk);
  }else if(fibers.w>0.){
    ${hairPaint}
  }else if(fibers.w<0.){
    // Cloth: matte fabric with one clear light side. lane holds the distance to
    // the hem in cm, how far the surface bends into a fold, and how open it is.
    float dark=(1.-smoothstep(.22,.53,max(albedo.r,albedo.g)))*
               (1.-smoothstep(.08,.32,abs(albedo.r-albedo.b)));
    vec3 dye=mix(mix(albedo,vec3(dot(albedo,vec3(.3,.55,.15))),.1)*.86,mix(albedo,vec3(.95,.9,.8),.72),linen);
    dye*=mix(vec3(1.),mix(vec3(.88,.84,.84),vec3(.78,.83,1.),dusk),dark);
    vec3 shadow=mix(mix(vec3(.56,.43,.48),vec3(.74,.7,.73),linen),vec3(.42,.42,.6),dusk);
    c=dye*mix(shadow*mix(vec3(1.),mix(vec3(.68,.64,.68),vec3(.9,.88,.9),linen),deep),key,lit);
    float dust=fine*smoothstep(.0,.26,.62*speck+.38*grain-.78+.2*wear);
    vec3 worn=mix(tan*mix(1.,.5,smoothstep(.4,.55,dot(dye,vec3(.3,.55,.15)))),mix(vec3(.66,.58,.48),vec3(.4,.4,.5),dusk),linen);
    c=mix(c,worn*(.5+.5*lit),(.65-.35*linen)*dust);
    c*=1.+(.16-.11*linen)*fine*(grain-.5);
    float rimLine=fine*(1.-smoothstep(.12,.3+pitch,hem))*smoothstep(.3,.55,grain);
    c=mix(c,mix(tan,c*1.12,linen)*(.55+.45*lit),.6*rimLine);
    vec3 along=abs(fx*cut.y-fy*cut.x);
    float run=along.x>max(along.y,along.z) ? paper.x : along.y>along.z ? paper.y : paper.z;
    float seam=abs(hem-1.15);
    c*=1.-.2*fine*(1.-smoothstep(.1,.5,seam));
    float stitch=fine*(1.-smoothstep(.06,.08+pitch,seam))*smoothstep(.12,.2,abs(fract(.75*run)-.5));
    c=mix(c,mix(tan,vec3(.5,.42,.36),linen)*(.55+.45*lit),(.75-.4*linen)*stitch);
    float strokes=abs(fract((weave.x+.8*weave.y)*.8+.9*grain)-.5);
    float hatch=fine*(1.-smoothstep(.08,.1+.8*pitch,strokes))*(1.-lit)*smoothstep(.35,.6,grain);
    c*=1.-.34*(1.-linen)*hatch;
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
  }else if(garment && surface==32.){
    float jaw=smoothstep(-15.2,-14.5,neckShade(paper))*(1.-smoothstep(12.,17.,abs(paper.x)));
    vec3 warmth=mix(vec3(1.09,.98,.87),vec3(.76,.67,.71),dusk);
    vec3 shadow=mix(vec3(.76,.55,.52),vec3(.35,.31,.48),dusk);
    c=skinTone(albedo)*mix(warmth,shadow,max(.85*(1.-lit),jaw));
  }else if(garment && surface==64.){
    vec3 hide=mix(albedo,vec3(dot(albedo,vec3(.3,.55,.15))),.25)*vec3(1.13,1.,.86);
    float wrinkle=abs(texture(brushMap,vec2(paper.x+paper.z,paper.y+.2*paper.x)*vec2(.0014,.0045)).r-.5);
    c=hide*mix(mix(vec3(.52,.44,.46),vec3(.36,.36,.52),dusk),key,lit)*(1.-.45*deep);
    float scuff=smoothstep(.0,.2,.5*speck+.5*grain-.8+.36*wear);
    c=mix(c,tan*(.4+.6*lit),.5*fine*scuff);
    c*=1.-.4*closeup*smoothstep(.8,2.6,hem)*(1.-smoothstep(.0,.07,wrinkle));
    float sheen=smoothstep(.72,.98,dot(N,normalize(vec3(.4*keySide,.5,.85))));
    c+=.13*sheen*(.4+grain)*mix(vec3(1.,.8,.6),vec3(.6,.75,1.),dusk);
    c=mix(c,tan*(.5+.5*lit),.45*fine*(1.-smoothstep(.1,.25+pitch,hem)));
    c*=1.-.1*fine*(grain-.5);
  }else if(garment && surface==96.){
    float glint=pow(max(1e-4,dot(N,normalize(vec3(.45*keySide,.55,.85)))),28.);
    c=albedo*mix(mix(vec3(.42,.32,.3),vec3(.3,.3,.42),dusk),key*.92,lit)*(1.-.14*fine*(1.-smoothstep(.2,.45,speck)));
    c+=.6*glint*mix(vec3(1.,.9,.66),vec3(.7,.82,1.),dusk);
  }else if(garment && surface==97.){
    float shine=dot(N,normalize(vec3(.45*keySide,.5,.8)));
    float ground=1.-smoothstep(-.32,-.02,N.y+.25*shine);
    c=albedo*mix(mix(vec3(.44,.33,.32),vec3(.3,.3,.42),dusk),key*.9,lit)*(1.-.22*ground);
    c*=1.+.24*smoothstep(.7,.93,shine);
    c+=.2*smoothstep(.94,.99,shine)*mix(vec3(1.,.88,.62),vec3(.7,.82,1.),dusk);
  }else if(garment && surface==98.){
    float scratch=smoothstep(.71,.76,texture(brushMap,vec2(weave.x+.35*weave.y,weave.y-.2*weave.x)*vec2(.0045,.045)+.13).r)*step(.5,grain);
    float rub=1.-smoothstep(.08,.22+pitch,hem);
    c=platePaint(N,albedo,smoothstep(-.02,.07,ndl-.25*fold-.4*(1.-lane.z)),max(.5*deep,0.),fine*max(.7*scratch,rub),1.);
    c*=1.-.1*fine*smoothstep(.55,.75,1.-lane.z)*speck;
  }else if(part==0){
    float jaw=smoothstep(-15.2,-14.5,neckShade(paper));
    float skin=smoothstep(.09,.2,albedo.r-albedo.b)*smoothstep(.36,.42,albedo.b/max(.05,albedo.r))*(1.-smoothstep(-2.,2.,paper.y));
    float neck=smoothstep(-34.,-27.,paper.y)*(1.-smoothstep(-4.,0.,paper.y))*
               (1.-smoothstep(12.,17.,abs(paper.x)))*smoothstep(.09,.2,albedo.r-albedo.b);
    vec3 warmth=mix(vec3(1.09,.98,.87),vec3(.76,.67,.71),dusk);
    vec3 shadow=mix(vec3(.76,.55,.52),vec3(.35,.31,.48),dusk);
    float turned=1.-smoothstep(-.1,.14,ndl);
    c=mix(c,skinTone(albedo)*mix(warmth,shadow,max(.75*turned,jaw)),max(neck,.8*skin));
    dry*=1.-max(skin,neck);
  }else if(part==1){
    c=albedo*(key+.18*smoothstep(.54,.82,ndl));
    dry*=.31;
    edge*=.48;
  }
  if(garment) c*=mix(.8,1.,smoothstep(-160.,-75.,paper.y));
  c+=honey*falloff*(.04+.7*max(dot(N,L),0.))*albedo;
  c*=mix(vec3(1.),vec3(.52,.40,.57),edge);
  return c+bounce*(.24*rake)+dry;
}
`;
