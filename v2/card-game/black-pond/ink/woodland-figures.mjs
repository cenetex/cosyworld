// Natural history models, measured along +Z from the haunches to the nose.
const ink="#211c31", paper="#fff1cf", gold="#edb050", bone="#ede0bf", moss="#697337";
const sides=[-1,1];
const steps=(n,f)=>Array.from({length:n+1},(_,i)=>f(i/n,i));
const coats={
  skull:["#584641","#8b6f55","#372e39","#ead3b5"],
  whiskerwind:["#e78231","#ffbc53","#a9562d","#fff2d0"],
  badger:["#666471","#817d80","#282337","#efe5d0"],
  "wilderness-briar-boar":["#4c3836","#79523c","#322632","#ac7962"],
  "wilderness-frost-stalker":["#92beda","#cce6e5","#467199","#f1ffff"],
};
function eye({oval,line},[x,y,z],r,s,sleep,iris=gold) {
  const tilt=[0,.45*s,.17*s];
  if(!sleep) {
    oval([x,y,z],[r*1.1,r,.7*r],ink,tilt,12);
    oval([x+.16*r*s,y,z+.28*r],[.76*r,.78*r,.6*r],iris,tilt,12);
    oval([x+.23*r*s,y,z+.6*r],[.41*r,.64*r,.39*r],ink,tilt,10);
    oval([x+.04*r*s,y+.36*r,z+.95*r],[r*.19,r*.19,r*.13],paper,[],8);
  }
  line(steps(8,t=>[x+s*(2*t-1)*r*1.26,y+r*((sleep?-.38:.77)*Math.sin(Math.PI*t)+.35*t),z+r*(.76-.48*t)]),ink,sleep?3.4:2);
}

