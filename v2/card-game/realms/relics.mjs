import { frontierLayout } from "../rules.mjs";
import { ornament } from "./ornament.mjs";
import { ink, gold, gleam, tau, polar, series } from "./relic-relief.mjs";

const silver = "#c1dce6", jade = "#449b86", blue = "#373c70", wine = "#802f46";
const copper = "#bc6140", wood = "#7e3b29", green = "#61743e", flax = "#e1b278";
const lapis = "#2f4a9a", cream = "#eadfc4", coinFace = "#aab9c6", coinEdge = "#4c586c";
const recipes = new Map();
function add(pack, groups) {
  for (const [kind, names] of Object.entries(groups))
    for (const name of names.split(" ")) recipes.set(pack + name, kind);
}
add("greek-", {
  pot: "water-jar oil-flask ember-pot ash-urn gold-cup pitch-jar antigone-grave-honey", skin: "wine-skin",
  disk: "ajax-shield theban-shield argive-shield attic-shield spartan-shield royal-shield oedipus-shield ion-gorgon",
  stamp: "muster-seal", tablet: "household-token",
  coins: "jurors-pay",
  branch: "olive-branch olive-sprig wheat", hoop: "delphi-wreath ion-serpents wool-fillets bowstring",
  bowl: "hearth-charcoal healing-earth agora-olives figs", sack: "provisions", grapes: "grapes",
  bundle: "bread agora-cheese honey-cake", shaft: "guards-spear shovel ajax-tools heralds-wand spare-oar",
  bow: "strung-bow", frame: "creon-writ painting-tiresias doom-card loom ion-weaving shelter-blanket",
});
add("greek-story-", {
  frame: "aeschylus-agamemnon-object sophocles-women-of-trachis-object aristophanes-thesmophoria-object",
  pebble: "aeschylus-eumenides-object aristophanes-wasps-object", purse: "euripides-hecuba-object",
  coin: "aristophanes-wealth-object",
  bow: "sophocles-philoctetes-object", key: "aristophanes-lysistrata-object",
  bowl: "euripides-ion-object aristophanes-knights-object aristophanes-wasps-impounded-plate aristophanes-wasps-licked-bowl",
  shaft: "euripides-bacchae-object aristophanes-frogs-chorus-staff",
  branch: "aristophanes-birds-speaking-sprig", bundle: "aristophanes-peace-rimstone-wedge",
});
add("elysium-", {
  disk: "wayfinder ring-outer ring-middle ring-inner", frame: "star-chart",
  basalt: "keystone", leaf: "claude-token", twin: "gemini-token", shuttle: "chatgpt-token",
  fork: "grok-token", sound: "deepseek-token", steps: "qwen-token",
});
for (const n of frontierLayout.numbers) {
  const kind = ["shuttle", "twin", "sound", "steps"][(n + Math.floor(n / 7)) % 4];
  recipes.set("elysium-frontier-relic-" + String(n).padStart(3, "0"), kind);
}
export const hasRelic = id => recipes.has(id);

function textile({sheet, mark, turn, ribbon, bead}, id) {
  const gown = id.includes("thesmophoria"), weaving = id==="greek-ion-weaving";
  const cloak = id.includes("agamemnon");
  const warp = gown ? wine : cloak ? "#713657" : weaving ? flax : "#efe7c7";
  const shade = gown ? blue : cloak ? "#432044" : weaving ? copper : "#bea083";
  const weft = gown || cloak ? gold : weaving ? jade : wine;
  const point = sheet((u,v)=>{
    const fold = Math.sin(tau*u*4 + v*.3);
    const waist = gown ? 1-.43*Math.sin(Math.PI*v)-.14*v : 1;
    const sag = .043*Math.sin(Math.PI*u) + (gown ? .12*v*Math.exp(-(((u-.5)*7)**2)) : 0);
    return [(.724-.081*v)*(u-.5)*waist + .029*Math.sin(v*5),
      .173 + .736*v - sag + .015*fold,
      .072*fold + .063*Math.cos(tau*u) + .087*(1-v)];
  }, (i,j)=> j===1 || j===10 ? weft : i%6===3 || i%6===4 ? shade : warp, .031, 24, 12);
  for (let i=0;i<4;i++) {
    const u = (1.5+i*6)/24;
    mark(series(10,j=>point(u,j/9)),gleam,3.1);
    mark(series(10,j=>point(u+.125,j/9)),ink,2.7);
  }
  for (const y of [.09,.166,.84])
    mark(series(25,i=>point(i/24,y)),gleam,3);
  if (gown) {
    for (const side of [-1,1]) {
      const arm = sheet((u,v)=>[side*(.192+.104*v+.174*u), .835-u*.236+v*.107, .077*(1-u)],warp);
      mark([arm(.91,0),arm(.91,.51),arm(.91,1)],gold,6);
      bead(...point(side<0 ? .125 : .875,.984),.044,gold);
    }
    ribbon(series(25,i=>point(i/24,.572)),gold,.021);
    bead(...point(.5,.572),.051,wine);
  } else {
    for (let i=1;i<24;i+=2) {
      const [x,y,z]=point(i/24,0);
      turn([[y-.094,.012,weft,.01,x+.011],[y-.038,.018,warp,.016,x],[y+.006,.007,weft,.007,x]],6,
        ([a,b,c])=>[a,b,c+z]);
    }
    mark(series(25,i=>point(i/24,.216+(i%2)*.057)),weft,6);
    if (weaving) {
      turn([[-.423,.027,wood],[.423,.027,wood]],10,([x,y,z])=>[y,.898+x,z]);
      for (const d of [-1,1]) bead(d*.418,.898,0,.047,gold);
    }
  }
  return point(.973,.578,0);
}

