import { figureMesh } from "./figure-mesh.mjs";
import { booth, goldfish } from "./brass-figures.mjs";
import { woodlandFigure } from "./woodland-figures.mjs";
import { archiveFigure } from "./archive-figures.mjs";
import { breather } from "../shore-terrain.mjs";
import { suppleMesh } from "./supple-mesh.mjs";
import { rati } from "./forest-host.mjs";
import { skull, whiskerwind } from "./forest-beasts.mjs";
import { archive, figureView, sculpted } from "./figure-views.mjs";

export { figureView, sculpted };
const supple = { rati, whiskerwind, skull };
const kept = new Map();

function* shaping(id, asleep) {
  const g = suppleMesh(), { grip, life } = supple[id](g, asleep);
  yield;
  return { ...yield* g.carve(), life, grip };
}

export function sculpture(id, asleep) {
  if (!sculpted(id)) throw Error("Unknown figure " + id);
  if (Object.hasOwn(supple, id)) {
    const figure = begin(id, asleep);
    while (!advance(figure));
    return figure.model;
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

export function leafShape(size = 1) {
  const g = figureMesh();
  g.oval([0, 0, 0], [0.035 * size, 0.008 * size, 0.058 * size], size > 1 ? "#93a744" : "#b9812f", [0.5, 0, 0.3], 6);
  return g.pack();
}

function begin(id, asleep) {
  const key = id + Number(Boolean(asleep));
  if (!kept.has(key)) kept.set(key, { work: shaping(id, asleep), waiting: new Set() });
  return kept.get(key);
}

function advance(figure) {
  if (figure.model) return true;
  const { done, value } = figure.work.next();
  if (done) Object.assign(figure, { model: value, work: null });
  return done;
}

async function grow(figure, idle) {
  const breathe = breather(null, { idle });
  figure.growing = true;
  await new Promise((resume) => setTimeout(resume));
  while (!advance(figure)) await breathe();
  for (const ready of figure.waiting) ready();
  figure.waiting.clear();
}

async function growRest() {
  for (const id of Object.keys(supple)) {
    const figure = begin(id, false);
    if (!figure.growing && !figure.model) await grow(figure, true);
  }
}

export function shape(id, asleep, ready) {
  if (!Object.hasOwn(supple, id)) return sculpture(id, asleep);
  const figure = begin(id, asleep);
  if (figure.model) return figure.model;
  if (ready) figure.waiting.add(ready);
  if (!figure.growing) grow(figure).then(growRest);
  return null;
}
