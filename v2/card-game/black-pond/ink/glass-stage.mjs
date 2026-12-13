import { guide } from "./glass-guide.mjs";
import { pond } from "./cast.mjs";
import { paint, paper } from "./painting.mjs";
import { rig } from "./rig.mjs";
import { pool } from "./lamp.mjs";
import { pose } from "./pose.mjs";
import { wide, close } from "./shore.mjs";
import { loadAcademy } from "./academy.mjs";
import { moment, choice, ending, touch } from "./glass-story.mjs";
import { ease, finding, keyShot, ripple, carryLight } from "./glass-light.mjs";

async function player(id) {
  const actor = pond.find((r) => r.id === id);
  const state = document.createElement("canvas");
  const render = rig(() => {}, state);
  await render.prepare(actor);
  return { actor, render, state };
}

function role(person, beat, time, clock, dt, shot, day, route) {
  const mara = person.actor.id === "mara";
  const speaking = beat.speaking && beat.who === person.actor.name;
  const phase = clock + (mara ? 2.1 : 0);
  const p = mara ? 1 : beat.progress;
  const smile = route === "high" ? 0.66 : 0.08 + 0.72 * ease(21.5, 25.3, time);
  const blink =
    1 - ease(0.014, 0.146, Math.abs(((phase + 1.25) % 3.93) - 1.83));
  const talk = speaking
    ? 0.38 + 0.21 * Math.cos(14 * phase) + 0.13 * Math.sin(22 * phase)
    : 0;
  const s = {
    ...pose(p),
    progress: p,
    actor: person.actor,
    dt,
    blink,
    smile,
    talk,
    shot,
    day,
    academy: mara,
    here: !mara,
    attic: false,
    pencil: false,
    yaw:
      (mara ? 0.018 : 0.59) +
      Math.sin(phase * 0.94) * 0.1 +
      (mara ? -0.18 : 0.28) * (ease(0, 0.72, beat.age) - 0.48),
    pitch:
      (mara && time < 11.8 ? -0.21 : 0.024) +
      0.038 * Math.sin(phase * 1.86) +
      (speaking ? 0.036 * Math.sin(phase * 8) : 0),
    look:
      (mara ? 0.28 : 0.72) +
      0.16 * Math.sin(phase * 1.6) +
      0.15 * Math.sin(phase * 3.1),
    sway: 0,
    weight: 0.97,
    finish: "trace",
    time: clock,
    motion: dt > 0,
    glow: mara ? 0.04 + 0.62 * day : 1,
  };
  s.mesh = person.render(s);
  return s;
}

function paintRole(ctx, w, h, art, s) {
  ctx.save();
  if (s.shot === "wide" || s.shot === "vista") wide(ctx, w, h, art, s);
  else close(ctx, w, h, art, s);
  ctx.restore();
}

