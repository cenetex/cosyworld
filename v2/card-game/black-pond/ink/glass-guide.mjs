import { pen } from "./surface-ink.mjs";
import { resource } from "./rig.mjs";
import { ease } from "./glass-light.mjs";
import { pool } from "./lamp.mjs";

export async function guide() {
  const path = "assets/black-pond/cast/pip.glb";
  if (!globalThis.inkModels?.[path]) return;
  const layer = document.createElement("canvas");
  const gl = layer.getContext("webgl2", { alpha: true, antialias: false });
  if (!gl) return;
  try {
    const { spirit } = await import("./spirits.mjs");
    const bytes = await (await resource(path)).arrayBuffer();
    const pip = await spirit(gl, "moth", bytes, pen(gl));
    return function appear(ctx, w, h, beat, time, clock, flight) {
      if (gl.isContextLost()) return;
      const steps = beat.place === "steps";
      const intro = time < 6.6;
      const hand = beat.camera === "hand" && time > 15.28;
      if (!hand && !intro && !flight && !(steps && time >= 23.8 && time < 26.9))
        return;
      const wide = beat.camera === "wide";
      const u = flight?.u ?? 0;
      const enter = ease(0, 2.7, beat.age);
      const bob = 14 * Math.sin(clock * 3.3);
      const reach = ease(15.28, 16.89, time);
      const x = hand
        ? 1870 - 745 * reach
        : steps
          ? 1260 - 249 * enter
          : wide
            ? 891 + 14 * Math.sin(clock * 2)
            : 825 - 36 * enter;
      const y =
        (hand
          ? 211 + 258 * reach
          : steps
            ? 262 + 224 * enter
            : wide
              ? 321
              : 362 + 49 * enter) + bob;
      const size = hand
        ? 494
        : flight
          ? 165 - 88 * u
          : steps
            ? 148
            : wide
              ? 219
              : 166;
      const yaw = flight
        ? -0.64 + 1.56 * ease(0, 0.24, u)
        : -0.64 + 0.17 * Math.cos(clock * 2);
      const grip = pip.draw({
        width: 580,
        height: 580,
        time: clock,
        night: steps ? 0.08 : 0.84,
        yaw,
        speaking: hand || flight ? 0.18 : 0,
        weight: 1.12,
      });
      let left = x - size / 2,
        top = y - size / 2;
      if (flight) {
        left = flight.x - size * grip[0];
        top = flight.y - size * grip[1];
      }
      const cx = left + size / 2,
        cy = top + size / 2;
      ctx.save();
      ctx.scale(w / 1600, h / 900);
      if (flight) ctx.globalAlpha = 1 - ease(0.91, 1, u);
      pool(
        ctx,
        cx,
        cy,
        size * 0.71,
        size * 0.65,
        "#ffbd61",
        steps ? 0.15 : 0.31,
      );
      if (!steps && !hand && (flight || cy < 480)) {
        const surface = flight ? 747 - 333 * u : wide ? 534 : 548;
        ctx.save();
        ctx.globalAlpha *= flight ? 0.17 * ease(0.26, 0.48, u) : 0.16;
        ctx.translate(cx, surface);
        ctx.scale(1, -0.31);
        ctx.drawImage(layer, -size / 2, -size / 2, size, size);
        ctx.restore();
      }
      ctx.drawImage(layer, left, top, size, size);
      if (hand && time > 16.06) {
        const take = ease(16.06, 16.8, time);
        const sx = 818 + (left + size * grip[0] - 818) * take;
        const sy =
          610 +
          (top + size * grip[1] - 610) * take -
          51 * Math.sin(Math.PI * take);
        ctx.globalCompositeOperation = "screen";
        pool(ctx, sx, sy, 103, 100, "#ff9743", 0.72);
        pool(ctx, sx, sy, 33, 32, "#ffe79e", 1);
        pool(ctx, sx, sy, 9, 36, "#fff8d9", 0.92);
        pool(ctx, sx, sy, 31, 7, "#fff8d9", 0.89);
      }
      if (flight) pool(ctx, flight.x, flight.y, 28, 25, "#ffed94", 0.91);
      ctx.restore();
    };
  } catch (error) {
    console.warn("The lamp will travel alone.", error.message);
  }
}
