const {sin,cos,PI} = Math;
const tau = PI*2;
const mix = (a,b,t) => a+(b-a)*t;
const between = (a,b,t) => a.map((x,i)=>mix(x,b[i],t));
function ease(a,b,t){
  const x=Math.min(1,Math.max(0,(t-a)/(b-a)));
  return x*x*(3-2*x);
}
const maiden=[-.55,0,0], father=[.55,0,-.05];
const gold=[1.44,.88,.35], glint=[1.6,1.15,.74], copper=0xb06629;
function seal(mesh,hand,t) {
  const angle=.56*sin(t*15)+.46*ease(.34,.49,t), s=sin(angle),c=cos(angle);
  const p=(x,y,z)=>[hand[0]+x*c+z*s,hand[1]+.052+y,hand[2]+.066+z*c-x*s];
  const ring=(a,r,z)=>p(r*cos(a),r*sin(a),z);
  const wire=(a,b,r=.0027,color=gold)=>mesh.rod(a,b,r,r,color,5);
  mesh.rod(p(0,0,-.016),p(0,0,.016),.104,.104,copper,48);
  mesh.rod(p(0,0,.016),p(0,0,.018),.082,.083,0x793b1d,48);
  for(let i=0;i<40;i++){
    const a=tau*i/40,b=tau*(i+1)/40;
    wire(ring(a,.098,.017),ring(b,.098,.017));
    wire(ring(a,.079,.018),ring(b,.079,.018));
    if(!(i%2)) wire(ring(a,.085,.017),ring(a+.053,.092,.017),.002,glint);
  }
  for(const side of [-1,1]){
    wire(p(0,.049,.02),p(.046*side,.016,.02),.005);
    for (const x of [.014,.034]) wire(p(x*side,.014,.02),p(x*side,-.033,.02),.004);
  }
  for(const y of [-.044,-.034,.013]) wire(p(-.044,y,.02),p(.044,y,.02),.003);
  for(let i=0;i<18;i++){
    const cord=a=>p(.019*cos(a),.123+.029*sin(a),.003);
    wire(cord(tau*i/18),cord(tau*(i+1)/18),.005,0x783c1b);
  }
}

function threads(mesh,t,lift,energy) {
  if(energy<=0)return;
  const center=(a,r,y)=>[maiden[0]+r*cos(a),y,r*sin(a)];
  const stitch=(a,b,r,color)=>mesh.rod(a,b,r,r,color,4);
  for(let i=0;i<7;i++) {
    const point=u=>{
      const theta=t*11+tau*i/7+u*3.6;
      const radius=.41+.24*cos(u*PI)+.06*sin(i*4.5+u*3);
      return center(theta,radius,Math.max(.004,lift-.82+u*1.28+.11*sin(i+u*4)));
    };
    let last=point(0);
    for(let j=1;j<=28;j++){
      const now=point(j/28);
      stitch(last,now,energy*(.0011+.0043*sin(PI*j/29)),i%2?gold:glint);
      last=now;
    }
    for(let k=0;k<15;k++){
      const age=(t*2.1+k*.372+i*.15)%1;
      const a=4.4*k+tau*i/7+t*4;
      const p=center(a,.40+.72*age,.01+age*2.26);
      const r=energy*(.003+.017*sin(age*PI)**2);
      mesh.ball(p,[r,r*1.8,r],k%2?gold:glint,4,2);
    }
  }
  for(const radius of [.78,.81,1.095]){
    let last=center(0,radius,.009);
    for(let i=1;i<=72;i++){
      const next=center(tau*i/72,radius,.009);
      stitch(last,next,energy*.004,gold);
      last=next;
    }
  }
  for(let i=0;i<7;i++) {
    const a=tau*i/7-t;
    const side=center(a+.038,1,.014),back=center(a-.038,1,.014);
    mesh.quad(center(a,.85,.014),side,center(a,1+energy*.31,.014),back,gold);
  }
}
// Seven points of the seal stay behind the seer as the last threads unwind.
function crown(mesh,t,k) {
  const r=.305+.13*(1-ease(.74,.96,t));
  const point=(a,d)=>[maiden[0]+d*cos(a),1.55+d*sin(a),-.235+.055*cos(a)];
  const light=[1.3,.71+.25*k,.44+.25*k];
  for(let i=0;i<84;i++){
    const start=tau*i/84+.47*t,end=start+tau/84;
    mesh.rod(point(start,r),point(end,r),k*.004,k*.004,light,4);
    if(i%3) mesh.rod(point(start,r+.028),point(end,r+.028),k*.002,k*.002,glint,3);
    if(i%12===0) {
      mesh.quad(point(start,r-.049*k),point(start-.042*k,r),point(start,r+.112*k),
        point(start+.042*k,r),glint);
    }
  }
}
function frame(stage,t,gift){
  const move=(a,b,p,q,f,start,end)=>{
    const u=ease(start,end,t);
    const target=between(p,q,u);
    if(gift && t>=.485 && t<.855) target[0]+= .45*(1-ease(.65,1.22,stage.aspect ?? 1.6));
    stage.camera(between(a,b,u),target,f);
  };
  if(gift && t<.22)
    return move([-.54,1.28,3.63],[.29,1.25,2.52],[0,1.01,0],[0,1.15,0],37,0,.24);
  if(gift && t<.365)
    return move([.04,1.56,1.03],[.25,1.24,.93],[-.053,1.17,.08],[.07,1.17,.12],32,.21,.37);
  if(t<.485)
    return move([.22,1.57,1.38],[-.21,1.19,1.7],[-.56,1.39,0],[-.54,1.36,0],32,gift ? .365 : 0,.49);
  if(t<.73)
    return move([.66,2.91,2.38],[-1.43,.78,2.74],[-.47,.8,0],[-.46,1.03,0],44,.485,.73);
  if(t<.855)
    return move([-1.29,.8,2.42],[-.85,1.04,2.38],[-.50,1.01,0],[-.54,1.16,0],39,.73,.855);
  move([.04,1.46,1.63],[-.34,1.55,1.01],[-.52,1.40,0],[-.55,1.49,0],32,.855,1);
}

