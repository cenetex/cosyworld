// The Listener and Glim Twice travel in their own brass mechanisms.
const dark = "#231e2b", oak = "#483a38", iron = "#38313a", brass = "#b27c46",
  gilt = "#f2bd65", lamp = "#ffde86";
const arc = (n, fn) => Array.from({ length:n+1 }, (_,i) => fn(Math.PI*i/n));

export function booth({box, oval, tube, ring, line}, asleep) {
  box([0,.93,0],[.81,1.32,.62],dark);
  for (const s of [-1,1]) {
    for (let i=-3;i<=3;i++) {
      const k = ["#493c39","#3d3335","#51433c","#403738"][Math.abs(i)];
      box([i*.109,.94,s*.314],[.104,1.3,.024],k);
      box([s*.406,.94,i*.084],[.03,1.3,.08],k);
      for(let j=0;j<3;j++) {
        const x=i*.109-.034+j*.025;
        line(arc(8,t=>[x+.005*Math.sin(t*4+i),.36+t*.35,.328]), j===1?"#8e7052":dark,1.1);
        line(arc(8,t=>[s*.423,.4+t*.34,x*.76+.004*Math.sin(t*5)]),j===2?"#795d4b":dark,1);
      }
    }
    for (const z of [-.34,.34]) {
      box([s*.4,.92,z],[.074,1.4,.073],oak);
      for (const y of [.34,.55,1.4,1.56]) {
        box([s*.4,y,z],[.09,.055,.085],iron);
        oval([s*.4,y,z+.043],[.013,.013,.009],brass,[],8);
      }
    }
    for(const z of [-.255,.255]) {
      const x=s*.469, rot=[0,Math.PI/2,0];
      for(const [r,w,k] of [[.177,.028,iron],[.15,.017,"#76513a"],[.06,.016,brass]])
        ring([x,.205,z],[r,r],w,k,rot);
      tube([[x,.205,z],[0,.205,z]],.041,iron);
      tube([[x,.205,z],[x+.043*s,.205,z]],.033,brass);
      for(let i=0;i<6;i++){
        const t=i*Math.PI/6, a=.15*Math.cos(t), b=.15*Math.sin(t);
        tube([[x,.205+a,z+b],[x,.205-a,z-b]],.012,"#875b3b",6);
      }
    }
  }
  for (const [y,w,d,h,k] of [[.26,.88,.77,.09,iron],[.32,.92,.78,.045,"#715542"],
    [1.59,.93,.77,.09,iron],[1.64,1,.83,.04,brass],[1.68,1.05,.88,.06,oak],[1.72,1.12,.92,.04,dark]])
    box([0,y,0],[w,h,d],k);
  box([0,1.139,.34],[.46,.404,.026],dark);
  oval([0,1.33,.346],[.23,.192,.016],dark);
  for (const s of [-1,1]) {
    for(let i=-3;i<=3;i++){
      const points=[];
      for(let j=0;j<=60;j++) {
        const y=.952+j*.009,x=s*(i*.115+.68*(y-1.2));
        if ((x/.216)**2 + (Math.max(0,y-1.31)/.18)**2<1) points.push([x,y,.369]);
      }
      if(points.length>1) tube(points,.007,asleep?"#71523a":brass,5);
    }
    tube([[s*.225,.937,.377],[s*.225,1.31,.377]],.021,brass);
    if(!asleep)oval([s*.071,1.245,.365],[.021,.009,.003],lamp);
  }
  tube(arc(28,t=>[.224*Math.cos(t),1.31+.195*Math.sin(t),.377]),.022,brass);
  tube(arc(28,t=>[.225*Math.cos(t),1.31+.195*Math.sin(t),.398]),.004,gilt);
  for(const [y,w,h,k] of [[.94,.512,.045,brass],[.83,.435,.095,brass],[.83,.393,.055,dark],[.798,.49,.017,gilt]])
    box([0,y,.397-y*.005+(k===dark?.02:0)],[w,h,.047],k);
  if (asleep) box([0,.83,.425],[.398,.05,.028],oak);
  return [0,.84,.443];
}

export function goldfish({oval, ring, tube, line}, asleep) {
  const h=asleep?.56:.94;
  for(let i=0;i<6;i++){
    const a=i*Math.PI/3+.28;
    const at=(r,y)=>[Math.sin(a)*r,y,Math.cos(a)*r];
    const path=[at(.23,h-.32),at(.405,h-.345),at(.51,(h-.32)*.45),at(.47,.077)];
    tube(path,[.045,.052,.027,.04],brass);
    for(const p of path) {
      oval(p,[.065,.055,.065],dark);
      oval([p[0],p[1],p[2]+.026],[.04,.04,.055],gilt);
    }
    oval(at(.49,.041),[.095,.04,.125],brass,[0,a,0]);
  }
  oval([0,h-.31,0],[.411,.115,.38],"#694333");
  for(const [dy,r,k] of [[-.25,.398,gilt],[-.315,.423,brass],[-.37,.37,gilt],[.344,.305,brass],[.379,.285,gilt]])
    ring([0,h+dy,0],[r,r],.021,k,[Math.PI/2,0,0]);
  oval([0,h,0],[.457,.462,.373],"#359aa3",[],32);
  ring([0,h,.085],[.447,.455],.022,brass);
  for(const side of [-1,1]) {
    tube(arc(16,t=>[side*(.32+.116*Math.sin(t)),h+.36*Math.cos(t),.235*Math.sin(t)]),.013,gilt);
    for(let j=0;j<5;j++){
      const y=h+side*(.1+.023*j);
      tube([[.09,h,.32],[.24,y,.35],[.342,y+side*.042,.39]],[.03,.055,.005],j%2?"#f78523":"#ffd059");
    }
  }
  oval([-.062,h,.322],[.239,.163,.117],"#f78224",[0,0,.13]);
  oval([-.14,h-.072,.338],[.14,.09,.098],"#ffbf58");
  oval([-.22,h+.013,.405],[.054,asleep?.009:.062,.033],dark);
  if (!asleep) oval([-.235,h+.045,.437],[.017,.017,.01],"#fffcda");
  for (let i=0;i<6;i++){
    const a=i*.18;
    tube([[0,h-.03,.43],[.12*Math.cos(a),h-.08-.086*Math.sin(a),.47]],[.032,.004],i%2?gilt:"#d5501d");
    const x=.367*Math.cos(i*.42),y=h+.34*Math.sin(i*.42);
    ring([x,y,.352],[.021,.021],.004,"#d9ffff");
  }
  line(arc(12,t=>[-.29+.18*Math.cos(t),h+.15+.145*Math.sin(t),.31]),"#f2fffb",3.2);
  tube([[.075,h+.39,0],[.16,h+.561,0],[.344,h+.607,0],[.502,h+.48,0],[.502,h+.236,0]],.017,brass);
  oval([.502,h+.193,0],[.063,.084,.065],asleep?oak:lamp);
  ring([.502,h+.193,0],[.065,.09],.009,brass);
  return [-.287,h-.036,.43];
}
