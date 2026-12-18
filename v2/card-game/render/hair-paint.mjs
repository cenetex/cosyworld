// Anime-style hair: flat cel bands lit on a smooth head-shaped shell, so the
// whole hairdo reads as one shape instead of a pile of faceted clumps, plus a
// clean highlight ring across the crown. `hairShell` is the posed direction
// from the head centre (set by the caller; zero falls back to the lock normal).
export const hairPaint = `
    vec3 flow=fibers.xyz/max(.001,length(fibers.xyz));
    float detail=float(quality>0);
    vec3 hairSun=normalize(mix(vec3(-.62,.74,.53),vec3(-.78,.65,.33),dusk));
    vec3 shell=dot(hairShell,hairShell)>.01 ? normalize(hairShell) : N;
    float near=1.-smoothstep(15.,28.,length(paper*vec3(1.,.87,1.)));
    float beard=1.-step(.03,fibers.w);
    vec3 S=normalize(mix(N,shell,.86*near)+vec3(0.,.75,.45)*beard);
    float lockLight=dot(N,hairSun);
    float tone=dot(S,hairSun)+.07*lockLight+.3*beard;
    float aa=clamp(fwidth(tone),.012,.16);
    float lit=smoothstep(-.08-aa,-.08+aa,tone);
    float deep=smoothstep(-.5-aa,-.5+aa,tone);
    float fair=smoothstep(.46,.8,albedo.g);
    float copper=smoothstep(.025,.26,albedo.r-albedo.b);
    vec3 tint=mix(vec3(.96,.9,1.08),vec3(1.02,1.01,1.),fair);
    vec3 hue=albedo*mix(tint,vec3(1.04,.99,.94),copper);
    vec3 warmKey=mix(vec3(1.02,.97,.93),vec3(.84,.9,1.06),dusk);
    vec3 cool=mix(vec3(.6,.52,.7),vec3(.42,.47,.8),dusk);
    vec3 lift=mix(vec3(.034,.036,.088),vec3(.03,.05,.11),dusk)*(1.-fair);
    vec3 ink=vec3(.079,.072,.151);
    vec3 shadow=mix(ink,hue*cool,.56+.24*fair)+lift;
    vec3 under=mix(ink,hue*cool,.32+.3*fair)+.6*lift;
    c=mix(mix(under,shadow,deep),mix(ink,hue*warmKey,.8),lit);
    vec3 lilac=mix(vec3(.45,.26,.41),vec3(.13,.47,.67),dusk);
    c+=lilac*(.05+.06*fair)*(1.-copper)*(1.-beard)*detail;
    float side=abs(N.z);
    float gap=1.-smoothstep(.04,.34,side);
    c=mix(c,c*vec3(.8,.77,.88),.3*gap*near);
    float dome=smoothstep(-3.,5.,paper.y+.12*paper.z);
    vec3 meridian=normalize(vec3(0.,1.,0.)-shell*shell.y+vec3(0.,1e-4,0.));
    vec3 H=normalize(hairSun+vec3(0.,0.,1.));
    float th=dot(meridian,H);
    float around=atan(paper.x,paper.z+2.);
    float zig=.1*abs(fract(around*3.2)-.5)-.025;
    float band=1.-smoothstep(.13,.13+2.*fwidth(th)+.02,abs(th+.05+zig));
    float front=smoothstep(.1,.45,shell.z);
    float ring=band*dome*front*near*smoothstep(-.2,.15,tone);
    vec3 gloss=mix(hue*1.45+vec3(.08,.08,.13),vec3(.97,.95,1.),.12+.3*fair);
    gloss=mix(gloss,gloss*vec3(.84,.92,1.12),dusk);
    c=mix(c,gloss,.72*ring*detail);
    float strand=smoothstep(.55,.9,lockLight)*(1.-near)*lit;
    c+=hue*vec3(.16,.15,.2)*strand*detail;
    c+=(1.-fair)*vec3(.03,.03,.07)*smoothstep(.55,.85,N.x)*dome*lit*detail;
    edge*=.3;
    dry=0.;
    rake=0.;
`;
