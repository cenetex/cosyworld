const vec3 mirrorAt = vec3(2.91,1.38,-1.26);
const float stationX = -5.42;
const float yardX = -10.67;

// A narrow spit carries the trail between the pond and its near inlet.
// This boundary also drives the foam, gravel and rushes.
float bank(vec2 p) {
  vec2 v = (p-vec2(2.,-1.26)) * vec2(1.22,.885);
  float outer=length(v)-5.35+.205*sin(1.34*p.x+.22*p.y)+.13*cos(1.76*p.y-.44*p.x);
  if(p.y<2.4) return min(outer,3.4-p.y);
  float inlet=length((p-vec2(-1.22,11.08))*vec2(.44,1.))-3.66;
  float channel=length((p-vec2(3.46,6.57))*vec2(1.,.61))-2.01;
  float shore=min(inlet,channel)+.079*sin(2.37*p.x-.88*p.y)+.038*cos(4.35*p.y+3.*p.x);
  return min(outer,shore-.138*smoothstep(.56,1.27,p.x)-.075*sin(7.*p.x)*smoothstep(.65,1.1,p.x));
}
float railPath(vec2 p) {
  float z=clamp((7.02-p.y)/6.33,0.,1.);
  float x=-.7-4.72*smoothstep(0.,1.,z);
  return abs(p.x-x)*.86;
}
float shedRoof(float x) {return 4.81-abs(x+12.01)*.77;}
vec2 solid(vec3 p, vec3 center, vec3 ext, float m) {
  return vec2(box(p-center,ext),m);
}
vec2 postLight(vec3 p) {
  float post = box(p+vec3(0.,.99,0.),vec3(.048,.812,.048));
  vec2 lamp = vec2(max(abs(p.y)-.16,max(abs(p.x),abs(p.z))-.103),5.);
  post = min(post,box(vec3(p.x,abs(p.y)-.172,p.z),vec3(.15,.025,.15)));
  post = min(post,max(abs(p.y-.247)-.063,(abs(p.x)+abs(p.z)+p.y-.413)*.56));
  return closest(lamp,vec2(post,6.));
}
vec3 nextLamp(vec3 p) {
  float z = clamp(floor((p.z+5.)*.25+.5),-4.,0.)*4.-5.;
  if(p.z>1.2) return p.z>4.13 ? vec3(-4.85,1.89,4.46) : vec3(-6.67,1.44,2.84);
  return vec3(-5.69,2.25,z);
}
vec2 depot(vec3 p) {
  // A roofed waiting room with an open end. The passenger platform runs
  // alongside the rails far beyond the ticket windows.
  vec2 h=solid(p,vec3(-5.51,.42,-2.4),vec3(3.315,.188,1.92),2.);
  h=closest(h,solid(p,vec3(-6.86,.42,-12.8),vec3(1.715,.188,8.53),2.));
  h=closest(h,solid(p,vec3(-5.44,.38,-.27),vec3(1.71,.085,.235),6.));
  h=closest(h,solid(p,vec3(-8.44,2.22,-2.31),vec3(.17,1.82,2.29),3.));
  h=closest(h,solid(p,vec3(-7.52,2.01,-4.31),vec3(.98,1.64,.13),3.));
  vec3 q=p-vec3(-5.47,3.81,-2.28);
  float gable=abs(q.x)*.31;
  float roof=max(box(q,vec3(3.81,1.67,2.85)),abs(q.y+gable-.79)*.94-.113);
  h=closest(h,vec2(roof,4.));
  vec3 col=vec3(abs(p.x+5.27)-2.66,p.y-2.,abs(p.z+2.44)-1.742);
  h=closest(h,vec2(box(col,vec3(.095+.054*smoothstep(1.06,1.3,abs(col.y)),1.68,.098)),6.));
  vec3 trim=vec3(q.x,p.y-3.381,abs(p.z+2.44)-1.742);
  h=closest(h,vec2(box(trim,vec3(3.23,.116,.119)),6.));
  h=closest(h,vec2(box(vec3(abs(q.x)-2.66,trim.y,q.z),vec3(.108,.103,2.34)),6.));
  if(abs(trim.z)<.97) {
    float brace=abs(abs(col.x)+p.y-3.42)*.7;
    h=closest(h,vec2(max(max(abs(trim.z)-.067,brace-.061),abs(col.x)-.79),6.));
  }
  // Bench, wall panel, station steps and distant covered platform.
  vec3 b=p-vec3(-7.48,1.11,-3.52);
  h=closest(h,vec2(box(b,vec3(.826,.05,.26)),6.));
  h=closest(h,vec2(box(b-vec3(0.,.235,-.18),vec3(.826,.207,.041)),6.));
  h=closest(h,vec2(box(vec3(abs(b.x)-.67,b.y+.242,b.z),vec3(.058,.25,.178)),6.));
  h=closest(h,solid(p,vec3(-7.52,2.36,-4.14),vec3(.694,.46,.047),9.));
  vec3 d=p-vec3(-7.49,1.94,-11.68);
  h=closest(h,vec2(box(d,vec3(.293,1.59,6.94)),3.));
  h=closest(h,solid(p,vec3(-6.45,3.21,-11.68),vec3(1.394,.127,7.21),4.));
  // Fascia and platform roof brackets.
  h=closest(h,solid(p,vec3(-5.45,3.92,-4.178),vec3(2.98,.422,.079),6.));
  vec3 pole=vec3(p.x+5.69,p.y-1.88,p.z+5.);
  pole.z-=clamp(floor(pole.z*.25+.5),-3.,0.)*4.;
  h=closest(h,vec2(box(pole,vec3(.066,1.36,.068)),6.));
  // Track, power lines and cross-ties.
  if(p.z< -4.19){
    vec3 track=vec3(abs(p.x+4.15)-.62,p.y-.413,p.z+4.3);
    h=closest(h,vec2(max(max(abs(track.x)-.04,abs(track.y)-.055),track.z),10.));
    vec3 mast=vec3(p.x+2.71,p.y-2.43,p.z+6.7);
    mast.z-=clamp(floor(mast.z/4.6+.5),-4.,0.)*4.6;
    h=closest(h,vec2(box(mast,vec3(.049,2.37,.049)),6.));
    h=closest(h,vec2(box(mast-vec3(0.,1.78,0.),vec3(.573,.046,.045)),6.));
  }
  return h;
}
vec2 yard(vec3 p) {
  // Plaster walls, a timber gable, the covered passage and the wood store.
  vec2 h=solid(p,vec3(-10.49,1.74,-9.12),vec3(2.255,1.636,1.416),11.);
  vec3 roof=vec3(p.x+10.52,p.y-3.224-.32*(-p.z-7.28),p.z+8.59);
  h=closest(h,vec2(box(roof,vec3(2.63,.117,1.68))*.91,4.));
  vec3 wing=p-vec3(-12.01,2.9,-8.03);
  h=closest(h,vec2(max(box(wing,vec3(1.376,2.,1.39)),abs(p.y-shedRoof(p.x))*.768-.096),4.));
  h=closest(h,vec2(max(box(wing,vec3(1.21,1.86,1.086)),max(3.19-p.y,(p.y-shedRoof(p.x))*.76)),11.));
  h=closest(h,solid(p,vec3(-12.56,1.92,-6.97),vec3(.465,1.736,.33),11.));
  h=closest(h,solid(p,vec3(-12.77,3.09,-7.85),vec3(1.87,.126,1.36),6.));
  h=closest(h,solid(p,vec3(-14.12,1.68,-6.73),vec3(.113,1.397,.113),6.));
  h=closest(h,solid(p,vec3(-9.76,4.01,-8.96),vec3(.24,.61,.245),12.));
  h=closest(h,solid(p,vec3(-9.76,4.59,-8.96),vec3(.294,.071,.296),6.));
  h=closest(h,solid(p,vec3(-10.346,.406,-7.341),vec3(1.844,.103,.388),12.));
  vec3 door=vec3(p.x+10.96,p.y-1.537,p.z+7.68);
  float arch=length(vec2(door.x,max(0.,door.y-.383)));
  h=closest(h,vec2(max(abs(arch-.616)-.066,abs(door.z)-.122),6.));
  vec3 store=p-vec3(-7.51,1.52,-8.11);
  h=closest(h,vec2(box(store,vec3(.804,1.22,.617)),6.));
  h=closest(h,vec2(box(vec3(store.x,store.y-1.263+.318*store.x,store.z),vec3(.999,.087,1.177))*.92,4.));
  vec3 pot=p-vec3(-11.963,.599,-6.214);
  h=closest(h,vec2(max(length(pot.xz)-.326+.133*pot.y*pot.y,abs(pot.y)-.303),13.));
  vec3 crate=p-vec3(-8.137,.693,-6.874);
  h=closest(h,vec2(box(crate,vec3(.434,.373,.358)),13.));
  vec3 lantern=p-vec3(-9.46,2.764,-7.37);
  h=closest(h,vec2(box(lantern,vec3(.109,.173,.109)),14.));
  h=closest(h,vec2(box(vec3(lantern.x,abs(lantern.y)-.178,lantern.z),vec3(.134,.021,.134)),6.));
  h=closest(h,vec2(box(lantern-vec3(0,.278,0),vec3(.018,.122,.018)),6.));
  return h;
}
vec2 field(vec3 p) {
  float coast=bank(p.xz);
  float slope=(p.y-.78*coast)*.62;
  float ground=.32-.21*smoothstep(4.4,6.8,p.z);
  vec2 hit=vec2(max((p.y-ground)*.95,slope),1.);
  if(scene.z>.5){
    if(p.x<-.9 && p.z<1.54) hit=closest(hit,depot(p));
    else hit.x=min(hit.x,max(p.x+.9,p.z-1.54)+.33);
    if(paths.y>.5){
      if(p.x< -5.8 && p.z< -5.)hit=closest(hit,yard(p));
      else hit.x=min(hit.x,max(p.x+5.8,p.z+5.)+.49);
    }
    hit=closest(hit,postLight(p-nextLamp(p)));
  }
  if(paths.x>.5){
    vec3 q=p-mirrorAt;
    float ellipse=length(q.xy*vec2(1.,.535))-.728;
    hit=closest(hit,vec2(length(vec2(ellipse,q.z))-.045,7.));
    hit=closest(hit,vec2(max(ellipse,abs(q.z)-.019),8.));
  }
  // Half-submerged boulders break up the edges and the mirror's reflection.
  if(p.y<1.1){
    vec2 q=p.xz*1.32;
    vec2 id=floor(q);
    float r=hash(id);
    float nearMirror=length((id+.5)/1.32-mirrorAt.xz);
    if(p.z>6.55 && abs(coast)<.43){
      vec2 grid=p.xz*vec2(2.65,3.1);
      float j=hash(floor(grid));
      vec2 k=fract(grid)-.5;
      k+=.12*vec2(sin(j*25.),cos(j*53.));
      vec3 stone=vec3(k.x*1.13,p.y*4.3-.077,k.y);
      float chip=max(length(stone)-.035-.37*j*j,stone.y+abs(k.x)*.51-.21);
      if(j>.28)hit=closest(hit,vec2(chip*.202,12.));
    }
    if(p.z>7.1 && p.x>-.1 && p.x<1.86){
      vec3 b=p-vec3(.79,.048,7.73);
      float slab=max(length(b*vec3(.77,1.2,1.05))-.264,b.y+.21*b.x+.14*b.z-.091);
      hit=closest(hit,vec2(slab*.75,12.));
    }
    if((p.z<7.29 && abs(coast)<.79 && r>.38 && p.x> -2.36 && railPath(p.xz)>1.2) ||
        (paths.x>.5 && nearMirror<1.38 && nearMirror>.32)){
      vec3 k=vec3(fract(q.x)-.5,p.y*1.48-.042,fract(q.y)-.5);
      float rock=(length(k*vec3(1.,.85+.52*r,1.22))-.184-.19*r)*.626;
      hit=closest(hit,vec2(rock,12.));
    }
  }
  return hit;
}
