import { figureMesh } from "./figure-mesh.mjs";
import { booth, goldfish } from "./brass-figures.mjs";
import { woodlandFigure } from "./woodland-figures.mjs";
import { archiveFigure } from "./archive-figures.mjs";

const views = {
  listener: [0.41, 2.27],
  "hoppycat-glim-twice": [0.19, 2.16],
  badger: [0.84, 2.23],
  whiskerwind: [0.48, 2.09],
  skull: [0.82, 2.22],
  oak: [0.22, 2.2],
  "ratiradio-raven": [0.79, 2.19],
  "wilderness-briar-boar": [0.88, 2.25],
  "wilderness-scree-harpy": [0.35, 2.33],
  "wilderness-brook-serpent": [0.49, 2.13],
  "wilderness-moss-guardian": [0.29, 2.24],
  "wilderness-frost-stalker": [0.89, 2.27],
};
const archive = new Set([
  "rati",
  "hoppycat-tapi-lilt",
  "hoppycat-rill-current",
  "hoppycat-patch-fern",
  "hoppycat-lumen-facet",
  "hoppycat-nix-fermata",
]);

export const sculpted = (id) => Object.hasOwn(views, id) || archive.has(id);
export const figureView = (id) => views[id] ?? [0.34, 2.18];
export function sculpture(id, asleep) {
  if (!sculpted(id)) throw Error("Unknown figure " + id);
  const g = figureMesh();
  const grip =
    id === "listener"
      ? booth(g, asleep)
      : id === "hoppycat-glim-twice"
        ? goldfish(g, asleep)
        : archive.has(id)
          ? archiveFigure(id, g, asleep)
          : woodlandFigure(id, g, asleep);
  return { ...g.pack(), grip };
}
