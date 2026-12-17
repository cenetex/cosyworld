const sides = [-1, 1];
const lime = "#ffebc4", gold = "#efb755", ink = "#352a3e", clay = "#b0553e", cedar = "#78423b";
const ochre = "#d68833", lapis = "#20558b", copper = "#509285", fig = "#763d60", plum = "#4e344e";

function roof({ block, quad, triangle, stroke }, x, y, z, width, depth, rise, tile, plaster) {
  const peak = d => [x, y + rise, z + d];
  const corner = (s,d) => [x + s * width / 2, y, z + d];
  const f = depth / 2;
  for (const s of sides) {
    triangle(corner(-1, s*f), peak(s*f), corner(1, s*f), plaster);
    quad(corner(s,-f), corner(s,f), peak(f), peak(-f), s > 0 ? tile : cedar);
    for (let i = 0; i < 10; i++) {
      const d = f - i * depth / 10;
      stroke([corner(s,d), peak(d)], i % 3 ? cedar : gold, 1.3);
    }
    block(x, y-.11, z+s*f, width+.1, .11, .13, tile, gold);
  }
  stroke([corner(-1,f), peak(f), corner(1,f)], lime, 3.8);
}

function seat({ block }, x, z, paint, width = 1.82) {
  for (const s of sides) block(x+s*width*.34,.65,z,.19,.36,.43,cedar);
  block(x,1,z,width,.17,.54,paint,lime);
  block(x,1.06,z+.27,width,.025,.018,gold);
}

function gate({ block, stroke }, z, closed, paint, metal) {
  for (const s of sides) {
    block(1.18*s,.65,z,.32,2.63,.76,paint,lime,ink);
    for (const h of [1.06,2.64]) block(1.18*s,h,z,.36,.13,.83,metal);
  }
  block(0,3.23,z,3.41,.36,1.08,paint,lime,ink);
  if (!closed) return;
  for (let i=0;i<12;i++) block((i-5.5)*.17,.65,z,.165,2.58,.14,i%2 ? paint : cedar);
  for (const s of sides) for (const h of [1.06,2.64]) {
    block(.52*s,h,z+.09,.98,.14,.06,metal,gold);
    for (let i=0;i<4;i++) {
      const x = s*(.16+.24*i);
      stroke([[x,h+.04,z+.123],[x,h+.1,z+.123]],lime,3.1);
    }
  }
}

function mycenae(art, closed) {
  const { block, quad, triangle, stroke, roll, cypress } = art;
  const rock = ["#754639","#96503c","#a87258","#905749","#b97c52"];
  for (const s of sides) {
    cypress(s*2.91,.65,-6.23,4.83);
    block(s*3.14,.54,-3.85,3.67,3.96,1.86,ink);
    for (let j=0;j<5;j++) {
      let a = 1.49-.04*j;
      const y = .61+j*.78;
      for (let i=0;i<3;i++) {
        const w = 1.06+roll()*.42, z = -1.98-j*.14-.23*roll();
        const p = (u,v,d=0) => [s*(a+w*u),y+v*.78,z-.14*v-d];
        const tint = rock[Math.floor(roll()*5)];
        quad(p(.01,0),p(.97,0),p(.92,.96),p(.06,.96),tint);
        quad(p(.06,.96),p(.92,.96),p(1,1,1.2),p(0,1,1.2),"#d59c6f");
        quad(p(.01,0),p(.06,.96),p(0,1,1.2),p(0,0,1.2),"#573543");
        quad(p(.97,0),p(.92,.96),p(1,1,1.2),p(1,0,1.2),cedar);
        stroke([p(.01,0),p(.06,.96),p(.92,.96)],"#efb675",2.55);
        a+=w;
      }
    }
  }
  gate(art,-2.74,closed,"#8b3b2c",copper);
  block(0,3.22,-2.59,3.94,.47,1.37,rock[2],gold,ink);
  const crest = [[-1.36,3.69,-2.31],[0,5.31,-2.31],[1.36,3.69,-2.31]];
  triangle(...crest,ink);
  stroke(crest,gold,4);
  for (const s of sides) for (const d of [.41,.83])
    triangle([s*d,3.77,-2.25],[s*.11,5.08-d,-2.25],[s*.07,3.77,-2.25],d>.5 ? copper : gold);
}

