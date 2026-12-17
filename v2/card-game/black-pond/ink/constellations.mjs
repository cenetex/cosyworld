const moth = [
  [[0,-56],[-13,14],[-69,52],[-112,61],[-93,6],[-58,-9],[-75,-39],[-54,-60],[-15,-28]],
  [[-58,-9],[-13,14],[-8,36],[-29,61]],
];
const butterfly = [
  [[0,20],[-27,59],[-61,83],[-81,79],[-89,55],[-78,23],[-53,2],[-9,-3]],
  [[-53,2],[-77,-18],[-68,-39],[-55,-40],[-61,-79],[-38,-53],[-22,-51],[0,-21]],
  [[0,-47],[-9,-3],[0,20],[-12,40],[-23,44]],
];
const bell = [
  [[0,96],[-19,76],[0,56],[-35,41],[-43,-4],[-65,-31],[0,-42]],
  [[-65,-31],[-22,-20]],
];
const gong = [
  [[0,65],[-34,65],[-73,65],[-77,65],[-95,74]],
  [[-73,65],[-73,-62],[-91,-72],[-55,-72],[-73,-62]],
  [[-34,65],[-25,42]],
  [[0,49],[-25,42],[-45,22],[-52,-4],[-45,-30],[-25,-49],[0,-56]],
  [[0,14],[-15,6],[-15,-13],[0,-22]],
];
const shroud = [
  [[0,79],[-30,64],[-43,29],[-67,5],[-76,-40],[-96,-68],[-58,-56],[-29,-71],[0,-62]],
  [[0,57],[-19,44],[-25,17],[-13,-3],[0,-10]],
  [[-43,29],[-38,-11],[-58,-56]],
  [[-13,-3],[-29,-71]],
];
const lantern = [
  [[0,84],[-18,76],[-26,57],[-21,43]],
  [[0,51],[-21,43],[-54,24],[-43,24],[-17,24],[0,24]],
  [[-43,24],[-34,-45],[-48,-62],[0,-62]],
  [[-17,24],[-13,-45]],
  [[-34,-45],[-13,-45],[0,-45]],
];
const flame = [
  [[0,-73],[-38,-65],[-63,-37],[-65,-3],[-45,30],[-44,1],[-30,13],[-21,40],
    [-27,86],[5,65],[25,30],[25,8],[40,17],[46,39],[67,5],[65,-35],[39,-62],[0,-73]],
  [[0,-73],[-23,-52],[-29,-29],[-18,-11],[-5,-20],[4,-4],[0,20],
    [24,-9],[31,-36],[18,-60],[0,-73]],
];
const mirror = (paths) => [...paths, ...paths.map(path => path.map(([x,y]) => [-x,y]))];
const houses = [
  mirror(moth),
  mirror(butterfly),
  mirror(bell),
  [...mirror(gong), [[105,-52],[67,-18],[58,-26],[45,-14],[55,-3],[67,-18]]],
  [
    [[-17,5],[-52,42],[-102,38],[-69,22],[-41,-9],[-13,-16]],
    [[-13,-16],[-39,-49],[-29,-71],[8,-20],[18,9],[0,35],[-17,5]],
    [[18,9],[48,-1],[84,31],[113,26],[83,-12],[44,-27],[8,-20]],
  ],
  mirror(shroud),
  mirror(lantern),
  flame,
];
const sockets = [[0,0],[0,0],[0,-15],[0,-4],[0,0],[0,23],[0,-11],[0,-39]];
const pack = ([x,y]) => Math.round(x*2)+256 + 512*(Math.round(y*2)+256);
const layouts = houses.map((paths, house) => {
  const edges = paths.flatMap(path => path.slice(1).map((b, i) => [path[i], b]));
  const vertices = new Map(paths.flat().map(v => [pack(v), v]));
  const adjacent = new Map([...vertices.keys()].map(key => [key, new Set()]));
  for (const [a,b] of edges) {
    adjacent.get(pack(a)).add(pack(b));
    adjacent.get(pack(b)).add(pack(a));
  }
  const height = ([x,y]) => y - Math.abs(x)*.34;
  const starts = [...vertices.keys()].sort((a,b) => height(vertices.get(b)) - height(vertices.get(a)));
  const slots = new Map();
  for (const seed of starts) {
    if (slots.has(seed)) continue;
    const queue = new Set([seed]);
    for (const key of queue) {
      slots.set(key, slots.size);
      for (const next of adjacent.get(key)) queue.add(next);
    }
  }
  const positions = [...slots.keys()];
  const [cx,cy] = sockets[house];
  const segments = edges.map(([a,b]) => [slots.get(pack(a)), slots.get(pack(b))]);
  function at(slot) {
    while (slot >= positions.length) {
      const [a,b] = edges.shift();
      const mid = [(a[0]+b[0])/2,(a[1]+b[1])/2];
      edges.push([a,mid],[mid,b]);
      const key = pack(mid);
      if (slots.has(key) || Math.hypot(mid[0]-cx,mid[1]-cy) < 14) continue;
      slots.set(key, positions.length);
      positions.push(key);
    }
    return positions[slot];
  }
  return { at, segments, vertex: i => vertices.get(positions[i]) };
});
export const soulPoint = (house,slot) => layouts[house].at(slot);

