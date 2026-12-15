export const realmSky = `
float skyBrush(vec2 p){
  vec2 q=vec2(p.x,p.y+.019*sin(p.x*17.+p.y*21.));
  float cloudlet=texture(brushMap,q*vec2(.24,.57)).r;
  return .61*cloudlet+.39*texture(brushMap,q*vec2(.65,2.7)+.04*cloudlet).r;
}
vec3 foothills(vec3 base,float fall,float layer,vec2 stone){
  float relief=stone.x+.43*(stone.y-.5);
  float sunward=smoothstep(.43,.63,relief);
  vec3 slope=mix(vec3(.69,.77,.94),vec3(1.26,1.16,1.),sunward);
  vec3 c=base*mix(vec3(1.),slope,.3+.13*layer);
  float ledge=1.-smoothstep(.0,.029,fall+.019*(stone.y-.5));
  c+=vec3(.117,.102,.084)*ledge+vec3(.037,.058,.061)*smoothstep(.02,.097,fall);
  float valley=smoothstep(.009,.073,fall+.017*(stone.x-.5))*(.39-.08*layer);
  vec3 mist=mix(air,vec3(.98,.84,.68),(.26+warmth*.35)*(1.-darkness));
  return mix(c*sunlight,mist,valley);
}
vec2 slopes(vec2 p){
  vec2 q=vec2(p.x+.55*p.y,p.y-.13*p.x);
  float rock=texture(brushMap,q*vec2(.16,.074)).r;
  float scrub=texture(brushMap,p*vec2(1.28,.63)+.03*rock).r;
  return vec2(rock,scrub);
}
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
  float twinkle=.78+.22*sin(clock*2.1+rand(cell)*19.);
  return mix(vec3(.63,.79,1.),vec3(1.,.79,.49),rand(cell+11.))*flare*step(.66,rare)*twinkle;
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
vec3 birds(vec3 c,vec2 p){
  for(int i=0;i<3;i++){
    float f=float(i);
    vec2 b=p-vec2(fract(clock*.011+f*.37)*1.6-.8,.2+.07*f+.012*sin(clock*.7+f*3.));
    float flap=.5+.5*sin(clock*5.+f*2.);
    float wing=abs(b.y-abs(b.x)*(.55-.5*flap)+.0015);
    float mark=(1.-smoothstep(.0008,.0022,wing))*(1.-smoothstep(.006,.008,abs(b.x)));
    c=mix(c,vec3(.17,.2,.26),mark*(1.-smoothstep(.2,.5,darkness)));
  }
  return c;
}
vec3 townHorizon(vec3 c,vec2 p){
  c=mix(c,air,.38*(1.-smoothstep(-.068,.037,p.y)));
  if(p.y<-.025 || p.y>.093)return c;
  for(int i=0;i<3;i++){
    float k=float(i);
    float x=p.x-(i==0?-.243:i==1?-.097:.212);
    float h=(p.y+.023-.008*k)/(.081+.017*mod(k+1.,2.));
    if(h<0. || h>1. || abs(x)>.05)continue;
    float t=h*5.-clock*.39+17.*k;
    x-=h*(.018+.012*sin(t*1.8));
    float w=.003+.012*h;
    float curl=noise(vec2(x/w,t));
    float veil=.68*curl+.32*noise(vec2(2.*x/w+curl,t*2.13));
    float smoke=(1.-smoothstep(.0,1.,abs(x)/w))*smoothstep(.0,.13,h)*(1.-smoothstep(.31,1.,h));
    c=mix(c,mix(air,vec3(.99,.91,.8),.56*(1.-darkness)),smoke*(.08+.25*veil));
  }
  return c;
}
vec3 highlands(vec2 p){
  float h=smoothstep(-.075,.38,p.y);
  vec3 c=mix(vec3(1.,.817,.603),vec3(.174,.561,.731),h);
  vec2 wind=vec2(clock*.014,0.);
  float fog=cloud((p+wind)*vec2(4.5,12.7)+.44*cloud(p*11.))+.19*(skyBrush(p)-.5);
  c=mix(c,mix(vec3(.94,.75,.657),vec3(1.,.977,.86),smoothstep(.51,.593,fog)),
    smoothstep(.47,.495,fog)*(.92-.55*h));
  c=birds(skyLight(c,p,59.,length(p-vec2(-.154,.204)),.046),p);
  vec2 stone=slopes(p);
  for(int i=0;i<4;i++){
    float f=float(i);
    float ridge=.115-.052*f+.25*(cloud(vec2(p.x*5.+f*13.,8.))-.45);
    ridge+=.013*(stone.y-.5);
    if(p.y<ridge) {
      vec3 tree=mix(vec3(.455,.61,.693),vec3(.06,.295,.288),f/3.);
      c=foothills(tree,ridge-p.y,f,stone);
    }
  }
  return townHorizon(c,p);
}
vec3 aegean(vec2 p) {
  float h=max(p.y,0.);
  vec2 q=vec2((p.x+clock*.014)*3.,p.y*9.);
  float veil=cloud(q);
  vec3 c=mix(vec3(1.,.823,.59),vec3(.315,.72,.85),smoothstep(.0,.205,h));
  c=mix(c,vec3(.102,.37,.67),smoothstep(.12,.45,h));
  float w=cloud(q+vec2(.21,.06)+veil*.73)+.19*(skyBrush(p)-.5);
  c=mix(c,mix(vec3(.82,.78,.78),vec3(1.,.96,.842),smoothstep(.48,.59,w)),
      smoothstep(.486,.522,w)*(.85-.54*smoothstep(.18,.35,h)));
  c=birds(skyLight(c,p,79.,length(p-vec2(.192,.17)),.031),p);
  vec2 stone=slopes(p);
  for(int i=0;i<3;i++){
    float f=float(i);
    float ridge=.098-.047*f+.18*(cloud(vec2(p.x*6.+f*4.,f+21.))-.41);
    vec3 coast=mix(vec3(.51,.619,.736),vec3(.176,.39,.47),f*.46);
    ridge+=.009*(stone.y-.5);
    if(p.y<ridge) c=foothills(coast,ridge-p.y,f,stone);
  }
  c=townHorizon(c,p);
  float swell=clock*.45;
  float foam=texture(brushMap,p*vec2(.42,3.8)+vec2(swell*.02,0.)).r;
  if(p.y<-.062) {
    float sunpath=exp(-6.*abs(p.x-.19))*(.85+.15*sin(swell*3.+p.y*300.));
    float waves=noise(p*vec2(36.,460.)+vec2(swell,swell*.6));
    vec3 sea=mix(water,vec3(.185,.775,.756)*sunlight,.65*smoothstep(.069,.22,-p.y));
    sea+=vec3(.9,.72,.46)*sunlight*(sunpath*(.23+.55*foam)+.35*smoothstep(.66,.84,.62*waves+.38*foam));
    c=mix(c,sea*(.8+.4*foam),smoothstep(.062,.074,-p.y));
  }
  return c;
}
`;
