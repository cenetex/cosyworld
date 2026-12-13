import { program } from "../light.mjs";
import { valeModel } from "../vale.mjs";
import { cloth } from "../cloth.mjs";
import { greek as greekRoles } from "./cast.mjs";
import { greekModels } from "../../greek-models.mjs";
import { voidModels } from "../../void-models.mjs";
import { study } from "./spirit-study.mjs";
import { groundCue } from "./pose.mjs";
import { point, seatedReach } from "./seated.mjs";
import { portraitPaths } from "./portrait-paths.mjs";
import { fiberPaths } from "./fiber-paths.mjs";
import { lampPaths, gripPaths } from "./lamp-paths.mjs";
import { pen } from "./surface-ink.mjs";
import { tracer } from "./tracing.mjs";
import { pool } from "./lamp.mjs";

async function resource(path, signal) {
  const packed = globalThis.inkModels?.[path];
  if (!packed) return fetch("../../" + path, { signal });
  const bytes = Uint8Array.from(atob(packed), (c) => c.charCodeAt(0));
  const response = new Response(bytes);
  if (path.endsWith(".bin")) return response;
  return new Response(
    response.body.pipeThrough(new globalThis.DecompressionStream("deflate")),
  );
}
const greek = greekModels(resource);
const loadVoid = voidModels(resource);
const pathFor = (r) =>
  "assets/black-pond/" + (r.spirit ? "cast/" + r.spirit : r.id) + ".glb";
function available(r) {
  return (
    !r.id.startsWith("guest-") ||
    document.body.dataset.residents === "3d" ||
    !!globalThis.inkModels?.[pathFor(r)]
  );
}

async function binary(r, signal) {
  if (r.void) return loadVoid(r.id, signal);
  if (r.greek) return greek(r.id, signal);
  const result = await resource(pathFor(r), signal);
  if (!result.ok) throw Error("Unavailable model for " + r.name);
  return result.arrayBuffer();
}

export function setupInk(canvas = document.createElement("canvas")) {
  const gl = canvas.getContext("webgl2", {
    alpha: true,
    premultipliedAlpha: true,
    antialias: false,
  });
  if (!gl) throw Error("WebGL 2 unavailable");
  const u = program(gl, true);
  gl.uniform1i(u.room, 2);
  gl.uniform4f(u.effect, 0, -1, 1, 1);
  gl.uniform1f(u.anime, 1);
  const brush = tracer(gl);
  return { gl, u, brush, bind: pen(gl) };
}

export function bindInk(device, recipe, build) {
  const parts = [];
  const rig = build((material, vao, mesh) => {
    const paths =
      material === 2
        ? lampPaths(mesh)
        : [
            ...portraitPaths(mesh),
            ...gripPaths(mesh),
            ...(mesh.fibers ? fiberPaths(mesh, recipe) : []),
          ];
    parts.push({ material, vao, count: mesh.positions.length / 3, paths });
  });
  return { rig, ink: device.bind(parts) };
}

export function actionSample(progress, clip) {
  const { duration, cue } = clip;
  return progress <= groundCue
    ? (progress * cue) / groundCue
    : cue + ((progress - groundCue) * (duration - cue)) / (1 - groundCue);
}

function performance(model, s, angle) {
  const down = model.clips.get("Set Down");
  const resting = s.progress === 1 && !!down;
  const idling = s.progress === 0 || !down;
  const name = resting ? "Ground Idle" : idling ? "Pond Idle" : "Set Down";
  const time = resting || idling ? s.time : actionSample(s.progress, down);
  const grip = model.pose(time, name, null, 1, {
    anime: true,
    angle,
    pitch: s.pitch,
    gaze: (s.look - 0.5) * 0.34,
    eye: (s.look - 0.5) * 0.66,
    blink: s.blink,
    smile: Math.min(1, s.smile + 0.45 * s.talk),
    gesture: s.talk * 0.58,
    accent: 0.21 * s.talk,
    handsFree: !s.here || (!down && s.release > 0.5),
  });
  if (!down) return seatedReach(model.skin, grip, s.lower, s.release);
  return grip;
}

