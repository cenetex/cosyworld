import { frontierLayout } from "../rules.mjs";
import { ornament } from "./ornament.mjs";
import { ink, gold, gleam, tau, polar, series } from "./relic-relief.mjs";

const silver = "#c1dce6", jade = "#449b86", blue = "#373c70", wine = "#802f46";
const copper = "#bc6140", wood = "#7e3b29", green = "#61743e", flax = "#e1b278";
const lapis = "#2f4a9a", cream = "#eadfc4", coinFace = "#c6d2d6", coinEdge = "#7f8f97";
const recipes = new Map();
function add(pack, groups) {
  for (const [kind, names] of Object.entries(groups))
    for (const name of names.split(" ")) recipes.set(pack + name, kind);
}
add("greek-", {
  pot: "water-jar oil-flask ember-pot ash-urn gold-cup pitch-jar antigone-grave-honey wine-skin",
  disk: "ajax-shield theban-shield argive-shield attic-shield spartan-shield royal-shield oedipus-shield ion-gorgon muster-seal household-token",
  coins: "jurors-pay",
  branch: "olive-branch olive-sprig wheat", hoop: "delphi-wreath ion-serpents wool-fillets bowstring",
  bowl: "hearth-charcoal healing-earth agora-olives figs provisions grapes",
  bundle: "bread agora-cheese honey-cake", shaft: "guards-spear shovel ajax-tools heralds-wand spare-oar",
  bow: "strung-bow", frame: "creon-writ painting-tiresias doom-card loom ion-weaving shelter-blanket",
});
add("greek-story-", {
  frame: "aeschylus-agamemnon-object sophocles-women-of-trachis-object aristophanes-thesmophoria-object",
  disk: "aeschylus-eumenides-object euripides-hecuba-object aristophanes-wasps-object aristophanes-wealth-object",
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
  function coin(x, y, z, tilt, owl = false) {
    const r = .2, h = .05, c = Math.cos(tilt), s = Math.sin(tilt);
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
    if (match(/muster|household|token|ion/)) {
      hoop(0,.62,.08,.109,.026,match(/ion/) ? jade : gold);
      for (const d of sign) mark([[0,.588,.145],[.15*d,.395,.145],[.17*d,.306,.145]],ink,7);
    }
    stone(0,.48,.121,.064,.064,.065,trim);
  } else if (kind === "coins") {
    const step = .058;
    [[0,0],[.014,-.009],[-.011,.01],[.007,.013]].forEach(([x,z],i) => coin(x,i*step,z,0));
    coin(.035,4*step+.045,-.01,.42,true);
    grip = [0,0,0];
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
    if (match(/wool/)) for (const d of sign) block(.14*d,.034,.04,.04,.162,.023,wine);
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
    if (wide || match(/ash/)) stone(0,top+.03,0,neck,.126,neck,match(/ember/) ? "#ff903a" : match(/ash/) ? ink : gold);
    grip = cup ? [0,.26,0] : [0,top*.858,0];
  } else if (kind === "bowl" || kind === "bundle") {
    const flat = match(/plate|bowl/), basket = match(/knights|ion|charcoal/);
    const body = basket ? flax : flat ? blue : copper;
    if (match(/cheese|wedge/)) {
      turn([[0,.412,wood],[.47,.412,match(/cheese/) ? gleam : silver]],3);
      if (match(/cheese/)) for (let i=0; i<4; i++)
        circle(.026+i*.047,.112+i%2*.146,.412-i*.077,.034,flax,4);
    } else if (kind === "bundle") {
      if (match(/cake/)) {
        turn([[0,.36,wood],[.358,.36,flax],[.396,.378,gold]],20);
        for (let i=-2; i<=2; i++) stone(i*.105,.408,.022,.065,.088,.065,gold,7);
      } else {
        stone(0,.271,0,.451,.271,.32,flax,16);
        for (const x of [-.22,0,.22]) mark([[x-.04,.22,.31],[x,.345,.32],[x+.053,.492,.182]],wood,3);
      }
    } else if (match(/plate/)) {
      turn([[0,.11,wood],[.05,.12,ink],[.117,.451,silver],[.153,.471,gold],[.161,.41,blue],[.083,.206,silver]],20);
    } else {
      turn([[0,.18,wood],[.076,.2,ink],[.296,.411,body],[.346,.418,gold],[.366,.375,wood],
        [.15,.18,body]],20);
      if (basket) hoop(0,.458,0,.354,.036,wood);
      if (!flat) {
        const color = match(/charcoal/) ? ink : match(/olives/) ? green : match(/grapes/) ? blue : match(/figs/) ? wine : flax;
        for (let i=0; i<10; i++) {
          const a = i*tau/7, r = i<7 ? .246 : .108;
          stone(r*Math.cos(a),i<7 ? .367 : .49,r*Math.sin(a),.128,.133,.111,color,8);
        }
      }
      for (const y of [.236,.288]) mark(series(15,i => {
        const a = i*.202 - 1.414;
        return [.42*Math.sin(a),y+.018*(i%2),.421*Math.cos(a)];
      }),gleam,1.9);
    }
    if (match(/grapes/)) {
      for (const side of sign) stone(side*.111,.623,0,.158,.068,.074,green);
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
    turn([[0,.026,ink],[.067,.039,gold],[.122,.024,wood],[.689,.028,wood],[.736,.04,gold],[.942,.026,wood]],8);
    if (branch || leaf) for (let i=0; i<9; i++) {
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
    } else if (match(/spear/)) turn([[.741,.041,gold],[.809,.069,silver,.036],[1,.005,silver]],6);
    else hoop(0,.852,0,.106,.032,gold);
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