function argos(art, name, closed) {
  const { block, column, tree, stroke } = art;
  const palace = name === "argos-palace", shore = name === "argos-sanctuary";
  const h = palace ? 3.88 : 3.32;
  if (shore) gate(art,-3.91,closed,cedar,ochre);
  if (palace) {
    block(0,.62,-5,8.62,h-.38,1,clay);
    block(0,.65,-4.48,2.17,2.69,.1,ink);
    gate(art,-4.12,false,clay,gold);
    roof(art,0,h+.21,-4.28,9.26,2.3,.69,clay,ochre);
  }
  if (!shore) tree(1.68,.65,-6.72,1.36);
  block(0,h,-3.98,9.12,.22,1.75,ochre,lime,cedar);
  for (const s of sides) {
    block(3.73*s,h,-2.24,1.66,.22,2.01,ochre,lime,cedar);
    for (const x of [1.65,3.16,4.33]) column(s*x,.65,-3.24,h-.65,.15);
    for (const x of [3.16,4.33]) column(s*x,.65,-1.49,h-.65,.15);
    for (let i=0;i<2;i++) {
      const x=s*(2.36+i*.37), z=-2.74+i*.65;
      seat(art,x,z,ochre,1.41);
      block(x+s*.69,.65,z,.14,.82,.57,clay,lime);
      stroke([[x-.46,1.169,z],[x,1.175,z+.05],[x+.35,1.17,z]],gold,2.4);
    }
  }
}

function eleusis(art, lower, closed) {
  const { block, turn, stroke, triangle } = art;
  const bronze = "#b57341";
  for (const s of sides) {
    block(s*3.16,.61,-3.52,3.7,2.84,1.39,plum,"#8c5460",ink);
    block(s*3.89,.61,-2.19,1.52,1.58,1.65,"#724351",bronze,plum);
    block(s*3.38,.61,-1.32,2.57,.73,.41,plum,bronze);
    const x = s*1.99;
    block(x,1.21,-2.79,.81,1.8,.12,ink);
    for (const u of [-.45,.45]) block(x+u,1.17,-2.68,.083,1.85,.24,bronze);
    turn(x,1.19,-2.53,[[0,.23],[.15,.25],[.26,.07],[.84,.1],[.96,.36],[1,.32],[1,0]], [bronze,gold],12);
    for (let i=-3;i<=3;i++) {
      const u=x+i*.064;
      triangle([u-.084,2.19,-2.47],[u+.049,2.51+.22*Math.cos(i),-2.47],[u+.084,2.19,-2.47],i%2 ? "#ff8e31" : "#ffe79c",4);
    }
  }
  block(0,3.37,-3.52,10.1,.22,1.69,bronze,gold);
  roof(art,0,3.69,-3.54,10.14,1.99,lower ? .39 : 1.14,plum,ink);
  if (lower) gate(art,-3.24,closed,bronze,"#476361");
  else {
    block(0,.65,-3.57,3,2.73,.48,ink);
    for (let i=0;i<3;i++) block(0,.65+i*.16,-2.95,3.31-i*.21,.16,1.59-i*.45,plum,gold);
  }
  for (let i=-6;i<6;i++) {
    const p = (u,v) => [(i+u)*.41,.658,-1.53+.46*v];
    const edge = [p(0,.08),p(.79,.08),p(.79,.68),p(.42,.68),p(.42,.42),p(.19,.42),p(.19,.92),p(1,.92),p(1,.08)];
    stroke(edge,ink,5.3);
    stroke(edge.map(([x,y,z])=>[x,y+.004,z+.006]),gold,2.4);
  }
}

function susa({ block, turn, quad, stroke }) {
  const glaze = "#1494a9", blue = "#183e69";
  for (let i=0;i<5;i++) block(0,.65+.13*i,-3.28,8.95-.3*i,.13,3.5-.46*i,ochre,lime);
  for (const s of sides) for (const x of [s*1.84,s*3.73]) {
    turn(x,1.29,-2.86,[[0,.49],[.24,.43],[.37,.27],[4.4,.21],[4.51,.36],[4.64,.29]], [glaze,"#67c1bc",blue],14);
    for (const h of [1.48,1.65,5.6]) block(x,h,-2.86,.73,.11,.73,gold);
    for (const d of sides) {
      block(x+.23*d,5.93,-2.86,.46,.36,.67,blue,glaze);
      block(x+.43*d,6.16,-2.86,.27,.32,.58,gold);
    }
  }
  block(0,6.31,-3.49,9.18,.42,2.66,blue,gold);
  block(0,1.26,-4.53,9,4.97,.26,glaze);
  for (const h of [1.51,2.52,4.44,5.54]) {
    block(0,h,-4.36,9,.62,.14,blue);
    for (let i=-9;i<=9;i++) {
      const p = (u,v)=>[i*.46+u,h+v,-4.28];
      quad(p(0,.02),p(.21,.31),p(0,.6),p(-.21,.31),glaze);
      stroke([p(0,.15),p(.12,.31),p(0,.47),p(-.12,.31),p(0,.15)],gold,3.7);
    }
  }
}

