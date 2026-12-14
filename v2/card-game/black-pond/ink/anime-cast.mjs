import { batches, count, project } from "../cloth.mjs";
import { valeModel } from "../vale.mjs";
import { actionSample, bindInk, resource, setupInk } from "./rig.mjs";
import { point, seatedReach } from "./seated.mjs";
import { pond } from "./cast.mjs";
import { castBody, bust } from "./model.mjs";
import { lamp, pool } from "./lamp.mjs";
import { pose } from "./pose.mjs";

const actors = new Map(pond.map((actor) => [actor.id, actor]));
const cues = {
  calm: [0.12, 0, 0],
  wonder: [0.24, 0.7, 0.084],
  joy: [0.96, 0.5, 0.034],
  sad: [0, 0.23, -0.18],
  resolve: [0, 0, -0.062],
};
const clamp = (v, low = 0, high = 1) => Math.max(low, Math.min(high, v));

export function actorCue({
  id,
  time = 0,
  turn = 0,
  look = 0,
  gesture = 0,
  pitch = 0,
  talk = 0,
  blink,
  weight = 1,
  progress,
  light = "dusk",
  emotion = "calm",
  shot = "talk",
  finish = "trace",
  zoom = 1,
  facing = 1,
  x = 0.5,
}) {
  const actor = actors.get(id);
  if (!actor) throw RangeError("Unknown traveller " + id);
  const t = Math.max(0, time);
  const phase = t * 1.8 + id.charCodeAt(0);
  const age = (t + id.charCodeAt(1) / 11) % 3.69;
  const [smile, accent, lift] = cues[emotion] ?? cues.calm;
  const p = clamp(progress ?? 1);
  return {
    ...pose(p),
    actor,
    time: t,
    here: progress != null,
    progress: p,
    shot,
    finish,
    x,
    facing: facing < 0 ? -1 : 1,
    weight: clamp(weight, 0.5, 2),
    zoom: clamp(zoom, 1, 1.2),
    glow: light === "night" ? 0.35 : light === "dawn" ? 0.95 : 0.75,
    blink: clamp(blink ?? 1 - Math.abs(age - 1.25) / 0.096),
    emotion,
    smile,
    accent,
    gesture: clamp(gesture),
    talk: clamp(talk),
    yaw: 0.31 + 0.47 * clamp(turn, -1) + 0.026 * Math.sin(phase),
    pitch: lift + 0.24 * clamp(pitch, -1) + 0.025 * Math.cos(phase),
    look: 0.54 + 0.41 * clamp(look, -1),
    sway: 0.19 * Math.sin(phase * 1.63),
  };
}

function illustrate(ctx, h, s) {
  const previous = ctx.pencil;
  ctx.pencil = s.finish === "paths";
  try {
    if (s.shot === "face") {
      const k = (h * s.zoom) / 462;
      ctx.translate(-385 * k, 0.46 * h - 204 * k);
      ctx.scale(k, k);
      bust(ctx, s.actor, s);
    } else {
      const wide = s.shot === "wide";
      const k = wide
        ? (h * (1 + 0.35 * (s.zoom - 1))) / 564
        : (h * s.zoom) / 238;
      ctx.translate(-390 * k, wide ? 0.88 * h - 530 * k : 0.3 * h - 119 * k);
      ctx.scale(k, k);
      if (wide) pool(ctx, 384, 529, 113, 13, "#0f0d20", 0.78);
      castBody(ctx, s, (x, y) => {
        if (s.here) lamp(ctx, x, y, 82, s);
      });
    }
  } finally {
    if (previous === undefined) delete ctx.pencil;
    else ctx.pencil = previous;
  }
}

const hem = new Float32Array(count);
const force = new Float32Array(count * batches.length);

export function flutter(time, turn) {
  for (let i = 8; i < count; i++) {
    const row = Math.floor(i / 8) / 3;
    const theta = (i * Math.PI) / 4 + turn;
    const wave = 2.7 * time - 1.68 * row;
    hem[i] =
      row *
      (0.016 +
        0.014 * Math.sin(theta + 0.7 * Math.sin(wave)) +
        0.013 * Math.sin(wave - theta) +
        0.006 * Math.sin(5 * time + theta));
  }
  project(hem, force);
  return hem;
}

export function portraitWeights(s) {
  const { blink, smile, emotion, look, talk, accent } = s;
  const sad = emotion === "sad",
    stern = emotion === "resolve";
  const mouth = sad ? -0.52 : stern ? -0.29 : smile;
  const brow = stern ? -0.46 : sad ? 0.5 : accent + talk * 0.2;
  const press = (emotion === "wonder" ? 0.08 : 0.8) - 1.75 * talk;
  return [
    mouth,
    mouth,
    clamp(press, -1),
    smile * 0.65,
    brow,
    brow * 0.91,
    (look - 0.5) * 1.6,
    blink,
    blink,
  ];
}

function sample(model, s, angle, lead) {
  const { progress, gesture, look, pitch, talk, here } = s;
  const lower = model.clips.get("Set Down");
  const idle = !lower || !progress || progress === 1;
  const clip = !idle
    ? "Set Down"
    : lower && progress === 1
      ? "Ground Idle"
      : "Pond Idle";
  const t = idle ? s.time : actionSample(progress, lower);
  const grip = model.pose(Math.max(0, t - lead), clip, null, 1, {
    anime: true,
    angle,
    pitch,
    gaze: (look - 0.5) * 0.75 - lead * s.sway,
    gesture: 0.46 * talk + 0.24 * gesture,
    portraitWeights: portraitWeights(s),
    perform: here ? 0 : gesture,
    handsFree: !here || (!lower && s.release > 0.5),
  });
  return lower || !here
    ? grip
    : seatedReach(model.skin, grip, s.lower, s.release);
}

