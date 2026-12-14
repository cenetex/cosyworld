const ink = "#291f2a", paper = "#fff1cd", brass = "#e9ad54", saddle = "#8f5134";
const copper = "#b56a39", moss = "#347058", silk = "#f7dcb4", plum = "#4d3840";
const cast = {
  "hoppycat-tapi-lilt": ["cat", "#ed8634", "#fff3df", "#2756a6", "#aad65d", moss],
  "hoppycat-rill-current": ["otter", "#916047", "#e2ac74", "#2656a0", "#754122", moss],
  "hoppycat-patch-fern": ["hare", "#c08b52", "#ffe5b2", "#23725e", "#90ae47", "#426e3a"],
  "hoppycat-lumen-facet": ["fox", "#aba8bf", "#f6f0e0", "#28588d", "#b79752", "#5092b5"],
  "hoppycat-nix-fermata": ["bat", "#544c60", "#726173", "#39303e", "#80bf55", "#c74227"],
  rati: ["mouse", "#d59571", "#ffe3bf", "#cb7932", "#854725", "#344563"],
};
const sides = [-1,1];
const arc = (n, point) => Array.from({length:n+1}, (_,i) => point(i/n));

function portrait({oval, line, tube, ring}, [kind, fur, muzzle, , iris], h, asleep) {
  const mouse = kind === "mouse", hare = kind === "hare", fox = kind === "fox";
  const bat = kind === "bat", cat = kind === "cat", otter = kind === "otter";
  const roll = asleep ? (bat || otter ? -.27 : .23) : (hare || cat ? -.07 : .05);
  const tilt = asleep ? .29 : -.05;
  const headY = h + (hare ? .629 : .675);
  function at([x,y,z]) {
    const b = y*Math.cos(tilt)-z*Math.sin(tilt);
    return [x*Math.cos(roll)-b*Math.sin(roll), headY+b*Math.cos(roll)+x*Math.sin(roll),
      (asleep ? .084 : .018) + y*Math.sin(tilt)+z*Math.cos(tilt)];
  }
  const shape = (p,r,k,rake=0,n=12) => oval(at(p),r,k,[tilt,0,roll+rake],n);
  const lock = (points,r,k,n=7) => tube(points.map(at),r,k,n);
  const stroke = (points,k,w) => line(points.map(at),k,w);

  shape([0,0,0],[otter ? .238 : .208,.196,.183],mouse ? muzzle : fur,0,24);
  if (cat) {
    shape([.085,.077,.084],[.112,.105,.091],"#3b2b36",.36);
    shape([-.03,.033,.147],[.047,.14,.04],muzzle,-.13);
  }
  if (mouse) {
    shape([0,.086,-.1],[.24,.164,.18],plum);
    for (const s of sides) for (let j=0;j<4;j++) {
      const hair = arc(14,t=>[s*(.185+.026*j+.036*Math.cos(t*12+j)),.152-.57*t,
        .06-.079*j+.036*Math.sin(t*12+j)]);
      lock(hair,[.052,...Array(13).fill(.034),.005],j%2 ? "#653738" : "#4a2c31");
      stroke(hair.map(([x,y,z])=>[x,y,z+.031]),"#b76b45",1.85);
    }
  }
  for (const s of sides) {
    if (mouse || otter || hare) {
      const p = hare ? [s*.128,.306,-.052] : [s*(mouse?.202:.182),otter?.113:.17,-.03];
      const rot = -s*(hare ? s===1 ? .32 : .57 : .25);
      const sizes = hare ? [.079,.233,.052] : otter ? [.058,.057,.032] : [.132,.139,.053];
      shape(p,sizes,mouse ? "#925143" : fur, rot,16);
      shape([p[0],p[1],p[2]+.027],[sizes[0]*.74,sizes[1]*.83,sizes[2]*.64],
        otter ? "#4e302d" : "#ef9980",rot);
    } else {
      const y = bat ? .383 : fox ? .327 : .31;
      const tip = [s*(bat?.201:.19),y,-.034];
      const ear = [[s*.108,.107,0],[s*.152,.2,-.005],tip];
      lock(ear,[.101,.076,.005],cat && s===1 ? ink : fur,12);
      lock([[s*.117,.14,.048],[s*.15,.206,.043],[s*.187,y-.036,-.01]],
        [.058,.044,.003],"#eb9171",10);
      stroke([[s*.09,.145,.106],[s*.15,.226,.079],tip],ink,1.35);
    }
    if (fox || cat) {
      for(let j=0;j<3;j++) {
        const y=.027-.045*j;
        lock([[.14*s,y,.067],[.19*s,y-.025,.044],[s*(.256-.014*j),y+.013-.014*j,.009]],
          [.06,.042,.002],j===2 ? muzzle : fur);
      }
    }
    if (hare || otter) {
      if(s===1) lock([[-.037,.157,.123],[0,.181,.113],[.037,.157,.123]],.012,saddle);
      const lens = at([s*.085,.157,.111]);
      ring(lens,[.062,.054],.013,brass,[tilt-.45,0,roll]);
      shape([s*.085,.157,.111],[.054,.046,.024],"#226485");
      stroke([[s*.066,.176,.13],[s*.1,.166,.136]],paper,2.1);
      if (hare && s===-1) {
        for (let j=0;j<5;j++)
          shape([-.16+.08*Math.cos(j*1.2),.115+.07*Math.sin(j*1.2),.085],
            [.022,.063,.02],j%2?moss:"#699443",j*1.2,8);
      }
    }
    const eye = .089*s;
    if (asleep) {
      const lid=arc(8,t=>[eye+s*(t-.5)*.089,.01-.016*Math.sin(t*Math.PI),
        .178-.04*t+.009*Math.sin(t*Math.PI)]);
      lock(lid,[.003,...Array(7).fill(.008),.001],ink,6);
    } else {
      shape([eye,.011,.153],[.048,.057,.028],ink,-s*.14,16);
      shape([eye,.008,.163],[.042,.047,.027],iris,0,16);
      shape([eye,.012,.175],[.024,.041,.021],ink);
      shape([eye-.012,.03,.194],[.012,.013,.005],paper,0,8);
      shape([eye+.011,-.011,.195],[.005,.005,.004],paper,0,6);
    }
    stroke([[s*.051,.082,.16],[s*.087,.097,.138],[s*.132,.076,.119]],plum,2.7);
    const depth = mouse || fox || otter ? .177 : .156;
    shape([.047*s,-.067,depth],[.078,.057,.058],muzzle,-.13*s,16);
    for (let j=0;j<3;j++) {
      const y=-.047-.016*j;
      stroke([[s*.078,y,depth+.051],[s*.147,y+.007,.21],[s*.258,y+.05-.033*j,.167]],
        j===1 ? paper : "#805745",1.05);
    }
  }
  const tip = mouse || fox || otter ? .237 : .214;
  shape([0,-.041,tip],[otter?.034:.025,.018,.017],otter||fox ? ink : "#954747");
  lock([[-.044,-.088,tip-.014],[0,-.103,tip-.02],[.048,-.084,tip-.017]],[.002,.007,.001],ink);
  if (!asleep) {
    shape([0,-.104,tip-.04],[.035,.021,.016],ink);
    shape([0,-.112,tip-.031],[.021,.011,.014],"#e88470");
  }
  if (fox || mouse || bat) for(let i=0;i<5;i++) {
    const x=.043*(i-2);
    lock([[x,.123,.097],[x+.029,.187,.102],[x-.034,.221+.019*(i%3),.024]],
      [.048,.042,.001],mouse ? (i%2?plum:"#743f32") : i%2 ? fur : fox ? "#cbc1bc" : "#665774");
  }
}