function athens(art, name, closed, vessel) {
  const { block, column, temple, tree, stroke } = art;
  const high = name === "acropolis", market = name === "athens";
  if (high) {
    temple(0,.65,-2.93,8.1,3.23,8);
    block(0,4.02,-2.59,8.16,.21,.09,lapis);
  } else {
    block(.83,0,-7.49,6.4,3.48,2.9,"#ab8983",lime);
    for (let j=0;j<3;j++) block(.83,.97+j*.72,-6.01,6.43,.16,.17,"#99696c",lime);
    for (const x of [-1.68,-.34,1.1,2.85]) art.cypress(x,.65,-5.51,2.55+art.roll());
    temple(.83,3.48,-7.45,5.03,1.91,6);
    for (let i=-4;i<=4;i++) {
      const x = i*1.14;
      if (!i || (name==="thinkery" && i===-1)) continue;
      column(x,.65,-2.81,2.46,.134);
      if (!market) {
        block(x,.65,-3.41,1.14,2.51,.21,lime);
        block(x,.65,-3.28,1.14,.66,.1,lapis);
        for (let j=0;j<3;j++) block(x,1.45+j*.43,-3.16,.96,.072,.33,cedar,gold);
        for (let j=0;j<11;j++) {
          const u=x+(art.roll()-.5)*.79;
          block(u,1.52+j%3*.43,-3.16,.074,.19+.16*art.roll(),.16,j%2 ? ochre : clay);
        }
      }
    }
    block(0,3.11,-3.21,10.12,.27,1.44,lapis,gold);
    roof(art,0,3.49,-3.21,10,1.45,.49,clay,lime);
    for (let i=-18;i<=18;i++) stroke([[i*.26,3.14,-2.48],[i*.26,3.33,-2.48]],lime,2.6);
    if (!market) tree(-3.83,.65,-2.19,1.08);
    if (name === "demos-house") {
      block(0,.65,-3.39,2.08,2.44,.16,cedar);
      for (let i=0;i<7;i++) block((i-3)*.29,.65,-3.27,.27,2.39,.12,i%2 ? fig : clay);
    } else if (market) {
      for (const s of sides) {
        const x = s*2.71;
        block(x,2.51,-2.41,2.1,.09,1.24,ochre,gold);
        for (let i=-4;i<=4;i++) block(x+i*.23,2.24,-1.82,.22,.29,.08,i%2 ? ochre : lapis,lime);
      }
    }
  }
  for (const s of sides) {
    seat(art,s*2.71,-1.69,lapis);
    if (market) {
      for (const u of [-.94,.94]) block(s*2.71+u,1.06,-1.92,.082,1.48,.082,cedar);
      for (let i=0;i<4;i++) vessel(s*1.95+i*.32-.49,1.17,-2.28,.37+art.roll()*.38);
    }
  }
}

