// Reproject each stop's painted view from its fixed lens. Project the
// walking surface onto the floor and meet the upright scenery at its base.
vec4 landscapeAt(vec3 ro,vec3 rd,float frame,float lens,float portrait){
  if(art.x<.5 || art.y>=.19) return vec4(0.);
  bool pond=art.x<1.5,platform=art.x==2.;
  float floorY=pond?.11:platform?.608:.32;
  vec2 f=vec2(sin(anchor.w),-cos(anchor.w));
  float farZ=pond?18.:platform?6.4:7.;
  float floorT=(ro.y-floorY)/max(.001,-rd.y);
  float wallT=(farZ-dot(ro.xz-anchor.xz,f))/max(.001,dot(rd.xz,f));
  vec3 p=ro+rd*min(floorT,wallT);
  vec3 q=p-anchor.xyz;
  float z=dot(q.xz,f);
  if(z<.1) return vec4(0.);
  float horizon=mix(.405-.055*smoothstep(8.,12.42,anchor.z),.492,portrait);
  vec2 span=vec2(dot(q.xz,vec2(-f.y,f.x)),-q.y)*lens*frame/z;
  vec2 uv=vec2(.5,frame*horizon/params.y)+span/params.xy;
  float aspect=params.x/params.y;
  vec2 crop=vec2(clamp(aspect*.5625,.45,1.),min(1.,1.778/aspect));
  vec2 center=vec2(pond?.5+.089*portrait:.5,.5);
  uv=(uv-.5)*crop+center;
  // Line the painted bank, boards and paving up with the actors' feet,
  // including on short screens where the hand occupies most of the view.
  float standingZ=anchor.z-(pond?7.02:platform?-1.98:-4.32);
  float foot=(horizon+lens*(anchor.y-floorY)/standingZ)*frame/params.y;
  foot=(foot-.5)*crop.y+.5;
  float landing=pond?.787:platform?.697:.781;
  float lift=landing-foot;
  float upper=smoothstep(.14*foot,foot,uv.y);
  float lower=1.-smoothstep(foot,1.,uv.y);
  uv.y+=lift*upper*lower;
  float lo=min(uv.x,uv.y),hi=max(uv.x,uv.y);
  float opacity=(1.-smoothstep(.012,.172,art.y))*smoothstep(-.028,.002,min(lo,1.-hi));
  if(pond) {
    if(scene.z<.5) opacity*=smoothstep(.29,.38,uv.x);
    if(paths.x<.5) opacity*=smoothstep(.133,.196,abs(uv.x-.724));
  }
  vec2 glass=(uv-vec2(.722,.184))/vec2(.033,.125);
  float water=pond?smoothstep(.32,.39,uv.y)*(1.-smoothstep(.54,.67,uv.y))*smoothstep(.1,.31,uv.x):0.;
  vec2 rip=uv*vec2(7.,161.);
  float glint=water*(noise(rip+tm*.41)-.5);
  uv+=vec2(.005,.002)*glint;
  vec3 ink=texture(landscape,uv).rgb;
  vec3 c=filmLight(ink)*vec3(.97,.94,.93);
  c+=vec3(.011,.017,.026)*glint*glint;
  if(pond && paths.x>1.5){
    float silver=1.-smoothstep(.69,1.,length(glass));
    c+=vec3(.013,.032,.049)*silver*(.31+noise(glass*2.+tm*.146));
  }
  if(!pond){
    vec2 wick=platform?vec2(.396,.338):vec2(.564,.351);
    float d=length((uv-wick)*vec2(1.78,1.));
    c+=amber*.057*exp(-d*24.)*(.76+.24*sin(tm*2.3));
  }
  c*=mix(vec3(1.),vec3(.78,.82,.94),scene.x);
  if(pond){
    float crest=noise(uv*vec2(19.,66.)+vec2(tm*.078,.0));
    float fog=exp(-abs(uv.y-.286)*57.)*smoothstep(.32,.4,uv.x);
    c+=vec3(.014,.018,.027)*fog*crest;
    vec2 shine=(uv-vec2(.72,.056))*vec2(29.,37.);
    c+=vec3(.105,.078,.052)*exp(-length(shine)*4.)*(.6+.4*sin(tm*.56));
  }
  if(floorT<wallT){
    vec3 key=lantern.w>.5 ? lantern.xyz : (p.x< -8. && paths.y>.5 ? vec3(-9.46,2.78,-7.08):nextLamp(p));
    float shade=max(castShade(p,traveller,key,0),castShade(p,pip,key,2));
    shade=max(shade,castShade(p,keeper,key,4));
    if(lantern.w>.5){
      vec3 spill=lamplight(p,vec3(0.,1.,0.),rd,key,2.1,.24);
      c+=spill*(c+.012)*(.74+grit(p.xz));
    }
    c*=pow(max(.02,1.-shade),1.34);
  }
  return vec4(c,opacity);
}