// Hem rings are rippled in depth. Stitch neighbouring rings into one shell.
function dress({face, line},h,asleep,k,mouse) {
  let previous;
  for (const [j, [height,width,depth]] of [
    [h+.235,.133,.123],[h+.064,.202,.169],
    [asleep?.342:h-.16,asleep?.307:.259,asleep?.331:.215],
    [asleep?.174:mouse?.205:.378,.304,asleep?.323:.267],
    [asleep?.149:mouse?.164:.341,.318,asleep?.311:.273],
  ].entries()) {
    const band = arc(36,t=>{
      const a=t*Math.PI*2;
      const fold=.009*Math.sin(11*a+.41*j);
      return [(width+fold)*Math.sin(a),height+.009*Math.cos(7*a),
        (depth+fold)*Math.cos(a)+(asleep?.027*j:0)];
    });
    if(previous) for(let i=0;i<36;i++) {
      const tint = j===4 ? (mouse?silk:brass) : mouse && Math.cos(i*Math.PI/18)>.49 ? paper : k;
      face(previous[i],band[i],band[i+1],tint);
      face(band[i+1],previous[i+1],previous[i],tint);
    }
    if(j===3) line(band,mouse?saddle:brass,2);
    if(!asleep && j===3) for(const i of [3,6,30,33]) {
      const [x,y,z]=band[i];
      line([[x,y,z],[x*.847,y+.114,z*.86],[x*.756,y+.2,z*.78]],mouse?saddle:brass,1.4);
    }
    previous=band;
  }
}