function house(art, name) {
  const { block, stroke, tree, quad, column } = art;
  const gallery = name==="corinth", hearth = name==="trachis";
  const paint = gallery ? fig : hearth ? "#463439" : "#c46b61";
  const timber = hearth ? ink : cedar, h = gallery ? 5.19 : hearth ? 3.47 : 3.81;
  block(0,.58,-4.16,8.4,h-.58,1.76,hearth ? "#b7764e" : lime);
  block(0,.65,-3.23,8.4,.85,.16,paint,gold);
  roof(art,0,h,-3.08,9.17,4.17,hearth ? 1.8 : .89,hearth ? cedar : clay,paint);
  block(0,.65,-3.19,1.68,2.28,.19,ink);
  block(0,2.94,-3.19,2.16,.2,.36,timber,gold);
  for (const s of sides) {
    const x = s*2.32;
    if (gallery) {
      block(x,3.06,-2.22,3.68,.24,2.21,cedar,gold);
      block(x,3.3,-3.18,2.73,1.64,.24,fig);
      for (let i=-5;i<=5;i++) block(x+i*.29,3.3,-1.22,.079,.78,.11,cedar);
      block(x,4.04,-1.22,3.41,.13,.21,fig,gold);
      for (let i=-7;i<=7;i++) {
        const u=x+i*.21;
        stroke([[u,.71,-3.139],[u+.107,1.13,-3.139],[u,1.49,-3.139]],lime,2.7);
      }
    }
    for (const i of [-1,1]) {
      const u=x+i*1.16;
      if (hearth || gallery) block(u,.65,-1.41,.24,h-.65,.26,timber);
      else column(u,.65,-1.45,h-.65,.2);
    }
    if (hearth) {
      for (let j=0;j<6;j++) block(x,.65+j*.45,-3.15,1.9,.42,.27,j%2 ? "#805040" : cedar);
      block(x,3.17,-2.1,2.81,.23,2.24,timber);
    } else {
      seat(art,x,-2.35,paint);
      for (let j=0;j<8;j++) {
        const p = (k,v) => [x+(k-4)*.21,h-.11-v*(1.01+.24*Math.sin(.41*k)),-1.61+.09*Math.sin(k*1.23)];
        quad(p(j,0),p(j+1,0),p(j+1,1),p(j,1),j%3 ? lime : paint);
      }
    }
  }
  if (hearth) block(2.72,3.11,-3.13,1.18,2.79,.96,ink);
  else tree(4.31,.65,-1.96,.94,true);
}

function delphi(art, name) {
  const { block, temple, cypress, tree, stroke } = art;
  const cliff = name==="tauris", grey = "#807689";
  const heights = cliff ? [1.67] : [.81,1.79,2.72];
  for (const [i,y] of heights.entries()) {
    const x = cliff ? 0 : (i-1)*3.08*(name==="delphi" ? 1 : -1);
    const z = -3.11-i*1.65, w = cliff ? 6.79 : 3.22;
    block(x,0,z,w,y,2.44,grey,lime);
    temple(x,y,z, w*.86,cliff ? 3.2 : 1.76,cliff ? 6 : 4);
    for (const s of sides) {
      block(x+s*w*.46,y+(cliff ? 3.79 : 2.08),z,.14,.26,.18,cliff ? plum : gold);
      if (!cliff) cypress(x+s*1.39,.65,z-.53,y+1.04);
    }
    for (let j=0;j<14;j++) {
      const u=x+w*(j/14-.5);
      stroke([[u,.65,z+1.23],[u+.32,y,z+1.23]],"#b7acab",2.1);
    }
  }
  if (!cliff) tree(-3.49,.65,-1.89,.85);
  block(0,.65,-1.96,2.34,.69,.71,cliff ? plum : "#557147");
  block(0,1.34,-1.96,2.66,.15,.85,cliff ? lime : gold);
}

function terraces(art) {
  const { block, turn } = art;
  for (let i=-2;i<=2;i++) {
    const x=i*2.05,h=2.28-.49*i;
    block(x,.08,-4.88,2.08,h,2.54,lime);
    block(x,.93,-3.55,.73,.86,.16,lapis);
    roof(art,x,.09+h,-4.86,2.16,2.72,.32,copper,lime);
  }
  for (let i=0;i<5;i++) block(0,.65+i*.14,-2.87,7-i*.6,.14,2.24-i*.35,"#9cd0ba",lime);
  for (const s of sides) for (let i=0;i<5;i++)
    turn(s*(3.43-.31*i),.65+.14*i,-1.81-i*.18,[[0,.14],[.16,.16],[.33,.07],[.48,.17],[.56,0]], [copper,"#afdacb"],10);
}

