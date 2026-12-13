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
  vec2 center=vec2(pond?.50+.1*portrait:.5,.5);
  uv=(uv-.5)*crop+center;
  if(pond) uv.y+=.138*smoothstep(.27,.65,uv.y);
  float lo=min(uv.x,uv.y),hi=max(uv.x,uv.y);
  float opacity=(1.-smoothstep(.02,.19,art.y))*smoothstep(-.028,.002,min(lo,1.-hi));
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
  if(floorT<wallT){
    vec3 key=lantern.w>.5 ? lantern.xyz : (p.x< -8. && paths.y>.5 ? vec3(-9.46,2.78,-7.08):nextLamp(p));
    float shade=max(castShade(p,traveller,key,0),castShade(p,pip,key,2));
    shade=max(shade,castShade(p,keeper,key,4));
    if(lantern.w>.5){
      vec3 spill=lamplight(p,vec3(0.,1.,0.),rd,key,2.1,.24);
      c+=spill*(c+.012)*(.74+grit(p.xz));
    }
    c*=1.-shade;
  }
  return vec4(c,opacity);
}