function hand(at,yaw,goal,weight){
  const x=goal[0]-at[0],z=goal[2]-at[2];
  return {target:[x*cos(yaw)-z*sin(yaw),goal[1]-at[1],z*cos(yaw)+x*sin(yaw)],weight};
}
function expression(t,blink,gaze,speak,brow){
  const close=1-ease(.002,.014,Math.abs(t-blink));
  const mouth=.79-speak*(.62+.59*sin(165*t+.65*sin(t*35)));
  return [.05,.04,mouth,.03,brow,brow*.89,gaze,close,close];
}

export function court(stage,gift,t) {
  frame(stage,t,gift);
  const offer=ease(.016,.245,t), take=ease(.25,.344,t), release=ease(.34,.49,t);
  const turn=ease(.37,.58,t), rise=ease(.48,.734,t), breathe=sin(t*17);
  const energy=ease(.32,.57,t)*(1-ease(.73,.94,t));
  const lift=.02+rise*1.98;
  const goal=[-.24+.219*offer+.297*release,1+.20*offer-.105*release,.175];
  const yaw=.95-.86*turn;
  stage.shadow(maiden[0],0,.45,.29);
  let received;
  if(gift){
    stage.shadow(father[0],father[2],.44,.27);
    const palm=stage.actor("greek-colonus-keeper",{
      at:father,yaw:-1.08,seconds:t*8,clip:"Ground Idle",
      joints:{Chest:[6+6*offer-8*release,0,0],Head:[10+12*offer-17*release,-13,5]},
      reach:{receive:hand(father,-1.08,[goal[0]+.062,goal[1]-.05,goal[2]],ease(.07,.249,t)),inRight:true},
      face:expression(t,.42,.44,0,.38),
    });
    received=palm;
  }
  const transition = rise>0 && rise<1;
  if(rise<1){
    const reach=hand(maiden,yaw,between(goal,[-.005,1.25,.21],gift ? release : 1),1);
    reach.receive={target:[-.59,1.19,.21],weight:turn};
    const open=turn;
    const palm=stage.actor("greek-ismene",{
      at:maiden,yaw,seconds:t*8,clip:"Idle",
      joints:{Chest:[6*offer-14*turn,0,1],Head:[9+8*offer-37*turn,-13,-4+6*turn],
        "UpperArm.L":[-15*open,0,41*open],"UpperArm.R":[-17*open,0,-47*open]},
      reach,face:expression(t,t<.3?.118:.422,-.36,1-ease(.16,.211,t),.52+.24*turn),
      tide:transition?lift:0,
    });
    if(gift && take<1) seal(stage.mesh,between(palm,received,take),t);
  }
  if(received && take>=1) seal(stage.mesh,received,t);
  if(rise>0){
    const open=1-ease(.74,.94,t),remember=ease(.82,.96,t);
    stage.actor("greek-tiresias",{
      at:maiden,yaw,seconds:t*8,clip:"Ground Idle",
      joints:{Chest:[-8*open+3*remember,0,1],Head:[-19*open+3*breathe,-12+6*remember,2],
        "UpperArm.L":[-15*open,0,41*open],"UpperArm.R":[-17*open,0,-47*open]},
      reach:{receive:{target:between([-.59,1.19,.21],[.025,1.34,.24],remember),weight:1},
        target:[.55,1.25,.18],weight:open},
      face:expression(t,.789,-.18,remember*(1-ease(.962,1,t)),.56),tide:transition?-lift:0,
    });
  }
  threads(stage.mesh,t,lift,energy);
  const halo=ease(.51,.73,t)*(1-.72*ease(.82,1,t));
  if(halo>0) crown(stage.mesh,t,halo);
  stage.light(between(goal,[maiden[0],lift,.15],turn),energy*.81+(gift ? .28 : 0)*offer*(1-turn));
}