const point = ([x,y]) => `vec2(${x}.,${y}.)`;
const charts = layouts.map(({ segments, vertex },i) => {
  const lines = segments.map(([a,b]) =>
    `    if(count>${Math.max(a,b)})thread(p,${point(vertex(a))},${point(vertex(b))},ink);`);
  return `if(house==${i}){
    socket=${point(sockets[i])};
${lines.join("\n")}
  }`;
}).join("else ");

export const constellations = `
precision highp int;
void thread(vec2 p,vec2 a,vec2 b,inout float ink){
  vec2 axis=b-a;
  float u=clamp(dot(p-a,axis)/dot(axis,axis),0.,1.);
  vec2 delta=p-mix(a,b,u);
  ink=min(ink,dot(delta,delta));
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
vec3 souls(vec2 p,highp int range,float t){
  highp int first=range/1024;
  int count=range%1024;
  vec3 glow=vec3(0.);
  for(int j=0;j<count;j++){
    int i=first+j;
    highp int bits=int(houseData(8+i/4)[i%4]);
    vec2 q=p-(vec2(bits&511,(bits>>9)&511)-256.)*.5;
    float d2=dot(q,q);
    if(d2>2704.)continue;
    float strength=float(bits>>18)*.25;
    float shimmer=.93+.07*sin(t*1.1+float(j)*3.7);
    glow=max(glow,silver(q,strength,.81)*shimmer*(1.-smoothstep(512.,2704.,d2)));
  }
  return glow;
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
  int count=int(other.x)%1024;
  float ink=1e6;
  vec2 socket=vec2(0.);
  ${charts}
  ink=sqrt(ink);
  float aa=max(.55,.72*pixel/span);
  float line=1.-smoothstep(.12,aa+.68,ink);
  float silk=.82+.18*sin(p.y*.059+p.x*.041+t*.72);
  float dust=exp(-.082*ink);
  vec3 col=(house%2==1?vec3(.89,.61,1.):vec3(.41,.69,1.))*(.76*line+.15*dust)*silk;
  float approach=fate.w==1.?smoothstep(0.,.81,fate.y):0.;
  vec3 gold=vec3(1.,.66,.22);
  col=mix(col,gold*(line*1.34+dust*.51),approach);
  if(!mainHouse)col*=.58;
  float edge=(1.-smoothstep(126.,148.,abs(p.y)))*(1.-smoothstep(158.,177.,abs(p.x)));
  vec3 lights=other.x>0.?souls(p,int(other.x),t):vec3(0.);
  if(fate.x<0.||fate.w<0.)return col+lights;
  vec2 q=p-socket;
  if(fate.w>1.5)return col*(fate.w>2.5?1.:.64)+lights+edge*silver(q,fate.z,1.);
  col+=lights;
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
