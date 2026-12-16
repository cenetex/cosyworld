// Thebes. Coordinates are in metres. Use local coordinates only for the
// motifs that follow a single face (fluting, banners, borders, leaves).
float patina(vec2 q){
  return .53*noise(q)+.3*noise(q*2.39)+.17*noise(q*5.21);
}
float band(float x,float width,float aa){
  return 1.-smoothstep(width,width+aa,abs(x));
}
bool shorelineStone(int mat){
  return (mat>=8 && mat<=11) || mat==15 || mat==23;
}
vec3 coastalSky(vec3 sky,vec2 q,float size){
  float haze=goldenHour()*(1.-smoothstep(5.,15.,q.y));
  sky=mix(sky,vec3(1.,.69,.39),.52*haze);
  if(night<.75 && q.y>8. && q.y<13.){
    float aa=clamp(.6*size,.02,.15);
    for(int i=0;i<3;i++){
      float k=float(i),phase=tm*.64+2.3*k;
      float x=mod(q.x+31.-tm*1.15-1.53*k,47.)-23.5;
      float y=q.y-10.1-.44*k-.47*sin(phase)-.12*x;
      float wing=abs(x)/(.49-.065*k);
      float arch=(.12+.037*sin(phase*3.1))*wing*(2.-wing);
      float bird=band(y-arch,.022,aa)*band(wing,.81,.19);
      sky=mix(sky,vec3(.17,.23,.3),bird*.64*(1.-smoothstep(.18,.75,night)));
    }
  }
  return sky;
}
vec3 ridge(vec2 q,float size){
  // Three receding ridgelines. The high peaks turn blue in the haze.
  float thread=patina(vec2(q.x*.081,2.3));
  float crest=3.9+6.75*thread+.66*patina(q*.75);
  float cloud=patina(q*vec2(.068,.23)+vec2(tm*.007,0.));
  vec3 sky=mix(vec3(1.,.867,.687),vec3(.24,.628,.89),smoothstep(4.8,12.6,q.y));
  sky=mix(sky,vec3(1.,.959,.843),.71*smoothstep(.52,.73,cloud));
  float stars=step(.997,hash(floor(q*13.)))*band(length(fract(q*13.)-.5),.08,.26);
  sky=mix(sky,vec3(.069,.125,.239)+.44*stars,night);
  float rock=patina(q*vec2(1.25,.43)+q.y*.33);
  vec3 far=mix(vec3(.255,.309,.536),vec3(.863,.694,.572),smoothstep(.43,.6,rock));
  far+=vec3(.23,.195,.128)*smoothstep(crest-1.4,crest,q.y)*smoothstep(.45,.63,rock);
  float hill=.8+6.6*patina(vec2(.109*q.x,5.2))+.66*rock;
  float brush=patina(q*vec2(3.4,1.5));
  vec3 mid=mix(vec3(.096,.304,.362),vec3(.679,.601,.326),smoothstep(.44,.58,.65*brush+.35*rock));
  float grove=.79+3.1*patina(vec2(q.x*.19,1.5))+.73*brush;
  vec3 near=mix(vec3(.059,.225,.247),vec3(.747,.625,.214),smoothstep(.432,.597,brush));
  vec3 mist=mix(air.rgb,vec3(1.,.89,.73),.37*(1.-night));
  float veil=(.44+.29*cloud)*(1.-.7*night);
  far=mix(far,mist,veil*(1.-smoothstep(.0,2.6,q.y-hill)));
  mid=mix(mid,mist,.72*veil*(1.-smoothstep(.0,1.7,q.y-grove)));
  vec3 land=mix(near,mid,smoothstep(grove-.1,grove,q.y));
  land=mix(land,far,smoothstep(hill-.08,hill,q.y));
  land*=sunlight;
  land=mix(land,vec3(1.,.68,.42),.38*goldenHour()*smoothstep(crest-4.,crest,q.y));
  return mix(land,coastalSky(sky,q,size),smoothstep(crest-.08,crest,q.y));
}
vec3 blocks(vec2 q,vec3 color,float grit,float weather,float aa,bool paving){
  vec2 a=q+(.014+.027*grit)*(weather-.5);
  a.x+=.5*mod(floor(a.y),2.);
  vec2 seam=.5-abs(fract(a)-.5);
  float edge=min(seam.x,seam.y);
  float crack=band(edge,.004+grit*.006,aa);
  float bevel=band(edge-.019,.008,aa);
  vec2 tile=floor(a);
  float fleck=hash(tile+15.);
  vec2 face=fract(a)-.5;
  float worn=smoothstep(.32,.5,length(face)*.76+.09*weather);
  vec3 stone=color*(.91+.19*hash(tile)+.22*(weather-.5));
  stone*=1.-.12*worn*fleck;
  float lip=(seam.x<seam.y?face.x:-face.y)*1.98;
  stone*=1.+.14*lip*bevel;
  if(paving)stone*=1.+vec3(.09,.022,-.085)*(hash(floor(a)+13.)-.5);
  stone+=vec3(.098,.083,.061)*bevel*(1.-crack);
  return mix(stone,stone*vec3(.74,.71,.73),crack);
}
// A repeating stepped key between bronze rails.
float keyPattern(vec2 uv){
  vec2 q=vec2(fract(uv.x),uv.y);
  float rail=band(abs(q.y-.5)-.423,.031,.012);
  vec2 cell=floor(vec2(q.x*8.,(q.y-.5)*9.+3.5));
  float line=0.;
  if(cell.y==1. || cell.y==5.) line=step(1.,cell.x);
  if(cell.x==1. && cell.y>0. && cell.y<6.) line=1.;
  if(cell.y==3. && cell.x>=3.) line=1.;
  if(cell.x==3. && cell.y==4.) line=1.;
  if(cell.x==7. && cell.y==2.) line=1.;
  return max(rail,line);
}
vec3 thebanSurface(int mat,vec3 n,vec3 dye,vec2 q,float size){
  vec3 at=p+anchor;
  if(mat==20) return ridge(vec2(at.x,p.y)/3.,size/3.);
  vec3 axis=abs(n);
  float aa=clamp(size,.005,.045);
  float detail=(1.-smoothstep(.009,.042,size))*(1.-smoothstep(7.,12.,distance(p,camera.xyz)));
  bool fine=detail>.001;
  float grit=fine?mix(.5,noise(q*63.),detail):.5;
  float weather=patina(q*2.7);
  vec3 c=dye;
  if(mat==9 || mat==10){
    bool ground=mat==9;
    vec2 cell=ground?q*vec2(1.08,1.67):q*vec2(1.21,2.51);
    c=mix(c,blocks(cell,c,grit,weather,aa,ground),ground?.60:.80);
    if(ground && fine){
      float vein=patina(q*vec2(.85,2.86)+weather*.36);
      c*=mix(1.,.91+.16*vein-.104*band(vein-.49,.004,.019),detail);
    }
  }else if(mat==8 || mat==23 || mat==11){
    float vein=patina(vec2(q.x+q.y*.65,q.y*2.)+.56*weather);
    c*=.91+.17*vein;
    if(mat==11)c*=.72+.28*smoothstep(0.,.24,st.y);
    if(mat!=11)c*=1.-.17*band(vein-.446,.005,.015);
    if(mat==23 && axis.y<.6){
      float flute=abs(sin(st.x*6.283185));
      c*=.75+.3*flute+.19*band(flute-.22,.065,.12);
      c*=.82+.18*smoothstep(.0,.14,min(st.y,1.-st.y));
    }
  }else if(mat==12){
    float grain=fine?mix(.5,patina(vec2(q.x*19.+weather*.72,q.y*1.86)),detail):.5;
    float knots=band(grain-.41,.013,.04);
    c*=.64+.58*grain+.18*weather+detail*(.083*sin(grain*29.)-.119*knots);
  }else if(mat==13){
    float lip=band(st.y-.13,.049,.016)+band(st.y-.25,.014,.012);
    c=mix(c,vec3(.167,.111,.119),.91*lip);
  }else if(mat==14){
    float leaves=patina(at.xy*vec2(8.,4.)+at.z*2.7);
    float needle=fine?mix(.5,noise(at.xy*vec2(34.,21.)+at.z*11.),detail):.5;
    if(.71*leaves+.29*needle<.255)discard;
    c=mix(c*vec3(.29,.45,.688),c*vec3(1.64,1.323,.734),smoothstep(.383,.617,leaves));
    c*=.83+.39*needle;
    c+=vec3(.145,.108,.024)*smoothstep(.66,.86,leaves+.28*(needle-.5));
  }else if(mat==15){
    float face=patina(vec2(q.x-.59*q.y,q.y)*vec2(2.,.713)+weather*.33);
    float blade=smoothstep(.462,.539,.34*weather+.66*face);
    c*=mix(vec3(.702,.716,.96),vec3(1.16,1.031,.841),blade);
    c+=vec3(.194,.159,.13)*smoothstep(.608,.756,face+.18*(weather-.5));
    c=mix(c,vec3(.219,.329,.237),.69*smoothstep(.609,.716,weather));
  }else if(mat==16 || mat==21){
    vec2 drift=vec2(at.x-.29*at.z,at.z+.29*at.x);
    float sweep=noise(drift*vec2(.27,.57));
    drift.y+=.518*sweep+.145*weather;
    float field=noise(drift*vec2(.81,2.27));
    float grit2=fine?mix(.5,noise(drift*vec2(3.2,15.)),detail):.5;
    float tuft=fine?noise(drift*vec2(11.,42.)+.44*weather):.5;
    float mottle=.49*sweep+.27*field+.17*grit2+.07*tuft;
    vec3 grass=vec3(.59,.592,.25);
    if(mat==21 && st.x<0.)grass=c;
    float shadow=1.-smoothstep(.321,.459,mottle);
    float sun=smoothstep(.485,.615,mottle);
    vec3 cool=grass*vec3(.347,.63,.898)+vec3(.041,.049,.066);
    vec3 warm=grass*vec3(1.129,1.034,.841)+vec3(.057,.022,.024);
    grass=mix(mix(grass,cool,shadow),warm,sun);
    float bristle=smoothstep(.583,.691,.67*grit2+.33*tuft+.21*(field-.5));
    grass+=vec3(.226,.178,.068)*bristle*(1.-shadow)*detail;
    grass*=.89+.218*field+detail*.17*(tuft-.5);
    float edge=abs(st.y-.5)*2.+.48*(weather-.5)+.16*(grit2-.5);
    float verge=mat==21?1.:smoothstep(.47,.94,edge);
    float pebble=smoothstep(.823,.907,grit2);
    vec3 dirt=c*(.74+.33*weather+.23*grit2+.14*pebble);
    c=mix(dirt,grass,verge);
    c+=.09*pebble;
  }else if(mat==17){
    vec2 tile=q*vec2(5.4,3.1);
    float tileLight=.73+.29*abs(sin(tile.x*3.14159))+.19*hash(floor(tile));
    c*=mix(.99,tileLight*(.68+.32*smoothstep(.0,.14,fract(tile.y))),detail);
  }else if(mat==18){
    float key=axis.y>.62?0.:keyPattern(vec2(q.x*1.74,st.y));
    c=mix(c,vec3(.99,.784,.374),.94*key);
  }else if(mat==19){
    vec2 a=abs(st-.5);
    float trim=band(a.x-.416,.019,.009)+band(a.y-.459,.006,.004);
    vec2 b=vec2(a.x,fract(8.*st.y+1.-a.x*1.94)-.5);
    float leaf=1.-smoothstep(.84,1.,length((b-vec2(.145,0.))/vec2(.144,.238)));
    c=mix(c,vec3(.995,.755,.32),sat(trim+leaf*step(a.y,.35)));
    float billow=sin(2.1*tm+1.7*at.x+.55*at.z-3.*st.y);
    c*=.9+.11*sin(17.*st.x+.88*st.y*billow);
  }else if(mat==22){
    c*=1.15-.54*st.y;
  }else if(mat==24){
    // Round bronze door bosses with a hammered rim.
    vec2 v=(st-.5)*2.;
    float r=length(v);
    if(r>1.)discard;
    c=vec3(.92,.521,.172)*(.64-.31*v.x-.23*v.y+.44*band(r-.83,.032,.024));
  }
  c*=.955+.09*grit+.089*(weather-.5);
  const vec3 sun=vec3(-.513844932,.730623263,.449614316);
  float lam=sat(dot(n,sun));
  lam=mix(lam,.5*smoothstep(.12,.3,lam)+.5*smoothstep(.55,.72,lam),.55);
  float key=.61+.55*lam;
  c*=mix(vec3(.97,.98,1.03),vec3(1.04,1.,.95),lam*(1.-night));
  if(axis.y>.62 && (mat==9 || mat==16 || mat==21)){
    float canopy=patina(q*.48+vec2(tm*.009,0.));
    float mottled=smoothstep(.53,.74,canopy+.095*weather);
    c*=mix(vec3(1.),vec3(.58,.693,.914),mottled*(mat==9?.23:1.)*(1.-night));
  }
  c*=sunlight*mix(key,.83+.28*key,night);
  return c;
}