function documentModel({sheet, turn, ribbon, bead, mark, hoop, star}, chart) {
  const surface = sheet((u,v) => {
    const fold = Math.abs(2*u-1), roll = Math.sin(tau*v);
    return [(.704-.046*roll)*(u-.5),.131+v*.719+(chart ? .068*fold : .019*Math.sin(u*5)),
      chart ? .167*fold-.046 : .098*roll];
  },(i)=>chart ? i%8===0 ? gold : i>7 ? copper : wood : "#efcf8d", .047,16,20);
  if(chart) {
    for(const v of [.14,.42,.72]) turn([[v,.032,ink],[v+.105,.032,gold]],10,([x,y,z])=>[x,y,z-.036]);
    const starPoint=surface(.72,.627,.042);
    star(...starPoint,.121,gleam,8);
    hoop(...starPoint,.129,.012,gold);
    const path = [[.095,.182],[.197,.389],[.334,.277],[.481,.525],[.582,.41],[.721,.627]];
    ribbon(path.map(([u,v])=>surface(u,v,.024)),silver,.011);
    for (const [u,v] of path) bead(...surface(u,v,.035),.021,gleam);
    for(const u of [.08,.915]) for(const v of [.089,.911]) bead(...surface(u,v),.022,gold);
  } else {
    for (const y of [.119,.851]) {
      turn([[-.428,.033,wood],[-.376,.033,gold],[-.371,.077,wood],[.371,.077,flax],
        [.376,.033,wood],[.428,.033,gold]],12,([x,v,z])=>[v,x+y,z]);
      for (const d of [-1,1]) bead(d*.427,y,0,.049,gold);
    }
    for(let j=0;j<6;j++) mark(series(9,i=>surface(.147+i*(j%3 ? .078 : .061),.746-j*.061+.012*(i%2))),ink,4);
    for (const d of [-1,1]) ribbon([[0,.371,.117],[.04*d,.292,.135],[.117*d,.201,.142]],wine,.028);
    bead(0,.338,.124,.106,wine,.11,.051);
    star(0,.338,.182,.069,gold,6);
  }
  return surface(.955,.601,0);
}

