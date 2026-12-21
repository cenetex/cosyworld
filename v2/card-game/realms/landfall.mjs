const coasts = {
  pond: [[-13, .3], [-8, 1.5], [-5, 1.3], [-2, .7], [2, .3], [5, .8], [7, .9], [10, 1.8], [15, .1]],
  "hoppycat-signal-jetty": [[-3, 0], [1, 1.1], [3, .9], [5, .4], [8, .7], [13, 0]],
  "greek-lemnos": [[.3, 0], [2, 1.3], [2.8, 3.5], [3.5, 3.7], [4.3, 3.1], [5.3, 3.4], [6.4, 4.8], [7.8, 4.5], [9, 2], [12, 0]],
  "greek-sicily": [[-2, 0], [1, 1.5], [4.3, 4.4], [5.2, 5.4], [6.7, 5.2], [8, 3.6], [10, 1.9], [14, 0]],
  "greek-egypt-tomb": [[-5, 0], [0, 1.4], [2, .9], [6.6, .9], [8, .5], [12, 1.1], [16, 0]],
  "greek-harbor": [[-4, 0], [1, .8], [3, 1.8], [5.7, 1.8], [9, 1.2], [11, 2.1], [15, 0]],
  "greek-tauris": [[-.8, 0], [2.7, 1.6], [3, 3], [6, 3], [6.5, 2.1], [8.2, 2.7], [10, 0]],
  "greek-pagasae": [[-3, 0], [1, 1.6], [4, 1.3], [7, 1.3], [9, 2.1], [14, 0]],
  "greek-piraeus": [[-7, 0], [-1, .7], [2, .6], [8, .6], [11, 2.4], [15, 0]],
  "greek-thrace": [[.2, 0], [2, .6], [4, 1.2], [5, 3.1], [6, 2.9], [7, 4.2], [8.5, 4], [10, 1], [13, 0]],
  "greek-ajax-landing": [[-6, 0], [1, 1.3], [3, .8], [8, .8], [11, 2.8], [15, 0]],
  "greek-troy-beach": [[-3, 0], [2, 1.2], [4, 1.6], [8, 1.6], [10, .5], [13, 0]],
  "greek-aulis": [[-.5, 0], [2, .4], [6, .4], [8, 1], [9.4, 1.8], [12, 0]],
};

function ridge({ triangle, quad }, profile, z, [shade, stone, sun]) {
  const point = (x, h) => [x, h, z];
  for (let i = 1; i < profile.length; i++) {
    const [x, y] = profile[i-1], [u, v] = profile[i];
    const a = point(x, y), b = point(u, v);
    const c = [x-.3, y*.56, z+1.4], d = [u-.3, v*.56, z+1.4];
    triangle(c, d, a, i % 2 ? stone : shade);
    triangle(d, b, a, y < v ? sun : stone);
    quad([x-.5, -.35, z+2.4], [u-.5, -.35, z+2.4], d, c, shade);
  }
}

