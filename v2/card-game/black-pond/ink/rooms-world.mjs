import { samples } from "../../landscape/relief.mjs";
import { atelier } from "./aegean-art.mjs";

const ink="#302236",oak="#925039",walnut="#56313a",maple="#d89456",brass="#e2a84c",cream="#ffe0a1",ruby="#9e243b",teal="#265361",twilight="#29324e",paper="#eee3bc";
const sides=[-1,1], tau=Math.PI*2;
const steps=(n,fn)=>Array.from({length:n+1},(_,i)=>fn(i/n,i));
const circle=(x,y,z,r,stretch=1)=>steps(24,t=>[x+r*Math.sin(t*tau),y+r*stretch*Math.cos(t*tau),z]);

function workshop(g,id,seed,night){
  const art=atelier(g,samples(seed,id)("interior"));
  const {block,stroke,quad,turn,roll,triangle}=art;
  function panel(x,y,z,w,h,k,tag=0){
    const l=x-w/2, r=l+w;
    quad([l,y,z],[r,y,z],[r,y+h,z],[l,y+h,z],k,tag);
  }
  function frame(x,y,z,w,h,k=walnut,s=.075){
    for(const d of sides){
      block(x+d*w/2,y,z,s,h,.09,k,maple,ink);
      block(x,y+(d+1)*h/2-s/2,z,w+s,s,.12,k,maple,ink);
    }
  }
  function dial(x,y,z,r){
    const rim=circle(x,y,z,r);
    for(let i=0;i<24;i++) triangle([x,y,z],rim[i],rim[i+1],paper,6);
    stroke(rim,ink,7);stroke(circle(x,y,z+.001,r*.93),brass,2);
    stroke([[x-r*.55,y+r*.42,z],[x,y,z],[x+r*.58,y+r*.63,z]],ink,5);
  }
  function badge(x,y,z,s){
    const p=(a,b)=>[x+a*s,y+b*s,z];
    const edge=[p(-.48,.59),p(.48,.59),p(.48,-.21),p(0,-.63),p(-.48,-.21)];
    for(let i=0;i<5;i++) triangle(p(0,0),edge[i],edge[(i+1)%5],ruby);
    stroke([...edge,edge[0]],brass,4);
    stroke([p(-.2,-.26),p(-.2,.35),p(.1,.35),p(.21,.25),p(.21,.13),p(.09,.04),p(-.2,.04),p(.03,.04),p(.26,-.26)],cream,5*s);
    block(x,y+.6*s,z-.04,1.18*s,.046,.09,brass);
  }
  function planks(tiles=false,bright=false){
    const colors=tiles?(bright?["#cf886a","#c88063","#e09c76"]:["#6a837b","#47676a"]):["#a55f46","#ac6745","#c27d52","#a8694b"];
    const h=tiles?.72:.38;
    for(let i=0;i*h<10;i++){
      const z=2.7-i*h;
      for(let j=-2;j<2;j++){
        const x=(j+.5)*5;
        quad([x-2.5,.65,z],[x+2.5,.65,z],[x+2.5,.65,z-h],[x-2.5,.65,z-h], colors[(j+i+2)%colors.length]);
      }
      stroke([[-8,.652,z],[8,.652,z]],ink,1.35);
      const pitch=tiles?.72:2.45;
      for(let x=-8+(tiles&&!bright?0:i%2*pitch*.5);x<8;x+=pitch){
        stroke([[x,.652,z],[x,.652,z-h]],walnut,1.15);
        if(!tiles)stroke([[x,.652,z-.12],[x+roll()*1.1,.652,z-.15],[x+1.55,.652,z-.11]],maple,1.24);
      }
    }
  }
  function room(k){
    block(0,.65,-3.3,24,6,.2,k);
    block(0,.65,-3.13,24,1.05,.14,walnut,maple);
    for(let x=-9;x<=9;x+=.56)block(x,.65,-3.04,.04,1.06,.05,oak);
    for(const y of [.67,1.68,4.78,5.16])block(0,y,-3.03,22,.11,.22,oak,maple,ink);
    for(const d of sides) {
      block(d*5.15,.65,.3,.29,6,7,k,walnut,k);
      for(let z=-3;z<2;z+=1.6)block(d*4.96,.65,z,.18,5.1,.21,walnut,maple,oak);
    }
    block(0,5.42,0,11,.16,7,walnut);
    for(let z=-3;z<2;z+=1.6)block(0,5.05,z,10,.37,.25,oak,walnut,ink);
  }
  function window(x,y,w,h,dark=night,z=-3){
    panel(x,y,z,w,h,dark?"#213452":"#84cde0",6);
    panel(x,y,z+.008,w,h*.59,dark?"#384266":"#ffecac",6);
    for(let j=0;j<12;j++){
      const a=x-w/2+w*(j+.5)/12, t=h*(.09+.23*roll());
      panel(a,y,z+.02,w/12,t,dark?twilight:"#709198");
      if(dark) panel(a,y+t*.64,z+.025,.043,.075,cream,4);
      stroke([[a,y+h*.97,z+.045],[a-.063,y+h*.76,z+.045]],dark?"#6482a7":paper,1.48);
    }
    frame(x,y,z+.065,w,h);
    for(let j=1;j<4;j++)block(x+w*(j/4-.5),y,z+.075,.046,h,.056,oak);
    block(x,y+h*.63,z+.08,w,.058,.065,oak);
    block(x,y-.068,z+.06,w+.22,.092,.32,oak,maple);
  }
  function table(x,z,w,h=.87,d=.82,k=maple){
    block(x,.65+h-.1,z,w,.1,d,oak,k,walnut);
    for(const a of sides)for(const b of sides)block(x+a*(w/2-.108),.65,z+b*(d/2-.108),.085,h-.1,.085,walnut,oak,ink);
    stroke([[x-w/2,.65+h,z+d/2],[x+w/2,.65+h,z+d/2]],cream,1.2);
  }
  function shade(x,y,z,r,k=brass,hanging=true){
    if(hanging)block(x,y,z,.022,5.52-y,.022,ink);
    turn(x,y,z,[[0,.12*r],[r*.14,r,cream],[r*.55,r*.63],[r*.78,r*.56],[r*.85,.15*r,walnut]],[k],12);
    panel(x,y-.072,z,.15,.1,cream,4);
    stroke(steps(20,t=>[x+r*Math.sin(t*tau),y+.14*r,z+r*Math.cos(t*tau)]),cream,2.2);
  }
  function plant(x,y,z,r){
    turn(x,y,z,[[0,.72*r],[r,r,"#ac5037"],[1.12*r,1.12*r,maple],[1.16*r,.04*r,walnut]],[],9);
    panel(x,y+r*.36,z+r,.72*r,.4*r,paper);
    for(let i=0;i<16;i++){
      const a=i*2.4, l=r*(1+roll()*1.2), tip=[x+l*Math.cos(a),y+r*(1.3+roll()*2.55),z+l*Math.sin(a)];
      const p=[x,y+r,z],m=p.map((v,j)=>(v+tip[j])/2);
      const side=d=>[m[0]+d*r*.53*Math.sin(a),m[1]+r*.5,m[2]-d*r*.53*Math.cos(a)];
      quad(p,side(1),tip,side(-1),["#97bb55","#3e8a50","#296050","#6ea542"][i%4],2);
      stroke([p,[m[0],m[1]+r*.55,m[2]],tip],"#dcda73",1.4);
    }
  }
  function shelf(x,w=1.95,cards=false){
    block(x,.65,-2.79,w,4.18,.47,ink);
    for(const d of sides)block(x+d*w/2,.65,-2.64,.13,4.21,.59,oak,maple,walnut);
    for(let j=0;j<=6;j++){
      const y=.65+j*.68;
      block(x,y,-2.52,w,.085,.5,oak,maple,walnut);
      if(j===6)break;
      for(let a=x-w/2+.16;a<x+w/2-.13;a+=cards?.27:.15){
        const h=.23+roll()*.32,k=cards?paper:[ruby,teal,maple,walnut,"#626643"][Math.floor(roll()*5)];
        block(a,y+.085,-2.44,cards?.24:.142,h,.23,k,paper,ink);
        stroke([[a-.055,y+h,-2.32],[a+.055,y+h,-2.32]],cards?ruby:brass,2.2);
      }
    }
  }
  return {...art,room,planks,window,dial,badge,plant,table,shade,shelf,panel,frame,night};
}