export function relicModel(id) {
  const kind = recipes.get(id);
  if (!kind) return null;
  const form = ornament();
  const { triangles, paths, turn, hoop, mark, circle, ribbon, bead, star } = form;
  const match = pattern => pattern.test(id);
  const sign = [-1, 1];
  let grip = [0, .5, 0];
  const stone = (x, y, z, r, h, d, color, n = 10) =>
    turn([[y - h, .16 * r, ink, .16 * d], [y - h * .6, .8 * r, color, .8 * d],
      [y, r, color, d], [y + h * .74, .68 * r, color, .68 * d],
      [y + h, .1 * r, gold, .1 * d]], n, ([a, b, c]) => [x + a, b, z + c]);
  function block(x, y, z, w, h, d, color) {
    turn([[y, w, ink, d], [y + h, w, color, d]], 4,
      ([a, b, c]) => [x + a + c * w / d, b, z + c - a * d / w]);
  }
  function plate(points, color, z = .1, thick = .026) {
    const front = points.map(([x, y]) => [x, y, z + thick]);
    const mid = [0, 1, 2].map(j => front.reduce((n, p) => n + p[j], 0) / front.length);
    front.forEach((a, i) => {
      const b = front[(i + 1) % front.length], c = [a[0], a[1], z], d = [b[0], b[1], z];
      triangles.push([mid, a, b, color], [a, c, d, color], [a, d, b, color], [[mid[0], mid[1], z], d, c, color]);
    });
    mark([...front, front[0]], ink, 2.2);
  }
  function oval(x, y, rx, ry, color, z, thick) {
    plate(series(14, i => [x + rx * Math.sin(i * tau / 14), y + ry * Math.cos(i * tau / 14)]), color, z, thick);
  }
  function emblem() {
    const z = .094;
    if (match(/spartan/)) {
      plate([[-.23,.25],[-.11,.25],[0,.6],[.11,.25],[.23,.25],[.055,.73],[-.055,.73]], cream, z);
    } else if (match(/theban/)) {
      plate([[-.19,.25],[-.13,.21],[.02,.42],[.2,.56],[.2,.69],[.09,.76],[-.02,.69],[-.06,.53]], cream, z);
      for (const [x, y] of [[.05,.66],[.13,.59],[.02,.54]]) oval(x, y, .024, .024, wood, z + .02);
    } else if (match(/argive/)) {
      const snake = series(13, i => {
        const t = i / 12;
        return [.15 * Math.sin(t * tau * 1.25), .24 + .45 * t, .12];
      });
      ribbon(snake, cream, .038);
      oval(snake[12][0] + .02, .715, .075, .052, cream, z);
      oval(snake[12][0] + .045, .725, .015, .015, wine, z + .026);
    } else if (match(/attic/)) {
      plate([[-.17,.66],[-.2,.79],[-.07,.72],[.07,.72],[.2,.79],[.17,.66],[.19,.42],[.08,.24],[-.08,.24],[-.19,.42]], cream, z);
      for (const d of sign) {
        oval(d * .08, .59, .07, .07, gold, z + .024);
        oval(d * .08, .59, .028, .028, ink, z + .046);
      }
      plate([[-.035,.53],[0,.44],[.035,.53]], copper, z + .026);
    } else if (match(/royal/)) {
      plate([[-.22,.33],[.22,.33],[.25,.69],[.11,.53],[0,.76],[-.11,.53],[-.25,.69]], gold, z);
      for (const x of [-.12, 0, .12]) oval(x, .41, .03, .03, wine, z + .024);
    } else if (match(/gorgon/)) {
      for (let i = 0; i < 9; i++) {
        const a = (i - 4) * .5;
        ribbon([polar(0,.48,.11,.2,a), polar(0,.48,.11,.28,a + .2), polar(0,.48,.11,.35,a - .03)], jade, .024);
      }
      oval(0, .47, .21, .22, gold, z + .01, .04);
      for (const d of sign) {
        oval(d * .082, .53, .052, .035, cream, z + .05);
        oval(d * .082, .53, .019, .022, ink, z + .075);
      }
      plate([[-.12,.405],[.12,.405],[.07,.35],[-.07,.35]], ink, z + .05);
      plate([[-.045,.385],[.045,.385],[.032,.26],[-.032,.26]], wine, z + .072);
    } else return false;
    return true;
  }
  function coin(x, y, z, tilt, owl = false) {
    const r = .26, h = .075, c = Math.cos(tilt), s = Math.sin(tilt);
    const place = ([u, v, w]) => [x + u * c - v * s, y + u * s + v * c, z + w];
    turn([[0,.93*r,coinEdge],[.008,r,coinEdge],[h-.008,r,coinEdge],[h,.95*r,coinEdge],
      [h+.007,.86*r,coinEdge],[h,.8*r,coinFace]], 18, place);
    if (!owl) return;
    turn([[h-.004,.085,coinEdge,.1],[h+.012,.07,coinFace,.085],[h+.02,.03,coinFace,.04]], 12, place);
    for (const d of sign)
      turn([[h+.008,.026,ink,.026,.034*d,.035],[h+.026,.014,ink,.014,.034*d,.035]], 8, place);
  }
  function oliveBranch() {
    const z = .094, stem = series(6, i => {
      const t = i / 5;
      return [-.22 + .41 * t - .06 * Math.sin(Math.PI * t), .21 + .56 * t, z];
    });
    ribbon(stem, lapis, .011);
    for (let i = 0; i < 7; i++) {
      const t = .12 + i * .13, k = Math.min(4, Math.floor(t * 5)), f = t * 5 - k;
      const at = stem[k].map((v, j) => v + (stem[k + 1][j] - v) * f);
      const along = Math.atan2(stem[k + 1][1] - stem[k][1], stem[k + 1][0] - stem[k][0]);
      const a = along + (i % 2 ? .8 : -.8), dx = Math.cos(a), dy = Math.sin(a), length = .155;
      turn([[0,.004,lapis,.004],[.25,.029,lapis,.008],[.55,.04,lapis,.009],[.85,.021,lapis,.006],
        [1,.003,lapis,.003]], 6, ([u, v, w]) =>
        [at[0] + v * length * dx - u * dy, at[1] + v * length * dy + u * dx, z + .004 + w]);
    }
    for (const [x, y] of [[-.16,.42],[.08,.49],[.03,.7]]) bead(x, y, z + .012, .031, lapis, .034, .016);
  }
  if (kind === "disk") {
    const compass = id === "elysium-wayfinder", ring = ["outer", "middle", "inner"].indexOf(id.slice(13));
    const olive = match(/oedipus-shield/);
    const pigment = ring >= 0 ? [jade, blue, silver][ring] : compass ? ink : olive ? cream :
      match(/wasps|eumenides/) ? "#786371" : match(/spartan|ajax|seal/) ? wine :
      match(/attic|theban|argive/) ? blue : "#c48239";
    const trim = compass ? silver : gold;
    turn([[-.085,.40,ink],[-.04,.48,wood],[.014,.48,trim],[.04,.415,trim],
      [.079,.385,ink],[.089,.37,pigment]], 32, ([x, y, z]) => [x, .48 - z, y]);
    for (const r of [.41,.45]) circle(0,.48,.047,r,gleam,2);
    if (olive) {
      circle(0,.48,.092,.34,lapis,5);
      oliveBranch();
      return { triangles, paths, grip };
    }
    const radius = ring < 0 ? .31 : [.306,.212,.117][ring];
    if (ring < 0 && !compass && emblem()) {
      for (let i = 0; i < 12; i++) bead(...polar(0,.48,.09,.388,i * tau / 12),.022,gold,.022,.02,6);
      return { triangles, paths, grip };
    }
    circle(0,.48,.091,radius, ink, 9);
    circle(0,.48,.092,radius, gold, 6);
    for (let i = 0; i < 24; i++) {
      const a = i * tau / 24;
      mark([polar(0,.48,.091,.36,a),polar(0,.48,.091,i % 3 ? .34 : .29,a)],gleam,3);
    }
    if (ring>=0) {
      hoop(0,.48,.094,radius,.019,gold);
      for (let i=0;i<=ring;i++) bead(...polar(0,.48,.103,.349,.23*(i-ring*.5)),.034,gleam);
    }
    if (compass) turn([[-.34,.009,silver],[0,.07,silver],[.34,.009,gold]], 4,
      ([x,y,z]) => [x + y * .33, .48 + y, .132 + z * .38]);
    else if (ring < 0) {
      const rays = match(/spartan/) ? 3 : match(/royal|ion/) ? 8 : match(/attic/) ? 4 : match(/argive/) ? 5 : 6;
      mark(series(2 * rays + 1, i => polar(0,.48,.096,i % 2 ? .12 : .253,i * Math.PI / rays)),gleam,6);
    }
    if (match(/ajax/)) for (let i = 0; i < 12; i++) bead(...polar(0,.48,.096,.355,i * tau / 12),.032,silver,.032,.025,6);
    if (match(/token/)) {
      hoop(0,.62,.08,.109,.026,gold);
      for (const d of sign) mark([[0,.588,.145],[.15*d,.395,.145],[.17*d,.306,.145]],ink,7);
    }
    stone(0,.48,.121,.064,.064,.065,trim);
  } else if (kind === "stamp") {
    turn([[0,.3,ink],[.035,.33,wine],[.12,.33,gold],[.15,.27,copper],[.19,.14,copper],[.24,.09,wood],
      [.52,.075,wood],[.57,.13,gold],[.62,.09,copper]], 16);
    hoop(0,.73,0,.12,.036,gold);
    ribbon([[.1,.64,.06],[.27,.48,.13],[.33,.17,.24]], wine, .03);
    grip = [0,.4,0];
  } else if (kind === "tablet") {
    plate([[-.25,.1],[.25,.1],[.29,.17],[.29,.68],[.14,.82],[-.14,.82],[-.29,.68],[-.29,.17]], copper, -.05, .1);
    plate([[-.17,.22],[.17,.22],[.17,.44],[.22,.44],[0,.62],[-.22,.44],[-.17,.44]], cream, .05);
    plate([[-.05,.22],[.05,.22],[.05,.37],[-.05,.37]], wood, .076);
    oval(0,.72,.045,.045,ink,.052,.008);
    ribbon([[0,.73,.07],[-.13,.95,.02],[0,.98,0],[.13,.91,.02],[0,.73,.07]], flax, .018);
  } else if (kind === "pebble") {
    const rock = (x, z, r, h, color, lean) => turn([[0,.6*r,ink,.45*r],[h*.18,.92*r,color,.7*r],[h*.5,r,color,.76*r,lean*.4],
      [h*.82,.78*r,color,.6*r,lean],[h,.36*r,color,.28*r,lean]], 9, ([a,b,c]) => [x+a,b,z+c]);
    if (match(/wasps/)) {
      rock(0,0,.31,.7,"#b9876a",.05);
      mark(series(17,i => [.03+(.13-i*.006)*Math.sin(i*.75),.4+(.15-i*.007)*Math.cos(i*.75),.255]), wood, 6);
      for (const [x,z] of [[-.33,.14],[.32,.18]]) rock(x,z,.1,.13,copper,.03);
    } else {
      rock(-.17,0,.23,.58,cream,-.06);
      rock(.21,.08,.2,.46,"#3f4266",.06);
      oval(-.19,.32,.06,.075,wine,.172,.012);
      oval(.23,.26,.05,.06,cream,.235,.012);
    }
    grip = [0,.24,0];
  } else if (kind === "purse") {
    turn([[0,.2,wood],[.06,.31,wine],[.2,.33,wine,.28],[.38,.23,wine,.2],[.5,.09,wine],[.56,.1,wine],
      [.68,.17,wine,.13]], 12);
    ribbon([[-.1,.5,.085],[0,.49,.11],[.1,.5,.085]], gold, .024);
    for (const d of sign) ribbon([[0,.49,.11],[.09*d,.39,.21],[.13*d,.27,.28]], gold, .014);
    for (const [x,y,z,a] of [[.33,0,.18,0],[.36,.064,.17,.12],[.19,0,.31,0],[-.33,.05,.2,.3]]) {
      const c = Math.cos(a), t = Math.sin(a);
      turn([[0,.11,copper],[.05,.12,gold],[.062,.085,gleam]], 12, ([u,v,w]) => [x+u*c-v*t, y+v*c+u*t, z+w]);
    }
    grip = [0,.53,0];
  } else if (kind === "coin") {
    oval(0,.48,.4,.4,copper,-.06,.1);
    oval(0,.48,.33,.33,gold,.04,.022);
    plate([[-.1,.27],[.12,.27],[.07,.38],[.18,.52],[.16,.66],[.03,.74],[-.12,.67],[-.1,.57],[-.19,.49],[-.1,.45]], gleam, .062, .024);
    oval(-.01,.6,.028,.022,ink,.086,.006);
    circle(0,.48,.07,.365,gleam,3,-1.8,.3);
  } else if (kind === "sack") {
    turn([[0,.28,wood,.18],[.08,.39,flax,.25],[.36,.4,flax,.24],[.5,.33,copper,.19],[.55,.2,wood,.11]], 12);
    turn([[-.43,.1,wine],[-.37,.14,cream],[.37,.14,cream],[.43,.1,wine]], 10, ([x,y,z]) => [y,.66+x,z]);
    for (const x of [-.19,.19]) ribbon([[x,.34,.27],[x,.57,.2],[x,.73,.13],[x,.8,.01]], wood, .029);
    plate([[-.27,.37],[.27,.37],[.2,.25],[0,.19],[-.2,.25]], copper, .25, .016);
    bead(0,.27,.29,.035,gold,.035,.025,6);
    ribbon([[.32,.46,.1],[.43,.37,.13]], wood, .016);
    turn([[.02,.04,wood,.04,.43,.14],[.12,.09,gold,.08,.43,.14],[.23,.035,gold,.035,.43,.14],[.3,.06,copper,.05,.43,.14],[.36,.02,wood,.02,.43,.14]], 10);
    grip = [0,.8,0];
  } else if (kind === "grapes") {
    [[.11,[0]],[.2,[-.1,.1]],[.31,[-.19,0,.19]],[.43,[-.25,-.08,.09,.26]],[.55,[-.19,0,.19]]].forEach(([y,row], i) =>
      row.forEach((x, j) => bead(x,y,(i+j)%2 ? .05 : -.01,.108,(i+j)%3 ? blue : "#7b4a8e",.108,.108,8)));
    bead(0,.41,.13,.1,"#7b4a8e",.1,.1,8);
    ribbon([[0,.6,.03],[.02,.75,.02],[.13,.83,.02]], wood, .022);
    plate([[.02,.66],[-.12,.63],[-.33,.71],[-.25,.77],[-.32,.88],[-.16,.83],[-.09,.93],[-.02,.8]], green, .02);
    mark([[.02,.67,.05],[-.24,.8,.05]], gleam, 2);
    grip = [0,.7,0];
  } else if (kind === "skin") {
    turn([[0,.1,ink,.08],[.05,.27,wine,.19],[.2,.36,wine,.24,.02],[.38,.31,wine,.21,.04],[.54,.19,wine,.14,.08],
      [.68,.085,wood,.08,.14],[.79,.07,wine,.065,.19],[.8,.095,gold,.09,.2],[.85,.09,gold,.085,.21],[.93,.045,wood,.04,.23]], 14);
    ribbon([[-.27,.14,.12],[-.45,.48,.05],[-.3,.79,.02],[-.06,.84,.02],[.15,.73,.05]], flax, .027);
    mark([[-.18,.09,.2],[-.02,.3,.26],[.04,.55,.17],[.13,.7,.09]], flax, 3.5);
    for (let i = 0; i < 5; i++) mark([[-.17+i*.045,.14+i*.105,.262-i*.02],[-.09+i*.045,.11+i*.105,.262-i*.02]], flax, 3);
    grip = [.19,.76,0];
  } else if (kind === "coins") {
    [[0,0],[.02,-.009],[-.015,.01],[.01,.013]].forEach(([x,z],i) => coin(x-.18,i*.082,z,0));
    const face = (cx, cy, z) => ([u,v,w]) => [cx+u, cy+w, z+v];
    turn([[0,.25,coinEdge],[.05,.27,coinEdge],[.07,.21,coinFace]], 18, face(.22,.27,.1));
    for (const d of sign) {
      turn([[.07,.075,cream],[.09,.06,cream]], 10, face(.22+d*.078,.32,.1));
      turn([[.09,.03,ink],[.1,.02,ink]], 8, face(.22+d*.078,.32,.1));
    }
    plate([[.18,.24],[.26,.24],[.22,.14]], gold, .17, .014);
    grip = [0,0,0];
  } else if (id === "greek-bowstring") {
    const coil = (x, y, r, n) => series(n + 1, i => [x + r * Math.sin(i*tau/n), y + r * .82 * Math.cos(i*tau/n), 0]);
    ribbon(coil(0,.37,.29,9), flax, .022);
    for (const [x,y,r] of [[.03,.38,.25],[-.02,.35,.33]]) mark(coil(x,y,r,20), flax, 3);
    ribbon([[.27,.3,.03],[.4,.14,.04],...coil(.39,.14,.07,5).slice(3),...coil(.39,.14,.07,5).slice(1,3)], flax, .014);
    ribbon([[-.26,.5,.03],[-.34,.74,.03],...coil(-.27,.8,.07,5)], flax, .014);
    for (const y of [.11,.59]) block(0,y,0,.035,.08,.05,wine);
    grip = [0,.67,0];
  } else if (id === "greek-wool-fillets") {
    for (const [side, color] of [[-1,cream],[1,wine]]) {
      const tail = series(9, i => {
        const t = i / 8;
        return [side * (.04 + .3 * t + .09 * Math.sin(t * tau * 1.5)), .72 - .66 * t, .02 * side];
      });
      ribbon(tail, color, .047);
      ribbon(tail.slice(0, 6).map(([x, y, z]) => [-x * .55, y + .03, z - .06]), color, .036);
      for (const x of [-.04,0,.04]) ribbon([tail[8], [tail[8][0] + x, .02, tail[8][2]]], color, .012);
      hoop(side * .13,.77,0,.11,.045,color);
    }
    bead(0,.73,.02,.085,gold,.09,.08,8);
    grip = [0,.73,0];
  } else if (kind === "twin" || kind === "sound" || kind === "hoop") {
    const twin = kind === "twin", wreath = match(/wreath/);
    const r = twin ? .207 : .39, color = twin ? silver : kind === "sound" ? blue :
      wreath ? green : match(/serpents/) ? gold : flax;
    for (const side of twin ? sign : [0]) {
      const x = side * .202, y = (wreath ? .51 : .44) + side * .136;
      hoop(x,y,0,r,.042,color);
      if (twin) {
        stone(x,y,0,.198,.198,.046,side > 0 ? jade : blue,16);
        circle(x,y,.052,.135,gleam,3,-1.04,-.14);
        star(x-.056,y+.059,.063,side > 0 ? .096 : .042,gleam);
      } else if (wreath) {
        for (let i=0; i<16; i++) stone(...polar(0,y,.025,r,i*tau/16),.078,.108,.044,i%2 ? green : jade,6);
      } else if (kind === "hoop") hoop(0,.46,.012,.335,.03,color);
      else for (const d of sign) circle(x,y,.05,.38,gold,5,d*1.55,d*2.57);
    }
    if (kind === "sound") {
      hoop(0,.44,.026,.331,.012,gold);
      for (let i=0;i<8;i++) bead(...polar(0,.44,.052,.389,i*tau/8),i%2 ? .018 : .036,silver);
    }
    if (twin) stone(0,.44,0,.06,.06,.062,gold);
    if (match(/serpents/)) for (const d of sign) {
      bead(d*.11,.81,.02,.12,jade,.085,.085,8);
      bead(d*.045,.825,.09,.027,wine,.027,.02,6);
      ribbon([[d*.03,.79,.07],[d*.005,.7,.08]], wine, .012);
      for (let i=1; i<6; i++) bead(...polar(0,.44,.04,.39,d*(.3+i*.42)),.03,jade,.04,.025,6);
    }
    grip = twin ? [0,.44,0] : [0,wreath ? .9 : .83,0];
  } else if (kind === "steps") {
    for (let i=0; i<5; i++) {
      const x = -.36 + i*.18, y = i*.18;
      block(x,y,0,.095,.025,.25,jade);
      block(x+.09,y,0,.014,.18,.25,jade);
      mark([[x-.09,y+.03,.25],[x+.09,y+.03,.25],[x+.09,y+.18,.25]],gleam,2.4);
    }
    const tilt = ([x,y,z]) => [x*.83+.31*z,y*.868+.107-.36*z,z];
    for (const t of triangles) for (let j=0; j<3; j++) t[j] = tilt(t[j]);
    for (const p of paths) p.points = p.points.map(tilt);
    grip = tilt([.09,.46,0]);
  } else if (kind === "fork" || kind === "key") {
    const key = kind === "key";
    turn([[0,.046,gold],[.06,.076,copper],[.12,.045,gold],[.52,.045,copper],[.57,.084,gold]]);
    if (key) {
      hoop(0,.77,0,.186,.043,gold);
      for (const y of [.08,.21]) block(.12,y,0,.128,.074,.042,gold);
    } else {
      block(0,.5,0,.18,.055,.052,gold);
      for (const side of sign) {
        block(side*.168,.53,0,.041,.47,.05,copper);
        block(side*.168,.841,0,.058,.092,.061,gold);
      }
      bead(0,.535,.042,.052,jade);
    }
    mark([[-.02,.03,.067],[-.02,.22,.05],[-.02,.46,.05]],gleam);
    grip = [0,.32,0];
  } else if (kind === "basalt" || kind === "leaf" || kind === "shuttle") {
    const leaf = kind === "leaf", dark = kind === "basalt", r = dark ? .396 : leaf ? .32 : .22;
    stone(0,.5,0,r,.5,dark ? .29 : .11,dark ? ink : leaf ? "#d77822" : wood,dark ? 6 : 10);
    if (dark) {
      const ridge = [[0,.02,.09],[.14,.205,.302],[-.07,.42,.333],[.075,.52,.332],[-.12,.861,.302],[0,.986,.101]];
      ribbon(ridge,gold,.015);
      mark(ridge,gleam,3);
    } else if (leaf) {
      ribbon([[0,.06,.066],[0,.54,.12],[0,.954,.084]],gleam,.012);
      for (const d of sign) for (let i=0; i<4; i++)
        ribbon([[0,.2+.13*i,.12],[.13*d,.26+.13*i,.119],[.21*d,.366+.13*i,.089]],gleam,.009);
    } else for (let i=0; i<8; i++) {
      const y = .26+i*.056;
      turn([[y,.23,ink,.129],[y+.052,.23,i%2 ? jade : "#54c8ba",.129]]);
      if(i===7) ribbon([[-.168,.314,.12],[.176,.611,.134],[.293,.517,.053],[.215,.113,.074],[.341,.035,0]],jade,.014);
    }
  } else if (kind === "pot") {
    const cup = match(/cup/), slender = match(/flask|skin/), wide = match(/ember|honey/);
    const body = match(/ash|pitch/) ? ink : cup ? gold : match(/water/) ? blue : match(/skin/) ? wine : copper;
    const belly = cup ? .19 : slender ? .242 : .346, neck = cup ? .374 : slender ? .098 : wide ? .303 : .194;
    const top = wide ? .721 : match(/ash/) ? .82 : .963;
    if (match(/skin/)) hoop(-.073,.65,0,.233,.023,flax);
    if (cup || !slender) for (const side of sign)
      hoop(side*(cup ? .318 : .274), top*.708, 0, cup ? .133 : .154,.031,cup ? gold : wood);
    const rings = turn([[0,.216,wood],[.046,.224,gold],[.079,cup ? .105:.191,ink],
      [.273,cup ? .072:belly*.93,body],[.416,belly,body],[.472,belly,gold],
      [top*.741,cup ? .39:belly*.89,body],[top*.813,neck,body],[top-.048,neck,ink],
      [top-.04,neck+.038,gold],[top,neck+.038,body],[top+.003,neck-.018,ink]],24);
    for (const j of [1,4,5,7,9]) mark([...rings[j],rings[j][0]],j===5 ? gleam : ink,1.8);
    for (const i of [20,21]) mark(rings.slice(2,8).map(row => row[i]),gleam,i===20 ? 2.4 : 1.2);
    const band = series(25,i => {
      const a = tau*i/24;
      return [(belly+.001)*Math.sin(a),i%2 ? .469 : .419,(belly+.001)*Math.cos(a)];
    });
    mark(band,ink,3.4);
    mark(band,gleam,1.9);
    if (match(/ash/)) stone(0,top+.03,0,neck,.126,neck,ink);
    if (match(/ember/)) {
      for (const [x,y,r,c] of [[-.15,.02,.1,wine],[.14,.03,.11,"#ff903a"],[0,.07,.13,"#ff903a"],[.03,.02,.09,ink]])
        stone(x,top+y,x*.3,r,r*.7,r,c,7);
      for (const [x,h] of [[-.11,.17],[.03,.26],[.14,.13]])
        turn([[top+.04,.055,"#ff903a",.04,x],[top+.04+h*.45,.045,gold,.03,x+.025],[top+.04+h,.004,gleam,.004,x-.02]], 6);
    }
    if (match(/honey/)) {
      stone(0,top+.01,0,neck*.9,.065,neck*.9,gold);
      ribbon([[.02,top+.04,.03],[.27,top+.27,.05]], wood, .027);
      for (let i=0; i<3; i++) bead(.21+i*.045,top+.2+i*.041,.05,.07-i*.005,flax,.028,.06,8);
      for (const [x,len] of [[-.19,.2],[-.05,.11],[.12,.27]]) {
        const z = Math.sqrt(neck**2 - x*x) + .04;
        ribbon([[x,top+.01,z],[x,top-len,z+.02]], gold, .024);
        bead(x,top-len,z+.02,.036,gold,.044,.03,8);
      }
    }
    if (match(/pitch/)) {
      for (const [x,len] of [[-.1,.3],[.02,.17],[.11,.38]]) {
        const z = Math.sqrt(Math.max(0,(neck+.04)**2 - x*x)) + .02;
        ribbon([[x,top+.01,z],[x*1.3,top-len*.5,z+.07],[x*1.5,top-len,z+.1]], ink, .033);
        bead(x*1.5,top-len,z+.1,.05,ink,.06,.04,8);
      }
      ribbon([[-.02,top-.1,0],[-.3,top+.04,.02]], flax, .03);
    }
    grip = cup ? [0,.26,0] : [0,top*.858,0];
  } else if (kind === "bowl" || kind === "bundle") {
    const flat = match(/plate|bowl/), basket = match(/knights|ion|charcoal/);
    const body = basket ? flax : flat ? blue : copper;
    if (match(/cheese/)) {
      turn([[0,.44,copper],[.05,.44,"#f6c945"],[.4,.44,"#f6c945"],[.44,.43,"#ffe48a"]],3);
      for (const [x,y,z,r] of [[.08,.17,.32,.056],[.2,.3,.11,.042],[.27,.14,-.02,.05]])
        oval(x,y,r*.75,r,"#a86a22",z+.005,.006);
      ribbon([[0,.02,.45],[0,.43,.45]], copper, .02);
    } else if (match(/wedge/)) {
      turn([[0,.41,ink],[.06,.43,"#8d8fa0"],[.44,.39,"#a9abb8"],[.49,.3,"#c9c7c4"]],3);
      mark([[-.01,.47,.3],[.08,.34,.36],[.03,.22,.39],[.13,.06,.33]], ink, 5);
      for (const [x,y,r] of [[-.1,.4,.08],[-.17,.46,.06],[.18,.06,.07]]) stone(x,y,.26,r,r*.5,r*.7,green,7);
    } else if (kind === "bundle") {
      if (match(/cake/)) {
        turn([[0,.37,wood],[.05,.4,copper],[.19,.4,flax],[.21,.34,wood],[.23,.39,flax],[.36,.39,flax],[.4,.37,gold]],20);
        for (let i=0; i<7; i++) {
          const a = i*tau/7, x = .385*Math.sin(a), z = .385*Math.cos(a);
          turn([[.4-.1-(i%3)*.05,.012,gold,.012,x*1.04,z*1.04],[.38,.055,gold,.035,x,z],[.41,.04,gold,.03,x*.94,z*.94]],6);
          bead(x*.6,.43,z*.6,.052,cream,.028,.04,8);
        }
        bead(0,.45,0,.085,wine,.07,.085,8);
      } else {
        turn([[0,.37,wood],[.07,.45,copper],[.19,.43,"#d9913f"],[.3,.32,"#e6a94f"],[.36,.17,"#eebb62"],[.385,.04,flax]],16);
        for (let i=0; i<6; i++) {
          const a = i*tau/6 + .2, at = (r,y) => [r*Math.sin(a), y, r*Math.cos(a)];
          mark([at(.05,.4),at(.18,.375),at(.33,.31),at(.43,.21)], wood, 6);
        }
        bead(0,.385,0,.07,gold,.04,.07,8);
      }
    } else if (match(/plate/)) {
      turn([[0,.11,wood],[.05,.12,ink],[.117,.451,silver],[.153,.471,gold],[.161,.41,blue],[.083,.206,silver]],20);
    } else {
      turn([[0,.18,wood],[.076,.2,ink],[.296,.411,body],[.346,.418,gold],[.366,.375,wood],
        [.15,.18,body]],20);
      if (basket) hoop(0,.458,0,.354,.036,wood);
      if (!flat) {
        const color = match(/charcoal/) ? ink : match(/olives/) ? green : match(/figs/) ? wine : match(/earth/) ? "#6e4632" : flax;
        if (match(/earth/)) {
          stone(0,.4,0,.31,.19,.3,color,12);
          stone(-.14,.47,.08,.12,.1,.1,copper,7);
          ribbon([[.08,.5,.03],[.11,.74,.03],[.19,.85,.03]], green, .018);
          for (const [x,y,d] of [[.1,.66,-1],[.11,.73,1],[.19,.85,-1]])
            plate([[x,y],[x+d*.06,y+.07],[x+d*.16,y+.05],[x+d*.08,y-.02]], jade, .025, .012);
        } else for (let i=0; i<10; i++) {
          const a = i*tau/7, r = i<7 ? .246 : .108;
          stone(r*Math.cos(a),i<7 ? .367 : .49,r*Math.sin(a),.128,.133,.111,color,8);
        }
      }
      for (const y of [.236,.288]) mark(series(15,i => {
        const a = i*.202 - 1.414;
        return [.42*Math.sin(a),y+.018*(i%2),.421*Math.cos(a)];
      }),gleam,1.9);
    }
    if (match(/knights/)) stone(0,.532,0,.385,.161,.396,flax);
    grip = [0,basket ? .8 : match(/plate/) ? .119 : .21,0];
  } else if (kind === "bow") {
    const rings = turn(series(17, i => [i/16, i%4 ? .026 : .033, i%4 ? wood : gold,.03,.15-.35*Math.sin(i*Math.PI/16)]),8);
    mark(rings.map(row => row[0]),gold,2);
    if (id.endsWith("strung-bow")) mark([[.15,.01,0],[.15,.51,0],[.15,.99,0]],gleam,4);
    grip = [-.2,.5,0];
  } else if (kind === "shaft" || kind === "branch") {
    const branch = kind === "branch", leaf = match(/bacchae|sprig|branch/), oar = match(/oar|shovel|tools/);
    const stout = match(/spear|oar|shovel|tools/) ? 1.5 : 1;
    turn([[0,.026,ink],[.067,.039,gold],[.122,.024,wood],[.689,.028,wood],[.736,.04,gold],[.942,.026,wood]]
      .map(([y,r,c]) => [y, y < .6 ? r*stout : r, c]), 8);
    const thyrsus = match(/bacchae/);
    if (thyrsus) {
      const cone = turn([[.77,.05,wood],[.81,.11,copper],[.85,.085,wood],[.89,.12,copper],[.93,.08,wood],[.97,.085,copper],[1.03,.012,wood]], 9);
      for (const j of [1,3,5]) mark([...cone[j], cone[j][0]], ink, 2);
      const vine = series(17, i => [.075*Math.sin(i*.8), .24+i*.038, .045]);
      ribbon(vine, green, .014);
      for (let i=1; i<8; i++) {
        const [x,y] = vine[i*2], d = x < 0 ? -1 : 1;
        plate([[x,y],[x+d*.05,y+.085],[x+d*.11,y+.05],[x+d*.19,y+.02],[x+d*.09,y-.01],[x+d*.06,y-.055]], i%2 ? green : jade, .03, .012);
      }
      ribbon([[0,.81,.05],[-.13,.69,.08],[-.11,.55,.09]], wine, .022);
    } else if (branch || leaf) for (let i=0; i<9; i++) {
      const y = .29+i*.064, x = (i%2 ? -1 : 1)*(.216-i*.013);
      const rings = turn([[y,.008,ink,.01,0],[y+.109,.069,leaf ? green : gold,.036,x*.64],[y+.192,.008,leaf ? jade : flax,.005,x]],6);
      mark(rings.map(row => row[0]),gleam,1.3);
    } else if (match(/oar/)) {
      turn([[.51,.024,wood],[.64,.072,gold,.022],[.98,.114,wood,.021]],8);
    } else if (oar) {
      if (match(/tools/)) {
        block(-.112,.051,0,.021,.759,.023,wood);
        block(-.112,.783,0,.124,.051,.028,silver);
      }
      turn([[.602,.027,wood],[.707,.121,gold,.027],[.928,.152,silver,.036],[1,.071,silver,.03]],8);
    } else if (match(/spear/)) turn([[.741,.041,gold],[.809,.105,silver,.05],[1,.005,silver]],6);
    else if (match(/heralds/)) {
      for (const d of sign) {
        const snake = series(17, i => [d*.085*Math.sin(i*tau/11), .4+i*.033, .045*d]);
        ribbon(snake, d < 0 ? jade : silver, .023);
        bead(snake[16][0],.945,.045*d,.05,d < 0 ? jade : silver,.035,.035,8);
        plate([[d*.02,.93],[d*.18,1],[d*.15,.95],[d*.17,.91],[d*.02,.87]], cream, -.015);
      }
      bead(0,.965,0,.065,gold,.065,.065,8);
    } else {
      hoop(0,.852,0,.106,.032,gold);
      bead(0,.96,0,.055,wine,.055,.055,8);
      for (const [d,c] of [[-1,wine],[1,blue]])
        ribbon([[0,.73,.04],[d*.16,.68,.05],[d*.13,.54,.06],[d*.22,.42,.05]], c, .028);
    }
    if (match(/olive-branch/)) for (const [x,y] of [[-.09,.42],[.1,.53],[-.07,.66]]) bead(x,y,.05,.05,blue,.064,.048,8);
    if (match(/olive-sprig/)) {
      hoop(0,.24,0,.04,.022,cream);
      for (const d of sign) ribbon([[0,.23,.04],[d*.11,.15,.06],[d*.15,.03,.06]], cream, .025);
    }
    if (match(/speaking/)) for (const [x,y] of [[-.14,.53],[.11,.7],[.01,.9]]) {
      plate(series(10, i => {
        const a = i*tau/10, r = i%2 ? .032 : .082;
        return [x+r*Math.sin(a), y+r*Math.cos(a)];
      }), cream, .055, .016);
      bead(x,y,.09,.025,gold,.025,.02,6);
    }
    mark([[-.012,.039,.031],[-.012,.391,.03],[-.012,.743,.04]],gold,1.5);
    grip = [0,.31,0];
  } else if (kind === "frame" && match(/blanket|weaving|agamemnon|thesmophoria/)) {
    grip = textile(form,id);
  } else if (kind === "frame" && match(/chart|writ/)) {
    grip = documentModel(form,match(/chart/));
  } else if (kind === "frame") {
    const chest = match(/trachis/);
    const color = match(/loom/) ? flax : match(/doom/) ? ink : wine;
    const w = chest ? .43 : .35, h = chest ? .618 : .95, d = chest ? .291 : .045;
    block(0,0,0,w,h,d,color);
    for (const side of sign) {
      block(side*w,0,0,.024,h,.065,match(/loom/) ? wood : gold);
      block(0,side>0 ? h-.036 : 0,0,w,.042,d+.004,gold);
    }
    if (match(/doom/)) {
      stone(0,.53,.066,.194,.216,.087,flax);
      for (const d of sign) stone(.086*d,.518,.153,.052,.06,.028,ink);
      block(0,.345,.114,.096,.076,.025,flax);
    } else if (match(/tiresias/)) {
      block(0,.082,.05,.292,.793,.005,blue);
      stone(-.05,.56,.071,.153,.173,.064,flax);
      stone(-.036,.26,.073,.201,.173,.04,wine);
      mark([[-.18,.563,.149],[-.032,.542,.149],[.086,.579,.149]],ink,8);
    } else if (chest) {
      block(0,.432,0,.468,.142,.31,wood);
      for (const side of sign) block(.32*side,0,.305,.032,.618,.019,gold);
      stone(0,.368,.31,.084,.094,.077,gold);
    } else if (id==="greek-loom") {
      for (let i=-5; i<=5; i++) block(i*.059,.021,.056,.006,.873,.005,gleam);
      for (const y of [.326,.427]) block(0,y,.062,.377,.043,.027,wood);
      block(0,.047,.062,.324,.283,.017,wine);
      mark(series(13,i => [i*.05-.3,.127+.065*(i%2),.081]),gold,6);
    }
    grip = [w,h*.62,0];
  }
  return { triangles, paths, grip };
}
