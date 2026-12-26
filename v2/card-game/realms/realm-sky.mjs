export const realmSky = `
float skyBrush(vec2 p){
  vec2 q=vec2(p.x,p.y+.019*sin(p.x*17.+p.y*21.));
  float cloudlet=texture(brushMap,q*vec2(.24,.57)).r;
  return .61*cloudlet+.39*texture(brushMap,q*vec2(.65,2.7)+.04*cloudlet).r;
}
vec3 foothills(vec3 base,float fall,float layer,vec2 stone){
  float knife=stone.x+.27*(stone.y-.5);
  float face=smoothstep(.47,.55,knife);
  float light=1.-smoothstep(.002,.07,fall+.049*(.54-knife));
  vec3 shade=base*vec3(.752,.856,.976)+vec3(.021,.026,.047);
  vec3 rock=mix(shade,base*vec3(1.14,1.08,.97),.77*face+.23*stone.y);
  vec3 crest=mix(vec3(1.,.88,.73),vec3(.86,.65,.29),.31*layer);
  float broken=smoothstep(.52,.62,knife+.26*light);
  rock=mix(rock,crest,light*broken*(.49-.135*layer));
  float valley=smoothstep(.02,.102,fall+.03*(stone.y-.5))*(.64-.12*layer);
  vec3 mist=mix(air,vec3(1.,.85,.657),(.44+warmth*.38)*(1.-darkness));
  return mix(rock*sunlight,mist,valley);
}
vec2 slopes(vec2 p){
  vec2 q=vec2(p.x-.77*p.y,p.y+.26*p.x);
  float rock=texture(brushMap,q*vec2(.114,.057)).r;
  float scrub=texture(brushMap,q*vec2(.64,.17)+.022*rock).r;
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
  return nightSky(sky,p,darkness)+sun*((.49-.33*darkness)*exp(-d*9.)+1.-smoothstep(radius,radius+.002,d));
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
vec3 daybreak(vec2 p,bool alpine){
  vec2 wind=p+vec2(clock*.007,0.);
  float dab=skyBrush(wind)-.5;
  float rise=smoothstep(.041,.266,p.y+.019*dab);
  vec3 low=alpine?vec3(1.,.72,.523):vec3(1.,.797,.496);
  vec3 high=alpine?vec3(.117,.416,.606):vec3(.108,.361,.653);
  vec3 c=mix(low,mix(vec3(.32,.739,.827),high,smoothstep(.14,.42,p.y)),rise);
  vec2 arc=vec2(wind.x,wind.y+.031*sin(9.*wind.x+3.*p.y)+.008*dab);
  float billow=cloud(arc*vec2(3.,10.5));
  float streak=cloud(arc*vec2(6.,38.)+.52*billow);
  float paint=.72*billow+.28*streak+.094*dab;
  vec3 pearl=mix(vec3(.73,.663,.767),vec3(1.,.774,.604),.84-.68*rise);
  pearl=mix(pearl,vec3(1.,.959,.79),smoothstep(.497,.614,paint));
  c=mix(c,pearl,smoothstep(.478,.541,paint)*(.98-.29*rise));
  return c+vec3(.052,.049,.041)*(dab+.67*(streak-.5));
}
vec3 highlands(vec2 p){
  vec3 c=daybreak(p,true);
  c=birds(skyLight(c,p,59.,length(p-vec2(-.154,.204)),.046),p);
  vec2 stone=slopes(p);
  for(int i=0;i<4;i++){
    float f=float(i);
    float ridge=.131-.054*f+.291*(cloud(vec2(p.x*5.+f*13.,8.))-.45);
    ridge+=.013*(stone.y-.5);
    if(p.y<ridge) {
      vec3 tree=mix(vec3(.53,.649,.766),vec3(.04,.265,.267),f/3.);
      c=foothills(tree,ridge-p.y,f,stone);
    }
  }
  return townHorizon(c,p);
}
vec3 sallow(vec2 p){
  float dab=skyBrush(p+vec2(clock*.004,0.))-.5;
  float bank=cloud(vec2(p.x*2.4+dab*.4,p.y*13.));
  vec3 c=mix(vec3(.94,.93,.8),vec3(.74,.79,.73),smoothstep(.04,.4,p.y+.05*dab));
  c=mix(c,vec3(.64,.69,.66),.65*smoothstep(.46,.68,bank));
  c=mix(c,vec3(.97,.97,.88),.45*smoothstep(.52,.3,bank)*smoothstep(.02,.12,p.y));
  c=mix(c,vec3(1.,.73,.5),.5*smoothstep(.1,.42,warmth));
  c=mix(c,vec3(.13,.15,.2),.8*darkness);
  for(int i=0;i<3;i++){
    float f=float(i);
    float ridge=.094-.04*f+.13*(cloud(vec2(p.x*7.+f*9.,3.))-.45)+.02*(noise(vec2(p.x*75.,f*5.))-.5);
    if(p.y<ridge){
      vec3 scrub=mix(vec3(.57,.62,.54),vec3(.24,.3,.25),f*.5)*(.93+.14*noise(p*vec2(130.,60.)));
      float low=smoothstep(.01,.09,ridge-p.y);
      c=mix(scrub*sunlight,c,.5*low*(1.-.6*darkness));
    }
  }
  return c;
}
vec3 aegean(vec2 p) {
  vec3 c=daybreak(p,false);
  c=birds(skyLight(c,p,79.,length(p-vec2(.192,.17)),.031),p);
  vec2 stone=slopes(p);
  for(int i=0;i<3;i++){
    float f=float(i);
    float ridge=.115-.047*f+.198*(cloud(vec2(p.x*6.+f*4.,f+21.))-.41);
    vec3 coast=mix(vec3(.494,.594,.765),vec3(.089,.33,.386),f*.46);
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