function camp(art, name, closed) {
  const { block, quad, stroke, roll } = art;
  const troy=name==="troy", trojan=name==="trojan-camp";
  for (const s of sides) {
    for (let i=0;i<4;i++) {
      const x=s*(1.99+i*1.68), h=(troy ? 4.72 : 3.67)-.19*i, z=troy ? -3.82 : trojan ? -5.92 : -7.84;
      block(x,.12,z,1.71,h,1.56,"#994f40",ochre);
      quad([x-.85,.24,z+1.56],[x+.85,.24,z+1.56],[x+.85,h,z+.79],[x-.85,h,z+.79],i%2 ? "#c87559" : "#b36254");
      for (let j=-1;j<=1;j++) block(x+j*.56,h+.12,z,.34,.39,1.42,clay);
    }
    if (!troy) for (let i=0;i<2;i++) {
      const x=s*(2.67-i*.83+(trojan ? roll()*.8 : 0)), z=-1.66-i*2.58;
      const h=(trojan ? 2.62+roll()*.78 : 2.86)+i*.28;
      block(x,.65,z,.12,h-.65,.12,cedar);
      roof(art,x,h-1.08,z-1.12,2.69,2.57,1.08,trojan ? fig : lime,trojan ? "#a15757" : "#404e76");
      for (const d of sides) {
        block(x+d*.98,.65,z-1.13,.12,h-1.71,2.35,trojan ? fig : lime);
        stroke([[x,h,z+.22],[x+d*1.69,.65,z+.27]],gold,2.71);
        if (trojan) block(x+d*.71,h-.98,z+.19,.41,.21,.02,clay);
      }
    }
  }
  if (troy) {
    gate(art,-3.06,closed,clay,cedar);
    for (const s of sides) {
      for (let j=0;j<6;j++) block(s*2.85,.78+j*.59,-2.38+j*.092,2.89,.061,.12,"#7f3c40");
      block(s*2.32,1.62,-2.28,.71,2.72,.079,fig,ochre);
      for (let i=0;i<3;i++) block(s*2.32,1.72+i*.15,-2.22,.71,.071,.059,gold);
    }
  }
}

function farmhouse(art, name, closed, vessel) {
  const { block, cypress, roll } = art;
  for (const x of [-2.59,2.59]) cypress(x,.65,-4.83,3.87+roll());
  block(0,.56,-4.64,4.64,2.72,1.94,"#efb879",lime,cedar);
  roof(art,0,3.33,-4.26,5.27,3.09,.91,clay,ochre);
  block(-.62,.65,-3.61,1.31,2.23,.18,ink);
  block(-.62,2.87,-3.58,1.54,.17,.28,cedar,gold);
  block(1.11,1.69,-3.59,.82,.93,.22,ink);
  for (const side of sides) {
    block(1.11+side*.64,1.69,-3.56,.41,.93,.14,"#637045");
    block(side*2.18,.65,-2.92,.17,2.68,.17,cedar,ochre);
  }
  seat(art,1.12,-2.86,ochre,1.48);
  for (let i=0;i<3;i++) vessel(-2.44+i*.43,.65,-2.41,.57+.32*roll());
}

const towns = {
  "argive-farm": farmhouse,
  marathon,
  "argos-palace": argos, "argos-sanctuary": argos, "argive-jury": argos,
  "mycenae-palace": (art, name, closed) => mycenae(art, closed),
  eleusis: art => eleusis(art,false,false),
  "eleusis-lower-precinct": (art, name, closed) => eleusis(art,true,closed),
  susa, troezen: terraces, delphi, "ion-court": delphi, tauris: delphi,
  corinth: house, trachis: house, pherae: house,
  athens, acropolis: athens, "demos-house": athens, thinkery: athens,
  "greek-camp": camp, "trojan-camp": camp, "trojan-camp-lane": camp, "ajax-household": camp, troy: camp,
};

export const hasTown = name => Object.hasOwn(towns,name);
export function buildTown(art, name, painting, vessel) {
  towns[name](art,name,painting.includes("closed"),vessel);
}

function marathon(art) {
  const {block, stone, stroke, triangle, roll} = art;
  for (let j=0;j<2;j++) for (let i=0;i<9;i++)
    stone((i-4)*.71,.61+j*.37,-3.14,.53,.54,.55,["#7a6767","#ba9983","#b48563","#9b7963"],0,true);
  block(0,1.41,-3.14,6.7,.19,1.22,"#674037",gold);
  block(0,1.59,-3.14,6.84,.06,1.34,"#926347",lime);
  for (let j=0;j<86;j++) {
    const x=(j%2 ? -1 : 1)*(2.61+roll()*1.21), z=-2.29-roll()*.32;
    const tip=[x+.13,.79+roll()*.58,z];
    triangle([x-.035,.65,z],[x+.035,.65,z],tip,ochre,2);
    stroke([[x,.65,z],tip],gold,1.41);
  }
}

