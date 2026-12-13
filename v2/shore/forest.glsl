vec4 firCrown(vec2 p, float seed, float height, float spacing, float aa, bool reflected) {
  float down = (height - p.y) / height;
  if (down < -.018 || p.y < -.1) return vec4(0.);
  float habit = hash(vec2(seed, 5.));
  float lean = (habit - .5) * (.51 - .46 * down) + (seed - .5) * .15;
  float x = p.x + spacing * lean;
  float radius = abs(x);
  float stem = height * (.003 + .008 * sat(down));
  float trunk = stroke(x, stem, aa) * smoothstep(0., .08, down);
  float crown = .63 + habit * .29;
  float width = min((.47 - .13 * abs(seed - .5)) * spacing, height * (.154 + .137 * habit));
  float taper = sat(down / crown);
  float flare = 1.16 + 2.07 * habit;
  float lengthX = width * min(1., (flare + (1. - flare) * taper) * taper);
  float side = step(0., x);
  float tier = down * (9. + 10. * habit) - radius * (1.13 + seed + .28 * side);
  float whorl = hash(vec2(floor(tier) + side * 37., seed * 103.));
  float flake = reflected ? .5 : noise(p * vec2(12., 22.) + seed * 76.);
  float fan = fract(tier) + (flake - .5) * .58;
  float plume = 1. - smoothstep(.07, .47, abs(fan - .5));
  float needles = (.27 + .36 * whorl + .35 * plume + .41 * (flake - .5));
  float edge = min(lengthX * needles - radius, min(height - p.y, height * (crown - down) + .46 * plume));
  edge = min(edge, .48 * spacing - abs(p.x));
  float cover = smoothstep(-aa, aa, edge);
  float rim = 1. - smoothstep(0., aa + .065, edge);
  float lit = (.28 + .72 * side) * (.22 + .78 * whorl) * (.22 + .78 * flake);
  vec3 bark = mix(vec3(.007,.006,.012), vec3(.056,.033,.023), side * (.44 + .56 * seed));
  vec3 bough = mix(vec3(.002,.005,.013), vec3(.009,.023,.028), seed);
  bough *= .61 + .49 * flake + .39 * plume;
  bough += vec3(.058,.093,.135) * lit * (rim + .23 * plume);
  return vec4(mix(bark, bough, cover), max(trunk, cover));
}

vec3 woodland(vec3 rgb, vec3 ro, vec3 rd, float maxDistance) {
  bool reflected = ro.y < .1;
  float aa = (reflected ? 1.8 : .84) / max(310., params.y);
  for (int i = 3; i >= 0; --i) {
    if ((reflected || params.w < 1.5) && i == 2) continue;
    float layer = float(i);
    float offset = layer * (1.94 + 1.21 * layer);
    float side = rd.x > 0. ? 1. : -1.;
    float across = ((side > 0. ? 8.89 : -14.3) + side * offset - ro.x) /
                   (side * max(abs(rd.x), .0001));
    float bottom = -9.45 - offset;
    float away = rd.z < -.0001 ? (bottom - ro.z) / rd.z : 1e5;
    float dist = min(across, away);
    if (dist <= 0. || dist >= maxDistance) continue;
    vec3 p = ro + rd * dist;
    if (p.y > 15. || p.y < -.02) continue;
    float u = across < away ? p.x + side * (p.z - bottom) : p.x;
    float bank = noise(vec2(u * .117 + layer, layer * 7. + 6.));
    float rise = smoothstep(1.9, 6.5, abs(p.x + 5.1) + .3 * layer);
    float crest = .17 + rise * (.31 + 1.03 * layer) * (.27 + .9 * bank);
    float h = p.y - crest;
    float foot = aa * dist;
    float spacing = 1.73 + .41 * layer;
    float mulch = reflected ? .46 : noise(vec2(u * 2.7, h * 4.91 + layer * 13.));
    float mottle = reflected ? bank : noise(vec2(u * .78 + layer, h * 1.5));
    float ground = 1. - smoothstep(.01 - foot, .24 + foot, h - mulch * .38 - .33 * mottle);
    float fade = smoothstep(.7, 2.92, abs(p.x + 5.1) + .26 * layer);
    float alpha = ground * fade;
    vec3 leaf = vec3(.008,.014,.027) * (.14 + mulch * (.29 + mottle));
    for (int k = 0; k < 2; k++) {
      if (k == 1 && (reflected || i > 1)) break;
      float offs = layer * 28.395 + float(k) * 11.54;
      float grid = u / spacing + offs;
      float seed = hash(vec2(floor(grid), 9.34 + layer + offs));
      float x = (floor(grid) + .5 - offs) * spacing;
      float valley = smoothstep(1.43, 3.46, abs(x + 4.94) + layer * .27);
      float opening = smoothstep(1.45, 4.92, abs(x - 4.35 - offset * .20));
      opening *= smoothstep(3.75, 6.18, abs(x + 4.95 - offset * .095));
      float scale = mix(2.07 + .31 * layer, 5.48, opening) * (.55 + .78 * seed);
      scale *= (.78 + .58 * hash(vec2(x, layer))) * valley;
      if (k == 1) scale *= .31 + .63 * hash(vec2(x, 4.0));
      if (scale < .38) continue;
      float riseAtTree = smoothstep(1.9, 6.5, abs(x + 5.1) + .3 * layer);
      float treeBank = noise(vec2(x * .117 + layer, layer * 7. + 6.));
      float baseAtTree = .23 + riseAtTree * (.31 + 1.03 * layer) * (.27 + .9 * treeBank);
      if (p.y > baseAtTree + scale + .2) continue;
      vec4 tree = firCrown(vec2((fract(grid) - .5) * spacing, p.y - baseAtTree), seed, scale, spacing, foot, reflected);
      leaf = mix(leaf, tree.rgb * (.73 + .67 * mottle), tree.a);
      alpha = max(alpha, tree.a);
    }
    float drift = reflected ? .42 : noise(vec2(u*.28 + tm*.009, p.y*2.37 + layer + bank));
    float plume = exp(-abs(h - bank * .67 - drift * .37) * 1.35) * (.07 + .39 * bank + .68 * drift + .23 * mottle);
    float haze = sat(.105 * layer + .006 + plume * (.33 + .15 * layer));
    vec3 air = mix(vec3(.060,.107,.176), vec3(.095,.072,.166), bank);
    air *= mix(vec3(1.13,.98,.87), vec3(.79,.84,.95), scene.x);
    float base = smoothstep(.0, .10, p.y - .04 * mulch - .034 * mottle);
    float undergrowth = sat((mottle + .67 * mulch - .55) * 1.17) *
                        smoothstep(.0, .36, h + .26) * (1. - smoothstep(.3, 1.06, h));
    leaf = mix(leaf, vec3(.019,.033,.032) * (mulch + .38 * mottle), undergrowth);
    alpha = max(alpha, undergrowth * fade);
    rgb = mix(rgb, mix(leaf, air, haze), alpha * base);
    rgb = mix(rgb, air, (1. - alpha) * plume * fade * .61);
  }
  return rgb;
}