function beast(id,g,sleep) {
  const {tube,oval,line}=g, [fur,warm,shadow,cream]=coats[id];
  const boar=id.endsWith("boar"), cat=id==="whiskerwind", badger=id==="badger", ice=id.endsWith("stalker");
  const hip=sleep?.24:badger?.29:cat?.365:.575;
  const h=hip+(sleep?.055:cat?.53:badger?.17:boar?.02:.34);
  const front=cat?.21:badger?.37:.485;
  const length=cat?.36:badger?.51:.625;
  const breadth=boar?.33:cat?.235:.262;
  oval([0,hip,-.048],[breadth,boar?.36:cat?.296:.27,length],fur,[cat&&!sleep?-.53:0,0,0],22);
  oval([0,(h+hip)*.5,front*.58],[breadth*1.04,boar?.345:.289,.306],warm,[],20);
  const tail=steps(21,t=>[
    Math.sin(t*3.6)*(.42+.06*Math.cos(t*4)),
    boar?hip+.08+Math.sin(t*8)*.085:Math.max(.085,hip*(1-t*1.95))+(cat?.32: .105)*t**4,
    -.38-length*.78*Math.sin(2.2*t)+t*t*(cat||sleep?.9:.34)]);
  tube(tail,tail.map((_,i)=>(boar?.021:.081)*(1.15-.9*(i/21)**4)),fur);
  if (!boar) tube(tail.slice(-6),[.083,.085,.078,.063,.04,.004],cream);
  for (const s of sides) {
    for(const row of [-1,1]) {
      const a=(row===1?front*.68:-length*.62), x=s*(sleep?.198:.147);
      const z=a+(sleep?.199:s*row*.074);
      const knee=[x,hip*.54,a-row*.077];
      const foot=[x,.075,z];
      tube([[x*.87,hip,a],knee,foot],[.119,.083,.054],row>0?fur:shadow);
      oval([x,.066,z+.047],[.082,.065,.137],boar?shadow:cream);
      for(let j=-1;j<=1;j++)oval([x+j*.043,.049,z+.148],[.027,.036,.047],boar?ink:cream,[],8);
    }
    for(let i=0;i<9;i++) {
      const v=i/8,c=Math.cos(v*2);
      const p=[s*(.18+.075*c),hip+.18-.21*v,front*.6-.34*v];
      tube([p,[p[0]+s*.041,p[1]-.055,p[2]-.046],[p[0]+s*.06,p[1]-.13,p[2]-.124]],
        [.058,.05,.002],i%3===0?shadow:warm,7);
    }
  }
  const mask=(x,y,z)=>[x,h+y,front+z];
  oval(mask(0,0,0),[.242,.226,.21],fur,[.08,0,0],22);
  for(const s of sides) {
    const ear=badger?.233:boar?.26:cat?.319:.36;
    tube([mask(.13*s,.101,-.049),mask(.174*s,.21,-.048),mask(.216*s,ear,-.076)],
      [.104,.079,badger?.048:.003],shadow);
    oval(mask(.175*s,.191,.013),[.045,.074,.019],badger?cream:"#ac735f",[.12,0,-.37*s]);
    if (badger) tube([mask(.05*s,.214,.023),mask(.105*s,.11,.135),mask(.131*s,-.032,.158),mask(.088*s,-.076,.242)],[.053,.065,.073,.032],shadow);
    for(let j=0;j<5;j++){
      const y=.088-j*.041;
      tube([mask(.153*s,y,.058),mask(.21*s,y-.044,.091),mask((.301-j*.008)*s,y-.095-j*.013,.042)],
        [.068,.046,.003],j<2?warm:cream,8);
    }
    oval(mask(s*.102,.085,.164),[.095,.03,.047],badger?shadow:warm,[0,s*.45,-s*.295]);
    eye(g,mask(.107*s,.028,.183),cat?.045:.032,s,sleep,ice?"#80f5ff":cat?"#88be9d":gold);
    if(!boar) oval(mask(.058*s,-.063,cat?.163:.221),[.091,.077,cat?.068:.104],cream);
  }
  const snout=cat?.237:boar?.402:.363;
  if(!cat) tube([mask(0,.12,.14),mask(0,.002,.221),mask(0,-.044,.316)],[.066,.087,.058],badger?cream:fur);
  oval(mask(0,-.039,snout-.027),boar?[.119,.083,.067]:[.061,.036,.039],boar?"#975849":ink);
  for (const s of sides) {
    if(boar) {
      oval(mask(.043*s,-.036,snout+.036),[.019,.036,.011],ink);
      tube([mask(.112*s,-.102,.257),mask(.161*s,-.065,.335),mask(.19*s,.017,.357),mask(.178*s,.084,.353)],[.043,.03,.015,.001],bone);
      tube(steps(20,t=>[s*.272*Math.cos(t*3.9),hip+.314+.057*Math.sin(t*3.9),-.57+t]),.018,moss);
    } else {
      line([mask(0,-.071,snout),mask(.03*s,-.094,snout-.016),mask(.083*s,-.082,snout-.046)],ink,1.7);
      for(let j=0;j<4;j++)line([mask(s*.081,-.072+j*.011,snout-.039),mask(.223*s,-.071+j*.023,snout),mask(.354*s,-.12+j*.047,snout-.015)],bone,1.2);
    }
    if(cat) for(let j=0;j<3;j++){
      line(steps(38,t=>[s*(.257+.156*Math.sin(8*t+j)+.08*t),.064+t*.766,-.41+.31*Math.cos(9*t+j)]),"#ffda78",2.1);
    }
  }
  if (boar||ice) for(let i=0;i<15;i++) {
    const x=.11*Math.cos(i*2.4),z=.255-i*.055;
    tube([[x,hip+.208,z],[x*1.4,hip+.342,z-.055],[x*1.7,hip+.424+Math.sin(i*2.4)*.06,z-.152]],[.077,.046,.001],i%2?warm:shadow,6);
  }
  return mask(0,-.096,snout);
}