export function corinthCourt(art) {
  const {block,stroke} = art;
  for (const [x,z,w] of [[-4.39,-2.72,2.24],[2.48,-3.69,.78],[1.99,-6.37,1.75]]) {
    block(x,0,z,w,3.82,1.14,lime,clay);
    block(x,.49,z+.59,w,1.14,.09,fig);
    block(x,2.26,z+.76,w,.14,.93,cedar);
    block(x,2.99,z+1.19,w,.11,.11,fig);
    for (let i=0;i<8;i++) {
      const u=x+(i/7-.5)*w*.94;
      block(u,2.37,z+1.19,.046,.66,.063,cedar);
      stroke([[u-.08,.81,z+.64],[u,1.48,z+.64],[u+.08,.81,z+.64]],gold,2.71);
    }
    roof(art,x,3.86,z+.31,w+.06,1.82,.42,clay,fig);
  }
}

export function workYard(art, name) {
  const {block, stroke, quad, tree, column} = art;
  if (name==="colonus") {
    tree(-2.65,.65,-4.32,1.36);
    tree(1.79,.65,-5.68,1.17);
    for (const x of [-3.62,-1.49,1.02,2.62]) column(x,.65,-2.63,2.74,.13);
    for (const s of sides) {
      block(s*2.26,3.39,-2.63,2.77,.16,.41,"#497767",lime);
      seat(art,s*1.93,-3.32,"#577768");
    }
    return;
  }
  const green = "#536739", berry = "#833858";
  for (const s of sides) {
    const x = 2.67*s;
    for (const u of [-.94,.94]) block(x+u,.65,-4.43,.13,2.59,.16,cedar);
    block(x,.51,-5.76,2.17,1.81,.43,clay,lime);
    roof(art,x,3.27,-5.09,2.36,1.98,.45,clay,lime);
    for (let i=0;i<7;i++) {
      const u = x-.81+i*.27;
      const p=(w,h)=>[u+w,3.22-h,-4.42+h*.19];
      quad(p(0,0),p(.255,0),p(.255,1.24),p(0,1.24),i%2?green:"#80964d");
      stroke([p(.07,.04),p(.07,1.17)],gold,1.76);
    }
    for (let j=0;j<2;j++) {
      const z=-3.67+j*.38;
      block(x,.66,z,1.97,.48,.11,clay,lime);
      block(x,1.02,z+.062,1.83,.09,.035,name==="olive-press" ? green : berry);
    }
  }
}

export function dock(art, name) {
  const {block, stroke, quad, temple} = art;
  if (name==="piraeus") {
    for (let i=-1;i<=1;i++) {
      const x=i*1.91;
      block(x,0,-5.86,1.87,.57,3.55,ink,cedar);
      for (const d of [-.45,0,.45]) block(x+d,2.67,-3.91,.066,.72-Math.abs(d)*.9,.14,ink);
      for (const s of sides) {
        block(x+s*.84,.56,-4.21,.14,2.05,.16,ink);
        for (const h of [.72,.8,2.42]) block(x+s*.84,h,-4.21,.16,.045,.18,lime);
        const p=(u,d)=>[x+s*u,.72-.52*d,-4.21+2.01*d];
        quad(p(.61,0),p(.48,0),p(.48,1),p(.61,1),copper);
      }
      roof(art,x,2.68,-5.71,1.87,3.55,.76,copper,"#77b59d");
    }
  } else if (name==="pagasae") {
    block(.48,0,-10.37,3.68,1.07,2.79,cedar,lime);
    temple(.48,1.07,-10.37,3.16,2.81,4);
    for (let i=0;i<5;i++) {
      const x=-.84+i*.54;
      const rib = (u,v) => [x+u,1.08+v,-8.64+u*.47];
      for (const s of sides) quad(rib(0,0),rib(.15*s,.09),rib(.34*s,.82),rib(.28*s,.86),cedar);
    }
  } else if (name==="aulis") {
    for (const x of [-3.21,-1.36]) {
      block(x,.51,-1.79,.11,1.14,.11,cedar);
      for (let j=0;j<4;j++) block(x,1.23+j*.071,-1.79,.14,.047,.14,lime);
      stroke([[x,1.54,-1.79],[-3.21,3.24,-2.48]],gold,2.7);
    }
  } else if (name==="thrace") {
    for (let i=0;i<6;i++) {
      const x=-5.2+i*.89, z=-12.24-i*.45, h=2.62+1.92*Math.sin(i)**2;
      const p=(u,y)=>[x+u+.16*y,y,z];
      quad(p(-.11,0),p(.11,0),p(.11,h),p(-.11,h),"#74636a");
      quad(p(0,h),p(.86,h-.41),p(.64,h-.69),p(0,h-.42),clay);
      stroke([p(-.12,0),p(-.12,h)],lime,2);
    }
  }
}

