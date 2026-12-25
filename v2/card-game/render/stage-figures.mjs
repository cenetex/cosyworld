import { figureMesh } from "./figure-mesh.mjs";
import { booth, goldfish } from "./brass-figures.mjs";
import { woodlandFigure } from "./woodland-figures.mjs";
import { archiveFigure } from "./archive-figures.mjs";
import { suppleMesh } from "./supple-mesh.mjs";
import { rati } from "./forest-host.mjs";
import { skull, whiskerwind } from "./forest-beasts.mjs";
import { archive, figureView, sculpted } from "./figure-views.mjs";

export { figureView, sculpted };
const supple = { rati, whiskerwind, skull };
export function sculpture(id, asleep) {
  if (!sculpted(id)) throw Error("Unknown figure " + id);
  if (Object.hasOwn(supple, id)) {
    const g = suppleMesh(), { grip, life } = supple[id](g, asleep);
    return { ...g.pack(), life, grip };
  }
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
