import { figureMesh } from "./figure-mesh.mjs";
import { booth, goldfish } from "./brass-figures.mjs";
import { woodlandFigure } from "./woodland-figures.mjs";
import { archiveFigure } from "./archive-figures.mjs";
import { painter } from "./pond-paint.mjs";
import { project } from "./pond-camera.mjs";

// [turn in radians, projected metres across a portrait at its original size]
const views = {
  listener:[.41,2.06], "hoppycat-glim-twice":[.19,2.16],
  badger:[.84,2.23], whiskerwind:[.48,2.09], skull:[.82,2.22], oak:[.22,2.15],
  "ratiradio-raven":[.79,2.19], "wilderness-briar-boar":[.88,2.25],
  "wilderness-scree-harpy":[.35,2.33], "wilderness-brook-serpent":[.49,2.13],
  "wilderness-moss-guardian":[.29,2.04], "wilderness-frost-stalker":[.89,2.27],
};
const archive = new Set(["rati", "hoppycat-tapi-lilt", "hoppycat-rill-current",
  "hoppycat-patch-fern", "hoppycat-lumen-facet", "hoppycat-nix-fermata"]);

export const sculpted = id => Object.hasOwn(views,id) || archive.has(id);
export function sculpture(id, asleep) {
  if (!sculpted(id)) throw Error("Unknown figure " + id);
  const g=figureMesh();
  const grip = id==="listener" ? booth(g,asleep)
    : id==="hoppycat-glim-twice" ? goldfish(g,asleep)
    : archive.has(id) ? archiveFigure(id,g,asleep)
    : woodlandFigure(id,g,asleep);
  return { ...g.pack(), grip };
}

const brushes = new WeakMap();
export function mountFigure(device, actor) {
  const { gl } = device, {id,rest} = actor;
  const model = sculpture(id, !!rest);
  // The same canvas can draw a spirit, a traveller and an animal in one frame.
  // A restored WebGL context receives a new device with its own painter.
  if (!brushes.has(device)) brushes.set(device,painter(gl));
  const paint = brushes.get(device);
  const mesh = paint.mount(model);
  const [angle, span] = views[id] ?? [.34, 2.05];
  return {
    count: mesh.count, dispose: mesh.dispose,
    draw({time, width, height, night, motion, facing, speaking, moving, yaw}) {
      const swing = !motion || rest || id === "listener" ? 0 :
        moving ? .084*Math.sin(11*time) : speaking ? .064*Math.sin(4*time) : 0;
      const a=yaw ?? ((facing==="left"?-1:1)*angle+swing);
      const lens=4/span;
      const camera=[-4*Math.sin(a),.92,4*Math.cos(a),a,lens,.939-.92/span,.5];
      const breath = motion && rest!=="Repose" && id!=="listener" && id!=="hoppycat-glim-twice"
        ? .009*Math.sin(time*(rest?1.34:2.12)) : 0;
      paint.render([mesh],camera,width,height,{wick:null,glow:night?.58:1,breath,weight:1.18},false);
      return project(model.grip,camera,width/height);
    }
  };
}
