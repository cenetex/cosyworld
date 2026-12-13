vec4 firCrown(vec2 p, float seed, float height, float spacing, float aa, bool reflected) {
  float down = (height - p.y) / height;
  if (down < -.018 || p.y < -.1) return vec4(0.);
  float x = p.x + (seed - .5) * spacing * (.21 - .34 * down);
  float radius = abs(x);
  float stem = height * (.004 + .010 * sat(down));
  float trunk = stroke(x, stem, aa) * smoothstep(0., .08, down);
  float crown = .73 + seed * .19;
  float width = min(.47 * spacing, height * (.132 + .041 * hash(vec2(seed, 5.))));
  float taper = sat(down / crown);
  float lengthX = width * (1.39 - .39 * taper) * taper;
  float side = step(0., x);
  float tier = down * (14. + 6. * seed) - radius * (1.46 + .39 * side);
  float whorl = hash(vec2(floor(tier) + side * 37., seed * 103.));
  float flake = reflected ? .5 : noise(p * vec2(11., 18.) + seed * 76.);
  float fan = fract(tier) + (flake - .5) * .58;
  float plume = 1. - smoothstep(.07, .47, abs(fan - .5));
  float needles = (.44 + .26 * whorl + .28 * plume + .32 * (flake - .5));
  float edge = min(lengthX * needles - radius, min(height - p.y, height * (crown - down) + .31 * plume));
  float cover = smoothstep(-aa, aa, edge);
  float rim = 1. - smoothstep(0., aa + .065, edge);
  float lit = (.28 + .72 * side) * (.22 + .78 * whorl) * (.22 + .78 * flake);
  vec3 bark = mix(vec3(.007,.006,.012), vec3(.051,.032,.033), side);
  vec3 bough = mix(vec3(.003,.007,.018), vec3(.011,.042,.043), seed);
  bough *= .61 + .49 * flake + .39 * plume;
  bough += vec3(.064,.109,.145) * lit * (rim + .31 * plume);
  return vec4(mix(bark, bough, cover), max(trunk, cover));
}

vec3 woodland(vec3 rgb, vec3 ro, vec3 rd, float maxDistance) {
  bool reflected = ro.y < .1;
  float aa = (reflected ? 1.8 : .82) / max(310., params.y);
  for (int i = 3; i >= 0; --i) {
    if (reflected && i == 2) continue;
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
    if (p.y > 14. || p.y < -.02) continue;
    float u = across < away ? p.x + side * (p.z - bottom) : p.x;
    float rail = smoothstep(1.74, 4.55, abs(p.x + 5.1) + max(0., layer - 1.) * .77);
    float opening = smoothstep(1., 8., abs(u - 4.4));
    float bank = noise(vec2(u * .15, layer * 7. + 6.));
    float crest = .32 + rail * (.37 + 1.31 * layer) * (.43 + .78 * bank);
    float spacing = 1.61 + .33 * layer;
    float grid = u / spacing + layer * 28.395;
    float seed = hash(vec2(floor(grid), 9.34 + layer));
    float h = p.y - crest;
    float scale = mix(3.4, 8.2, opening) * (.67 + .58 * seed) * (.65 + .63 * bank);
    scale *= mix(.08, 1., rail);
    float fade = smoothstep(.03, .58, rail);
    float foot = aa * dist;
    vec4 tree = firCrown(vec2((fract(grid) - .5) * spacing, h), seed, scale, spacing, foot, reflected);
    float mulch = noise(vec2(u * 2.5, h * 4.91 + layer * 13.));
    float ground = 1. - smoothstep(.01 - foot, .19 + foot, h - mulch * .53);
    vec3 leaf = mix(tree.rgb, vec3(.011,.024,.033) * (.41 + mulch), ground);
    float alpha = max(ground, tree.a) * fade;
    float plume = exp(-abs(h - bank * .82) * .78) * (.21 + .45 * bank);
    float haze = sat(.19 * layer + .034 + plume * (.48 + .14 * layer));
    vec3 air = mix(vec3(.092,.125,.203), vec3(.131,.104,.225), bank);
    air *= mix(vec3(1.13,.98,.87), vec3(.79,.84,.95), scene.x);
    rgb = mix(rgb, mix(leaf, air, haze), alpha);
    rgb = mix(rgb, air, (1. - alpha) * plume * fade * .32);
  }
  return rgb;
}