function grade(ctx, w, h, grain) {
  ctx.save();
  const edge = ctx.createRadialGradient(
    w * 0.5,
    h * 0.43,
    h * 0.18,
    w * 0.5,
    h * 0.43,
    w * 0.64,
  );
  edge.addColorStop(0, "#110c2400");
  edge.addColorStop(1, "#10091c91");
  ctx.fillStyle = edge;
  ctx.fillRect(0, 0, w, h);
  ctx.globalCompositeOperation = "overlay";
  ctx.fillStyle = grain;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

function caption(ctx, w, h, beat) {
  ctx.save();
  ctx.scale(w / 1600, h / 900);
  const wash = ctx.createLinearGradient(0, 653, 0, 900);
  wash.addColorStop(0, "#070a1700");
  wash.addColorStop(1, "#040719ee");
  ctx.fillStyle = wash;
  ctx.fillRect(0, 653, 1600, 247);
  ctx.textAlign = "center";
  ctx.shadowColor = "#100b19";
  ctx.shadowBlur = 7;
  ctx.shadowOffsetY = 2;
  ctx.fillStyle = "#ffdb98";
  ctx.font = "bold 20px system-ui";
  ctx.fillText(beat.who.toUpperCase().split("").join("  "), 800, 764);
  ctx.fillStyle = "#fff5dc";
  ctx.font = "43px Georgia, serif";
  ctx.fillText(beat.text, 800, 826);
  ctx.restore();
}

export async function stage(canvas, source = (url) => url) {
  const image = new Image();
  image.src = source("../../assets/optimized/stage/png/pond.webp");
  const [vale, mara, academy, pip] = await Promise.all([
    player("vale"),
    player("mara"),
    loadAcademy(source),
    guide(),
    image.decode(),
  ]);
  const portal = document.createElement("canvas");
  portal.width = 282;
  portal.height = 564;
  const glass = portal.getContext("2d", { alpha: false });
  const art = { pond: paint(image, true), academy, portal };
  art.pond(false);
  academy.night(false);
  academy.day(false);
  const grain = paper();
  const ctx = canvas.getContext("2d", { alpha: false });
  ctx.lineJoin = ctx.lineCap = glass.lineJoin = glass.lineCap = "round";
  const w = canvas.width,
    h = canvas.height;
  return function paintFrame(time, route, clock, dt, waiting = false) {
    const beat = moment(time, route);
    const { place, camera, age } = beat;
    const low = route === "low",
      high = route === "high";
    const day = low ? 0.94 * ease(touch + 4.12, 24.76, time) : 0;
    const inPond = place === "pond";
    const shot = waiting ? "wide" : camera;
    const far = shot === "wide" || shot === "vista";
    const light = low ? ease(touch, 20.72, time) : 0;
    if (shot === "key") keyShot(ctx, w, h, academy, time, age, day);
    else {
      if (inPond && far) {
        const guest = role(mara, beat, time, clock, dt, "talk", day, route);
        paintRole(glass, portal.width, portal.height, art, guest);
      }
      const s = role(
        inPond ? vale : mara,
        beat,
        time,
        clock,
        dt,
        shot,
        day,
        route,
      );
      ctx.save();
      const zoom = 1 + (far ? 0.042 : 0.022) * ease(0, 4, age);
      ctx.translate(0.5 * w, 0.49 * h);
      ctx.scale(zoom, zoom);
      ctx.translate(-0.5 * w, -0.49 * h);
      paintRole(ctx, w, h, art, s);
      if (inPond && far) ripple(ctx, portal, w, h, clock, light);
      if (!inPond && far) {
        const z = shot === "vista" ? 1 : 1.1;
        const x = w * (0.5 + 0.19 * z),
          y = h * 0.9 - w * z * 0.032;
        pool(ctx, x, y, w * 0.18, h * 0.079, "#ffc96d", day * 0.45);
        finding(ctx, x, y, w * 0.00017, time, day);
      }
      ctx.restore();
    }
    if (high) {
      const flash = 1 - ease(ending + 0.28, ending + 2, time);
      pool(
        ctx,
        0.72 * w,
        h * 0.42,
        w * 0.69,
        h * 0.87,
        "#fff0bd",
        flash * 0.88,
      );
    }
    const flight =
      low && time >= 18.6 && time < 21 ? carryLight(ctx, w, h, time) : null;
    if (!waiting) pip?.(ctx, w, h, beat, time, clock, flight);
    canvas.dataset.pip = pip ? "ink" : "none";
    if (low) {
      const pulse =
        ease(20.23, 20.97, time) * (1 - ease(21, 21.67, time)) * 0.76;
      pool(ctx, 0.72 * w, h * 0.27, w * 0.76, h * 1.07, "#fff2c0", pulse);
    }
    grade(ctx, w, h, grain);
    if (beat.text && !waiting && time !== choice) caption(ctx, w, h, beat);
    canvas.dataset.paint = [vale, mara]
      .map((a) => a.state.dataset.renderer)
      .join("/");
    canvas.dataset.camera = shot;
    return beat;
  };
}
