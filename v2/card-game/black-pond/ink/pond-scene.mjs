import {
  dolly,
  fixedCamera,
  project,
  glass,
  mark,
  stillLife,
} from "./pond-camera.mjs";
import { geometry, landscape, objectMesh } from "./pond-world.mjs";
import { floorMesh, floorSupport } from "./stage-floor.mjs";
import { stageInk } from "../../stage-ink.mjs";
import { weakDevice } from "../../depth-parallax.mjs";
import { painter } from "./pond-paint.mjs";

export function pondRoom(
  { seed = 143, station = true, display = false, back = station },
  lost,
) {
  const surface = document.createElement("canvas");
  const gl = surface.getContext("webgl2", { antialias: false, alpha: true });
  if (!gl) throw new Error("Pond needs WebGL 2");
  surface.addEventListener("webglcontextlost", lost, { once: true });
  const paint = painter(gl);
  let trace, shore, locationKey, support, floor, floorKey;
  const plate = display ? document.createElement("canvas") : null;
  let lastFrame;
  const models = new Map(),
    icons = new Map();
  function part(id, solo = false, variant = "") {
    const key = [id, Number(solo), variant].join("/");
    if (!models.has(key)) {
      const mesh = objectMesh(id, solo, variant);
      if (models.size >= 16) {
        const oldest = models.keys().next().value;
        models.get(oldest).dispose();
        models.delete(oldest);
      }
      models.set(key, { ...paint.mount(mesh), grip: mesh.grip });
    }
    return models.get(key);
  }
  function draw(ctx, camera, { mirror = true, inspect, set, key, build, marks = [], targetCamera = camera, aspect, ...style }) {
    if (!shore || locationKey !== key) {
      shore?.dispose();
      let scene;
      if (build) {
        const mesh = geometry();
        build(mesh, set);
        scene = mesh.pack();
      } else {
        scene = landscape(set?.seed ?? seed, set?.station ?? station, display, set?.back ?? back);
      }
      shore = paint.mount(scene);
      support = set ? floorSupport(scene.vertices, set.id) : null;
      floorKey = null;
      locationKey = key;
    }
    const parts = [shore];
    style.scenery = Boolean(set);
    style.astro = set?.astro;
    const next = marks.length ? JSON.stringify([marks, targetCamera, aspect]) : "";
    if (next !== floorKey) {
      floor?.dispose();
      floor = null;
      if (marks.length) {
        const mesh = floorMesh(marks, targetCamera, aspect ?? ctx.canvas.width / ctx.canvas.height, set.id, support);
        floor = { ...paint.mount(mesh), contacts: mesh.contacts, centers: mesh.centers, wick: mesh.wick };
      }
      floorKey = next;
    }
    if (floor) {
      parts.push(floor);
      style.contacts = floor.contacts;
      if (floor.wick) style.wick = floor.wick;
    }
    if (mirror) parts.push(part("glass"));
    if (display) parts.push(part("cloth"), part("oil"));
    if (inspect === "lamp") parts.push(part("lamp"));
    const { width, height } = ctx.canvas;
    let target = plate;
    if (plate) {
      const frame = [
        width,
        height,
        mirror,
        inspect,
        style.finish,
        style.pencil,
        style.weight,
        Math.round(style.time * 10),
        Math.round(style.glow * 32),
        ...style.wick.map((n) => Math.round(n * 20)),
        ...camera.map((n) => n.toFixed(4)),
      ].join("/");
      if (lastFrame !== frame) {
        if (plate.width !== width || plate.height !== height) {
          plate.width = width;
          plate.height = height;
        }
        const ink = paint.render(parts, camera, width, height, style);
        plate.getContext("2d").drawImage(ink, 0, 0);
        lastFrame = frame;
      }
    } else {
      target = paint.render(parts, camera, width, height, style);
      if (set) {
        trace ??= stageInk(gl, weakDevice({
          deviceMemory: navigator.deviceMemory,
          hardwareConcurrency: navigator.hardwareConcurrency,
          saveData: navigator.connection?.saveData,
        }));
        trace(width, height, set.trailDarkness);
      }
    }
    ctx.save();
    ctx.resetTransform();
    ctx.drawImage(target, 0, 0);
    ctx.restore();
    if (floor?.wick) {
      const [x, y] = project(floor.wick, camera, width / height);
      const wick = x.toFixed(6) + "," + y.toFixed(6);
      if (ctx.canvas.dataset.inkWick !== wick) ctx.canvas.dataset.inkWick = wick;
    } else delete ctx.canvas.dataset.inkWick;
    if (floor) ctx.canvas.dataset.floorModels = JSON.stringify(floor.centers);
    else delete ctx.canvas.dataset.floorModels;
    ctx.canvas.dataset.scenePaths = parts.reduce((n, p) => n + p.count, 0);
  }
  function item(id, { glow, variant = "", finish = "trace", pencil = false, weight = 1 }) {
    const key = [id, variant, Math.round(glow * 4), finish, pencil, weight].join("/");
    if (!icons.has(key)) {
      const icon = document.createElement("canvas");
      icon.width = icon.height = 256;
      const lens =
        id === "cloth"
          ? [0, 0.8, 2.44, 0, 2.07, 0.07, 0.5]
          : [0, 0.48, 2.45, 0, 2.14, 0.5, 0.5];
      const model = part(id, true, variant);
      icon.grip = project(model.grip, lens, 1);
      const target = paint.render(
        [model],
        lens,
        256,
        256,
        { glow, finish, pencil, weight },
        false,
      );
      icon.getContext("2d").drawImage(target, 0, 0);
      if (icons.size >= 12) icons.delete(icons.keys().next().value);
      icons.set(key, icon);
    }
    return icons.get(key);
  }
  return {
    draw,
    item,
    dispose() {
      surface.removeEventListener("webglcontextlost", lost);
      for (const m of models.values()) m.dispose();
      shore?.dispose();
      floor?.dispose();
      trace?.dispose();
      paint.dispose();
    },
  };
}

