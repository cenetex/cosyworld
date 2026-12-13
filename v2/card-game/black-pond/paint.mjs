// The traveller compiler preserves the master face prefix when it replaces
// the hair and clothing. Only use the panel ids on the skinned body.
export const paintVertex = `
layout(location=6) in vec3 restPosition;
out vec3 paper;
flat out int panel;
void paintCoordinates(){
  vec3 rest=restPosition;
  // Portrait-local centimetres, from the traveller compiler's geometry.py.
  mat3 face=mat3(.852088,.031995,-.522420,
                -.099947,.989709,-.102404,
                 .513767,.139472,.846517);
  paper=(100.*rest-vec3(-7.90465,163.98259,.22925))*face;
  panel=0;
  if(part!=0) return;
  int id=gl_VertexID;
  if(id<2438) panel=1;
  else if(id<2784) panel=2;
  else if(id<3987) panel=3;
  else if(id<4491) panel=4;
}
`;

export const paintFragment = `
in vec3 paper;
flat in int panel;
uniform float anime, dusk;

vec3 painted(vec3 N,vec3 albedo,vec3 L,float falloff){
  vec3 sun=normalize(mix(vec3(.46,.72,.57),vec3(-.68,.65,.42),dusk));
  vec3 key=mix(vec3(1.07,.96,.84),vec3(.78,.87,1.13),dusk);
  vec3 shade=mix(vec3(.68,.53,.64),vec3(.42,.45,.71),dusk);
  float facing=abs(N.z);
  float ndl=dot(N,sun);
  float planeLight=smoothstep(-.15,-.04,ndl);
  float edge=1.-smoothstep(.06,.3,facing);
  vec3 light=mix(shade,key,.77*planeLight+.23*max(0.,ndl));
  vec3 c=albedo*light;
  if(panel==1||panel==4){
    // Design the cheek as one broad plane. The baked blush, painted eye
    // socket and freckles carry the expression through changes of lighting.
    vec2 q=vec2(abs(paper.x),paper.y);
    float cheek=smoothstep(1.,7.,paper.z);
    float wedge=1.-smoothstep(-.73,-.26,ndl);
    float nose=spot((q-vec2(.32,-3.28))/vec2(1.15,.34));
    float lip=spot((q-vec2(0.,-6.68))/vec2(1.13,.27));
    float contour=max(wedge*(1.-.56*cheek),.75*smoothstep(.15,.45,max(nose,lip)));
    light=mix(key,shade,contour);
    c=albedo*light*vec3(.97,.97,1.);
    c+=vec3(.045,-.032,-.013)*cheek*spot((q-vec2(4.6,-2.55))/vec2(2.35,1.3));
    edge*=.52;
  }else if(panel==2||panel==3){
    c=albedo*mix(vec3(1.,.97,.93),vec3(.86,.91,1.),dusk);
    edge=0.;
  }else if(fibers.w>0.){
    vec3 T=fibers.xyz;
    T/=max(.001,length(T));
    float ribbon=abs(dot(T,normalize(sun+vec3(0.,0.,1.))));
    float sheen=(1.-smoothstep(.08,.22,ribbon))*smoothstep(.15,.47,ndl)*fibers.w;
    c=albedo*mix(vec3(.56,.57,.72),vec3(1.09,1.07,1.26),planeLight);
    c+=(vec3(.23,.17,.31)*sheen+vec3(.02,.02,.035))*key;
  }
  c+=honey*falloff*(.16+.64*max(dot(N,L),0.))*albedo;
  return c*mix(vec3(1.),vec3(.52,.40,.57),edge);
}
`;
