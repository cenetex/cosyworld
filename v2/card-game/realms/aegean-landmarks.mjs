const oak = "#723c34", umber = "#482c39", honey = "#e89c54", linen = "#ffe5b0";
const brick = "#ad5141", dusk = "#693751", teal = "#265666";
const sides = [-1, 1], tau = 2 * Math.PI;
const ashlar = ["#ac7062", "#db9d75", "#e8c797", "#a77269", "#724958"];

function court({ block, turn, frieze, column, stroke, quad, triangle }, painting, vessel) {
  const lost = painting.includes("jocasta-rooms-hanging");
  const laid = painting.includes("jocasta-rooms-shrouded");
  const grave = painting.includes("jocasta-rooms-buried");
  block(0, .5, -5.37, 15, 3.25, .6, brick);
  frieze(0, 3.45, -5.03, 15);
  for (const s of sides) {
    block(4.6*s, .6, -1.9, 1.3, 4.25, 7.25, brick, honey, dusk);
    for (let j = 0; j < 4; j++) column(3.72*s, .65, .2-1.54*j, 3.4, .21);
    block(4.12*s, 4.05, -2.1, 2.12, .4, 8.1, oak, brick, umber);
    for (const z of [-1.62, -.23]) block(3.06*s, .65, z, .55, .38, .14, ashlar[0]);
    block(3.06*s, 1.03, -.93, .62, .11, 1.96, ashlar[1], linen);
    const x = s * 2.42;
    vessel(x, .65, -3.23, 1.19);
    for (let i = -3; i <= 3; i++) {
      const p = t => [x + .2*i*t, 1.8 + (1.18-.17*Math.abs(i))*t, -3.2 + .12*Math.sin(i)*t];
      stroke([p(0), p(.5), p(1)], umber, 2.6);
      for (let k = 2; k < 9; k++) {
        const [a,b,c] = p(k/9);
        triangle(p((k-1)/9),p(k/9),[a+(k%2?.13:-.13),b+.13,c+.04],k%2?"#99a145":"#3b6548",2);
      }
    }
    block(1.51*s,.65,-3.44,.16,3.21,.19,oak,honey,umber);
    block(1.51*s,.65,-3.44,.38,.17,.76,oak,honey);
  }
  for (const y of [.89,1.92,3.55]) block(0,y,-3.44,3.42,.13,.13,oak,honey);
  const edge = lost || laid || grave ? 1.98 : 2.91;
  for (let j=0;j<24;j++) {
    const x = (j-11.5)*.11, z = -3.31+.025*Math.sin(j*1.7);
    block(x,edge,z,.111,3.6-edge,.055,j%3 ? linen : "#f8ce93");
    block(x,edge+.08,z+.033,.11,.11,.018,brick);
    block(x,1.21,z,.017,edge-1.21,.018,linen);
    turn(x,1.07,z,[[0,.025],[.086,.052],[.18,.012]],ashlar,6);
  }
  if (lost) {
    const shade = [
      [3.28, .08, .19], [3.24, .01, .29], [3.12, -.03, .33], [3.05, -.1, .31],
      [2.97, -.22, .18], [2.86, -.28, .12], [2.26, -.34, .19], [1.52, -.32, .24],
      [1.36, -.26, .2],
    ];
    for (let i = 1; i < shade.length; i++) {
      const [y, a, b] = shade[i - 1], [h, u, v] = shade[i];
      quad([a,y,-3.21], [b,y,-3.21], [v,h,-3.21], [u,h,-3.21], dusk);
    }
    for (const x of [-.13, .06])
      quad([x,1.38,-3.21], [x+.11,1.38,-3.21], [x+.13,1.07,-3.21], [x+.05,1.1,-3.21], dusk);
    for (const x of [-.22, -.1, .02])
      stroke([[x,2.71,-3.19],[x-.05,1.9,-3.19],[x,1.39,-3.19]], umber, 1.64);
  }
  if (laid || grave) {
    block(0,.65,-1.56,3.54,.04,1.23,dusk,honey);
    block(0,.69,-1.56,3.38,.012,1.11,brick);
    stroke([[0,3.53,-3.21],[0,3.18,-3.21],[.08,2.96,-3.21],[.055,2.87,-3.21],
      [-.046,2.85,-3.21],[-.073,2.98,-3.21],[0,3.18,-3.21]], umber, 2.4);
    if (laid) {
      const fold = (j,t) => {
        const drape = (c,w) => Math.exp(-(((j-c)/w)**2));
        const peak = .22 + .29*drape(4,2.6) + .29*drape(13,6) + .13*drape(26,3) + .12*drape(36,1.8);
        const ridge = Math.sin(j*1.81+t*2.1);
        const h = (peak+.024*ridge)*Math.sin(j*Math.PI/40)**.16*Math.sin(t*Math.PI)**.78;
        return [(j-20)*.083,.713+h,-2.1+t*1.08+.023*ridge];
      };
      for (let i=0;i<40;i++) for (let k=0;k<12;k++) {
        const a=k/12, b=(k+1)/12;
        const dyed = k===10 || i===8;
        const color = dyed ? (i+k)%2 ? brick : umber : i%3 ? linen : "#e3ba89";
        quad(fold(i,a),fold(i+1,a),fold(i+1,b),fold(i,b),color);
      }
      for (const t of [10/12,11/12]) stroke(Array.from({length:41},(_,i)=>fold(i,t)),honey,2);
    }
    if(grave) for(let j=0;j<36;j++){
      const leaf = (r,a) => [Math.cos(a)*r,.716,-1.56+.83*r*Math.sin(a)];
      const a=tau*j/36;
      triangle(leaf(.35,a),leaf(.48,a+.13),leaf(.51,a+.31),linen,4);
    }
    vessel(-1.97,.65,-1.43,.58);
  }
}

