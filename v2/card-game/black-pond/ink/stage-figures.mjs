import { figureMesh } from "./figure-mesh.mjs";
import { booth, goldfish } from "./brass-figures.mjs";
import { woodlandFigure } from "./woodland-figures.mjs";
import { archiveFigure } from "./archive-figures.mjs";
import { painter } from "./pond-paint.mjs";
import { project } from "./pond-camera.mjs";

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

const brushes = new WeakMap();
export function mountFigure(device, actor) {
  const { gl } = device,
    { id, rest } = actor;
  const model = sculpture(id, !!rest);
  if (!brushes.has(device)) brushes.set(device, painter(gl));
  const paint = brushes.get(device);
  const mesh = paint.mount(model);
  const [angle, span] = views[id] ?? [0.34, 2.18];
  return {
    count: mesh.count,
    dispose: mesh.dispose,
    draw({ time, width, height, night, palette, motion, facing, speaking, moving, yaw }) {
      const swing =
        !motion || rest || id === "listener"
          ? 0
          : moving
            ? 0.084 * Math.sin(11 * time)
            : speaking
              ? 0.064 * Math.sin(4 * time)
              : 0;
      const a = yaw ?? (facing === "left" ? -1 : 1) * angle + swing;
      const lens = 4 / span;
      const floor = [
        "badger",
        "skull",
        "ratiradio-raven",
        "wilderness-frost-stalker",
        "wilderness-scree-harpy",
        "wilderness-briar-boar",
      ].includes(id)
        ? 0.865
        : 0.9;
      const camera = [-4 * Math.sin(a), 0.92, 4 * Math.cos(a), a, lens, floor - 0.92 / span, 0.5];
      const breath =
        motion && rest !== "Repose" && id !== "listener" && id !== "hoppycat-glim-twice"
          ? 0.009 * Math.sin(time * (rest ? 1.34 : 2.12))
          : 0;
      paint.render(
        [mesh],
        camera,
        width,
        height,
        { wick: null, palette, glow: palette?.glow ?? (night ? 0.58 : 1), breath, weight: 1.18 },
        false,
      );
      return project(model.grip, camera, width / height);
    },
  };
}
