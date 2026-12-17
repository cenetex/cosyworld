const moth = [
  [[0,-56],[-13,14],[-69,52],[-112,61],[-93,6],[-58,-9],[-75,-39],[-54,-60],[-15,-28]],
  [[-58,-9],[-13,14],[-8,36],[-29,61]],
];
const bell = [
  [[0,83],[-13,68],[0,58],[-35,41],[-43,-4],[-65,-31],[0,-42]],
  [[-65,-31],[-22,-20]],
];
const mirror = (paths) => [...paths, ...paths.map(path => path.map(([x,y]) => [-x,y]))];
const houses = [
  mirror(moth),
  mirror(bell),
  [
    [[-17,5],[-52,42],[-102,38],[-69,22],[-41,-9],[-13,-16]],
    [[-13,-16],[-39,-49],[-29,-71],[8,-20],[18,9],[0,35],[-17,5]],
    [[18,9],[48,-1],[84,31],[113,26],[83,-12],[44,-27],[8,-20]],
  ],
  [
    [[-89,-7],[-55,-46],[-24,-52],[-45,-69],[39,-69],[18,-50],[52,-36],[63,-11],[-89,-7]],
    [[-42,-10],[-19,13],[25,13],[47,-11]],
    [[52,-36],[88,-22],[90,1],[71,6],[63,-11]],
    [[-89,18],[-98,45],[-78,75],[-72,46],[-78,26]],
  ],
];
const sockets = [[0,0],[0,-15],[0,0],[-89,18]];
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
vec3 chart(vec2 uv,vec4 fate,vec4 graves,float t,float pixel){
  float index=clamp(floor((uv.x+.27)/.56),-1.,2.);
  bool mainHouse=index==0.;
  int house=int(mod(max(fate.x,0.)+index,4.));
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
  vec3 col=vec3(.41,.69,1.)*(.76*line+.15*dust)*silk;
  col+=vec3(.89,.94,1.)*(1.29*star+.66*exp(-.21*ink.y));
  float approach=mainHouse&&fate.w==1.?smoothstep(.12,.98,fate.y):0.;
  vec3 gold=vec3(1.,.66,.22);
  col=mix(col,gold*(line*1.34+dust*.51)+vec3(1.,.9,.63)*(star*1.52+.93*exp(-.17*ink.y)),approach);
  if(!mainHouse)col*=.58;
  float count=graves[house];
  for(int i=0;i<5;i++){
    if(float(i)>=count)break;
    float a=float(i)*1.29+float(house);
    col+=vec3(.75,.9,1.)*gleam(p-vec2(121.*cos(a),96.*sin(a)),4.);
  }
  if(!mainHouse||fate.x<0.)return col;
  vec2 q=p-socket;
  float r=length(q);
  col*=smoothstep(5.,13.,r);
  if(fate.w>2.5)return col+vec3(.72,.88,1.)*gleam(q,6.);
  if(fate.w>1.5)return col*.64;
  float remaining=1.-clamp(fate.y,0.,1.);
  float run=remaining*(148.-socket.x);
  float arc=.74-remaining*.31;
  vec2 delta=q-vec2(run,run*arc);
  float tail=min(185.-socket.x-run,max(10.,(148.-socket.x)*fate.z));
  float dy=delta.y-delta.x*(arc-.31*remaining-.31*delta.x/(148.-socket.x));
  float trail=exp(-abs(dy)*.37)*smoothstep(-1.,3.,delta.x)*(1.-smoothstep(0.,tail,delta.x));
  float size=(fate.w>.5?9.:6.7)+.4*sin(t*1.94);
  float light=gleam(delta,size);
  float edge=1.-smoothstep(129.,148.,abs(p.y));
  edge*=1.-smoothstep(164.,186.,abs(p.x));
  return col+vec3(1.,.64,.16)*edge*(light+1.45*trail+.29*exp(-length(delta)*.042))
    +vec3(1.,.95,.69)*smoothstep(.8,2.,light);
}
vec3 velvet(vec3 base,vec2 view,vec4 fate,vec4 graves,float dark,float t,float aspect,float pixel){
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
  cloth+=chart(local,fate,graves,t,pixel/(1.+.32*portrait));
  return mix(base,.16*base+cloth,weight);
}
`;