function draw(device, actor, ctx, w, h, s, hits) {
  const { gl, u, brush } = device,
    { model, fabric } = actor;
  const talk = s.shot === "talk",
    vista = s.shot === "vista";
  const face = s.shot === "face" || talk,
    wide = s.shot === "wide" || vista;
  const angle = face ? s.yaw * 1.135 - 0.55 : wide ? 0.12 + s.yaw * 0.16 : 0.14;
  const socket = performance(model, s, angle);
  const reset =
    actor.previous == null || Math.abs(s.progress - actor.previous) > 0.065;
  actor.previous = s.progress;
  model.secondary(s.dt, s.motion, reset);
  if (reset) fabric.reset();
  const offset = fabric.simulate(
    s.motion && model.hasHem ? s.dt : 0,
    0.95,
    angle,
  );
  const ca = Math.cos(angle),
    sa = Math.sin(angle);
  const world = ([x, y, z]) => [ca * x + sa * z, y, ca * z - sa * x];
  const project = ([x, y, z]) => [x, y - 0.058 * z];
  const lamp = world(socket),
    grip = project(lamp);
  const head = project(
    world(point(model.skin, 7, [-0.0790465064, 1.639825943, 0.0022925112])),
  );
  const tall = s.actor.details.some((d) =>
    ["straw", "helm", "crest", "horns", "crown", "serpents"].includes(d),
  );
  let scale = talk
    ? Math.min(h / 1.06, w / 0.75)
    : vista
      ? Math.min(h / 3.37, w / 2.3)
      : face
        ? Math.min(h / (tall ? 0.508 : 0.44), w / (tall ? 0.41 : 0.323))
        : wide
          ? Math.min(h / 2.18, w / 1.45)
          : Math.min(h / 0.43, w / 0.31);
  let x = wide
    ? Math.min(
        0.48 * w,
        Math.max(w * (s.academy ? 0.412 : 0.323), scale * 0.52),
      )
    : w * (talk && s.academy && w > h ? 0.425 : 0.5) -
      (face ? head[0] : grip[0]) * scale;
  let y = wide
    ? h * (vista ? 0.818 : 0.903)
    : face
      ? h * (talk ? 0.285 : 0.46) + head[1] * scale
      : h * 0.865 + grip[1] * scale;
  if (s.location) {
    const view = s.location({ x, y, scale, lamp });
    if (!view) return;
    [x, y, scale] = view;
  }
  const px = ([a, b]) => [x + a * scale, y - b * scale];
  const [lampX, lampY] = px(grip),
    [hx, hy] = px(head);
  const density = Math.min(s.density ?? 1.8, 1536 / Math.max(w, h));
  brush.begin(
    Math.max(1, Math.round(w * density)),
    Math.max(1, Math.round(h * density)),
  );
  gl.uniform1f(u.time, s.time);
  gl.uniform1f(u.dusk, 0.18 + 0.75 * (1 - s.glow));
  gl.uniform4f(u.view, scale / h, w / h, x / w, y / h);
  gl.uniform4f(u.propView, scale / h, angle, x / w, y / h);
  gl.uniform1f(u.turn, angle);
  gl.uniform1i(u.quality, 2);
  gl.uniform3fv(u.lamp, lamp);
  gl.uniform1f(u.lit, s.glow);
  gl.uniform4fv(u.hem, offset);
  gl.uniformMatrix4fv(u.bones, false, model.skin);
  model.draw(u.part, s.here);
  const study = s.finish === "paths";
  const tracing = study || s.finish === "trace";
  if (tracing) actor.ink.capture(u.part);
  const canvas = brush.finish(
    study ? 3 : s.pencil ? 2 : tracing ? 1 : 0,
    s.weight * (0.94 + 0.28 * Math.abs(sa)),
  );
  if (tracing) actor.ink.draw(s, scale, h);
  if (wide) {
    hits.splice(
      hits.findIndex((hit) => hit.action === "face"),
      1,
      {
        action: "face",
        x: hx,
        y: hy,
        rx: Math.max(26, 0.166 * scale),
        ry: Math.max(28, 0.18 * scale),
      },
    );
    if (s.here)
      hits.unshift({
        action: "carry",
        x: lampX,
        y: lampY - 0.135 * scale,
        rx: Math.max(27, 0.115 * scale),
        ry: Math.max(32, 0.16 * scale),
      });
    pool(ctx, x, y, 0.57 * scale, 0.048 * scale, "#120d23", 0.87);
    if (s.here && !s.pencil && !study)
      pool(
        ctx,
        lampX,
        y,
        scale * 0.44,
        scale * 0.09,
        "#ff9f45",
        s.glow * (0.32 + 0.32 * s.lower),
      );
  }
  if (s.here && !s.pencil && !study)
    pool(
      ctx,
      lampX,
      lampY - 0.092 * scale,
      0.23 * scale,
      0.23 * scale,
      "#ffb350",
      0.52 * s.glow,
    );
  ctx.drawImage(canvas, 0, 0, w, h);
  if (s.here && !s.pencil && !study) {
    pool(
      ctx,
      lampX,
      lampY - 0.088 * scale,
      0.084 * scale,
      0.09 * scale,
      "#ffbd43",
      s.glow * (0.38 + 0.04 * Math.sin(8 * s.time)),
    );
    pool(
      ctx,
      lampX,
      lampY - 0.089 * scale,
      0.026 * scale,
      0.047 * scale,
      "#fffbd4",
      s.glow * 0.95,
    );
  }
}