function academy(a,id){
 const {room,planks,window,dial,badge,plant,table,shade,shelf,panel,frame,block,turn,stroke,tree,roll,quad}=a;
 const lab=id.endsWith("lab"),lunch=id.endsWith("cafeteria");
 if(id.endsWith("courtyard")){
   planks(true,true);
   block(0,.65,-6.7,22,4.67,.44,"#b85845");
   block(0,.65,-5.85,2.54,5.33,1.47,"#b45439");
   for(let i=0;i<23;i++)stroke([[-9,.8+i*.2,-6.47],[9,.8+i*.2,-6.47]],"#dc885b",1.24);
   for(const d of sides){
     for(let i=0;i<6;i++) for(const y of [1.22,3.52])window(d*(2.17+i*1.35),y,.92,1.38,a.night,-6.41);
     tree(d*5.8,.65,-3,1.66);
     block(d*2.6,.65,-2.3,.078,3.93,.078,ink);
     badge(d*2.6,3.61,-2.21,1.22);
     table(d*3,-1.25,2,.47,.54);
     block(d*3,1.11,-1.48,2,.42,.09,oak);
     for(let i=0;i<6;i++)plant(d*(3.44+i*.5),.65,-.25,.18+roll()*.13);
   }
   for(const y of [3.54,5.67])block(0,y,-5.82,2.76,.16,1.72,cream);
   dial(0,4.56,-5.06,.74);
   panel(0,.65,-5,1.75,2.57,walnut);
   frame(0,.65,-4.94,1.75,2.57,cream,.14);
   return;
 }
 if(id.endsWith("greenhouse")){
   planks(true,true);
   for(let i=-3;i<=3;i++)window(i*1.43,.7,1.43,3.5,a.night,-4.3);
   for(const d of sides){
     tree(d*4.2,.65,-6.4,1.6);
     for(let z=-4;z<2;z+=1.3){
       block(d*3.86,.65,z,.11,3.52,.12,teal);
       quad([0,5.51,z],[0,5.4,z],[d*3.92,4.07,z],[d*3.92,4.2,z],teal);
       stroke([[0,5.4,z],[d*3.92,4.07,z]],cream,2);
     }
     for(let i=0;i<4;i++){
       const x=d*(1.41+.63*i),y=3.14+roll()*.74,z=-2.66+i*.42;
       plant(x,y,z,.24);
       for(const f of sides)stroke([[x+f*.21,y+.13,z],[x,4.89,z]],ink,2);
     }
     for(let i=0;i<6;i++){
       const z=-3+i*.8;
       table(d*2.98,z,1.58);
       for(let j=0;j<3;j++)plant(d*(2.47+j*.51),1.52,z,.17+roll()*.13);
       plant(d*2,.65,z,.18+roll()*.12);
     }
   }
   badge(0,3.92,-3.9,1.02);
   return;
 }
 room(lab?"#6e8890":lunch?"#b96a4b":"#e5b887");
 if(id.endsWith("library")){
   planks();
   window(0,1.35,2.54,3.45);
   for(const d of sides){
     for(const x of [2.3,4.28])shelf(d*x);
     table(d*2.21,-1.22,2.34);
     block(d*2.3,1.52,-1.22,.04,.55,.04,brass);
     shade(d*2.3,2.02,-1.22,.31,"#298c64",false);
     for(let i=0;i<4;i++)block(d*1.62+i*.018,1.52+i*.085,-1.18,.45,.083,.32,[ruby,teal,walnut,paper][i],paper);
   }
   for(const x of [-3.68,-3.03])block(x,.65,-2.1,.074,3.86,.1,maple);
   for(let i=0;i<10;i++)block(-3.36,.89+i*.37,-2.1,.61,.064,.12,oak,maple);
   badge(1.45,3.79,-2.2,.94);
   return;
 }
 planks(lab||lunch);
 for(const d of sides){
   window(d*3.8,1.65,2.11,3);
   shade(d*2.26,4,-1,.39,teal);
   plant(d*3.75,.65,-1.98,.41);
   for(let i=0;i<3;i++){
     const z=-2.23+i*1.36,x=d*(2.07+i*.32);
     table(x,z,lunch?3:1.84,.86,.84,lab?twilight:maple);
     for(const b of sides){
       block(x+b*.52,1.51,z,.43,.028,.36,lunch?ruby:paper);
       if(lab){
         const k=b===1?"#42dbec":"#cd80ed";
         turn(x+b*.52,1.54,z,[[0,.178],[.185,.19,k],[.32,.068,"#99c4ca"],[.54,.061,"#bcdce1"],[.57,.09,paper]],[],10);
         stroke([[x+b*.52-.065,2.1,z],[x+b*.52-.068,1.88,z+.06],[x+b*.52-.17,1.64,z+.11]],cream,2);
       }else if(lunch){
         turn(x+b*.52,1.54,z,[[0,.16],[.096,.13,brass],[.113,.016,cream]],[],10);
       }
     }
     block(x,1.08,z+.54,lunch?2.48:.7,.09,.31,ruby);
     for(const b of sides)block(x+b*(lunch?1.12:.27),.65,z+.54,.065,lunch?.46:.97,.08,ink);
     if(!lunch)block(x,1.41,z+.66,.7,.24,.06,ruby);
   }
 }
 panel(0,2.02,-3,4.72,1.93,lab?"#205056":lunch?walnut:paper);
 frame(0,2.02,-2.94,4.72,1.93);
 if(lunch){
    block(0,1.24,-2.66,5,.72,.56,oak,maple);
    for(let i=-4;i<=4;i++){
      block(i*.5,2,-2.84,.44,.52,.17,teal);
      for(let j=0;j<4;j++)stroke([[i*.5-.16,2.11+j*.1,-2.74],[i*.5+.14,2.11+j*.1,-2.74]],paper,1.7);
    }
    block(0,2.62,-2.71,4.92,.19,.73,brass);
    badge(0,3.54,-2.61,1.24);
 }else{
    for(let i=0;i<5;i++)stroke(steps(44,t=>[-2+t*1.81,3.52-i*.253+roll()*.078,-2.988]),lab?paper:teal,2);
    if(lab){
      for(let i=0;i<3;i++){
        stroke(steps(36,t=>{
          const theta=i*Math.PI/3,x=.96*Math.sin(t*tau),y=.32*Math.cos(t*tau);
          return [1.01+x*Math.cos(theta)-y*Math.sin(theta),2.97+x*Math.sin(theta)+y*Math.cos(theta),-2.986];
        }),paper,2);
      }
    }else badge(.95,3.62,-2.88,1.18);
    dial(0,4.43,-2.98,.353);
 }
}

export function roomsWorld(g,{id,seed,night,painting=""}){
 const art=workshop(g,id,seed,night||painting.includes("-night."));
 if(id.startsWith("ruby-high-"))academy(art,id);
}

