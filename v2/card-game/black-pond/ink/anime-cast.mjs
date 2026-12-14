import { pond } from "./cast.mjs";
import { castBody, bust } from "./model.mjs";
import { lamp, pool } from "./lamp.mjs";
import { pose } from "./pose.mjs";

const actors = new Map(pond.map(actor => [actor.id, actor]));
const cues = {
  calm: [0.12, 0, 0],
  wonder: [0.24, 0.7, 0.084],
  joy: [0.96, 0.5, 0.034],
  sad: [0, 0.23, -0.18],
  resolve: [0, 0, -0.062],
};
const clamp = (v, low = 0, high = 1) => Math.max(low, Math.min(high, v));

export function actorCue({
  id, time = 0, turn = 0, look = 0, gesture = 0, pitch = 0, talk = 0, blink,
  weight = 1, progress, light = "dusk", emotion = "calm", shot = "talk",
  finish = "trace", zoom = 1, facing = 1, x = 0.5,
}) {
  const actor = actors.get(id);
  if (!actor) throw RangeError("Unknown traveller " + id);
  const t = Math.max(0, time);
  const phase = t * 1.8 + id.charCodeAt(0);
  const age = (t + id.charCodeAt(1) / 11) % 3.69;
  const [smile, accent, lift] = cues[emotion] ?? cues.calm;
  const p = clamp(progress ?? 1);
  return {
    ...pose(p), actor, time: t, here: progress != null, progress: p,
    shot, finish, x, facing: facing < 0 ? -1 : 1,
    weight: clamp(weight, 0.5, 2), zoom: clamp(zoom, 1, 1.2),
    glow: light === "night" ? 0.35 : light === "dawn" ? 0.95 : 0.75,
    blink: clamp(blink ?? 1 - Math.abs(age - 1.25) / 0.096),
    smile, accent, gesture: clamp(gesture), talk: clamp(talk),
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
      const k = h * s.zoom / 462;
      ctx.translate(-385 * k, 0.46 * h - 204 * k);
      ctx.scale(k, k);
      bust(ctx, s.actor, s);
    } else {
      const wide = s.shot === "wide";
      const k = wide ? h * (1 + 0.35 * (s.zoom - 1)) / 564 : h * s.zoom / 238;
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

export function createCast() {
  let closed = false;
  return {
    async prepare(ids) {
      if (closed) throw Error("Cast disposed");
      for (const id of ids) if (!actors.has(id)) throw RangeError("Unknown traveller " + id);
    },
    draw(ctx, settings) {
      if (closed) throw Error("Cast disposed");
      const { width, height } = settings;
      const s = actorCue(settings);
      ctx.save();
      try {
        ctx.translate(s.x * width, 0);
        ctx.scale(s.facing, 1);
        illustrate(ctx, height, s);
        return "canvas";
      } finally {
        ctx.restore();
      }
    },
    dispose() { closed = true; },
  };
}
