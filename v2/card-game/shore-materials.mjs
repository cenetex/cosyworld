const white = "#ffffff";
const material = (effect, color) => Object.freeze({ effect, color });

export const theban = Object.freeze({
  marble: material(8, "#f0ddba"),
  paving: material(9, "#d4b895"),
  masonry: material(10, "#ceaa81"),
  lime: material(11, "#f7deb2"),
  oak: material(12, "#864630"),
  clay: material(13, "#d56935"),
  needles: material(14, "#456948"),
  crag: material(15, "#b59879"),
  trail: material(16, "#d39b62"),
  roof: material(17, "#c7582e"),
  frieze: material(18, "#185159"),
  banner: material(19, "#9e2f24"),
  hills: material(20, white),
  meadow: material(21, "#969642"),
  reed: material(22, "#c5ae43"),
  pillar: material(23, "#f4d8ad"),
  bronze: material(24, "#d59855"),
});

export const effects = Object.freeze({
  base: 0,
  reeds: 1,
  ship: 2,
  clock: 4,
  sky: 5,
  moon: 6,
  pine: 7,
  bark: 25,
  foliage: 26,
  plank: 27,
  reflection: 28,
  glass: 29,
  crossing: 30,
});

export const bark = material(effects.bark, "#594134");
export const foliage = (color) => ({ effect: effects.foliage, color });
export const plankWood = material(effects.plank, "#ce905c");
export const glassWater = material(effects.glass, white);
export const crossingWater = material(effects.crossing, white);
export const shadow = "#281f31";
export const branchWood = "#64413c";
export const cornice = "#f3d091";