function wings({tube,face,line}, h, asleep) {
  for(const s of sides) {
    const root=[s*.108,h+.417,-.085];
    const arch=[s*.346,h+.511,-.174];
    const tip=[s*.54,asleep?.176:.668,-.101];
    const end=[s*.162,asleep?.046:.523,-.144];
    const scallop = arc(24,t=>[
      tip[0]+(end[0]-tip[0])*t,tip[1]+(end[1]-tip[1])*t + .079*Math.abs(Math.sin(3*Math.PI*t)),
      -.105-.109*Math.sin(t*Math.PI)]);
    face(root,arch,end,plum);
    for(let i=0;i<24;i++)
      face(arch,scallop[i],scallop[i+1],i<8 ? "#423348" : i<16 ? "#58445c":"#3b3040");
    tube([root,arch,tip],[.039,.028,.009],ink);
    for(const i of [8,16,24]) tube([arch,scallop[i]],[.015,.005],"#271f31");
    line(scallop,"#946252",1.4);
  }
}

function tail({tube}, kind, h, asleep, fur, muzzle) {
  const mouse=kind==="mouse", fox=kind==="fox", otter=kind==="otter";
  if (kind==="hare") return;
  if(mouse) {
    const path = arc(22,t=>[.132+.394*Math.sin(t*1.7),h-.015-(asleep?.096:.21)*Math.sin(t*5.1),-.115-.085*Math.sin(t*4)]);
    tube(path,path.map((_,i)=>.021-.00072*i),"#e09076");
    return;
  }
  const s=fox || otter || kind==="bat" ? -1 : 1;
  const curl=asleep ? [[.05*s,.15,-.104],[.25*s,.11,-.15],[.382*s,.099,.041],
    [.369*s,.094,.212],[.281*s,.095,.353],[.17*s,.094,.429],[.044*s,.093,.461]]
    : [[.103*s,h,-.135],[.263*s,h-.125,-.226],[.395*s,h-.059,-.271],
      [.436*s,h+.158,-.259],[.42*s,h+.247,-.222],[.371*s,h+.311,-.168],[.315*s,h+.316,-.139]];
  if(otter) {
    tube(asleep ? curl.slice(0,5) : [[-.067,h,-.13],[-.26,h-.132,-.249],[-.424,h-.116,-.291],[-.535,h-.048,-.282]],
      asleep ? [.078,.077,.06,.043,.012] : [.081,.09,.062,.014],fur);
    return;
  }
  const cat = kind === "cat";
  const smooth = arc(24,u=>{
    const i = Math.min(5, Math.floor(u*6)), t = u*6-i;
    return curl[i].map((a,j)=>{
      const b = curl[i+1][j];
      const m = .5*(b-curl[Math.max(0,i-1)][j]);
      const n = .5*(curl[Math.min(6,i+2)][j]-a);
      return a+(b-a)*t*t*(3-2*t)+t*(1-t)*((1-t)*m-t*n);
    });
  });
  const width = smooth.map((_,i)=>(fox ? (asleep?.085:.112) : .061)*
    (.68+.32*Math.sin(i*Math.PI/24)) * Math.min(1,(25-i)/4));
  tube(smooth,width,fur,12);
  const band = (start,end,k) => tube(smooth.slice(start,end),width.slice(start,end).map(r=>r+.002),k,12);
  if (cat) for(const i of [4,11,18]) band(i,i+5,ink);
  if (fox) band(17,25,muzzle);
}

