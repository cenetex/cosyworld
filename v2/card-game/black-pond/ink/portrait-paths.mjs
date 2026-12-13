const eyes = [
  {
    side: "R",
    lash: [3163,3169,3170,3177,3181,3191,3195,3204,3203,3211],
    outer: [3286,3287,3298,3301],
    inner: [3274,3270,3281,3283],
    water: [3214,3215,3212,3213,3218,3220,3221,3224,3223,3225,3226,3229],
    crease: [3231,3234,3236,3238,3239,3242,3243,3245,3247],
  },
  {
    side: "L",
    lash: [3767,3772,3775,3778,3785,3793,3799,3807,3809,3814],
    outer: [3889,3895,3902,3905],
    inner: [3872,3878,3885,3887],
    water: [3815,3817,3816,3818,3820,3823,3825,3826,3827,3830,3829,3833],
    crease: [3836,3837,3839,3841,3842,3844,3852,3847,3849],
  },
];

function depth(positions,i){
  const k=i*3;
  return 0.51376706*positions[k]+0.13947167*positions[k+1]+0.84651702*positions[k+2];
}

export function portraitPaths(mesh) {
  const {positions}=mesh;
  if(!positions || positions.length<4491*3)return [];
  const out=[];
  function paint(id,points,width,color,opacity,pressure) {
    const line={id:"face."+id,kind:"face",points:[...points],width,color,opacity};
    if(pressure)line.pressure=pressure;
    out.push(line);
  }
  const cyclops=depth(positions,3181)-depth(positions,3785)>0.03;
  for(const eye of eyes){
    if(cyclops && eye.side==="L") continue;
    const id=eye.side+".";
    paint(id+"lash",eye.lash,3.9,"#1b0e1c",0.96,[0.06,0.25,0.46,0.62,0.8,0.93,1,0.86,0.65,0.04]);
    paint(id+"outer",eye.outer,2.2,"#180f21",0.94,[0.72,1,0.65,0.05]);
    paint(id+"inner",eye.inner,1.8,"#291223",0.92,[0.56,1,0.47,0.04]);
    paint(id+"water",eye.water,1.55,"#622734",0.8,[0.08,0.36,0.43,0.21,0.16,0.35,0.61,0.82,1,0.86,0.55,0.08]);
    paint(id+"crease",eye.crease,1.3,"#673443",0.67);
  }
  paint("lip.seam",[2491,2493,2492,2494,2496,2498,2500,2502,2504,2506,2508,2510,2512,2514,2515,2517,2518],2.2,"#401a2a",0.86);
  paint("lip.glint",[2735,2748,2750,2760,2759,2767,2781],1.55,"#ffdeae",0.89);
  return out;
}
