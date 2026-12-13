import { lamp, pool } from "./lamp.mjs";

const originals = new Map();
function portrait(id, refresh) {
  if (!originals.has(id)) {
    const image = new Image();
    image.onload = refresh;
    image.src = "../../assets/" + id + ".png";
    originals.set(id, image);
  }
  return originals.get(id);
}

export function study(s, refresh) {
  const pip = s.actor.id === "moth";
  return (ctx, w, h, hits, canvas, model) => {
    const face = s.shot === "face",
      mid = s.shot === "talk",
      hand = s.shot === "hand";
    const target = canvas ?? portrait(s.actor.id, refresh);
    const ratio = Math.min(1.65, 1536 / Math.max(w, h));
    let width = face ? w : Math.min(w, h * 1.15);
    const height = face ? h : h * (s.shot === "vista" ? 0.62 : 0.81);
    let x = face
      ? 0
      : Math.min(
          0.5 * w,
          Math.max(w * (s.academy ? 0.415 : 0.325), 0.4 * width),
        ) -
        0.5 * width;
    const y = face ? 0 : h * 0.906 - height;
    const [gx, gy] = model
      ? model.draw({
          ...s,
          speaking: Math.max(s.talk, 0.72 * s.lower * (1 - s.release)),
          night: 1 - s.glow,
          pitch: face || mid ? s.pitch : 0,
          width: Math.round(width * ratio),
          height: Math.round(height * ratio),
          yaw: face || mid ? s.yaw : 0.18,
        })
      : [pip ? 0.7 : 0.64, 0.47];
    if (!model) {
      if (!target.naturalWidth) return;
      width = (height * target.naturalWidth) / target.naturalHeight;
      x = (face || mid ? 0.5 : 0.35) * w - 0.5 * width;
    }
    const size = Math.min(height * 0.207, width * 0.22);
    const px = x + width * gx,
      py = y + height * (gy * (1 - s.lower) + s.lower * 0.96) - size * s.lower;
    ctx.save();
    if (hand || mid || (face && !model)) {
      const zoom = hand ? Math.min(3.3, h / (size * 1.65)) : mid ? 1.77 : 3.12;
      ctx.translate(w * 0.5, h * (hand ? 0.36 : mid ? 0.55 : 0.49));
      ctx.scale(zoom, zoom);
      ctx.translate(
        hand ? -px : -x - width * 0.5,
        hand ? -py : -y - height * (mid ? 0.33 : 0.21),
      );
    }
    if (hits) {
      const hit = hits.find((a) => a.action === "face");
      Object.assign(hit, {
        x: x + width * 0.5,
        y: y + height * 0.2,
        rx: height * 0.14,
        ry: height * 0.15,
      });
      if (s.here)
        hits.unshift({
          action: "carry",
          x: px,
          y: py + size * 0.5,
          rx: size * 0.47,
          ry: size * 0.55,
        });
      pool(
        ctx,
        x + width * 0.5,
        y + height * 0.973,
        height * 0.23,
        height * 0.035,
        "#120d23",
        0.78,
      );
    }
    ctx.drawImage(target, x, y, width, height);
    if (s.here && !face && s.finish !== "paths") {
      if (s.prop) ctx.drawImage(s.prop, px - size * 0.5, py, size, size);
      else lamp(ctx, px, py, size, s);
      pool(
        ctx,
        px,
        py + 0.62 * size,
        0.55 * size,
        0.53 * size,
        "#ffac45",
        0.47 * s.glow,
      );
    }
    ctx.restore();
  };
}