function civic({ block, turn, tree, cypress, stone, quad, triangle, facade, frieze }, name, vessel) {
  tree(-3.46,.65,-2.31,1.32);
  const seat = (x,z) => {
    for (const s of sides) block(x+s*.86,.65,z,.17,.4,.41,ashlar[0]);
    block(x,1.05,z,2.27,.14,.49,ashlar[1],linen);
  };
  if (name === "jury-house") {
    block(0,.65,-3.4,8.4,3.4,.45,"#dc9664");
    block(0,.65,-3.15,8.4,.92,.06,brick);
    for (const s of sides) facade(s*2.75,.65,-3.11,2.7,3.12);
    frieze(0,3.77,-3.2,8.4);
    block(0,4.05,-3.3,8.9,.14,.75,brick,honey);
    triangle([-4.45,4.19,-2.94],[4.45,4.19,-2.94],[0,4.85,-2.94],"#c46a4e");
    for (let i=-5;i<=5;i++) block(i*.197,.65,-3.06,.19,2.61,.12,i%2?oak:"#8c5136");
    for (const s of sides) block(1.21*s,.65,-3,.23,2.64,.33,ashlar[2]);
    for (const y of [1.18,2.66]) block(0,y,-2.98,2.1,.16,.12,umber,honey);
    block(0,3.25,-3,3,.23,.48,ashlar[1],linen);
    seat(2.64,-2.7);
    vessel(-2.06,.65,-2.36,1.06);
  } else if (name === "argive-jury") {
    for(let i=0;i<10;i++) {
      if(i<4) {
        const u=-6.92+i*.92;
        block(u,.46,-1.91,.94,2.21,.46,"#ae6043",linen,oak);
        block(u,2.67,-1.91,.94,.17,.56,brick,honey);
      }
      if(i===4) block(-3.23,.46,-2.16,1.01,1.69,.41,"#ab6043",linen,oak);
      const x=-7.13+i*1.04;
      block(x,.45,-5.41,1.045,2.42,.73,"#b77854",linen,oak);
      block(x,2.87,-5.41,1.04,.16,.93,oak,honey);
      for(let j=0;j<3;j++) block(x,.65+j*.26,-5.03,1.02,.248,.19,ashlar[(i+j)%3]);
    }
    for(const s of sides) {
      cypress(s*2.74,.65,-5.98,s>0?3.8:2.44);
      const x=s<0?-3.54:3.91;
      block(x,.65,-4.29,.79,2.37,2.31,brick,linen,"#bc6942");
      block(x,3.02,-4.29,.96,.21,2.37,oak,honey);
      for(let i=0;i<3;i++) {
        const u=s<0?-2.52+i*.18:1.36+i*.48, z=s<0?-1.67-i*.81:-2.97-.33*i;
        const w=s<0?.84:1.04, d=s<0?.92:.72;
        block(u,.65,z,w-.08,.31,d-.09,ashlar[0],linen,oak);
        block(u,.96,z,w,.18,d,ashlar[(i+1)%3],linen,ashlar[0]);
        block(u+s*.37,1.14,z-.08,.13,.27,d-.14,ashlar[0],linen);
      }
    }
    block(-.64,3.39,-4.32,6.73,.19,2.19,brick,honey,umber);
    for(const x of [-2.76,-1.74,1.04,2.44]) {
      block(x,.65,-3.72,.27,2.78,.31,oak,linen,umber);
      for(const h of [1.28,3.18]) block(x,h,-3.72,.41,.19,.43,ashlar[1],linen);
    }
    for(let i=0;i<14;i++) {
      const u=-3.78+i*.46;
      block(u,3.58,-4.32,.43,.11,2.22,i%2?brick:oak);
    }
    quad([-3.35,.655,-3.12],[.57,.655,-3.12],[-.63,.655,-.56],[-4.48,.655,.29],"#ad7655");
    block(-.44,.65,-2.98,1.92,.58,.83,ashlar[0]);
    block(-.44,1.23,-2.98,2.07,.14,1,oak,ashlar[2]);
    vessel(-.81,1.37,-2.98,.65,["#513945","#36415a"],"#aa7352");
    vessel(-.07,1.37,-2.98,.65,["#98453c","#ac5541"],"#ac674a");
  } else if (name === "assembly") {
    for (let j=0;j<5;j++) for (let i=-10;i<=10;i++) {
      const r=3.01+j*.84, a=i*.138;
      block(r*Math.sin(a),.41,-1.42-r*Math.cos(a),1,.59+j*.29,1,ashlar[(j+1)%3],linen);
    }
    turn(0,.65,-2.48,[[0,1.55],[.15,1.55],[.15,1.37],[.31,1.37],[.31,0,linen]],ashlar,32);
    vessel(0,.65,-2.48,1.25);
  } else {
    for(let i=-2;i<6;i++) stone(i*1.32,.35,-4.48,1.52,1.85+.34*Math.sin(i),1.4,ashlar,0,true);
    stone(-3.21,.33,-3.87,2.7,1.42,1.95,ashlar,0,true);
    seat(-2.02,-2.77);
    block(.46,.65,-2.57,2.1,.16,1.25,ashlar[0],linen);
    block(.46,.81,-2.57,1.8,.14,1.05,ashlar[1],linen);
    block(.46,.95,-2.57,1.42,.6,.82,ashlar[2],linen,ashlar[0]);
    for (const y of [1.02,1.42]) block(.46,y,-2.57,1.52,.07,.9,brick,honey);
    for (let i=-2;i<=2;i++) block(.46+i*.26,1.13,-2.14,.11,.25,.03,teal);
    block(.46,1.55,-2.57,1.66,.11,.98,linen,linen,ashlar[1]);
    for (const s of sides) block(.46+s*.7,1.66,-2.57,.22,.22,.8,ashlar[2],linen);
    turn(.46,1.66,-2.57,[[0,.23],[.09,.23],[.32,.58],[.36,.58,honey],[.36,.52,linen],[.07,.23,umber]],[oak]);
  }
}