function trace(device, active, ctx, width, h, s) {
  const { gl, u, brush } = device;
  const { rig, ink } = active;
  const wide = s.shot === "wide";
  const face = s.shot === "face";
  const angle = wide ? 0.07 + 0.43 * s.yaw : 1.05 * s.yaw - 0.55;
  sample(rig, s, angle, 0.08);
  rig.secondary(0, true, true);
  const grip = sample(rig, s, angle, 0);
  rig.secondary(0.08, true, false);
  const sin = Math.sin(angle),
    cos = Math.cos(angle);
  const rotate = ([x, y, z]) => [x * cos + z * sin, y, z * cos - x * sin];
  const head = rotate(point(rig.skin, 7, [-0.0790465, 1.6398259, 0.0022925]));
  const light = rotate(grip);
  const w = Math.min(width, Math.ceil(h * (wide ? 1.1 : 1.52)));
  const scale = wide
    ? (h * (1 + 0.35 * (s.zoom - 1))) / 2.39
    : Math.min((h * s.zoom) / (face ? 0.5 : 0.91), w / (face ? 0.37 : 0.67));
  const x = wide ? 0.5 : 0.5 - (head[0] * scale) / w;
  const y = wide
    ? 0.88
    : (face ? 0.46 : 0.31) + ((head[1] - 0.058 * head[2]) * scale) / h;
  const density = Math.min(1.5, 1536 / Math.max(w, h));
  brush.begin(Math.round(w * density), Math.round(h * density));
  gl.uniform1f(u.time, s.time);
  gl.uniform1f(u.dusk, 0.18 + 0.75 * (1 - s.glow));
  gl.uniform4f(u.view, scale / h, w / h, x, y);
  gl.uniform4f(u.propView, scale / h, angle, x, y);
  gl.uniform1f(u.turn, angle);
  gl.uniform3fv(u.lamp, light);
  gl.uniform1f(u.lit, s.here ? 1 : 0.62 * s.glow);
  gl.uniform4fv(u.hem, flutter(s.time, angle));
  gl.uniformMatrix4fv(u.bones, false, rig.skin);
  rig.draw(u.part, s.here);
  ink.capture(u.part);
  const study = s.finish === "paths";
  const layer = brush.finish(study ? 3 : 1, s.weight);
  ink.draw(s, scale, h);
  if (wide && !study)
    pool(ctx, 0, y * h, scale * 0.57, scale * 0.05, "#130f26", 0.76);
  const lx = (x - 0.5) * w + light[0] * scale;
  const ly = y * h - (light[1] - 0.058 * light[2] + 0.09) * scale;
  if (s.here && !study)
    pool(ctx, lx, ly, scale * 0.36, scale * 0.36, "#ff9d46", 0.65);
  ctx.drawImage(layer, -w * 0.5, 0, w, h);
  if (s.here && !study)
    pool(ctx, lx, ly, scale * 0.08, scale * 0.09, "#ffdf7a", 0.85);
}

export async function actorModel(id, signal) {
  const path = "assets/black-pond/" + id + ".glb";
  const response = globalThis.inkModels?.[path]
    ? await resource(path, signal)
    : await fetch(new URL("../../" + path, import.meta.url), { signal });
  if (!response.ok) throw Error("Missing actor " + id);
  return response.arrayBuffer();
}

export function createCast() {
  const controller = new AbortController();
  const loaded = new Map(),
    pending = new Map();
  const { signal } = controller;
  let device;
  async function load(id) {
    if (!device) return;
    try {
      const bytes = await actorModel(id, signal);
      if (signal.aborted || device.gl.isContextLost()) return;
      const bound = bindInk(device, actors.get(id), (inspect) =>
        valeModel(device.gl, bytes, inspect),
      );
      loaded.set(id, bound);
    } catch (e) {
      if (!signal.aborted) console.warn("Using the drawn cast", e.message);
    }
  }
  return {
    async prepare(ids) {
      if (signal.aborted) throw Error("Cast disposed");
      for (const id of ids)
        if (!actors.has(id)) throw RangeError("Unknown traveller " + id);
      if (device === undefined) {
        try {
          device = setupInk();
        } catch {
          device = null;
        }
      }
      await Promise.all(
        Array.from(ids, (id) => {
          if (loaded.has(id)) return;
          if (!pending.has(id))
            pending.set(
              id,
              load(id).finally(() => pending.delete(id)),
            );
          return pending.get(id);
        }),
      );
    },
    draw(ctx, settings) {
      if (signal.aborted) throw Error("Cast disposed");
      const { width, height } = settings;
      const s = actorCue(settings);
      const active = loaded.get(s.actor.id);
      ctx.save();
      try {
        ctx.translate(s.x * width, 0);
        ctx.scale(s.facing, 1);
        if (active && s.finish !== "drawn" && !device.gl.isContextLost()) {
          trace(device, active, ctx, width, height, s);
          return "webgl";
        }
        illustrate(ctx, height, s);
        return "canvas";
      } finally {
        ctx.restore();
      }
    },
    dispose() {
      if (signal.aborted) return;
      controller.abort();
      for (const { rig, ink } of loaded.values()) {
        rig.dispose();
        ink.dispose();
      }
      loaded.clear();
      device?.brush.dispose();
      device?.gl.getExtension("WEBGL_lose_context")?.loseContext();
      device = null;
    },
  };
}
