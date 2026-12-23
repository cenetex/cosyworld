// Anime-style hair: flat matte cel bands lit on a smooth head-shaped shell, so
// the whole hairdo reads as one shape instead of a pile of faceted clumps. Up
// close, pen strands and broken bronze dashes follow each lock. `hairShell` is the posed direction
// from the head centre (set by the caller; zero falls back to the lock normal).
export const hairPaint = `
    vec3 flow=fibers.xyz/max(.001,length(fibers.xyz));
    float detail=float(quality>0);
    vec3 hairSun=normalize(mix(vec3(.62*keySide,.74,.53),vec3(.78*keySide,.65,.33),dusk));
    vec3 shell=dot(hairShell,hairShell)>.01 ? normalize(hairShell) : N;
    float near=1.-smoothstep(15.,28.,length(paper*vec3(1.,.87,1.)));
    float beard=1.-step(.03,fibers.w);
    vec3 S=normalize(mix(N,shell,.86*near)+vec3(0.,.75,.45)*beard);
    float lockLight=dot(N,hairSun);
    float tone=dot(S,hairSun)+(.07+.3*closeup)*lockLight+.3*beard;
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
    float spread=length(fwidth(lane.xy));
    float combed=closeup*step(.2,dot(lane.xy,lane.xy))*(1.-smoothstep(.06,.17,spread));
    if(combed>0.){
      float turn=.159155*atan(lane.y,lane.x+.0001);
      float seed=floor(127.*lane.w+.5);
      float thick=textureLod(brushMap,vec2(13.*turn+7.*seed,1.6*lane.z+11.*seed)/256.,0.).r;
      float thin=textureLod(brushMap,vec2(31.*turn+5.*seed,2.6*lane.z+3.*seed)/256.,0.).r;
      float dash=textureLod(brushMap,vec2(3.*turn+13.*seed,3.*lane.z+17.*seed)/256.,0.).r;
      float pen=max(1.-smoothstep(.16,.36,thick),.8*(1.-smoothstep(.12,.32,thin)));
      c+=.05*combed*lit*(1.-fair)*mix(vec3(1.1,.92,.78),vec3(.6,.75,1.2),dusk);
      c=mix(c,c*mix(vec3(.34,.29,.36),vec3(.66,.6,.62),fair),combed*pen);
      c*=1.-.35*(1.-.6*fair)*combed*smoothstep(.1,.95,-lane.z);
      float gleam=smoothstep(.55,.8,thin)*smoothstep(.45,.68,dash)*smoothstep(.0,.6,lockLight)*lit;
      vec3 bronze=mix(vec3(.78,.5,.27),vec3(.16,.2,.32),dusk)*(1.-.82*smoothstep(.1,.32,albedo.g)*(1.-smoothstep(.06,.2,albedo.r-albedo.b)));
      c+=combed*gleam*bronze*(.3+.9*albedo);
      c+=combed*bronze*.42*smoothstep(.5,.85,lockLight)*(1.-smoothstep(.12,.42,side))*smoothstep(.3,.6,dash);
    }
    edge*=.3;
    dry=0.;
    rake=0.;
`;