export function townWindow(quad, x, y, z, night) {
  const lit = night && Math.sin(x * 27.1 + z * 53.7) > -.21;
  quad([x-.087,y,z], [x+.087,y,z], [x+.087,y+.27,z], [x-.087,y+.27,z],
    lit ? "#ffca75" : "#493b54", lit ? 4 : 0);
}

export function parapet(block, x, y, z, w, d) {
  block(x,y,z+d/2-.05,w,.17,.1,ashlar[1],linen);
  for (const s of sides) block(x+s*(w/2-.05),y,z-.05,.1,.17,d-.1,ashlar[0],linen);
}

const stacks = {
  aulis: [[5.4,2.7,1.5],[6.6,1.2,1.1],[11,3.6,1.8]],
  pagasae: [[9.6,3.6,1.6],[11.3,1.9,1.4]],
  "troy-beach": [[9.4,4.1,1.4],[10.7,2.2,1.7],[3.6,.7,1.2]],
  "ajax-landing": [[4.2,1.3,1.2],[8.2,3.4,1.9],[9.7,1.9,1.2]],
  thrace: [[6.4,3.8,1.3],[11.2,2.4,2.1]],
};

function coast({ block, stone, temple, column, cypress, tree, turn, stroke, quad, triangle }, name, sail, vessel, night) {
  const west = name === "harbor" || name === "ajax-landing" || name === "thrace";
  const hill = west ? -1 : 1;
  for (const [x,h,w] of stacks[name] ?? []) stone(x*hill,0,-9.4,w,h,1.8,ashlar,0,true);
  for (let i=0; i<(stacks[name] ? 0 : 16); i++) {
    const x = 1.7+i*.7, y = Math.min(x*.48,3.64);
    stone(x*hill,0,-9.4,1.32,y,name === "piraeus" ? 1.74 : 2.5,ashlar,0,true);
    if (/harbor|piraeus/.test(name)) {
      const z = -9.34 + .14*Math.sin(i*23), roof = y+.58+.16*Math.cos(i*11);
      block(x*hill,0,z,.71,roof,1.43,ashlar[(i+1)%3],linen,ashlar[0]);
      block(x*hill,roof,z,.76,.08,1.52,brick);
      parapet(block,x*hill,roof+.08,z,.7,1.43);
      townWindow(quad,x*hill,roof-.36,z+.727,night);
      if (i%3 === 1) cypress(x*hill,.1,-7.58,y+1.16);
    }
  }
  if (/^(athens-harbor|harbor)$/.test(name)) block(5.54*hill,0,-10.22,5.08,3.84,2.28,ashlar[0],linen);
  if (name === "athens-harbor") {
    temple(5.5,3.8,-10,4.27,1.35,6);
    for(let i=0;i<16;i++) column(-2+i*.73,.32,-7,1.4,.095);
    block(3.46,1.72,-7,11.87,.24,.81,brick,linen);
  } else if (name === "harbor" || name === "ajax-landing") {
    const wall = name === "ajax-landing";
    if(wall) {
      block(-4.64,1.78,-9,5.86,1.32,2,ashlar[1]);
      for (const x of [-7.32,-2.03]) block(x,0,-8.4,1.55,3.52,2.17,ashlar[0],linen);
    } else {
      temple(-5.62,3.84,-10,4.46,1.49,6);
      for (let j=0;j<9;j++) block(-3.18,.65,-1.91-.39*j,1.63,.18+j*.16,.48,ashlar[0],linen);
    }
    tree(-4.46,.65,-1.63,1.1);
  } else if (name==="aulis") {
    for (const x of [-5.88,-3.21]) {
      block(x,.65,-2.48,2.55,1.54,1.91,linen);
      block(x,.65,-1.49,.86,1.52,.1,umber);
      block(x,2.16,-2.48,.072,1.94,.072,oak);
      triangle([x,4.1,-2.48],[x,3.63,-2.48],[x+.92,3.82,-2.48],brick);
      for (let i=-5;i<5;i++) {
        const edge = (j,z) => [x+j*.29,3.14-.187*Math.abs(j),z];
        const a=edge(i,-1.32), b=edge(i+1,-1.32);
        quad(a,b,edge(i+1,-3.61),edge(i,-3.61),i%2?brick:linen);
        triangle(a,b,[x,2.18,-1.41],i%2?brick:honey);
      }
      vessel(x-.89,.65,-1.22,.86);
    }
  } else if (/piraeus|thrace/.test(name)) {
    const x=name==="piraeus"?3.15:-3.55;
    sail(x,.65,-2.21,1.18,true);
    block(x,.65,-2.38,3.16,2.06,.12,name==="piraeus"?oak:linen);
    for (let i=0;i<5;i++) vessel(x+i*.51-1.16,.65,-1.62,.68+.22*Math.sin(i*2));
    if (name==="thrace") for(let i=0;i<4;i++) stone(-3-i,0,-5,1.52,3+i*.8,1.51,ashlar,0,true);
  } else if (name==="pagasae") {
    block(4.12,0,-5.66,4.72,.79,3.61,ashlar[0],linen);
    temple(4, .79, -5.73, 3.8, 1.98, 4);
    for(let i=0;i<3;i++) cypress(2.27+i*.52,.68,-6.37,2.63+i*.37);
  } else if (name==="troy-beach") {
    for(let i=-16;i<=16;i++) {
      const t=i/17;
      block(3.21+t*1.88,.65,-1.91,.115,.31+.32*t*t,1.21*(1-t*t),oak,honey);
    }
  }
  if (!/thrace|troy-beach|ajax-landing/.test(name)) for(const s of sides) {
    turn(s*2.18,.65,-1.94,[[0,.27],[.17,.25],[.2,.2],[.49,.18],[.54,.23],[.63,.23],[.63,0,linen]],ashlar);
    for(let i=0;i<3;i++) stroke(Array.from({length:20},(_,j)=>[2.18*s+.213*Math.sin(tau*j/19),
      .92+.051*i,-1.94+.213*Math.cos(tau*j/19)]),honey,3.41);
  }
}

