const moth = [
  [[0,-56],[-13,14],[-69,52],[-112,61],[-93,6],[-58,-9],[-75,-39],[-54,-60],[-15,-28]],
  [[-58,-9],[-13,14],[-8,36],[-29,61]],
];
const bat = [
  [[0,16],[-8,18],[-16,34],[-14,4],[-54,43],[-87,56],[-119,51]],
  [[-119,51],[-98,15],[-96,-23],[-75,-10],[-55,-14],[-43,-39],[-25,-29],[-11,-35],[0,-62]],
  [[-54,43],[-46,9],[-43,-39]],
];
const bell = [
  [[0,83],[-13,68],[0,58],[-35,41],[-43,-4],[-65,-31],[0,-42]],
  [[-65,-31],[-22,-20]],
];
const hush = [
  [[-7,51],[-46,47],[-76,34],[-50,5],[-41,-29],[-21,-50],[-9,-52]],
  [[-76,34],[-39,26],[-10,27],[-20,4],[-7,-14],[-18,-31],[-9,-52]],
  [[-9,-52],[-14,-69],[0,-79]],
];
const shroud = [
  [[0,79],[-30,64],[-43,29],[-67,5],[-76,-40],[-96,-68],[-58,-56],[-29,-71],[0,-62]],
  [[0,57],[-19,44],[-25,17],[-13,-3],[0,-10]],
  [[-43,29],[-38,-11],[-58,-56]],
  [[-13,-3],[-29,-71]],
];
const crescent = [
  [[22,67],[-20,71],[-52,49],[-69,14],[-67,-19],[-44,-53],[-8,-69],[29,-63]],
  [[29,-63],[-8,-52],[-28,-27],[-34,4],[-21,37],[0,55],[22,67]],
];
const mirror = (paths) => [...paths, ...paths.map(path => path.map(([x,y]) => [-x,y]))];
const houses = [
  mirror(moth),
  mirror(bat),
  mirror(bell),
  mirror(hush),
  [
    [[-17,5],[-52,42],[-102,38],[-69,22],[-41,-9],[-13,-16]],
    [[-13,-16],[-39,-49],[-29,-71],[8,-20],[18,9],[0,35],[-17,5]],
    [[18,9],[48,-1],[84,31],[113,26],[83,-12],[44,-27],[8,-20]],
  ],
  mirror(shroud),
  [
    [[-89,-7],[-55,-46],[-24,-52],[-45,-69],[39,-69],[18,-50],[52,-36],[63,-11],[-89,-7]],
    [[-42,-10],[-19,13],[25,13],[47,-11]],
    [[52,-36],[88,-22],[90,1],[71,6],[63,-11]],
    [[-89,18],[-98,45],[-78,75],[-72,46],[-78,26]],
  ],
  [...crescent, ...crescent.map(path => path.map(([x,y]) => [-x,-y]))],
];
const sockets = [[0,0],[0,-10],[0,-15],[0,9],[0,0],[0,23],[-89,18],[0,0]];
const point = ([x,y]) => `vec2(${x}.,${y}.)`;
const charts = houses.map((paths,i) => {
  const lines = paths.flatMap(path => path.slice(1).map((end,j) =>
    `    thread(p,${point(path[j])},${point(end)},ink);`));
  return `if(house==${i}){
    socket=${point(sockets[i])};
${lines.join("\n")}
  }`;
}).join("else ");