function bird(id,g,sleep) {
  const {oval,tube,line}=g;
  const harpy=id.endsWith("harpy");
  const feather=harpy?["#342233","#563736","#895543","#c99667"]:["#12152a","#201d39","#39354f","#487086"];
  const h=sleep?.33:.61;
  for(const s of sides) {
    tube([[.116*s,h,0],[.116*s,.195,-.03],[.121*s,.058,.069]],[.076,.034,.019],feather[1]);
    for(let i=-1;i<=1;i++)tube([[s*.121,.058,.069],[s*.121+i*.067,.027,.182],[s*.121+i*.095,.003,.225]],[.021,.013,.002],harpy?bone:ink,6);
    for(let i=0;i<4;i++) tube([[0,h-.105,-.105],[s*i*.066,h-.187,-.46],[s*i*.074,h-.29,-.712]],[.054,.071,.002],feather[i%3]);
  }
  oval([0,h,.018],[.244,.38,.266],feather[1],[.49,0,0]);
  const head=h+(sleep?.166:.398);
  oval([0,head,.182],[.191,.197,.203],feather[0]);
  tube([[0,head,.318],[0,head-.012,.449],[0,head-.065,.59]],[.084,.068,.008],harpy?"#9c8262":"#292335");
  line([[0,head+.077,.346],[0,head+.054,.464],[0,head-.062,.59]],feather[3],2.7);
  for (const s of sides) {
    eye(g,[s*.114,head+.036,.338],.031,s,sleep,harpy?"#f0ae3b":"#7eacce");
    for(let i=0;i<9;i++){
      const a=i*.24;
      tube([[.138*s,head+.092,.064],[.179*s,head+.08-a*.093,.024],[.255*s,head+.088-a*.145,-.081]],[.044,.05,.002],feather[i%3]);
    }
    for(let row=0;row<3;row++) for(let i=0;i<11;i++) {
      const t=i/10;
      const f=1-row*.255;
      const spread=harpy&&!sleep;
      const p=[s*.16,h+.132,.10];
      const q=spread?[s*(.48-.14*t),h+.41-.28*t,.028]:[s*(.267+.043*t),h+.041-.137*t,.163-.343*t];
      const tip=spread?[s*(.2+(.79-.39*t)*f),h+.27+(.32-.809*t)*f,-.127+t*.217]:
        [s*(.205+.137*f),h+.05-.28*t-.187*f,.044-t*.521];
      const b=q.map((v,j)=>v+[s*.009*row,row*.029,row*.064][j]);
      tube([p,b,tip],[.048,.073,.003],feather[(i%2)+row],7);
      line([[b[0]+s*.051,b[1],b[2]+.058],tip],feather[0],1);
    }
    for(let i=0;i<7;i++){
      const x=s*i*.029,y=h+.112-i*.016;
      tube([[x,y+.22,.219],[x,y+.104,.295],[x,y-.04,.266]],[.057,.046,.003],feather[2-(i%2)],7);
    }
  }
  return [0,head-.048,.575];
}

function serpent(g,sleep) {
  const {tube,oval,line}=g;
  const path=steps(82,t=>{
    if (t<.65) {
      const a=t*18.7;
      return [Math.sin(a)*(.477-.396*t),.111+.286*t,Math.cos(a)*(.45-.346*t)];
    }
    const v=(t-.65)/.35;
    return [.24*Math.sin(v*5.4-.27),.297+(sleep?.263:1.006)*v,.224-.34*Math.sin(Math.PI*v)];
  });
  const r=path.map((_,i)=>.042+.093*Math.sin(.33+2.14*i/82));
  tube(path,r,"#33736b",18);
  tube(path.map(([x,y,z],i)=>[x,y-.023,z+r[i]*.55]),r.map(rad=>rad*.55),"#9cb184",10);
  for(let i=4;i<80;i+=2) {
    const [x,y,z]=path[i];
    for(const s of sides) {
      line([[x,y-.035,z+r[i]],[x+s*r[i]*.78,y-.016,z+r[i]*.7],[x+s*r[i],y+.024,z]],"#305654",1.44);
      tube([[x+s*.069,y,z],[x+s*.118,y+.107,z-.04]],[.038,.001],"#67a07c",5);
    }
  }
  const [x,y,z]=path.at(-1);
  oval([x,y,z],[.22,.153,.235],"#498e82");
  oval([x,y-.067,z+.157],[.172,.085,.166],"#a4ae7e");
  oval([x,y-.01,z+.143],[.176,.075,.18],"#608d71");
  for(const s of sides){
    eye(g,[x+s*.109,y+.04,z+.181],.041,s,sleep);
    oval([x+s*.071,y+.031,z+.283],[.017,.01,.026],ink);
    for(let i=0;i<5;i++)tube([[x+s*.14,y+.037,z-.055],[x+s*.196,y+.11,z-.125],[x+s*(.352-.043*i),y+.174+.031*i,z-.213]],[.064,.052,.001],i%2?"#437976":"#659f92");
  }
  return [x,y-.068,z+.313];
}