const mortar = ["#b77d66", "#d29c79", "#c48d70", "#dcae86", "#a97362"];
function coursed(block, x, y, z, w, h, d, n, shift = 0) {
  for (let i = 0; i < n; i++) {
    const inset = i % 2 ? .035 : 0;
    block(x, y + i * h / n, z, w - inset, h / n + .006, d - inset, mortar[(i + shift) % mortar.length], linen, mortar[(i + shift + 2) % mortar.length]);
  }
}
function battlement(block, x, y, z, w, d, merlon = .5) {
  block(x, y, z, w + .1, .13, d + .1, honey, linen);
  for (const [side, across, span] of [[1, false, w], [-1, false, w], [1, true, d], [-1, true, d]]) {
    const count = Math.max(2, Math.round(span / (merlon * 1.9)));
    for (let i = 0; i < count; i++) {
      const t = (i + .5) / count - .5;
      const u = across ? x + side * (w / 2 - .09) : x + t * span;
      const v = across ? z + t * span : z + side * (d / 2 - .09);
      block(u, y + .13, v, across ? .18 : merlon * .62, .44, across ? merlon * .62 : .18, ashlar[(i + 1) % 4], linen);
    }
  }
}
function cityGate({block, cypress, tree, roll}, painting, name) {
  const z = -4.05, front = z + .75, closed = painting.includes("closed");
  for (const s of sides) {
    const x = 2.27 * s;
    coursed(block, x, .4, z + .25, 1.66, 3.2, 2, 6, s > 0 ? 1 : 0);
    block(x, 1.62, z + .26, 1.74, .13, 2.08, honey, linen);
    block(x, 3.6, z + .25, 1.8, .18, 2.14, honey, linen);
    for (const y of [2.25]) block(x, y, front + .51, .13, .58, .03, "#2a1d2d", "#2a1d2d", "#3d2a36");
    coursed(block, 3.32 * s, .4, z - .1, .85, 2.4, .95, 6, 2);
    coursed(block, 3.32 * s, .4, z - 2.3, .85, 2.4, 3.5, 6, 3);
    block(3.32 * s, 2.8, z - 1.85, .97, .14, 4.5, honey, linen);
  }
  block(0, 2.66, z + .2, 2.9, .33, 1.76, honey, linen, mortar[0]);
  coursed(block, 0, 2.99, z + .2, 2.9, .48, 1.6, 2, 4);
  block(0, 3.47, z + .2, 3, .16, 1.72, honey, linen);
  for (const s of sides) {
    block(s * 1.39, .65, front + .06, .1, 2.02, .09, honey, linen);
    if (closed) for (let j = 0; j < 5; j++) block(s * (.135 + j * .27), .65, z + .2, .26, 2.01, .12, j % 2 ? oak : umber);
  }
  if (!/eleusis$/.test(name)) return;
  for (let j = 0; j < 5; j++) {
    const w = -6.4 - j * 1.7;
    for (const s of sides) {
      const x = s * (1.95 + .25 * roll());
      if ((j + (s > 0 ? 1 : 0)) % 2) {
        block(x, .62, w, .82, .42, .7, ashlar[2], linen);
        for (const u of [-.27, .27]) block(x + u, 1.04, w + .21, .12, .86, .12, linen);
        block(x, 1.04, w - .05, .66, .86, .32, umber, umber, ashlar[4]);
        block(x, 1.9, w, .86, .16, .72, honey, linen);
        block(x, 2.06, w, .5, .14, .68, brick, honey);
      } else {
        block(x, .62, w, .5, .2, .4, ashlar[0], linen);
        block(x, .82, w, .32, 1.05 + .3 * roll(), .1, linen, linen, ashlar[2]);
      }
      block(s * 1.5, .6, w, .22, .32, 1.65, ashlar[j % 4], linen);
      if (j % 2 === 0) cypress(s * (3.05 + .3 * roll()), .6, w - .6, 2.4 + roll() * 1.5);
    }
  }
  tree(-4.6, .62, -1.85, 1.05);
  tree(5.2, .62, -2.2, .95);
}

