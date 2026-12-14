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
layout(location=7) in vec3 details;
out vec2 mark;
flat out int field;
out vec3 paper;
flat out int panel;
void paintCoordinates(){
  mat3 face=mat3(.852088,.031995,-.522420,
                -.099947,.989709,-.102404,
                 .513767,.139472,.846517);
  paper=(100.*restPosition-vec3(-7.90465,163.98259,.22925))*face;
  mark=details.xy/255.;
  field=int(details.z);
  panel=0;
  if(part!=0) return;
  int id=gl_VertexID;
  if(id<${panelEnds.skin}) panel=1;
  else if(id<${panelEnds.lips}) panel=2;
  else if(id<${panelEnds.eyes}) panel=3;
  else if(id<${panelEnds.lids}) panel=4;
  else{
    // Cloth uses the portrait's spare mark channels. Tailor a border to the
    // shoulder and the rising front of the coat, in rest centimetres.
    vec3 cloth=100.*restPosition;
    float x=abs(cloth.x-1.8);
    float hem=cloth.y-50.-.31*cloth.z;
    float shoulder=147.-.37*x-cloth.y;
    mark=vec2(x-.62*cloth.z,min(hem,shoulder));
  }
}
`;

export const paintFragment = `
in vec2 mark;
flat in int field;
in vec3 paper;
flat in int panel;
uniform sampler2D brushMap;
uniform float dusk;

vec2 dryBrush(){
  vec2 q=paper.xy+paper.z*vec2(.63,-.37);
  float wash=texture(brushMap,q*vec2(.007,.013)).r-.5;
  vec2 curl=mat2(.79,-.61,.61,.79)*q;
  curl.y+=.25*sin(.84*curl.x+.25*curl.y)+.15*wash;
  float pigment=texture(brushMap,curl*vec2(.015,.060)).r-.5;
  return vec2(wash,.86*pigment);
}

