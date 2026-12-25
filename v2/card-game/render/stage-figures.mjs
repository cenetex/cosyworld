import { figureMesh } from "./figure-mesh.mjs";
import { booth, goldfish } from "./brass-figures.mjs";
import { woodlandFigure } from "./woodland-figures.mjs";
import { archiveFigure } from "./archive-figures.mjs";
import { archive, figureView, sculpted } from "./figure-views.mjs";

export { figureView, sculpted };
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