function highway({block, tree, cypress, stone, temple, turn, quad, roll}, name, painting, sail) {
  const pass = /oeta|cithaeron|scythia/.test(name);
  const grove = /colonus|grove|argolid/.test(name);
  const coast = /harbor|coast|saronic|thebes|piraeus-eleusis|black-sea/.test(name);
  const fork = /fork|argolid/.test(name);
  const city = /^(road-athens-(piraeus|eleusis)|civic-avenue|city-road-fork)$/.test(name);
  const walls = (city && !fork) || name === "road-royal";
  const rise = city ? 0 : pass ? 1.82 : walls ? .14 : .64;
  const bend = /thebes|colonus-eleusis|saronic|oeta/.test(name) ? -1 : 1;
  const road = (s,t,d,h=0) => [s*(fork ? 5*t : walls ? 0 : Math.sin(t*6)*1.62)+d,
    .656+rise*t*t+h,-1.67-10*t];
  for(const s of fork?sides:[bend]) for(let i=0;i<34;i++){
    const band = (a,b,k,h) => quad(road(s,i/34,a,h),road(s,i/34,b,h),road(s,(i+1)/34,b,h),road(s,(i+1)/34,a,h),k);
    band(-1.23,1.23,city?"#d9a46b":"#ab8463");
    for(const d of sides) {
      const bank = (j,x) => road(s,j/34,d*x);
      const foot = j => [bank(j,2.81)[0], .31, bank(j,2.81)[2]];
      quad(bank(i,1.23),bank(i+1,1.23),foot(i+1),foot(i),ashlar[i%4]);
      band(.64*d,.69*d,"#8c684c",.004);
      if (city) band(1.16*d,1.23*d,linen,.006);
      else if(i%2===1 && (!fork || s===d || i>=12)) {
        const [x,y,z]=road(s,i/34,1.42*d);
        block(x,.34,z,.32,y-.12,.73,ashlar[i%3],linen);
      }
    }
  }
  for (const s of sides) {
    if(name==="argolid-road") break;
    if(!pass && !city && (!coast || s===bend)){
      for(let j=0;j<13;j++){
        const d = roll()*2;
        stone(s*(4.13+d),.27,-12.8+j*.86,2.1,1.26+roll(),1.32,["#233e3c","#305035","#3b502c"],2);
      }
      if(!walls) tree(s*4.8,.61,-2.81,1.33);
    }
    if(walls) {
      if (city) {
        if (s > 0) cityGate({block, cypress, tree, roll}, painting, name);
        continue;
      } else {
        block(s*2.14,.4,-3.57,1.86,3.82,.68,"#c47245",linen,ashlar[0]);
        for(let j=-1;j<=1;j++) block(s*2.14+.65*j,4.22,-3.57,.41,.37,.55,ashlar[1],linen);
      }
      if(painting.includes("closed")) for(let j=0;j<7;j++)
        block(s*(.089+j*.18),.65,-3.54,.175,2.61,.21,j%2?oak:umber);
    } else if(!coast || s===bend) {
      if (name === "oeta" && s > 0) continue;
      for(let j=0;j<9;j++){
        const x=s*(3.94+.39*roll()), z=-2.28-j*1.3;
        const h=pass?1.7+roll()*2.74:.41+roll()*.82;
        stone(x,.28,z,1.64,h,1.78,ashlar,0,true);
        if(!pass && j%2===0) cypress(x,.6,z,1.91+roll()*2.2);
      }
    }
  }
  if(coast) sail(-bend*4,.26,-11.98,1.18,false);
  if(name==="road-north") temple(-3.17,.65,-6.14,4.31,1.92,4);
  if(name==="road-royal") for(const s of sides) {
    block(2.14*s,1.13,-3.17,.93,2.91,.16,brick);
    block(2.14*s,3.08,-3.04,.66,.61,.13,honey);
    cypress(3.53*s,.54,-4.31,3.71);
  }
  if (/athens-harbor|thebes/.test(name)) temple(4.22*bend,.67,-7.31,5.15,2.57,6);
  if (/eleusis$|sacred-way/.test(name) && !pass) {
    const x=name==="road-piraeus-eleusis"?2.41:-1.97;
    turn(x,.65,-2.76,[[0,.54],[.18,.54],[.31,.23],[1.53,.18],[1.61,.52],[1.77,.55],[1.77,0,linen]],ashlar);
    for (let i=0;i<11;i++) stone(x+roll()*.58-.29,2.39,-2.76,.15,.15+.56*roll(),.18,[honey,linen,honey],4);
  }
  if(pass || fork || /marathon/.test(name)){
    for(let j=0;j<6;j++) stone(-2.1,.5+j*.26,-2.41,.79-j*.11,.47,.62-j*.08,ashlar);
  }
  if(grove||fork||name==="road-thebes") {
    const flower = /athens-colonus|grove/.test(name);
    if(name==="argolid-road") tree(0,.65,-5.94,.92);
    else tree(bend*3.32,.65,-1.29,1.23,flower);
    if(flower) for(let j=0;j<4;j++) tree(-4.15,.65,-3.26-j*2.1,1.17);
    if(name==="road-athens-colonus") block(-2.06,.65,-2.56,1.85,.47,.66,ashlar[0],linen);
  }
}

export function aegeanLandmarks(art, name, painting, vessel, sail, road, night) {
  if (road) highway(art,name,painting,sail);
  else if (name === "jocasta-rooms") court(art, painting, vessel);
  else if (/^(argive-jury|jury-house|areopagus|assembly)$/.test(name)) civic(art,name,vessel);
  else if (/^(athens-harbor|harbor|piraeus|aulis|pagasae|ajax-landing|thrace|troy-beach)$/.test(name))
    coast(art,name,sail,vessel,night);
  else return false;
  return true;
}
