// Anime-style hair: flat matte cel bands lit on a smooth head-shaped shell, so
// the whole hairdo reads as one shape instead of a pile of faceted clumps. Up
// close, a few strand lines and one highlight band cross the locks. `hairShell` is the posed direction
// from the head centre (set by the caller; zero falls back to the lock normal).
export const hairPaint = `
    vec3 flow=fibers.xyz/max(.001,length(fibers.xyz));
    vec3 hairSun=normalize(mix(vec3(.62*keySide,.74,.53),vec3(.78*keySide,.65,.33),dusk));
    vec3 shell=dot(hairShell,hairShell)>.01 ? normalize(hairShell) : N;
    float near=1.-smoothstep(15.,28.,length(paper*vec3(1.,.87,1.)));
    float beard=1.-step(.03,fibers.w);
    vec3 S=normalize(mix(N,shell,.86*near)+vec3(0.,.75,.45)*beard);
    float lockLight=dot(N,hairSun);
    float combed=closeup*step(.2,dot(lane.xy,lane.xy));
    float seed=fract(.618034*floor(127.*lane.w+.5));
    float tone=dot(S,hairSun)+(.07+.08*closeup)*lockLight+.3*beard+combed*(.22*(seed-.5)-.14*lane.y*lane.y);
    float aa=clamp(fwidth(tone),.012,.16);
    float lit=smoothstep(-.08-aa,-.08+aa,tone);
    float deep=smoothstep(-.5-aa,-.5+aa,tone);
    float fair=smoothstep(.46,.8,albedo.g);
    float copper=smoothstep(.025,.26,albedo.r-albedo.b);
    vec3 tint=mix(vec3(1.02,.98,.9),vec3(1.02,1.01,1.),fair);
    vec3 hue=albedo*mix(tint,vec3(1.04,.99,.94),copper);
    vec3 warmKey=mix(vec3(1.02,.97,.93),vec3(.84,.9,1.06),dusk);
    vec3 cool=mix(vec3(.62,.54,.62),vec3(.42,.47,.8),dusk);
    vec3 lift=mix(vec3(.03,.026,.04),vec3(.03,.05,.11),dusk)*(1.-fair);
    vec3 ink=mix(vec3(.075,.055,.075),vec3(.06,.06,.13),dusk);
    vec3 shadow=mix(ink,hue*cool,.56+.24*fair)+lift;
    vec3 under=mix(ink,hue*cool,.32+.3*fair)+.6*lift;
    c=mix(mix(under,shadow,deep),mix(ink,hue*warmKey,.8),lit);
    float side=abs(N.z);
    float gap=1.-smoothstep(.04,.34,side);
    c=mix(c,c*vec3(.8,.77,.88),.3*gap*near);
    float plain=closeup*near*(1.-beard)*step(dot(lane.xy,lane.xy),.2);
    float strands=0., crest=step(0.,lane.x);
    if(plain>0.){
      float turn=6.5*atan(shell.x,shell.z), cell=floor(turn), pick=fract(.618*cell+.37*sin(5.*cell));
      float from=.8-.35*pick, to=from-.45-.5*fract(3.7*pick);
      float part=clamp((from-shell.y)/(from-to),0.,1.);
      float pen=.05*sin(3.14159*part), px=clamp(fwidth(shell.x)+fwidth(shell.z),.001,.2)*7.;
      c*=1.-(.42-.18*fair)*plain*clamp((pen-abs(fract(turn)-.3-.4*pick))/px+.5,0.,1.)*smoothstep(0.,.02,pen);
    }
    if(combed>0.){
      float along=.5+.5*lane.z;
      vec2 pixel=vec2(clamp(fwidth(lane.y),.004,.5),clamp(fwidth(along),.002,.5));
      c+=.04*combed*lit*(1.-fair)*mix(vec3(1.1,.9,.76),vec3(.65,.78,1.2),dusk);
      for(int i=0;i<3;i++){
        float k=float(i), pick=fract(seed+.37*k);
        float middle=(.62*(k-1.)+.3*(pick-.5))*(.72+.28*along);
        float from=i==1 ? .42+.2*pick : .04+.1*pick, to=i==1 ? 1.02 : .5+.35*pick;
        float part=clamp((along-from)/(to-from),0.,1.);
        float pen=.055*sin(3.14159*part)*step(from,along)*step(along,to);
        strands=max(strands,clamp((pen-abs(lane.y-middle))/pixel.x+.5,0.,1.)*smoothstep(0.,.02,pen));
      }
      strands*=crest*(1.-smoothstep(.12,.3,pixel.x));
      float seam=smoothstep(.62,.98,abs(lane.y));
      c=mix(c,c*mix(vec3(.5,.45,.52),vec3(.72,.66,.7),fair),combed*max(.8*strands,.75*seam));
      c*=1.-.3*(1.-.6*fair)*combed*smoothstep(.45,.0,along);
    }
    if(max(combed,plain)>0.){
      float peak=sqrt(max(0.,1.-lane.y*lane.y))-.25;
      float combing=smoothstep(.15,.75,length(cross(flow,shell).xz));
      float ring=abs(shell.y-.68-.035*(seed-.5)-.03*lane.y)-(.018+.04*(peak+.25)*(.6+.5*seed))*combing;
      float ringAA=clamp(fwidth(shell.y),.004,.05);
      float glint=mix(smoothstep(.8,.86,lockLight)*smoothstep(0.,.3,peak),1.-smoothstep(-ringAA,ringAA,ring),near);
      glint*=crest*lit*(1.-beard)*smoothstep(-.25,.35,dot(shell,normalize(vec3(.5*keySide,.35,.8))))*(1.-.8*strands);
      vec3 gloss=mix(vec3(.13,.1,.085),vec3(.08,.1,.17),dusk)+albedo*mix(.26,.14,fair);
      c+=max(combed,plain)*glint*gloss*(1.-.55*fair);
    }
    edge*=.3;
    dry=0.;
    rake=0.;
`;