const setbacks = {
  "argos-palace": [.76,0,1.17], "argive-jury": [.64,0,1.37], "argos-sanctuary": [.69,-.52,1.07],
  "mycenae-palace": [.87,0,.72], trachis: [.61,0,1.48], pherae: [.68,-.24,1.46],
  athens: [.72,.22,.59], "demos-house": [.76,0,.71], thinkery: [.86,.12,.73],
  corinth: [.56,.51,12.45], tauris: [.38,3.42,1.88], troezen: [.69,0,.86],
  "greek-camp": [.56,-2.29,1.32], "trojan-camp": [.71,0,1.02],
  "trojan-camp-lane": [.49,3.29,.46], "ajax-household": [.59,1.91,.81],
};

export function townSite(g,name) {
  const offset = setbacks[name];
  if (!offset) return g;
  const [width, x, back] = offset;
  const point = ([u,y,z]) => [x+u*width,y,z-back];
  return {
    triangle: (a,b,c,...paint) => g.triangle(point(a),point(b),point(c),...paint),
    stroke: (path,...paint) => g.stroke(path.map(point),...paint),
    plant: (u,y,z,r,h) => g.plant?.(...point([u,y,z]),width*r,h),
  };
}

function scarp({ quad, triangle, roll }, x, z, span, height, tones) {
  const face = [];
  for (let i=0;i<12;i++) {
    const a = i*Math.PI/6, width = span*(.78+.29*roll());
    const corner = (r,h) => [x+width*r*Math.cos(a),h,z+width*r*.58*Math.sin(a)];
    face.push([corner(1,-1.1),corner(.79,height*(.38+.22*roll())),corner(.43,height*(.71+.18*roll()))]);
  }
  const peak = [x-.17*span,height,z];
  for (let i=0;i<12;i++) {
    const a = face[i], b = face[(i+1)%12];
    const sun = Math.cos(i*Math.PI/6) < -.23;
    quad(a[0],b[0],b[1],a[1],tones[i%2]);
    quad(a[1],b[1],b[2],a[2],tones[sun ? 2 : 1]);
    triangle(a[2],b[2],peak,tones[sun ? 3 : 2]);
  }
}

function quarter(art, side, count, z, paint, night) {
  const { block, quad, roll } = art;
  for (let i=0;i<count;i++) {
    const lane = i%3, level = Math.floor(i/3);
    const x = side*(.39+lane*.86+level*.24), depth=z-level*1.53-.12*roll();
    const h = 1.47+lane*.49+level*1.44+.58*roll();
    block(x,-1,depth,1.08,h+1,1.51,paint,lime,"#9a7867");
    const rim = depth+.77;
    if (i%3===1) {
      block(x,h,depth,1.11,.14,1.71,clay);
      block(x+side*.27,h+.12,depth,.78,.77,.88,paint);
      block(x+side*.27,h+.89,depth,.88,.12,.96,clay);
    } else roof(art,x,h,depth,1.12,1.71,.32,clay,paint);
    const lit = night && roll() < .41;
    for (const u of [-.31,.31]) {
      const p = (du,dy)=>[x+u+du,h+dy,rim];
      quad(p(-.13,-.34),p(.13,-.34),p(.13,-.85),p(-.13,-.85),lit ? gold : ink,lit ? 4 : 0);
    }
    if (i%2) block(x,h-.89,rim,1.12,.091,.35,cedar,lime);
  }
}

function orchard(art, wine, rows) {
  const { block, quad, triangle, stroke, turn, roll } = art;
  for (let j=0;j<rows;j++) {
    const z = -6.8-j*2.29, y = 1.53+j*.95;
    for (let i=-3;i<=3;i++) {
      const x = i*1.43;
      block(x,-.82,z,1.426,y+.82,2.36,"#996745",j%2 ? "#c3ac49" : "#869446");
      block(x,y-.19,z+1.21,1.41,.19,.22,"#c99660",lime);
      if (wine) {
        block(x,y,z,.076,1.27,.09,cedar);
        for (let k=0;k<5;k++) {
          const a=x-.68+.28*k, h=y+.94+roll()*.37;
          quad([a,y+.46,z+.12],[a+.31,y+.33,z+.12],[a+.35,h,z+.06],[a,h-.11,z+.06],
            k%2?"#6e893a":"#9bac35",2);
          const b=[a,y+.53,z+.16];
          triangle(b,[a+.18,b[1],b[2]],[a+.1,y+.19,b[2]],fig);
        }
      } else if ((i+j)%2===0) {
        stroke([[x,y,z],[x-.09,y+.84,z],[x+.3,y+1.48,z]],cedar,8);
        for (const s of sides)
          turn(x+.36*s,y+1.01+roll()*.43,z,[[0,0],[.21,.68],[.64,.82],[.93,0]],
            ["#496943","#798849","#a8b56a","#52704e"],7);
      }
    }
  }
}

