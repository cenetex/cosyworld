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
    stroke([[x,edge,z],[x,1.8,z+.05],[x,1.21,z]],linen,1.64);
    turn(x,1.07,z,[[0,.025],[.086,.052],[.18,.012]],ashlar,6);
  }
  if (lost) for (const s of sides) {
    const at = t => [s*(.36+1.01*t), 2.68+.96*t*t,-3.17+.03*Math.sin(t*14)];
    for(let i=0;i<18;i++){
      const a=at(i/18), b=at((i+1)/18);
      const lower=([x,y,z])=>[x,y-.33,z+.06];
      quad(a,b,lower(b),lower(a),dusk);
      stroke([lower(a),lower(b)],honey,2.5);
    }
    block(.36*s,1.47,-3.14,.31,1.23,.04,dusk);
  }
  if (laid || grave) {
    block(0,.65,-1.56,3.54,.04,1.23,dusk,honey);
    block(0,.69,-1.56,3.38,.012,1.11,brick);
    if (laid) for(let i=0;i<35;i++){
      const point = (j,t) => [(j-17.5)*.09,.71+.43*Math.sin(j*Math.PI/35)**.38*Math.sin(t*Math.PI),
        -2.1+t*1.08+.045*Math.cos(j*2.8)];
      for(let k=0;k<10;k++) quad(point(i,k/10),point(i+1,k/10),point(i+1,(k+1)/10),
        point(i,(k+1)/10),k===8?brick:i%3?linen:"#e3ba89");
    }
    if(grave) for(let j=0;j<36;j++){
      const leaf = (r,a) => [Math.cos(a)*r,.716,-1.56+.83*r*Math.sin(a)];
      const a=tau*j/36;
      triangle(leaf(.35,a),leaf(.48,a+.13),leaf(.51,a+.31),linen,4);
    }
    vessel(-1.97,.65,-1.43,.58);
  }
}

export function aegeanLandmarks(art, name, painting, vessel) {
  if (name === "jocasta-rooms") {
    court(art, painting, vessel);
    return true;
  }
}
