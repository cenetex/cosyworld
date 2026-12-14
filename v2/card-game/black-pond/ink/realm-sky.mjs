export const realmSky = `
float cloud(vec2 p) {
  mat2 spin=mat2(1.6,1.2,-1.2,1.6);
  return .52*noise(p)+.26*noise(spin*p)+.14*noise(spin*spin*p)+.08*noise(p*11.);
}
vec3 stars(vec2 p,float scale){
  vec2 uv=p*scale, cell=floor(uv);
  vec2 r=fract(uv)-vec2(.18+.64*rand(cell),.18+.64*rand(cell+42.));
  float rare=rand(cell+2.67);
  float flare=exp(-18.*length(r))+.42*exp(-8.*length(r))+
    .33*exp(-44.*min(abs(r.x),abs(r.y))-7.*length(r));
  return mix(vec3(.63,.79,1.),vec3(1.,.79,.49),rand(cell+11.))*flare*step(.66,rare);
}
vec3 heavens(vec2 p) {
  float drift=p.y-.27*p.x-.045*sin(10.*p.x);
  float nebula=cloud(p*vec2(5.,12.)+32.);
  float lane=exp(-6.9*abs(drift+.21*(nebula-.45)-.093));
  vec3 c=mix(vec3(.025,.033,.106),vec3(.165,.095,.284),nebula);
  c+=lane*mix(vec3(.25,.073,.24),vec3(.08,.38,.53),smoothstep(.3,.61,nebula))*nebula*1.44;
  c+=vec3(.44,.28,.37)*pow(lane,4.)*smoothstep(.41,.68,cloud(p*19.));
  return c+stars(p,37.)+stars(p+4.,96.)*.8+stars(p,180.)*.52;
}
vec3 skyLight(vec3 c, vec2 p, float scale, float d, float radius){
  vec3 sun=mix(vec3(1.,.82,.54),vec3(.82,.9,1.),darkness);
  vec3 sky=c*mix(vec3(1.),vec3(.19,.23,.42),darkness);
  sky=mix(sky,vec3(1.,.565,.29),warmth*exp(-3.*abs(p.y)));
  sky+=smoothstep(.32,.91,darkness)*stars(p,scale);
  return sky+sun*((.49-.33*darkness)*exp(-d*9.)+1.-smoothstep(radius,radius+.002,d));
}
vec3 highlands(vec2 p){
  float h=smoothstep(-.075,.38,p.y);
  vec3 c=mix(vec3(1.,.817,.603),vec3(.174,.561,.731),h);
  float fog=cloud(p*vec2(4.5,12.7)+.44*cloud(p*11.));
  c=mix(c,mix(vec3(.94,.75,.657),vec3(1.,.977,.86),smoothstep(.51,.593,fog)),
    smoothstep(.47,.495,fog)*(.92-.55*h));
  c=skyLight(c,p,59.,length(p-vec2(-.154,.204)),.046);
  for(int i=0;i<4;i++){
    float f=float(i);
    float ridge=.115-.052*f+.25*(cloud(vec2(p.x*5.+f*13.,8.))-.45);
    if(p.y<ridge) {
      vec3 tree=mix(vec3(.455,.61,.693),vec3(.06,.295,.288),f/3.);
      c=(tree+vec3(.2,.181,.145)*smoothstep(.0,.059,ridge-p.y))*sunlight;
    }
  }
  return c;
}
vec3 aegean(vec2 p) {
  float h=max(p.y,0.);
  vec2 q=vec2(p.x*3.,p.y*9.);
  float veil=cloud(q);
  vec3 c=mix(vec3(1.,.823,.59),vec3(.315,.72,.85),smoothstep(.0,.205,h));
  c=mix(c,vec3(.102,.37,.67),smoothstep(.12,.45,h));
  float w=cloud(q+vec2(.21,.06)+veil*.73);
  c=mix(c,mix(vec3(.82,.78,.78),vec3(1.,.96,.842),smoothstep(.48,.59,w)),
      smoothstep(.486,.522,w)*(.85-.54*smoothstep(.18,.35,h)));
  c=skyLight(c,p,79.,length(p-vec2(.192,.17)),.031);
  for(int i=0;i<3;i++){
    float f=float(i);
    float ridge=.098-.047*f+.18*(cloud(vec2(p.x*6.+f*4.,f+21.))-.41);
    vec3 coast=mix(vec3(.51,.619,.736),vec3(.176,.39,.47),f*.46);
    if(p.y<ridge) c=coast*sunlight+vec3(.055,.052,.064)*(1.-smoothstep(.001,.04,ridge-p.y));
  }
  if(p.y<-.068) {
    float sunpath=exp(-6.*abs(p.x-.19));
    float waves=noise(p*vec2(36.,460.));
    c=mix(water,vec3(.185,.775,.756)*sunlight,.65*smoothstep(.069,.22,-p.y));
    c+=vec3(.9,.72,.46)*sunlight*(sunpath*.48+.45*step(.72,waves));
  }
  return c;
}
`;