vec3 features(vec3 a){
  vec2 q=mark*2.-1.;
  float x=abs(q.x);
  vec3 plum=vec3(.106,.062,.136);
  if(field==${inks.iris}){
    float r=length(q);
    vec3 hue=a/max(.12,max(a.r,max(a.g,a.b)));
    float arc=1.-smoothstep(.05,.115,abs(r-.801));
    // Reflect a cool window above the pupil and pick up the coat of colour
    // along the lower iris. Mark coordinates follow each animated eye.
    float crescent=smoothstep(.02,.64,-q.y+.13*q.x)*(1.-smoothstep(.79,.96,r));
    vec3 c=mix(plum,a*.96,.42+.58*smoothstep(.12,.56,-q.y));
    c=mix(c,.095+hue*vec3(1.,1.09,1.15),crescent*(.55+.32*arc));
    float glint=spot((q-vec2(.55,-.47))/vec2(.15,.12));
    c+=vec3(.95,.86,.62)*glint + vec3(.21,.17,.08)*crescent*arc;
    c=mix(c,plum,.89*smoothstep(.83,.97,r));
    return c+vec3(.078,.096,.16)*smoothstep(.22,.38,q.y)*(1.-smoothstep(.5,.64,q.y+.14*q.x));
  }
  if(field==${inks.pupil}){
    float sky=smoothstep(.22,.38,q.y)*(1.-smoothstep(.6,.85,q.y+.19*q.x));
    float pane=spot((q-vec2(-.36,.38))/vec2(.38,.24));
    return mix(vec3(.068,.03,.08),vec3(.21,.18,.34),sky)+vec3(.27,.41,.55)*pane;
  }
  if(field==${inks.spark}) return mix(vec3(1.,.93,.69),vec3(1.,1.,1.),smoothstep(-.5,.42,q.y));
  if(field==${inks.white}){
    float shade=smoothstep(-.06,.4,q.y+.63*x*x);
    return mix(.63*a+vec3(.37,.38,.37),.62*a+vec3(.15,.142,.24),shade);
  }
  if(field==${inks.lash}) return mix(vec3(.065,.036,.085),vec3(.23,.102,.127),.57*x);
  if(field==${inks.waterline})return mix(vec3(.34,.126,.136),vec3(.66,.33,.25),1.-x);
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
  vec3 sun=normalize(mix(vec3(-.62,.74,.53),vec3(-.78,.65,.33),dusk));
  vec3 key=mix(vec3(1.01,.93,.86),vec3(.81,.89,1.07),dusk);
  vec3 shade=mix(vec3(.66,.56,.69),vec3(.44,.46,.76),dusk);
  vec3 bounce=mix(vec3(.93,.51,.32),vec3(.22,.77,1.),dusk);
  float facing=abs(N.z);
  float ndl=dot(N,sun)+.08*fleck.x+.14*fleck.y;
  float planeLight=smoothstep(-.15,-.04,ndl);
  float edge=1.-smoothstep(.06,.3,facing);
  float rake=smoothstep(.49,.79,ndl)*(1.-smoothstep(.025,.48,facing));
  float dry=.038*fleck.x+.086*fleck.y;
  vec3 light=mix(shade,key,.77*planeLight+.23*max(0.,ndl));
  vec3 c=albedo*light;
  if(panel==1||panel==4){
    vec2 q=vec2(abs(paper.x),paper.y);
    float cheek=smoothstep(1.,7.,paper.z);
    float side=smoothstep(3.6,7.6,q.x);
    float slope=smoothstep(.13,.71,-ndl);
    bool bare=field==${scalpInk};
    float temple=bare ? 0. : smoothstep(2.45,2.78,q.y+.157*q.x-.31*sin(1.14*paper.x+1.3)+.13*fleck.y);
    float plane=smoothstep(.37,.66,side+.74*slope-.2*cheek);
    float jaw=smoothstep(8.25,8.65,-q.y+.44*q.x-.32*paper.z);
    vec2 anchor=-10.*mark;
    float baseY=q.y-anchor.x+.78-.13*q.x*q.x;
    float nose=spot(vec2(q.x/1.19,baseY/.29));
    float lip=spot(vec2(q.x/.82,(q.y-anchor.y+.48)/.14));
    float contour=max(max(.46*plane,.43*temple),.64*jaw);
    if(panel==1) contour=max(contour,.68*smoothstep(.11,.64,max(nose,.81*lip)));
    vec3 warmth=mix(vec3(1.,.911,.822),vec3(.854,.82,.924),dusk);
    // Round the skin with a broad half tone. Keep the terminator warm and
    // carry cool reflected light back up the shadow side of the jaw.
    float halfTone=smoothstep(.17,.42,.42-ndl-.055*q.y);
    float wrap=smoothstep(.14,.93,ndl);
    vec3 fill=mix(vec3(.68,.53,.62),vec3(.44,.49,.79),dusk);
    vec3 rose=mix(vec3(1.02,.8,.72),vec3(.69,.60,.83),dusk);
    vec3 skin=mix(warmth,rose,.65*halfTone);
    skin=mix(skin,fill,.62*smoothstep(.1,.62,-ndl));
    skin+=vec3(.09,.085,.066)*wrap;
    c=albedo*mix(skin,shade,contour);
    float rim=(1.-smoothstep(.14,.6,facing))*smoothstep(.04,.63,N.x);
    c+=mix(vec3(.11,.14,.23),vec3(.18,.25,.38),dusk)*rim;
    if(bare){
      vec3 scalp=albedo*mix(warmth,light,.73)+.14*albedo*max(0.,ndl);
      c=mix(c,scalp,smoothstep(2.3,5.8,q.y));
    }
    float cheekWash=spot((q-vec2(4.7,-2.25))/vec2(2.33,1.46))*cheek;
    c+=vec3(.047,-.013,-.027)*cheekWash;
    float hatch=fract((q.x-.49*q.y+.35*sin(.8*q.y))*2.05);
    c-=vec3(.009,.035,.032)*cheekWash*smoothstep(.55,1.35,view.x)*smoothstep(.27,.82,albedo.r)*smoothstep(.53,.7,hatch)*(1.-smoothstep(.73,.92,hatch));
    float noseLight=panel==1 ? spot(vec2((paper.x+.12)/.36,(q.y-anchor.x+.11)/.16)) : 0.;
    float cheekLight=spot((q-vec2(4.28,-1.52))/vec2(.79,.135));
    c+=vec3(.18,.14,.105)*cheek*smoothstep(.2,.55,max(noseLight,cheekLight))*(.55+.45*wrap);
    float outline=(1.-smoothstep(.04,.2,facing))*smoothstep(2.88,4.1,-q.y+.12*q.x);
    c=mix(c,albedo*vec3(.47,.275,.39),.72*outline);
    c+=mix(vec3(.14,.073,.034),vec3(.075,.19,.25),dusk)*edge*cheek*(1.-outline);
    edge*=.33;
    rake*=.56;
    dry*=.54;
  }else if(panel==2||panel==3){
    return features(albedo)*mix(vec3(1.,.984,.965),vec3(.89,.94,1.03),dusk);
  }else if(fibers.w>0.){
    ${hairPaint}
  }else if(fibers.w<0.){
    float dark=(1.-smoothstep(.22,.53,max(albedo.r,albedo.g)))*
               (1.-smoothstep(.08,.32,abs(albedo.r-albedo.b)));
    // Let the cut of the garment catch the light. Use the existing wash
    // to break up the crests of folds without a separate weave texture.
    vec3 silk=mix(vec3(.81,.78,.88),vec3(.54,.77,1.),dusk);
    float crest=smoothstep(.66,.85,ndl+.09*fleck.x);
    float fold=smoothstep(-.28,.06,ndl);
    float sheen=smoothstep(.2,.58,1.-facing)*smoothstep(.19,.56,ndl);
    vec3 dye=mix(albedo,albedo*vec3(.78,.91,1.33),dark);
    vec3 shadow=mix(vec3(.48,.38,.56),vec3(.33,.36,.65),dusk);
    c=dye*mix(shadow,key,.72*fold+.28*max(0.,ndl));
    c+=silk*(.105*crest+.17*sheen)*(.77+.23*fleck.y);
    c+=vec3(.08,.12,.21)*(1.-fold)*smoothstep(.34,.75,N.x);
    if(quality>0 && fibers.w<-.95 && abs(mark.y)<4.){
      // Taper the stitched diamonds into a single thread at a distance.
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
      c=mix(c,thread*(.57+.43*fold),gold*.72);
    }
    dry*=.77;
  }else if(part==0){
    float jaw=smoothstep(-13.65,-13.15,paper.y+.43*abs(paper.x)-.6*paper.z);
    float neck=smoothstep(-34.,-27.,paper.y)*(1.-smoothstep(-4.,0.,paper.y))*
               (1.-smoothstep(8.,12.,abs(paper.x)))*smoothstep(.09,.2,albedo.r-albedo.b);
    c=mix(c,albedo*mix(key,shade,.28*(1.-planeLight)+.60*jaw)*vec3(.92,.9,.84),neck);
    dry*=1.-.58*neck;
  }else if(part==1){
    c=albedo*(key+.18*smoothstep(.54,.82,ndl));
    dry*=.31;
    edge*=.48;
  }
  c+=honey*falloff*(.08+.20*max(dot(N,L),0.))*albedo;
  c*=mix(vec3(1.),vec3(.52,.40,.57),edge);
  return c+bounce*(.31*rake)+dry;
}
`;
