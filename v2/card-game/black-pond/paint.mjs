// A single tile for the whole cast. Generate a stable set of bristles once,
// then let the mip chain merge small strokes when a traveller recedes.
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
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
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
}

// The traveller compiler preserves the master face prefix when it replaces
// the hair and clothing. Only use the panel IDs on the skinned body.
export const panelEnds = { skin: 2438, lips: 2784, eyes: 3987, lids: 4491 };
export const paintVertex = `
layout(location=6) in vec3 restPosition;
out vec3 paper;
flat out int panel;
void paintCoordinates(){
  // Portrait-local centimetres, from the traveller compiler's geometry.py.
  mat3 face=mat3(.852088,.031995,-.522420,
                -.099947,.989709,-.102404,
                 .513767,.139472,.846517);
  paper=(100.*restPosition-vec3(-7.90465,163.98259,.22925))*face;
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
in vec3 paper;
flat in int panel;
uniform sampler2D brushMap;
uniform float dusk;

// The tile stays fixed on the undeformed mesh, including during a smile.
// Cross the broad wash with longer, finer strokes. Sample before branching
// by material so hardware derivatives select a stable mip at silhouettes.
vec2 dryBrush(){
  vec2 q=paper.xy+paper.z*vec2(.63,-.37);
  float wash=texture(brushMap,q*vec2(.007,.013)).r-.5;
  vec2 curl=mat2(.79,-.61,.61,.79)*q;
  curl.y+=.25*sin(.84*curl.x+.25*curl.y)+.15*wash;
  float pigment=texture(brushMap,curl*vec2(.015,.060)).r-.5;
  float tooth=texture(brushMap,q*vec2(.042,.066)).r-.5;
  return vec2(wash,.76*pigment+.42*tooth);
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
    // Use the baked blush and shadow round the eyes. Keep the broad cheek
    // softly lit, then lay a crisp stroke under the nose and lower lip.
    vec2 q=vec2(abs(paper.x),paper.y);
    float cheek=smoothstep(1.,7.,paper.z);
    float wedge=1.-smoothstep(-.67,-.36,ndl);
    float nose=spot((q-vec2(.32,-3.28))/vec2(1.25,.34));
    float lip=spot((q-vec2(0.,-6.65))/vec2(1.05,.24));
    float contour=max(wedge*(.64-.46*cheek),.64*smoothstep(.23,.5,max(nose,lip)));
    vec3 warmth=mix(vec3(.95,.86,.79),vec3(.89,.81,.88),dusk);
    c=albedo*mix(warmth,shade,contour);
    c+=vec3(.035,-.036,-.016)*cheek*spot((q-vec2(4.6,-2.55))/vec2(2.35,1.3));
    // A narrow warm edge on the nose and cheek separates the profile
    // from dark hair. The curved shadow under the fringe follows the face.
    float fringe=smoothstep(2.9,3.15,q.y+.14*q.x+.32*sin(paper.x*1.25));
    float sideShade=smoothstep(4.7,7.8,q.x)*smoothstep(-5.,-2.,q.y);
    c*=mix(vec3(1.),vec3(.73,.62,.73),max(.81*fringe,.55*sideShade)*cheek);
    float blush=spot((q-vec2(.23,-2.47))/vec2(.59,.34));
    c+=vec3(.15,.095,.065)*cheek*smoothstep(.18,.43,blush);
    c+=mix(vec3(.19,.105,.045),vec3(.09,.16,.21),dusk)*edge*cheek;
    edge*=.42;
    rake*=.45;
    dry*=.46;
  }else if(panel==2||panel==3){
    // Eye whites, amber irises, the inked lids and lips have hand-authored
    // value gradients. Keep the highlights readable at a distance.
    return albedo*mix(vec3(1.,.97,.93),vec3(.92,.94,1.),dusk);
  }else if(fibers.w>0.){
    // Keep the main ribbon across several locks and break its edge along
    // the groom's root-to-tip flow. Let the tips fall into one dark mass.
    vec3 T=fibers.xyz/max(.001,length(fibers.xyz));
    float tangent=abs(dot(T,normalize(sun+vec3(0.,0.,1.))));
    float band=paper.y+.21*paper.z+.12*paper.x-6.1+.53*sin(.47*paper.z+.58*paper.x);
    float glint=1.-smoothstep(.52,1.69,abs(band+1.08*fleck.x+1.48*fleck.y));
    float gloss=1.-smoothstep(.12,.36,tangent);
    float sheen=(glint*(.37+.43*gloss)+.23*gloss)*smoothstep(-.22,.55,ndl)*fibers.w;
    float lightHair=smoothstep(.55,.9,albedo.g);
    vec3 sky=mix(vec3(.44,.28,.55),vec3(.14,.55,.73),dusk);
    c=albedo*mix(vec3(.64,.63,.81),vec3(1.02,1.03,1.25),planeLight);
    c=mix(c,albedo*mix(vec3(.69,.61,.64),vec3(.98,.93,.9),planeLight),lightHair);
    c+=(sky*(.037+sheen*float(quality>0))+vec3(0.,.009,.028))*(1.-.72*lightHair);
    rake*=1.33-lightHair;
  }else if(fibers.w<0.){
    // Cool cloth shadows keep the jacket distinct from the warm lining.
    float dark=(1.-smoothstep(.22,.53,max(albedo.r,albedo.g)))*
               (1.-smoothstep(.08,.32,abs(albedo.r-albedo.b)));
    c=mix(c,albedo*vec3(.73,.81,1.24)*(.48+.44*planeLight)+
          vec3(.05,.04,.095)*smoothstep(.37,.77,ndl),dark);
  }else if(part==0){
    // A sloping pool of shade where the chin overlaps the neck.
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