export const constellations = `
void thread(vec2 p,vec2 a,vec2 b,inout vec2 ink){
  vec2 axis=b-a;
  float u=clamp(dot(p-a,axis)/dot(axis,axis),0.,1.);
  vec2 delta=p-mix(a,b,u);
  vec2 end=p-mix(a,b,step(.5,u));
  ink=min(ink,vec2(dot(delta,delta),dot(end,end)));
}
float gleam(vec2 v,float size){
  vec2 q=abs(v)/size;
  float r=length(q);
  float crosslight=exp(-3.2*min(q.x,q.y)-.42*r);
  return 1.5*(1.-smoothstep(.25,1.,r))+.92*crosslight+.42*exp(-.43*r);
}
vec3 silver(vec2 p,float radiance,float scale){
  float light=log2(1.+radiance);
  float size=(4.6+1.9*light)*scale;
  float halo=exp(-length(p)/(2.4*size));
  return vec3(.71,.87,1.)*((.27+.58*light)*gleam(p,size)+(.059+.12*light)*halo);
}
vec3 comet(vec2 p,vec2 socket,float progress,float t){
  float left=1.-progress;
  float arc=96.-socket.x;
  float run=left*arc;
  float height=93.-socket.y;
  vec2 v=p-socket-vec2(run,height*left*(1.55-.55*left));
  float tail=76.+105.*progress;
  float f=clamp(v.x/tail,0.,1.);
  float y=v.y-height*(v.x/arc)*(1.55-1.1*left-.55*v.x/arc);
  float flow=sin(f*12.-t*1.7)+.45*sin(f*21.-t*2.2);
  float spread=(9.+12.*progress)*f;
  float bend=y+spread*.29*flow;
  float silk=exp(-abs(bend)/(1.6+spread*.19));
  silk+=.72*exp(-abs(bend-.86*spread)/1.5)+.58*exp(-abs(bend+spread)/1.65);
  float mist=exp(-abs(y)/(4.+spread));
  vec2 grain=vec2(v.x-t*13.,y)*.28;
  float dust=smoothstep(.72,.98,noise(grain))*mist;
  float fade=smoothstep(-4.,6.,v.x)*(1.-smoothstep(.03,1.,f));
  vec3 fire=vec3(1.,.47,.073)*(.77*silk+.49*mist)+vec3(1.,.79,.44)*(dust*1.5+.25*silk);
  float head=gleam(v,9.+4.*progress+.38*sin(t*1.94));
  return fire*fade*(1.+progress)+vec3(1.,.6,.12)*(head+.42*exp(-length(v)*.043))
    +vec3(1.,.95,.76)*smoothstep(.63,1.7,head);
}
vec3 chart(vec2 uv,vec4 viewer,float t,float pixel){
  float index=clamp(floor((uv.x+.27)/.56),-1.,2.);
  bool mainHouse=index==0.;
  int house=int(mod(max(viewer.x,0.)+index,8.));
  vec4 other=houseData(house);
  vec4 fate=mainHouse?viewer:vec4(float(house),other.y,other.z,other.w-1.);
  float span=mainHouse?.00152:.00104;
  vec2 p=(uv-vec2(.56*index,.05*sin(4.*index)))/span;
  if(abs(p.x)>188.||abs(p.y)>148.)return vec3(0.);
  vec2 ink=vec2(1e6),socket=vec2(0.);
  ${charts}
  ink=sqrt(ink);
  float aa=max(.55,.72*pixel/span);
  float line=1.-smoothstep(.12,aa+.68,ink.x);
  float star=1.-smoothstep(.86,aa+2.15,ink.y);
  float silk=.82+.18*sin(p.y*.059+p.x*.041+t*.72);
  float dust=exp(-.082*ink.x);
  vec3 col=(house%2==1?vec3(.89,.61,1.):vec3(.41,.69,1.))*(.76*line+.15*dust)*silk;
  col+=vec3(.89,.94,1.)*(1.29*star+.66*exp(-.21*ink.y));
  float approach=fate.w==1.?smoothstep(0.,.81,fate.y):0.;
  vec3 gold=vec3(1.,.66,.22);
  col=mix(col,gold*(line*1.34+dust*.51)+vec3(1.,.9,.63)*(star*1.52+.93*exp(-.17*ink.y)),approach);
  if(!mainHouse)col*=.58;
  float edge=(1.-smoothstep(126.,148.,abs(p.y)))*(1.-smoothstep(158.,177.,abs(p.x)));
  float light=other.x;
  if(light>0.){
    float a=2.25+float(house)*.51;
    col+=edge*silver(p-vec2(151.*cos(a),116.*sin(a)),light,.81);
  }
  if(fate.x<0.||fate.w<0.)return col;
  vec2 q=p-socket;
  col*=smoothstep(5.,13.,length(q));
  if(fate.w>1.5)return col*(fate.w>2.5?1.:.64)+edge*silver(q,fate.z,1.);
  if(fate.w>.5)return col+edge*comet(p,socket,fate.y,t);
  float angle=6.2831853*fate.y+.85;
  vec2 orbit=p-vec2(131.*cos(angle),83.*sin(angle)+18.);
  return col+edge*gold*gleam(orbit,6.7+.35*sin(t*1.8));
}
vec3 velvet(vec3 base,vec2 view,vec4 viewer,float dark,float t,float aspect,float pixel){
  float weight=smoothstep(.37,.72,dark)*smoothstep(.125,.29,view.y);
  if(weight<=0.)return base;
  float portrait=1.-smoothstep(.58,1.28,aspect);
  vec2 center=vec2(-.018,.353+.173*portrait);
  vec2 local=(view-center)/(1.+.32*portrait);
  vec2 q=view*vec2(4.,12.);
  q.y+=1.96*sin(q.x*.63)+.24*sin(4.*q.x);
  float silk=.63*noise(q)+.25*noise(2.8*q)+.12*noise(7.6*q);
  vec3 cloth=mix(vec3(.014,.012,.062),vec3(.148,.066,.242),silk*silk*1.3);
  float band=exp(-.94*abs(q.y-5.+2.34*(silk-.5)));
  cloth+=mix(vec3(.21,.096,.25),vec3(.049,.31,.38),noise(q*.43))*band*silk;
  vec2 cell=view*74.;
  float seed=noise(floor(cell)+12.);
  vec2 v=fract(cell)-vec2(.22+.54*fract(17.*seed),.26+.51*fract(29.*seed));
  float frost=exp(-12.*length(v))*smoothstep(.58,.93,seed)*(.72+.2*sin(t+seed*112.));
  cloth+=vec3(.78,.92,1.)*frost;
  cloth+=chart(local,viewer,t,pixel/(1.+.32*portrait));
  return mix(base,.16*base+cloth,weight);
}
`;