export function aegeanView(art, name, night) {
  const { block, stroke, quad, roll, cypress }=art;
  const ridge = ["#574553","#96685c","#c99166","#f4c780"];
  const islands = ["#495375","#576d86","#718c92","#afb9a4"];
  if (name==="susa") {
    for (const s of sides) {
      const x=3.16*s;
      block(x,.64,-1.55,1.19,.81,.74,"#173958",gold);
      for (let i=-2;i<=2;i++) {
        const leaf=x+.51*Math.sin(i+1);
        const tip = [leaf,2.51+.33*Math.cos(i),-1.41];
        art.triangle([x-.21,1.39,-1.49],[x+.28,1.39,-1.52],tip,i%2?"#3b8667":"#94ac5e");
      }
    }
  }
  if (name==="mycenae-palace") {
    for (const s of sides) {
      scarp(art,s*4.41,-4.37,1.17,s>0?5.64:5.21,ridge);
      scarp(art,s*2.03,-10.58,.92,s>0?7.73:6.47,ridge);
      for (let i=0;i<4;i++) {
        const x=s*(2.46+i*.36);
        block(x,.65,-1.63-.13*i,.43,.31+i*.18,.61,"#79473b","#cd9062");
      }
    }
  }
  if (name==="athens") {
    quarter(art,-1,3,-7.84,"#f1d4a9",night);
    for (let i=0;i<7;i++) {
      const h=.69+i*.22;
      block(.15,h,-4.03-i*.24,2.64-.13*i,.21,.31,"#ab7764",lime);
    }
  }
  if (/^(piraeus|aulis|pagasae|thrace|troy-beach|ship|scylla|ajax-landing)$/.test(name)) {
    for (const s of sides) {
      scarp(art,s*6.64,-17.67,4.42,s===1?4.12:3.28,islands);
      scarp(art,s*2.67,-19.03,2.56,1.76,islands);
    }
  }
  if (name==="piraeus") {
    quarter(art,1,3,-10.04,"#fff7d5",night);
    for(let i=0;i<7;i++) {
      const x=-3.17+.83*i, z=-5.37-roll()*2, h=3.91+roll()*1.85;
      block(x,.33,z,.07,h,.067,cedar);
      stroke([[x-.78,h-.41,z],[x,h-.49,z],[x+.78,h-.57,z]],ink,2.56);
      stroke([[x-.83,.38,z],[x,h+.22,z],[x+.84,.38,z]],cedar,1.69);
      quad([x,h+.27,z],[x+.42,h+.19,z],[x+.72,h+.26,z],[x,h-.091,z],i%2 ? clay : lapis);
    }
  }
  if (/^(delphi|ion-court|trachis|oeta|road-oeta-pass)$/.test(name)) {
    for (let i=0;i<5;i++) {
      const x=-7.6+3.7*i;
      scarp(art,x,-11.41,3.39,5.26+3.74*roll(),["#433e55","#756277","#9e8582","#dbb58c"]);
      cypress(x,.65,-5.54,3.26+1.97*roll());
    }
    if (name==="delphi" || name==="ion-court") {
      const s=name==="delphi"?1:-1;
      for(let j=0;j<9;j++) {
        const x=s*(1.33+.44*j), h=.91+.19*j;
        block(x,0,-4.21-.25*j,.48,h,1.87,"#926c62",lime);
        block(x,h-.16,-3.26-.25*j,.49,.137,.18,gold);
      }
    }
  }
  if (/^(wine-press|olive-press|attic-farm|acharnae|acharnae-stall|colonus)$/.test(name))
    orchard(art,/wine|acharnae/.test(name),name==="attic-farm" ? 1 : 3);
}
