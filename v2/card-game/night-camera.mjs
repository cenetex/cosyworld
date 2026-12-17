import { smoothStep } from "./landscape/surfaces.mjs";
import { placeLight } from "./stage-light.mjs";
import { clamp } from "./math.mjs";
import { projectFoot } from "./shore-route.mjs";

const clearings = new Set([
  "elysium-observatory", "behind-station", "clearing", "hill", "willows-landing",
  "hoppycat-signal-jetty", "hoppycat-halfway-tea-garden",
  "solar-sun-gate", "solar-practice-court", "solar-cloud-landing", "solar-bell-court",
]);

export function openSky(id, exposure) {
  if (exposure === "underground" || exposure === "shelter") return false;
  if (placeLight(id).sky != null) return !!placeLight(id).sky;
  if (exposure === "court") return !/palace|rooms|tomb/.test(id);
  return exposure === "open" || exposure === "coast" || exposure === "grove" || clearings.has(id);
}

export function nightTilt() {
  let t = 0, last;
  return (active, now, reduced) => {
    const dt = last == null ? 0 : now - last;
    last = now;
    t = reduced ? Number(!!active) : clamp(t + dt / (active ? 1650 : -370));
    return smoothStep(t);
  };
}

export function skyCamera(camera, mark, w, h, floor, amount) {
  if (!amount) return camera;
  const foot = projectFoot(mark, camera, w, h, floor);
  if (foot.depth <= 0) return camera;
  const [x, y, z, yaw, lens = 1] = camera;
  const horizon = 1 - foot.projection[2];
  const feet = Math.min(floor - .015, foot.top / h + .077);
  const pixels = .86 * foot.pixels / h;
  const rise = Math.max(0, Math.min(.77 * floor, feet - .62 * pixels) - horizon);
  const drop = Math.max(0, y - mark.y - (feet - horizon - rise) / pixels);
  return [x, y - drop * amount, z, yaw, lens * (1 - .14 * amount), rise * amount];
}
