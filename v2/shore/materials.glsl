float grit(vec2 p){
  return .47*noise(p*5.5)+.31*noise(p*19.)+.22*noise(p*72.);
}
vec3 slate(vec2 uv,float grain){
  vec2 tile=uv*vec2(1.9,3.76);
  tile.x+=floor(tile.y)*.5;
  vec2 d=abs(fract(tile)-.5);
  float bevel=min(.5-d.x,.5-d.y)+.034*(grain-.5);
  float id=hash(floor(tile));
  vec3 stone=mix(vec3(.065,.059,.076),vec3(.146,.112,.088),id);
  float lip=stroke(fract(tile.y)-.941,.009,.015)*smoothstep(.0,.05,bevel);
  stone*=.42+.83*grain+.26*id+.33*lip;
  return mix(vec3(.015,.013,.018),stone,smoothstep(.003,.056,bevel));
}
vec3 lamplight(vec3 p,vec3 n,vec3 ray,vec3 loc,float power,float gloss) {
  vec3 delta=loc-p;
  float d=length(delta);
  vec3 dir=delta/max(d,.001);
  float diffuse=max(0.,dot(dir,n));
  float spec=pow(sat(dot(dir,reflect(ray,n))),mix(16.,70.,gloss));
  return amber*power*(.18+diffuse+.13*gloss+gloss*spec*5.8)/(.47+d*d);
}
float platformWindows(vec3 p, vec3 ray, float grain, float curl) {
  float distanceToWall=p.x+8.27;
  if(distanceToWall<0. || p.z< -4.31) return 0.;
  float along=abs(fract(p.z*.83)-.5);
  float spill=(.073+.043*(1.-smoothstep(.26,.49,along))) /
              (1.+distanceToWall*distanceToWall*1.81);
  if(ray.x<-.04) {
    vec2 glass=p.zy+vec2(ray.z,-ray.y)*(distanceToWall/-ray.x);
    glass+=vec2(.57*(grain-.5),.92*(curl-.5));
    float pane=abs(fract(glass.x*.83)-.5);
    float side=1.-smoothstep(1.62,2.16,abs(glass.x+2.11));
    float lit=(1.-smoothstep(.61,1.,abs(glass.y-2.15))) * side;
    lit*=.37+.63*(1.-smoothstep(.32,.46,pane))*smoothstep(.0,.1,pane);
    spill+=.155*lit*(.44+.78*curl);
  }
  return spill;
}
// Reflect the rear windows across the wet paving without a second march.
// Vertical blur stretches the highlights over the uneven stone.
float windowGlints(vec3 p, vec3 ray, float grain, float streak) {
  if(ray.z>-.25 || ray.y>=0.)return 0.;
  vec2 wall=p.xy+vec2(ray.x,-ray.y)*((p.z+7.62)/-ray.z);
  wall+=vec2(.78*(streak-.5),1.07*(grain-.5));
  vec2 light=wall-vec2(-9.46,2.58);
  vec2 fan=wall-vec2(-10.96,2.12);
  vec2 panes=wall-vec2(-12.48,1.86);
  float shine=.41*exp(-dot(light*light,vec2(6.8,.62)));
  shine+=.14*exp(-dot(fan*fan,vec2(6.2,1.38)));
  shine+=.24*exp(-dot(panes*panes,vec2(4.1,.71)));
  return 2.32*shine*sat(.68+2.2*(streak-.5));
}
// A soft shadow tapers away from each standing mark. Project towards the
// camera from the moonlit bank and away from the nearest warm key light.
float footprint(vec2 p, vec4 shoe){
  float c=cos(shoe.w),s=sin(shoe.w);
  vec2 offset=mat2(c,s,-s,c)*(p-shoe.xy);
  vec2 uv=offset/(vec2(.094,.169)+.42*shoe.z);
  return exp(-dot(uv,uv)-11.*shoe.z);
}
float castShade(vec3 p,vec4 actor,vec3 keyLight,int i) {
  if(actor.w<=0. || abs(p.y-actor.y)>.34) return 0.;
  vec2 d=p.xz-actor.xz;
  if(dot(d,d)>6.25)return 0.;
  vec2 away=actor.xz-keyLight.xz;
  float range=max(.01,length(away));
  vec2 direction=mix(away/range,vec2(-.42,.91),smoothstep(1.8,5.5,range));
  vec2 axis=direction*actor.w*.87;
  float along=sat(dot(d,axis)/max(.01,dot(axis,axis)));
  vec2 side=d-along*axis;
  float width=.072+.24*along;
  float soft=exp(-dot(side,side)/width)*(1.-.87*along);
  float plant=max(footprint(p.xz,soles[i]),footprint(p.xz,soles[i+1]));
  float base=.41*soft+.29*exp(-dot(d,d)*8.);
  return (base+(.97-base)*plant)*(1.-smoothstep(.08,.27,abs(p.y-actor.y)));
}
vec3 surface(vec3 p, vec3 ray, float m) {
  vec3 n=norm(p);
  vec2 face=abs(n.y)>.68?p.xz:vec2(abs(n.x)>.7?p.z:p.x,p.y);
  float grain=grit(face);
  float curl=noise(face*vec2(1.93,24.)+grain*1.2);
  vec3 cedar=vec3(.132,.056,.027)*(.48+.73*grain+.34*curl);
  vec3 dark=vec3(.041,.024,.021)*(.34+grain+.48*curl);
  vec3 gilt=vec3(.324,.154,.046);
  vec3 albedo=dark;
  float gloss=.08;
  vec3 em=vec3(0.);
  float y=p.y;
  if(m<1.5){
    float edge=bank(p.xz);
    float rough=fbm(p.xz*1.64);
    float micro=hash(floor(p.xz*104.));
    float trail=railPath(p.xz)+.54*(rough-.5);
    float onPath=1.-smoothstep(.94,1.57,trail);
    float sideLane=1.-smoothstep(.61,1.31,abs(p.z-.48)+.56*(rough-.5));
    if(p.x< -5.23 && p.x> -11.8) onPath=max(onPath,sideLane);
    float wet=1.-smoothstep(.26,1.26,edge+.3*(grain-.5));
    float worn=onPath*smoothstep(.14,.61,rough*.38+grain*.32+.3*onPath);
    float clump=noise(p.xz*3.73+vec2(.27*grain,.6*rough));
    float blades=noise(p.xz*vec2(74.,32.)+vec2(3.7*clump+1.6*grain,1.23*curl));
    vec3 earth=mix(vec3(.058,.041,.033),vec3(.207,.129,.077),worn);
    float grass=smoothstep(.286,.58,rough*.62+.38*clump+.26*(grain-.5)-.33*worn);
    vec3 moss=mix(vec3(.014,.042,.036),vec3(.074,.084,.043),clump);
    moss+=vec3(.083,.064,.038)*smoothstep(.53,.95,blades)*smoothstep(.23,.76,clump);
    albedo=mix(earth,moss,grass);
    vec2 scatter=p.xz*vec2(8.9,9.3)+vec2(rough*.58,.86*clump);
    vec2 id=floor(scatter);
    float seed=hash(id);
    vec2 chip=fract(scatter)-.5-.436*(vec2(hash(id+31.),hash(id-13.))-.5);
    chip.x+=chip.y*(seed-.5)*.89;
    float pebble=length(chip*vec2(1.36-.48*seed,1.16))-.029-.16*seed-.17*(blades-.5);
    float cover=smoothstep(.39,.65,clump*.4+hash(id+5.)*.6)*(.78-.29*grass);
    albedo*=1.-.54*cover*(1.-smoothstep(.0,.11,pebble));
    vec3 stone=mix(vec3(.068,.064,.065),vec3(.173,.139,.12),curl);
    albedo=mix(albedo,stone*(.64+grain-2.6*chip.y),cover*(1.-smoothstep(-.03,.039,pebble)));
    albedo*=.22+grain*.82+.17*micro+.22*clump+.15*rough+.16*blades;
    albedo*=1.-.56*wet;
    gloss=.047+.61*wet+.28*smoothstep(.52,.72,grain+.34*(clump-.5));
    if(p.x< -7.12 && p.z<1.3 && paths.y>.5){
      float garden=smoothstep(2.32,3.36,abs(p.x-yardX)+rough*.77);
      vec3 paving=slate(p.xz,grain);
      float damp=smoothstep(.34,.63,.53*rough+.47*grain);
      albedo=mix(paving*(.89-.41*damp),albedo,garden);
      float wetStone=(1.-garden)*smoothstep(.016,.069,paving.r)*(.27+.69*damp);
      em+=amber*windowGlints(p,ray,grain,curl)*wetStone;
      gloss=mix(.31+.58*damp,gloss,garden);
      albedo+=vec3(.05,.029,.012)*smoothstep(.6,.84,blades)*smoothstep(.57,.81,rough);
    }
    if(p.z< -4.27 && abs(p.x+4.15)<1.27 && scene.z>.5) {
      float tie=abs(fract(p.z*2.7)-.5);
      albedo=abs(p.x+4.15)<.89 && tie<.213 ? cedar*.54 : vec3(.109,.097,.103)*(.1+micro);
    }
    if(abs(scene.w)>.5){
      float path=abs(trail-.87);
      if(scene.w<0.&&camera.x< -7. || scene.w>0. && camera.x< -4.8)
        path=abs(abs(p.z-.48)-.63);
      em+=amber*.055*exp(-9.*path)*(.57+.43*sin(tm*3.+p.x*3.*scene.w));
    }
    n=normalize(n+vec3(grain-.5,0.,curl-.5)*.21);
  } else if(m<2.5) {
    float row=floor(p.z*3.4);
    vec2 uv=vec2(p.x*.37+hash(vec2(row,17.)),p.z*3.4);
    vec2 f=fract(uv);
    vec2 joinery=min(f,1.-f);
    float gap=min(joinery.x*8.,joinery.y);
    float timber=hash(floor(uv));
    vec2 center=.19+.62*vec2(timber,hash(floor(uv)+8.));
    vec2 knot=(f-center)*vec2(16.,5.2);
    float radius=dot(knot,knot);
    float burl=exp(-radius)*smoothstep(.21,.52,timber);
    float streak=noise(vec2(p.x*2.35,p.z*62.+1.21*curl+burl*3.4));
    float fibre=sin(p.z*163.+6.2*curl+14.*timber+11.*burl);
    float board=smoothstep(.007,.048,gap+.018*(grain-.5));
    float damp=smoothstep(.32,.67,noise(p.xz*1.61)*.62+.27*grain+.11*timber);
    albedo=cedar*(.55+.59*timber)*(.34+.66*board)*(.73+.52*streak+.086*fibre);
    albedo*=1.-.52*burl-.18*damp;
    albedo+=vec3(.056,.028,.013)*stroke(f.y-.051,.007,.011)*grain;
    vec2 stud=vec2(9.*joinery.x-.174,joinery.y-.18);
    if(dot(stud,stud)<.0022) albedo=gilt*(.11+.39*grain);
    if(p.z< -4.18 || p.x< -8.5)albedo*=.59;
    gloss=(.4+.24*grain+.36*damp)*board;
    if(n.y>.9 && ray.y<0.){
      vec3 bounce=reflect(ray,normalize(n+vec3(.13*(grain-.5),0.,.21*(curl-.5))));
      float glint=pow(sat(dot(bounce,normalize(vec3(-5.69,2.25,-5.)-p))),48.);
      float spill=platformWindows(p,ray,grain,streak);
      float sheen=(.47+.79*damp)*(.31+.97*streak);
      em+=amber*(.21*glint*timber+spill)*board*sheen;
      vec2 bench=max(abs(p.xz-vec2(-7.48,-3.52))-vec2(.8,.24),0.);
      float shade=1.-.57*exp(-12.*dot(bench,bench));
      albedo*=shade;
      em*=shade;
    }
    n=normalize(n+vec3(.041*(grain-.5),0.,.123*(streak-.5)));
  } else if(m<3.5) {
    float line=abs(fract(face.x*4.)-.5);
    albedo=mix(cedar*.47,dark,step(.455,line));
    if(n.x<-.8 && p.z> -4.56){
      // Timber braces, shaded plaster bays and ivy on the courtyard side.
      vec2 bay=vec2(abs(fract((p.z+.06)*.64)-.5),y-1.82);
      float brace=abs(bay.x+.58*bay.y-.88);
      if(bay.x<.446 && abs(bay.y)<.97 && brace>.065)
        albedo=vec3(.174,.109,.063)*(.13+grain*.89);
      else albedo=dark*(.54+curl*.51);
      vec2 leaves=face*vec2(16.,19.);
      leaves.x+=.5*floor(leaves.y)+.62*curl;
      leaves.y+=.87*grain;
      float leaf=hash(floor(leaves));
      vec2 offset=fract(leaves)-.5;
      offset.y+=offset.x*(leaf-.5)*1.6;
      float vine=noise(face*vec2(3.14,.84))+.53*(leaf-.5)+.27*(grain-.5);
      float width=.32+.15*leaf-.53*abs(offset.y);
      if(vine>.61 && abs(offset.x)<width && y<2.91)
        albedo=vec3(.043,.079,.024)*(.25+grain+.67*offset.y+.45*step(0.,offset.x));
    }
    if(y>1.63&&y<2.81&&p.z< -4.6&&n.x>.1) {
      float pane=abs(fract(p.z*.65)-.5);
      if(pane<.37&&pane>.012&&abs(y-2.24)>.027)em=amber*.72*(.4+grain);
    }
    if(y>1.34&&y<2.97&&p.z> -4.05&&n.x>.1) {
      float pane=abs(fract(p.z*.83)-.5);
      if(pane<.39&&pane>.017&&abs(y-2.06)>.03)em=amber*.44*(.32+grain);
    }
  } else if(m<4.5) {
    float seam=min(abs(fract(p.x*4.8)-.5),abs(fract((p.z+p.y)*5.)-.5));
    albedo=n.y<-.5 ? dark:vec3(.048,.059,.084)*(.55+grain)*(.33+.67*smoothstep(.0,.061,seam));
    gloss=n.y>.4?.46:.11;
  } else if(m<5.5) {
    vec3 gap=abs(p-nextLamp(p));
    float x=min(gap.x,gap.z);
    em=amber*(x<.083&&gap.y<.157?3.91:.033);
    albedo=gilt*.3;
  } else if(m<6.5) {
    albedo=cedar*(n.y>.52?.74:.46);
    if(p.z< -4.03&&p.z> -4.36&&p.y>3.58&&p.y<4.14){
      float bar=abs(fract(p.x*2.27)-.5);
      if(bar<.454&&abs(p.y-3.85)>.025)em=vec3(.027,.042,.096)*(.3+grain);
    }
    if(p.z< -6.84&&p.z> -7.55&&p.x> -8.21&&y<2.39){
      vec2 log=face*vec2(4.8,5.3);
      log.x+=floor(log.y)*.5;
      float d=length(fract(log)-.5);
      albedo=d<.42?cedar*(1.4+.48*sin(d*42.)):dark*.49;
    }
  } else if(m<7.5){
    vec3 q=p-mirrorAt;
    float rim=abs(sin(atan(q.y*.535,q.x)*23.));
    albedo=gilt*(.21+.86*grain+.2*rim);
    em=amber*(.053+.085*rim)*(.43+grain);
    gloss=.97;
  } else if(m<8.5) {
    vec2 q=(p-mirrorAt).xy*vec2(1.,.535);
    float r=length(q);
    vec3 window=reflect(ray,n);
    window.y+=.095+.024*noise(q*6.+tm*.09);
    vec3 glass=woodland(sky(window),p,window,44.);
    if(paths.x>1.5){
      float current=fbm(q*4.7+tm*.118+vec2(0.,sin(q.x*7.4)*.51));
      em=glass*.57+vec3(.087,.28,.42)*current*current+vec3(.064,.28,.37)*exp(-abs(r-.702)*36.);
    } else em=glass*.33+vec3(.017,.025,.048)*(.23+grain);
    em+=vec3(.055,.093,.159)*pow(sat(1.-abs(q.x+.28-.61*q.y)),21.);
    albedo=vec3(.004);
  } else if(m<9.5) {
    vec2 q=abs(face-vec2(-7.52,2.36));
    if(q.x<.64&&q.y<.397){
      float ink=step(.46,hash(floor(face*vec2(41.,18.))))*step(.29,fract(y*18.));
      albedo=vec3(.19,.111,.059)*(.8+.36*grain)*(1.-ink*.52);
    }
  } else if(m<10.5) {
    albedo=vec3(.268,.232,.207)*(.4+grain);
    gloss=.88;
    if(n.y>.6)em+=vec3(.077,.092,.143);
  } else if(m<11.5){
    // Rear wall, timber framing, amber upper panes, clock and two distinct doors.
    albedo=vec3(.39,.25,.136)*(.24+grain*.94);
    float arc=length(vec2(p.x+10.96,max(0.,y-1.92)));
    float green=abs(p.x+9.45);
    float spacing=abs(fract((p.x+10.31)*.571)-.5);
    if(spacing>.466||y<.71||abs(y-3.22)<.079)albedo=dark;
    if(y>3.38&&abs(p.x+12.01)<.93){
      vec2 pane=abs(fract(face*vec2(2.51,3.1))-.5);
      albedo=cedar;
      if(max(pane.x,pane.y)<.435 && y<4.22-.56*abs(p.x+12.01))em=amber*(.29+.83*grain);
    }
    if(green<.574&&y<2.52){
      albedo=vec3(.035,.098,.065)*(.54+.68*grain);
      if(green>.492||y>2.43||y<.566)albedo=dark;
      if(y>1.81&&y<2.31&&green>.031&&green<.373)em=amber*(.58+grain);
      if(green<.389 && y<1.59&&abs(y-1.164)<.334)albedo*=.5;
      if(length(vec2(p.x+9.08,y-1.43))<.062)albedo=gilt;
    }
    if(arc<.603 && y>.44){
      albedo=cedar*(.65+.38*step(.056,abs(fract(p.x*7.)-.5)));
      vec2 fan=vec2(p.x+10.96,y-1.927);
      if(y>1.973&&arc<.491&&abs(cos(atan(fan.y,fan.x)*5.))>.146)em=amber*1.22;
      vec2 dial=vec2(p.x+10.96,y-1.628);
      float r=length(dial);
      if(r<.152)albedo=dark;
      if(r<.115) {
        float a=atan(dial.x,dial.y);
        float hour=paths.z*PI/6.;
        float hand=(abs(sin(a-hour))*r<.011&&cos(a-hour)>0.||abs(dial.x)<.006&&dial.y>0.)?0.:1.;
        em=vec3(.61,.374,.21)*hand;
      }
    }
    if(abs(p.x+12.55)<.342&&y>1.24&&y<2.39){
      albedo=dark;
      if(abs(p.x+12.55)>.02&&abs(fract(y*3.)-.5)<.439)em=amber*(.41+grain);
    }
    float ivy=fbm(face*vec2(3.56,1.99));
    if(ivy>.577&&y<2.91&&p.x< -11.68)albedo=vec3(.035,.071,.021)*(.41+curl);
  } else if(m<12.5) {
    albedo=slate(face,grain)*.87;
    gloss=.36;
  } else if(m<13.5){
    albedo=cedar*(.63+.61*smoothstep(.036,.091,fract(face.x*9.)));
    if(abs(fract(y*2.3)-.48)>.392)albedo=vec3(.042,.044,.053);
  }
  if(m>13.5) {
    vec3 q=abs(p-vec3(-9.46,2.764,-7.37));
    em=amber*(min(q.x,q.z)<.088?2.9:.06);
  }
  vec3 lamp=nextLamp(p);
  vec3 key=normalize(vec3(.27,.67,-.64));
  float moonlit=max(0.,dot(n,key));
  vec3 light=vec3(.226,.293,.469)*(.72+.56*max(n.y,0.)+.51*moonlit);
  light*=1.+.29*smoothstep(7.45,8.38,-p.x)*smoothstep(2.67,3.93,-p.z);
  if(scene.z>.5){
    float shade=1.;
    if(params.w>1.5&&distance(lamp,p)<4.2)
      shade=shadow(p+n*.012,normalize(lamp-p),max(.0,distance(lamp,p)-.29));
    vec3 pool=lamplight(p,n,ray,lamp,1.82,gloss);
    float split=p.z<2.7 ? 1.2 : 4.13;
    if(m<1.5 && abs(p.z-split)<.74){
      vec3 other=nextLamp(vec3(p.xy,split+(p.z>split ? -.5 : .5)));
      pool=mix(pool,lamplight(p,n,ray,other,1.82,gloss),.5*(1.-smoothstep(0.,.74,abs(p.z-split))));
    }
    light+=pool*(.32+.68*shade);
    light+=lamplight(p,n,ray,vec3(-7.23,2.81,-3.41),2.42,gloss);
    light+=lamplight(p,n,ray,vec3(-2.69,2.84,-3.88),1.61,gloss);
    if(paths.y>.5){
      light+=lamplight(p,n,ray,vec3(-9.46,2.78,-7.08),2.98,gloss);
      light+=lamplight(p,n,ray,vec3(-12.65,2.19,-6.14),1.83,gloss);
    }
  }
  vec3 source=lantern.w>.5 ? lantern.xyz : camera.xyz+vec3(.41,-.64,-3.72);
  if(scene.y>.5)light+=lamplight(p,n,ray,source,2.43,gloss);
  if(n.y>.63 && p.y<.72) {
    vec3 keyLight=lantern.w>.5 ? source : (p.x< -8. && paths.y>.5 ? vec3(-9.46,2.78,-7.08) : lamp);
    float cover=max(castShade(p,traveller,keyLight,0),castShade(p,pip,keyLight,2));
    cover=max(cover,castShade(p,keeper,keyLight,4));
    light*=1.-cover;
    em*=1.-cover*.82;
  }
  vec3 rim=vec3(.046,.071,.109)*pow(sat(1.+dot(n,ray)),3.)*gloss;
  float ao=sat(field(p+n*.235).x/.226);
  return albedo*light*(.44+.56*ao)+em+rim;
}