export function studioPond(canvas, request) {
  let room,
    failed = false,
    move = dolly();
  function lost() {
    failed = true;
    room?.dispose();
    room = null;
    request();
  }
  return (ctx, w, h, s) => {
    if (
      failed ||
      s.attic ||
      s.academy ||
      !s.actor ||
      !s.mesh ||
      s.finish === "drawn"
    ) {
      delete canvas.dataset.scenePaths;
      delete canvas.dataset.camera;
      delete canvas.dataset.framed;
      move = dolly();
      return;
    }
    const key = s.cross ? "glass" : s.shot;
    const detail = key === "glass" || Object.hasOwn(stillLife, key);
    const aspect = w / h;
    const hits = [{ action: "face", x: -500, y: -500, rx: 1, ry: 1 }];
    let painted = false;
    function frame({ x, y, scale, lamp } = {}) {
      let target = fixedCamera(key, aspect);
      if (scale && ["hand", "face", "talk"].includes(key)) {
        const distance = target[2] - mark[2],
          eye = key === "hand" ? lamp[1] + 0.21 : 1.58;
        target = [
          mark[0],
          mark[1] + eye,
          mark[2] + distance,
          0,
          (scale * distance) / h,
          (y - eye * scale) / h,
          x / w,
        ];
      }
      const camera = move(key, target, s.dt, s.motion);
      const [a, b, k] = project(mark, camera, aspect);
      const onTable = key === "lamp" && camera[2] < stillLife.lamp[2] + 1;
      const wick = onTable
        ? [0.08, 0.27, 6.96]
        : lamp
          ? mark.map((v, i) => v + lamp[i])
          : [-0.5, 0.92, 6.94];
      room.draw(ctx, camera, {
        time: s.time,
        glow: s.glow,
        wick,
        finish: s.finish,
        pencil: s.pencil,
        weight: s.weight,
        inspect: onTable ? "lamp" : undefined,
      });
      painted = true;
      canvas.dataset.framed = key;
      canvas.dataset.camera = camera.map((n) => n.toFixed(4)).join(",");
      for (const [action, point, rx, ry] of [
        ["glass", glass, 0.87, 1.7],
        ["oil", [0.34, 0.25, 7.06], 0.13, 0.14],
        ["cloth", [0.67, 0.21, 7.09], 0.16, 0.12],
      ]) {
        const [u, v, f] = project(point, camera, aspect);
        if (f > 0)
          hits.push({
            action,
            x: u * w,
            y: v * h,
            rx: Math.max(18, rx * f * h),
            ry: Math.max(18, ry * f * h),
          });
      }
      if (
        onTable ||
        k <= 0 ||
        k > 3.4 ||
        a * w + k * h < 0 ||
        a * w - k * h > w
      )
        return null;
      return [a * w, b * h, k * h];
    }
    try {
      room ??= pondRoom({ display: true }, lost);
      if (s.actor.spirit) {
        frame();
        if (!detail) {
          s.prop = room.item("lamp", s);
          s.mesh(ctx, w, h, hits);
        }
      } else {
        if (detail) s.shot = "wide";
        s.location = (pose) => {
          try {
            return frame(pose);
          } catch (error) {
            lost();
            console.warn(error.message);
            return null;
          }
        };
        s.mesh(ctx, w, h, hits);
      }
      if (painted) return hits;
      delete s.location;
      s.shot = key;
    } catch (error) {
      lost();
      console.warn(error.message);
    }
  };
}
