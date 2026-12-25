import { smoothStep } from "./landscape/surfaces.mjs";
import { placeLight } from "./stage-light.mjs";
import { clamp } from "./math.mjs";
import { projectFoot } from "./shore-route.mjs";

const clearings = new Set([
  "elysium-observatory", "behind-station", "clearing", "hill", "willows-landing",
  "hoppycat-signal-jetty", "hoppycat-halfway-tea-garden",
  "solar-sun-gate", "solar-practice-court", "solar-cloud-landing", "solar-bell-court",
]);

export function outdoors(id, exposure) {
  return exposure ? exposure !== "shelter" && !/rooms|tomb/.test(id) : openSky(id);
}

export function openSky(id, exposure) {
  if (exposure === "underground" || exposure === "shelter") return false;
  if (placeLight(id).sky != null) return !!placeLight(id).sky;
  if (exposure === "court") return !/palace|rooms|tomb/.test(id);
  return exposure === "open" || exposure === "coast" || exposure === "grove" || exposure === "river" || clearings.has(id);
}

export function nightTilt() {
  let t = 0, last;
  return (active, now, reduced) => {
    const dt = last == null ? 0 : now - last;
    last = now;
    t = reduced ? Number(!!active) : clamp(t + dt / (active ? 1650 : -800));
    return smoothStep(t);
  };
}

export function skyCamera(camera, mark, w, h, floor, amount, id) {
  if (!amount) return camera;
  const foot = projectFoot(mark, camera, w, h, floor);
  if (foot.depth <= 0) return camera;
  const [x, y, z, yaw, lens = 1] = camera;
  const horizon = 1 - foot.projection[2];
  const feet = Math.min(floor - .015, foot.top / h + .077);
  const reeds = id === "pond" ? smoothStep((w / h - .75) / .8) : 0;
  const shift = .96 * reeds * amount;
  const zoom = .14 + .08 * reeds;
  const pixels = (1 - zoom) * foot.pixels / h;
  const rise = Math.max(0, Math.min(.77 * floor, feet - (.62 + .17 * reeds) * pixels) - horizon);
  const drop = Math.max(0, y - mark.y - (feet - horizon - rise) / pixels);
  const turn = .55 * Math.atan2(shift, foot.depth);
  return [x + shift, y - drop * amount, z, yaw - turn, lens * (1 - zoom * amount), rise * amount];
}
