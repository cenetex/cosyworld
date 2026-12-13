import { ink, cubic } from "./brush.mjs";

const outline = "#221927";
function blend(a, b, k) {
  return "#"+[1,3,5].map(i=>{
    const x=parseInt(a.slice(i,i+2),16), y=parseInt(b.slice(i,i+2),16);
    return Math.round(x+(y-x)*k).toString(16).padStart(2,"0");
  }).join("");
}

function brushes(ctx,r,s) {
  const dye="#"+r.hairColor;
  const glow=s.glow;
  const base=blend(dye,"#303263",.28-.23*glow);
  const rim=blend("#9bbafa","#ffce7f",glow);
  return {
    base, rim, shadow:blend(base,"#100e23",.41), deep:blend(base,"#0c0920",.71),
    light:blend(base,blend("#91aaf2","#ffcb99",glow),.32),
    sheen:blend(base,rim,.60), gold:"#"+(r.trim||"e8b657"),
    d:(p,c=base,line=outline,w=1.45)=>ink(ctx,p,c,line,w),
    edge:(p,c=base)=>ink(ctx,p,c),
    stroke:(color,a,b,c,d)=>cubic(ctx,color,a,b,c,d),
  };
}

function temples(ctx,r,s,p,side){
  const {d,edge,stroke,light,base,shadow,sheen,deep,rim}=p;
  const n=r.hairVariant||0;
  const part=45*s.yaw+(n-1.5)*6;
  ctx.save();
  ctx.translate(part,0);
  ctx.scale(side*(1-side*part/113),1);
  const wind=Math.sin(2.13*s.time+side)*2.8;
  ctx.transform(1,0,wind/124,1,wind,0);
  d("M-2 -149 C28 -181 124 -136 123 -31 Q122 -6 109 11 Q111 -8 101 -13 L102 9 Q97 3 92 -19 L87 -10 Q85 -44 62 -57 Q50 -60 40 -70 L47 -59 Q27 -65 12 -90 L15 -80 Q6 -86 -3 -104Z");
  edge("M6 -128 C8 -87 55 -98 82 -53 L73 -62 Q103 -37 101 -14 L102 6 L92 -19 L87 -10 Q80 -51 53 -61 L43 -68 L47 -59 Q15 -78 6 -128Z",shadow);
  edge("M23 -142 Q66 -139 90 -103 L76 -112 L95 -92 L70 -105 L76 -97 Q54 -114 29 -114 L40 -120 L17 -123Z",light);
  edge("M78 -113 L88 -99 L63 -112 L69 -105 L48 -116L59 -116Z",sheen);
  stroke(deep,[27,-134,0],[35,-89,4],[94,-105,3],[92,-36,0]);
  stroke(base,[34,-91,7],[75,-75,19],[60,-43,8],[92,-40,0]);
  stroke(deep,[23,-109,0],[48,-80,2],[58,-37,2],[94,-38,0]);
  stroke(rim,[66,-137,0],[110,-133,3],[123,-59,3],[119,-38,0]);
  stroke(sheen,[82,-107,0],[118,-111,1],[131,-56,3],[120,-63,0]);
  ctx.restore();
}

export function hair(ctx,r,s,front){
  const p=brushes(ctx,r,s);
  ctx.save();
  ctx.lineJoin="round";
  if(!front){
    p.d("M-117 40Q-153 -157 -10 -161 Q115 -171 120 -27 Q126 73 79 97 L83 84 Q61 122 12 121 L25 111 Q-68 121 -99 55 L-96 79Z",p.shadow);
  }else{
    p.d("M-118 -22 C-135 -186 122 -228 117 -27 Q104 -112 0 -86 Q-97 -104 -118 -22Z");
    for(const side of [-1,1])temples(ctx,r,s,p,side);
  }
  ctx.restore();
}
