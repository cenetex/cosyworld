import { readdirSync, readFileSync } from "node:fs";
import { expect, it } from "vitest";
import * as materials from "../v2/card-game/shore-materials.mjs";

const { effects, theban } = materials;
const thebanIds = Object.values(theban).map((m) => m.effect);
const allIds = [...Object.values(effects), ...thebanIds];

function shader(file) {
  return readFileSync(new URL("../v2/shore/" + file, import.meta.url), "utf8")
    .replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/gu, "")
    .replace(/\s+/gu, "");
}

const surface = shader("surface.frag");
const hellas = shader("hellas.glsl");
const terrain = shader("terrain.vert");
const ids = (source, pattern) => [...source.matchAll(pattern)].map((m) => Number(m[1]));

function branches(source, signature) {
  const body = source.split(signature)[1];
  const conditions = /[{}]|if\((mat==\d+(?:\|\|mat==\d+)*)\)/gu;
  const groups = [];
  let depth = 0;
  for (const [token, condition] of body.matchAll(conditions)) {
    if (token === "{") depth++;
    else if (token === "}" && --depth === 0) break;
    else if (depth === 1 && condition) groups.push(ids(condition, /mat==(\d+)/gu));
  }
  return groups;
}

it("keeps material IDs unique and all palette entries valid", () => {
  expect(new Set(allIds).size).toBe(allIds.length);
  for (const id of allIds) expect(Number.isSafeInteger(id) && id >= 0).toBe(true);
  const colors = Object.values(theban).map((m) => m.color);
  for (const value of Object.values(materials)) {
    if (typeof value === "string") colors.push(value);
    if (value.effect !== undefined) {
      expect(allIds).toContain(value.effect);
      colors.push(value.color);
    }
  }
  for (const color of colors) expect(color).toMatch(/^#[\da-f]{6}$/iu);
  expect(materials.bark.effect).toBe(effects.bark);
  expect(materials.foliage(materials.shadow)).toEqual({ effect: effects.foliage, color: materials.shadow });
  expect(materials.plankWood.effect).toBe(effects.plank);
  expect(materials.glassWater.effect).toBe(effects.glass);
  expect(materials.crossingWater.effect).toBe(effects.crossing);
});

it("keeps landscape effect definitions in shore-materials", () => {
  const dir = new URL("../v2/card-game/landscape/", import.meta.url);
  for (const file of readdirSync(dir).filter((name) => name.endsWith(".mjs")))
    expect(readFileSync(new URL(file, dir), "utf8"), file).not.toMatch(/\beffect\s*[:=]\s*\d/u);
});

it("routes the full Theban range to the matching Hellas branches", () => {
  expect(surface).toContain('#include"hellas.glsl"');
  const gate = surface.match(/if\(mat>=(\d+)&&mat<=(\d+)\)c=thebanSurface\(mat,/u);
  expect(gate).toBeTruthy();
  const first = Number(gate[1]), last = Number(gate[2]);
  expect(thebanIds).toHaveLength(last - first + 1);
  for (const id of thebanIds) expect(id >= first && id <= last).toBe(true);
  const groups = branches(hellas, "vec3thebanSurface(");
  const names = [
    ["hills"], ["paving", "masonry"], ["marble", "pillar", "lime"],
    ["oak"], ["clay"], ["needles"], ["crag"], ["trail", "meadow"],
    ["roof"], ["frieze"], ["banner"], ["reed"], ["bronze"],
  ];
  expect(groups).toEqual(names.map((group) => group.map((name) => theban[name].effect)));
  expect(new Set(groups.flat())).toEqual(new Set(thebanIds));
});

it("interpolates painted color but keeps the exact effect across each triangle", () => {
  expect(terrain).toContain("outvec3dye;flatoutfloateffect;");
  expect(terrain).toContain("dye=tint.rgb;effect=mod(tint.w,64.);");
  expect(surface).toContain("invec3dye;flatinfloateffect;");
  expect(surface).toContain("vec4pigment=vec4(dye,effect);intmat=int(effect);");
});

it("animates only reeds, the ship, banners and tree canopies", () => {
  const [movement, horizon] = terrain.split("boolhorizon=");
  expect(ids(horizon, /effect==(\d+)\./gu)).toEqual([effects.sky, theban.hills.effect]);
  expect(ids(movement, /effect==(\d+)\./gu)).toEqual([
    theban.reed.effect, effects.reeds, effects.ship, theban.banner.effect,
    theban.needles.effect, effects.pine, effects.foliage,
  ]);
});

it("routes moving reeds and the ship through the shared fragment texture", () => {
  const { reeds, ship } = effects;
  const painted = surface.match(/swatch=mat>=(\d+)\?vec4\(1\.\):texture\(paint,st\)/u);
  expect(painted).toBeTruthy();
  expect(Number(painted[1])).toBe(theban.marble.effect);
  for (const id of [reeds, ship]) expect(id).toBeLessThan(Number(painted[1]));
});

const { marble, lime, roof, pillar, needles, reed, crag, trail, meadow } = theban;
const attenuation =
  `boolmasonry=(mat>=${marble.effect}&&mat<=${lime.effect})||mat==${roof.effect}||mat==${pillar.effect};` +
  `boolfoliage=mat==${effects.pine}||mat==${needles.effect}||mat==${reed.effect}||mat==${effects.foliage};` +
  `boolground=(mat==${effects.base}&&axis.y>.62&&p.y<.66)||mat==${crag.effect}||mat==${trail.effect}||mat==${meadow.effect};`;

it("limits distance attenuation to masonry, foliage and ground", () => {
  expect(new Set(thebanIds.filter((id) => id >= marble.effect && id <= lime.effect))).toEqual(
    new Set([marble.effect, theban.paving.effect, theban.masonry.effect, lime.effect]),
  );
  expect(surface).toContain(attenuation + "if(masonry||foliage||ground)c=mix(c,air.rgb,");
});

it("matches direct fragment branches in both directions, including float comparisons", () => {
  const { reeds, ship, ...direct } = effects;
  const matches = ids(surface.replace(attenuation, ""), /(?:mat|pigment\.w)==(\d+(?:\.\d*)?)/gu);
  expect(new Set(matches)).toEqual(new Set([...Object.values(direct), needles.effect, crag.effect, trail.effect]));
  expect(surface).toContain(`boolcanopy=mat==${effects.foliage}||mat==${needles.effect};`);
  expect(surface).toContain(`if((mat==${effects.base}||mat==${crag.effect}||mat==${trail.effect})&&abs(n.y)>.6`);
  expect(ids(surface, /pigment\.w==(\d+)\./gu)).toEqual([
    effects.pine, effects.moon, effects.clock, effects.base, effects.sky,
  ]);
  expect(surface).toContain(`boolbark=mat==${effects.bark};`);
  expect(surface).toContain(`boolfoliage=mat==${effects.foliage};`);
  expect(branches(surface, "voidmain(")).toEqual([
    [effects.reflection], [effects.glass, effects.crossing], [effects.plank],
  ]);
  expect(surface).toContain(`blackWater(st,mat==${effects.glass})`);
  for (const id of ids(surface + hellas, /(?:mat|pigment\.w)[=!<>]+(\d+)/gu))
    expect(allIds).toContain(id);
});