export function landfallView(art, to, night) {
  const profile = coasts[to];
  if (!Array.isArray(profile)) return false;
  const { triangle, quad, block } = art;
  const z = -15, dark = night ? "#162036" : "#44394a";
  const gold = night ? "#ffc46c" : "#e8b879", lime = night ? "#9d9db3" : "#f4d096";
  const clay = "#a85543", pine = night ? "#132037" : "#23474c";
  const rock = night ? ["#182139", "#303b55", "#566584"]
    : to === "pond" ? ["#223f49", "#36555d", "#53776b"]
      : to === "greek-egypt-tomb" ? ["#946557", "#ce9964", "#f7d486"]
        : ["#474861", "#766477", "#c89377"];
  ridge(art, [[-18, 0], [-13, 4], [-11, 3], [-7, 4.8], [-2, 2.1], [0, 2.4], [3, 1.4], [7, 2.8], [13, 4.2], [18, 0]],
    -22, night ? ["#232d4a", "#3d496c", "#505578"] : ["#505f80", "#6e8095", "#95a4a5"]);
  ridge(art, profile, z, rock);
  const spire = (x, y, h, w) => {
    const crown = [x, y+h, z];
    triangle([x-w, y-.22, z], [x, y-.17, z+.3], crown, pine);
    triangle([x, y-.17, z+.3], [x+w, y-.22, z], crown, "#406461");
  };
  const pennant = (x, y, h, shade) => {
    block(x, y, z, .075, h, .08, dark);
    triangle([x, y+h, z], [x+.86, y+h-.21, z], [x, y+h-.5, z], shade);
  };
  const window = (x, y, depth, size) =>
    block(x, y, depth, size, size*1.25, .08, gold, gold, gold, night ? 4 : 0);
  const temple = (x, y, h) => {
    block(x, y-.15, z, 3, .24, 1.55, lime);
    block(x, y, z-.36, 2.44, h, .4, dark);
    for (let i = 0; i < 6; i++) block(x-1.25+i*.5, y, z+.48, .2, h, .32, lime, gold, "#966059");
    block(x, y+h, z, 3.1, .19, 1.66, gold);
    triangle([x-1.58,y+h+.18,z+.82], [x+1.58,y+h+.18,z+.82], [x,y+h+.83,z+.82], clay);
    window(x, y+h+.29, z+.84, .19);
  };

  if (to === "pond") {
    for (let i = 1; i < profile.length; i++) {
      const [x,y] = profile[i-1], [u,v] = profile[i];
      for (let j = 0; j < 9; j++) {
        const h = .84 + .81*Math.cos((i+1)*j) + .2*i;
        const a = x + (u-x)*j/9, b = y + (v-y)*j/9;
        spire(a, b, h, .25+h*.068);
        spire(a, b+h*.42, h*.76, .17+h*.052);
      }
    }
  } else if (to === "greek-lemnos" || to === "greek-sicily") {
    const sicily = to === "greek-sicily";
    const mouth = (x, y, r) => [4.65 + r*x, .13 + y*r, z+2.4-y*.2];
    const arc = [[-1,0], [-.93,.92], [-.63,1.44], [-.12,1.7], [.4,1.5], [.94,.84], [1,0]];
    const scale = sicily ? 1.88 : 1.23;
    for (let i = 1; i < arc.length; i++) {
      const a = arc[i-1], b = arc[i];
      triangle(mouth(0,0,1), mouth(...b, scale), mouth(...a, scale), "#201d37");
      quad(mouth(...a, scale), mouth(...b, scale), mouth(...b, scale*1.21), mouth(...a, scale*1.21), i<4 ? rock[1] : rock[2]);
    }
    if (!sicily) for (const x of [6.7,7.1,7.4]) spire(x, 4.53, 1.4-Math.abs(7-x)*1.6, .2);
    else window(4.65, .45, -12.54, .24);
  } else if (to === "greek-egypt-tomb") {
    for (const x of [3.33,5.63]) {
      quad([x-.88,.84,z+.2], [x+.88,.84,z+.2], [x+.66,3.37,z], [x-.66,3.37,z], gold);
      block(x, 3.36, z, 1.52, .22, .64, lime);
      block(x, .68, z+.7, .28, 3.26, .28, "#ba7854");
      triangle([x-.14,3.94,z+.84], [x+.14,3.94,z+.84], [x,4.5,z+.7], lime);
    }
    block(4.48, .9, z-.1, 1.12, 1.84, .48, dark, lime);
  } else if (to === "greek-tauris" || to === "greek-pagasae" || to === "greek-harbor") {
    temple(to === "greek-pagasae" ? 5.5 : 4.48, profile[2][1], to === "greek-tauris" ? 1.86 : 1.3);
    if (to === "greek-pagasae") for (const x of [2.4,2.9,3.48]) spire(x, 1.38, x*.73, .22);
    if (to === "greek-harbor") for (let i = 0; i < 8; i++) {
      const x = 1.3 + i*.94, h = .88 + .24*Math.sin(i*2);
      block(x, 0, z+1.7, .96, h, .96, lime, clay, "#c58369");
      block(x, h, z+1.7, 1, .14, 1, clay);
      window(x, h-.29, z+2.18, .14);
    }
  } else if (to === "hoppycat-signal-jetty") {
    block(4.6, .72, z+2, 5.38, .15, .72, dark);
    for (let i = 0; i < 7; i++) {
      const x = 2.1+i*.83, h = i === 3 ? 3.5 : 1.32;
      block(x, 0, z+2.3, .14, h, .14, dark);
      window(x, h, z+2.3, i === 3 ? .53 : .21);
    }
  } else if (to === "greek-piraeus") {
    for (let i = 0; i < 6; i++) {
      const x = 2.6+i*.92, h = 2.9+Math.cos(i*2);
      pennant(x, .6, h, i%2 ? clay : "#256586");
      block(x, h-.12, z, 1.16, .07, .07, dark);
      triangle([x-.48,h-.12,z], [x+.48,h-.12,z], [x+.31,1.16,z], lime);
    }
  } else if (to === "greek-troy-beach") {
    block(6, 1.52, z, 4.63, .94, .86, gold);
    for (const x of [3.69,5.32,7.88]) {
      block(x, 1.34, z, .94, 1.74, 1.15, lime, clay);
      pennant(x, 3.08, 1.3, clay);
    }
  } else if (to === "greek-thrace") {
    for (let i = 0; i < 8; i++) spire(4.85+i*.16, 2.93, 1.31+.62*Math.sin(i*3), .2);
  } else {
    const aulis = to === "greek-aulis", y = aulis ? .39 : .79;
    for (let i = 0; i < 3; i++) {
      const x = 3+i*1.5, peak = [x,y+1.36,z];
      triangle([x-.84,y,z+.4], [x+.84,y,z+.4], peak, lime);
      triangle([x-.24,y,z+.42], [x+.24,y,z+.42], [x,y+.84,z+.2], dark);
      pennant(x, y+.98, 1.21, aulis ? "#326185" : clay);
    }
  }
  return true;
}