function satchel({box,oval,tube,line},h,asleep,kind) {
  const s=kind==="cat" ? 1 : -1;
  const y=h+.043, x=s*(asleep?.292:.211), z=asleep?.061:.113;
  const leather = kind==="otter" ? "#234472" : saddle;
  tube([[-s*.151,h+.42,.095],[0,h+.259,.182],[s*.124,h+.16,.143],[x,y,z]],.022,saddle,7);
  box([x,y,z],[.192,.187,.104],leather,[0,-.11*s,.077*s]);
  box([x,y+.04,z+.051],[.19,.072,.03],copper,[0,-.11*s,.077*s]);
  for(const j of sides) {
    const a=x+.052*j;
    box([a,y+.013,z+.066],[.027,.084,.017],"#663b30");
    oval([a,y-.008,z+.078],[.014,.014,.006],brass,[],8);
  }
  line([[x-.082,y-.053,z+.06],[x,y-.067,z+.064],[x+.081,y-.053,z+.061]],brass,1.4);
}

function accessory(tools,kind,h,asleep) {
  const {oval,tube,box,ring,face}=tools;
  if(kind==="otter") {
    for (let j=0;j<3;j++) {
      const y=h+.095+.102*j;
      box([-.098,y,-.184],[.47,.09,.201],saddle);
      box([-.095,y,-.192],[.485,.063,.18],j===2 ? silk : "#436ca7");
      for(const s of sides) box([-.098+.13*s,y,-.21],[.033,.106,.182],copper);
    }
    oval([.07,h+.271,.172],[.071,.071,.019],silk);
    ring([.07,h+.271,.181],[.067,.067],.012,brass);
    face([.058,h+.267,.195],[.083,h+.275,.195],[.044,h+.332,.195],"#ad3c27");
    face([.058,h+.267,.195],[.083,h+.275,.195],[.097,h+.213,.195],ink);
  }
  if(kind==="bat") {
    const end = asleep?.058:.469;
    tube([[.115,h+.425,.139],[.188,h+.224,.176],[.262,end+.063,.19],[.292,end,.201]],
      [.059,.055,.055,.063],"#c74629");
    tube([[-.23,h+.045,.179],[-.231,h-.009,.179],[-.231,h-.04,.179]],
      [.018,.036,.052],brass);
    oval([-.231,h-.046,.179],[.016,.015,.016],copper);
  }
  if(kind==="fox") {
    const top=[0,h+.365,.178], bottom=[0,h+.204,.201];
    const corners=[[-.051,h+.302,.197],[0,h+.306,.227],[.051,h+.302,.197],[0,h+.293,.171]];
    corners.forEach((p,i)=>{
      const q=corners[(i+1)%4];
      face(top,p,q,["#fbabb3","#ffe7ce","#9579d7","#a7d8ec"][i]);
      face(bottom,p,q,["#5dccd3","#7f9cf5","#d996f8","#8cd4ff"][i]);
    });
    for (let j=0;j<3;j++) {
      const x=-.225+.023*j;
      tube([[x,h+.106,.135],[x-.014,h+.172+.014*(j%2),.147]],.01,j%2 ? brass : copper,7);
    }
  }
  if(kind==="hare") {
    for(let j=0;j<3;j++) {
      const x=-.092+.085*j;
      oval([x,h+.304,.164],[.028,.065,.013],j%2 ? "#b5d26a" : "#6c9a4d",[0,0,j-1],10);
      oval([x,h+.306,.178],[.014,.015,.008],paper,[],8);
    }
  }
  if(kind==="cat") {
    box([.088,h+.3,.162],[.094,.122,.016],brass,[0,0,.129]);
    box([.088,h+.292,.172],[.079,.087,.005],paper,[0,0,.129]);
    oval([.088,h+.304,.178],[.022,.024,.006],moss,[],8);
    box([.088,h+.269,.178],[.044,.007,.006],saddle);
  }
}

