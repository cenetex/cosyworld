import { hairPaint } from "./hair-paint.mjs";
import { inks, scalpInk } from "./portrait-ink.mjs";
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

export const panelEnds = { skin: 2438, lips: 2784, eyes: 3987, lids: 4491 };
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
  float tooth=texture(brushMap,q*vec2(.042,.066)).r-.5;
  return vec2(wash,.76*pigment+.42*tooth);
}

vec3 features(vec3 a){
  vec2 q=mark*2.-1.;
  float x=abs(q.x);
  vec3 plum=vec3(.106,.062,.136);
  if(field==${inks.iris}){
    float r=length(q);
    vec3 hue=a/max(.12,max(a.r,max(a.g,a.b)));
    float arc=1.-smoothstep(.05,.115,abs(r-.801));
    float sparks=pow(max(0.,cos(14.*atan(q.y,q.x)+.7)),5.);
    float crescent=smoothstep(.14,.53,-q.y+.12*q.x)*(1.-smoothstep(.79,.968,r));
    vec3 c=mix(plum,a*.94,.7+.3*smoothstep(.05,.46,-q.y));
    c=mix(c,.105+hue*vec3(1.04,1.13,1.19),crescent*(.36+.35*arc));
    c+=vec3(.16,.171,.145)*crescent*(.33*arc+.79*sparks);
    c=mix(c,plum,.89*smoothstep(.83,.97,r));
    return c+vec3(.078,.096,.16)*smoothstep(.22,.38,q.y)*(1.-smoothstep(.5,.64,q.y+.14*q.x));
  }
  if(field==${inks.pupil}){
    float sky=smoothstep(.22,.38,q.y)*(1.-smoothstep(.6,.85,q.y+.19*q.x));
    return mix(vec3(.09,.041,.092),vec3(.22,.19,.34),sky);
  }
  if(field==${inks.spark}) return mix(vec3(1.,.93,.69),vec3(1.,1.,1.),smoothstep(-.5,.42,q.y));
  if(field==${inks.white}){
    float shade=smoothstep(.18,.28,q.y+.47*x*x);
    return mix(.67*a+vec3(.336,.358,.346),.75*a+vec3(.123,.143,.21),shade);
  }
  if(field==${inks.lash}) return mix(vec3(.065,.036,.085),vec3(.23,.102,.127),.57*x);
  if(field==${inks.waterline})return mix(vec3(.34,.126,.136),vec3(.66,.33,.25),1.-x);
  if(field==${inks.crease})return a*vec3(.98,.9,.87);
  if(field==${inks.brow})return a*vec3(.79,.72,.87)+.027;
  if(field==${inks.mouth})return mix(vec3(.174,.076,.107),vec3(.5,.153,.19),smoothstep(.44,.93,-q.y)*(1.-x));
  if(field==${inks.teeth})return mix(a,vec3(.58,.255,.205),.19+.55*x);
  if(field==${inks.upperLip})return a*vec3(1.04,1.39,1.32);
  if(field==${inks.lowerLip})return a*vec3(.96,1.16,1.12);
  return vec3(1.,.747,.577);
}

vec3 painted(vec3 N,vec3 albedo,vec3 L,float falloff){
  vec2 fleck=quality>0?dryBrush():vec2(0.);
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
    float plane=smoothstep(.38,.52,side+.66*slope-.2*cheek);
    float jaw=smoothstep(8.25,8.65,-q.y+.44*q.x-.32*paper.z);
    vec2 anchor=-10.*mark;
    float baseY=q.y-anchor.x+.78-.13*q.x*q.x;
    float nose=spot(vec2(q.x/1.19,baseY/.29));
    float lip=spot(vec2(q.x/.82,(q.y-anchor.y+.48)/.14));
    float contour=max(max(.46*plane,.43*temple),.64*jaw);
    if(panel==1) contour=max(contour,.68*smoothstep(.11,.64,max(nose,.81*lip)));
    vec3 warmth=mix(vec3(1.,.911,.822),vec3(.854,.82,.924),dusk);
    c=albedo*mix(warmth,shade,contour);
    if(bare){
      vec3 scalp=albedo*mix(warmth,light,.73)+.14*albedo*max(0.,ndl);
      c=mix(c,scalp,smoothstep(2.3,5.8,q.y));
    }
    float cheekWash=spot((q-vec2(4.7,-2.25))/vec2(2.33,1.46))*cheek;
    c+=vec3(.032,-.019,-.022)*cheekWash;
    float hatch=fract((q.x-.49*q.y+.35*sin(.8*q.y))*2.05);
    c-=vec3(.009,.035,.032)*cheekWash*smoothstep(.55,1.35,view.x)*smoothstep(.27,.82,albedo.r)*smoothstep(.53,.7,hatch)*(1.-smoothstep(.73,.92,hatch));
    float noseLight=panel==1 ? spot(vec2((paper.x+.12)/.36,(q.y-anchor.x+.11)/.16)) : 0.;
    float cheekLight=spot((q-vec2(4.14,-1.45))/vec2(.61,.091));
    c+=vec3(.16,.13,.101)*cheek*smoothstep(.25,.46,max(noseLight,cheekLight));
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
    c=mix(c,albedo*vec3(.73,.81,1.24)*(.48+.44*planeLight)+
          vec3(.05,.04,.095)*smoothstep(.37,.77,ndl),dark);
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