export async function changeCast(ids, signal) {
  const load = greekModels();
  const meshes = await Promise.all(ids.map(id => load(id, signal)));
  signal.throwIfAborted();
  const device = setupInk();
  const actors = [];
  signal.addEventListener("abort", () => {
    for (const { model, ink } of actors) {
      ink.dispose();
      model.dispose();
    }
    device.gl.getExtension("WEBGL_lose_context")?.loseContext();
  }, { once: true });
  for (const [index, id] of ids.entries()) {
    const actor = greekRoles.find(r => r.id === id);
    const { rig: model, ink } = bindInk(device, actor, inspect => valeModel(device.gl, meshes[index], inspect));
    actors.push({ actor, model, ink, fabric: cloth() });
  }
  return (ctx, size, index, time, dt, turn, veil) => {
    if (device.gl.isContextLost()) throw Error("Lost the portrait context");
    const active = actors[index];
    const voice = time - (index ? 5.1 : .35);
    draw(device, active, ctx, size, size, {
      actor: active.actor, shot: "talk", progress: 1, time, dt, motion: true,
      yaw: turn, pitch: -0.08 + 0.31 * veil, blink: veil,
      look: 0.48 + 0.2 * Math.sin(time), smile: 0.06, density: 1.3,
      talk: voice > 0 && voice < 1.7 ? .43 * Math.sin(voice * 13) ** 2 : 0,
      glow: 0.68 + 0.32 * veil, finish: "trace", weight: 1.08,
    }, []);
  };
}

export function rig(refresh) {
  const canvas = document.getElementById("view");
  const pressure = document.getElementById("weight");
  const notice = document.getElementById("source");
  const choices = [...document.querySelectorAll("[data-finish]")];
  let device,
    active,
    loading,
    selected,
    failed = false;
  function status(mode, msg) {
    canvas.dataset.renderer = mode;
    pressure.disabled = !["paths", "trace"].includes(mode);
    notice.textContent = msg;
    for (const button of choices) {
      button.disabled =
        button.dataset.finish !== "drawn" &&
        ["missing", "unavailable"].includes(mode);
      button.setAttribute(
        "aria-pressed",
        String(
          button.dataset.finish === mode ||
            (["unavailable", "missing"].includes(mode) &&
              button.dataset.finish === "drawn"),
        ),
      );
    }
  }
  function release() {
    loading?.abort();
    loading = null;
    delete canvas.dataset.model;
    delete canvas.dataset.paths;
    active?.ink.dispose();
    active?.model?.dispose();
    active = null;
  }
  async function select(r) {
    release();
    selected = r;
    if (!r || !available(r)) {
      status(
        "missing",
        r
          ? globalThis.inkModels
            ? "Drawn · try 240–247 for 3D"
            : "Resident drawing · 3D in local studio"
          : "Original drawing",
      );
      return;
    }
    if (failed) {
      status("unavailable", "Using drawings · 3D unavailable");
      return;
    }
    const controller = (loading = new AbortController());
    status("loading", "Loading the rig…");
    try {
      if (!device) {
        device = setupInk();
        device.gl.canvas.addEventListener("webglcontextlost", (e) => {
          e.preventDefault();
          release();
          status("unavailable", "Using drawings · graphics paused");
          refresh();
        });
        device.gl.canvas.addEventListener("webglcontextrestored", () => {
          device = null;
          selected = null;
          refresh();
        });
      }
      const data = await binary(r, controller.signal);
      if (controller.signal.aborted) return;
      if (r.spirit) {
        const { spirit } = await import("./spirits.mjs");
        if (controller.signal.aborted) return;
        const ink = await spirit(device.gl, r.id, data, device.bind);
        if (controller.signal.aborted) return ink.dispose();
        active = { ink };
      } else {
        const { rig: model, ink } = bindInk(device, r, (inspect) =>
          valeModel(device.gl, data, inspect),
        );
        active = { model, fabric: cloth(), ink };
      }
      canvas.dataset.paths = String(active.ink.count);
      refresh();
    } catch (err) {
      if (controller.signal.aborted) return;
      failed = !device;
      status("unavailable", "Using drawings · model unavailable");
      console.warn(err.message);
      refresh();
    }
  }
  return (s) => {
    if (selected !== s.actor) select(s.actor);
    const illustration = s.actor?.spirit ? study(s, refresh) : undefined;
    if (!active) return illustration;
    const finish = s.finish;
    if (canvas.dataset.renderer !== finish)
      status(
        finish,
        finish === "drawn"
          ? illustration
            ? "Illustrated portrait"
            : "Vector drawing"
          : finish === "paint"
            ? "3D model · painted"
            : finish === "paths"
              ? active.ink.count + " paths · isolated on paper"
              : "3D · " + active.ink.count + " attached strokes",
      );
    if (finish === "drawn") {
      delete canvas.dataset.model;
      return illustration;
    }
    return (ctx, w, h, hits) => {
      try {
        if (illustration)
          illustration(ctx, w, h, hits, device.gl.canvas, active.ink);
        else draw(device, active, ctx, w, h, s, hits);
        canvas.dataset.model = s.actor.id;
      } catch (error) {
        release();
        status("unavailable", "Using drawings · graphics unavailable");
        console.warn(error.message);
        refresh();
      }
    };
  };
}