function grove(id,g,sleep) {
  const {tube,oval,ring,line}=g;
  const tree=id==="oak";
  const bark=tree?"#65412a":"#494342", ridge=tree?"#ae753a":"#88745c", shade="#372729";
  const h=tree?1.01:sleep?.75:1.28;
  if (!tree) {
    oval([0,h-.329,-.06],[.414,.356,.31],bark);
    for(const s of sides) {
      const y=(h-.51)*.5;
      for (const [x,cy,z,r] of [[.231,y+.105,0,.199],[.235,y-.05,0,.177],[.263,.113,.08,.16],[.42,h-.229,-.02,.213],
        [.507,h-.46,.05,.162],[.548,h-.638,.132,.154]]) {
        oval([x*s,Math.max(r,cy),z],[r,r,r*1.07],ridge,[],8);
        ring([x*s,Math.max(r,cy),z+r*.85],[r*.45,r*.45],.015,moss);
      }
      for(let j=0;j<4;j++) tube([[s*(.465+.048*j),h-.61,.202],[s*(.45+.056*j),Math.max(.073,h-.73),.259],[s*(.46+.048*j),Math.max(.041,h-.824),.235]],[.035,.041,.025],shade);
      tube([[.121*s,h+.093,0],[.226*s,h+.167,0],[.266*s,h+.324,-.117]],[.076,.054,.003],gold);
    }
    for (const s of sides)
      tube(steps(44,t=>[s*.16+.137*Math.cos(11*t)*t,h-.364+.134*Math.sin(11*t)*t,.248]),.018,"#c19e67");
  }
  const f=tree?1:.696;
  const at=(x,y,z)=>[f*x,h+f*y,f*z];
  oval(at(0,0,0),[.372*f,.48*f,.284*f],bark);
  for(const s of sides) {
    for(let i=0;i<13;i++){
      const t=i/12;
      const p=steps(15,u=>at(s*(.29+.104*Math.sin(t*7+u*5)+.131*t),.013+u*(.438+.207*t),.103*Math.cos(t*13)+.116));
      tube(p,p.map((_,j)=>f*(.049-.0028*j)),i%3?bark:ridge,7);
      for(let j=0;j<4;j++) {
        const [x,y,z]=p[15-j*2];
        oval([x,y,z+.024],[.036*f,.089*f,.026*f],["#69903a","#929436","#c18f35","#485e32"][(j+i)%4],[0,.46,-s*(.52+j*.34)],8);
      }
      const strand=steps(20,u=>at(s*(.274-.227*u+.098*Math.sin(u*5+t*4)+t*.154),.092-u*(.544+.372*t),.149+.105*Math.cos(t*17)));
      tube(strand,strand.map((_,j)=>f*(.043-.002*j)),i%3?bark:ridge,6);
      line(strand.map(([x,y,z])=>[x,y,z+.018]),"#e3ad60",1.26);
    }
    oval(at(.149*s,.011,.218),[f*.117,f*.091,f*.061],shade);
    eye(g,at(.141*s,.02,.261),.048*f,s,sleep);
    tube([at(.015*s,.068,.285),at(.12*s,.124,.303),at(.24*s,.121,.216),at(.41*s,.261,.059)],[.043*f,.072*f,.055*f,.011],ridge);
    for(let i=0;i<5;i++) {
      tube([at(0,-.182,.281),at(s*.116,-.157-i*.018,.31),at(s*.206,-.202-i*.034,.205),at(s*.302,-.273-i*.039,.117)],[.024*f,.037*f,.02*f,.002],i%2?bark:ridge);
    }
  }
  tube([at(0,.225,.207),at(0,-.014,.29),at(0,-.119,.353)],[.033*f,.064*f,.092*f],ridge);
  return at(0,-.271,.296);
}

export function woodlandFigure(id,g,sleep) {
  if(Object.hasOwn(coats,id))return beast(id,g,sleep);
  if(id==="wilderness-brook-serpent")return serpent(g,sleep);
  if(id==="oak"||id==="wilderness-moss-guardian")return grove(id,g,sleep);
  return bird(id,g,sleep);
}