export function archiveFigure(id, tools, asleep) {
  const spec=cast[id];
  if (!spec) return;
  const [kind,fur,muzzle,cloth,,scarf]=spec;
  const {oval,tube,ring,line}=tools;
  const mouse=kind==="mouse", fox=kind==="fox", hare=kind==="hare";
  const cat=kind==="cat", otter=kind==="otter", bat=kind==="bat";
  const h=asleep?.152:.649;
  const cuffs=fox || hare ? silk : cloth;
  const paw=mouse ? "#f7c396" : otter ? "#51302c" : bat ? "#665870" : muzzle;
  if (bat) wings(tools,h,asleep);
  tail(tools,kind,h,asleep,fur,muzzle);
  const hip=asleep?-.033:0;
  oval([0,h,hip],[.193,.15,.143],mouse||hare?cloth:cat?muzzle:bat||fox?plum:fur);
  oval([0,h+.211,0],[otter?.217:.192,.29,.158],cloth,[],20);
  if(hare || mouse || fox) dress(tools,h,asleep,cloth,mouse);
  if(cat || mouse) oval([0,h+.217,.068],[.102,.268,.111],mouse ? paper : muzzle);
  if (!mouse) {
    ring([0,h+.125,0],[.199,.17],.021,saddle,[Math.PI/2,0,0]);
    ring([0,h+.129,.192],[.026,.021],.005,brass);
    satchel(tools,h,asleep,kind);
  }
  oval([0,h+.473,.002],[.114,.11,.101],fur);
  if (fox) for (const s of sides) {
    tube([[s*.106,h+.45,.105],[s*.099,h+.38,.15],[s*.028,h+.349,.159]],
      [.052,.046,.013],silk);
    tube([[s*.147,h+.441,.092],[s*.125,h+.381,.151],[s*.11,h+.29,.135]],.021,saddle);
    oval([s*.116,h+.347,.153],[.014,.014,.009],brass,[],8);
  }
  for (const s of sides) {
    const knee=asleep ? [s*.116,cat||bat?.313:otter?.242:.221,.242] : [s*.119,.351,s*.038];
    const ankle=asleep ? [s*.127,.103,.314] : [s*.147,.109,s*.051];
    const foot=[ankle[0],asleep?.087:.073,ankle[2]+(asleep?.037:.047)];
    const boots=mouse || hare || fox;
    const trouser=bat||fox?"#493e4b":cat&&s>0?ink:fur;
    tube([[s*.088,h,hip],knee,ankle],[.101,.083,.061],trouser,12);
    oval(knee,[.082,.086,.089],trouser);
    if (cat && !asleep) {
      for (const j of [0,1]) {
        const a=.23+j*.05;
        oval([s*.136,a,s*.047],[.077,.024,.079],s>0 ? fur : ink,[.21,0,.23*s],10);
      }
    }
    if (boots) {
      tube([ankle,[s*.135,asleep?.128:.235,asleep?.291:ankle[2]]],[.069,.081],saddle);
      oval([s*.132,asleep?.118:.235,asleep?.291:ankle[2]],[.082,.027,.079],copper);
      if (!asleep) for(const j of [0,1,2]) {
        const y=.16+j*.022;
        const x=s*.14, z=ankle[2]+.079;
        tube([[x-.032,y,z-.011],[x,y+.004,z],[x+.032,y+.014,z-.01]],.005,brass,6);
      }
    }
    oval(foot,[.083,asleep?.085:.073,asleep?.096:.13],boots ? "#684036" : paw,
      [asleep?.335:0,.139*s,0]);
    if (boots) {
      oval([foot[0],.033,foot[2]],[.083,.032,asleep?.091:.128],plum,[0,.139*s,0]);
    } else for(let j=-1;j<=1;j++) {
      const x=foot[0]+j*.038;
      oval([x,foot[1]+.015,foot[2]+.081],[.026,.034,.041],paw,[],10);
      if(asleep && cat) oval([x,.103,foot[2]+.119],[.012,.014,.007],"#de8c76",[],8);
    }

    const shoulder=[s*.153,h+.373,0];
    const waving = !asleep && (cat || hare) && s===1;
    const elbow=asleep ? [s*.21,h+.221,.154] :
      waving ? [s*.288,h+.247,.065] : [s*.243,h+.172,.074];
    const hand=asleep ? [s*.072,h+(cat||bat?.252:.217),.303]
      : waving ? [.403,h+.373,.185]
      : mouse ? [s*.069,h+.18,.232]
      : fox && s<0 ? [-.263,h+.238,.292]
      : s>0 ? [.267,h+.143,.283] : [-.247,h+.088,.172];
    tube([shoulder,elbow,hand],[.099,.079,.056],cuffs,12);
    oval(shoulder,[.096,.107,.099],cuffs);
    oval(elbow,[.083,.084,.079],cuffs);
    const cuff=hand.map((a,i)=>a+(elbow[i]-a)*.31);
    tube([cuff,cuff.map((a,i)=>a+(elbow[i]-a)*.14)],.079,otter||cat?brass:silk);
    oval(hand,[.068,.059,.072],paw);
    if(waving) {
      oval([hand[0],hand[1],hand[2]+.068],[.034,.03,.009],"#e88975",[],10);
      for(let j=-1;j<=1;j++) {
        oval([hand[0]+j*.04,hand[1]+.055,hand[2]+.026],[.023,.034,.028],paw,[0,0,-j*.25],8);
        oval([hand[0]+j*.04,hand[1]+.061,hand[2]+.052],[.012,.015,.008],"#dc8976",[],8);
      }
    } else for(let j=-1;j<=1;j++)
      oval([hand[0]+j*.027,hand[1]-.013,hand[2]+.047],[.022,.031,.034],paw,[],8);
    oval([hand[0]-s*.04,hand[1]+.032,hand[2]+.029],[.028,.033,.039],paw,[],8);
  }
  if (!fox) {
    for(let j=0;j<2;j++)
      ring([0,h+.443+.032*j,.017],[.169,.154],.037,scarf,[1.34,.02,.075*j]);
    if(!bat) oval([-.076,h+.401,.176],[.028,.034,.013],brass);
    if(cat || otter) for(const j of [-1,1]) {
      oval([-.137,h+.428+.032*j,.148],[.058,.024,.017],moss,[0,0,-.39*j],10);
      line([[-.17,h+.427+.046*j,.17],[-.104,h+.419,.176]],"#b0ce5e",1.7);
    }
    if(mouse || hare) {
      const end=asleep?.17:h-.114;
      tube([[.152,h+.46,.009],[.253,h+.296,-.106],[.326,end+.133,-.129],[.42,end,-.073]],
        [.06,.061,.054,.067],scarf);
      for(let i=0;i<5;i++)
        line([[.41,end,.014*i-.11],[.47,end-.078+.01*i,.02*i-.1]],scarf,2);
    }
  }
  accessory(tools,kind,h,asleep);
  portrait(tools,spec,h,asleep);
  if(asleep) return [.08,h+.224,.34];
  if(mouse) return [0,h+.18,.275];
  if(cat || hare) return [.403,h+.373,.224];
  return [.268,h+.147,.32];
}
