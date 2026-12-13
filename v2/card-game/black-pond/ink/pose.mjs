import { act, arrival, passage, stranded } from "../route.mjs";
import { smooth } from "../sequence.mjs";

export const seconds = 4.6;
export const groundCue = 0.42;
export const frame = (p) =>
  p < 0.185 || p >= 0.91 ? "wide" : p < 0.64 ? "hand" : "face";
export function pose(p) {
  return {
    lower: smooth((p - 0.025) / 0.355),
    release: smooth((p - groundCue) / 0.26),
    look: smooth((p - 0.695) / 0.12),
  };
}

export function start() {
  return {
    world: arrival(),
    p: 0,
    target: 0,
    glow: 1,
    playing: false,
    camera: "auto",
    pencil: false,
    cross: 0,
    academy: false,
    asked: false,
    day: 0,
    speaking: 0,
  };
}

export function seek(s, p) {
  if (s.cross || !present(s)) return;
  s.p = Math.min(1, Math.max(p, 0));
  const grounded = s.world.lamp !== "hand";
  const onBank = s.p >= groundCue;
  if (grounded !== onBank) s.world = act(s.world, "carry");
  if (s.p === 0 || s.p === 1) {
    s.playing = false;
    s.target = s.p;
  }
}

export function present(s) {
  return s.world.lamp === "hand" || s.world.lamp === s.world.room;
}
export function shot(s) {
  if (s.cross || !present(s)) return "wide";
  if (s.camera !== "auto") return s.camera;
  if (s.academy && !s.playing) {
    if (s.p === 0) return s.asked ? "talk" : "vista";
    if (s.p === 1) return shared(s) ? "wide" : "talk";
  }
  return frame(s.p);
}

export function shared(s) {
  return s.academy && s.p === 1 && s.world.lit && s.world.lamp === "academy";
}

export function porchLine(s) {
  if (s.p > 0 && s.p < 1) return "";
  if (shared(s))
    return "“Now anyone on the steps can see. Who owns the light?”";
  if (!s.world.lit) return "“We’ve shared the dark. Can we share the light?”";
  if (s.asked)
    return "“Two travellers need light. One lamp. Where would you put it?”";
  return "Footsteps on the stairs. A traveller is climbing in the dark.";
}

export function command(s, key, reduced = false) {
  if (s.cross) return;
  if (key === "carry" && present(s)) {
    s.target = s.p >= groundCue ? 0 : 1;
    s.playing = true;
    if (reduced) seek(s, s.target);
  }
  if (key === "play" && present(s)) {
    if (s.p === 0 || s.p === 1) s.target = 1 - s.p;
    s.playing = !s.playing;
  }
  if (key === "flame") s.world = act(s.world, "flame");
  if (s.academy) {
    if (key === "cross" && !s.playing) {
      if (shared(s)) {
        Object.assign(s, start(), {
          world: { ...arrival(), room: "academy" },
          academy: true,
          pencil: s.pencil,
        });
      } else {
        s.asked = true;
        s.camera = "auto";
        s.speaking = reduced ? 0 : 3.4;
      }
    }
    if (key === "flame" || key === "carry") s.asked = true;
    if (reduced) {
      s.glow = Number(s.world.lit);
      s.day = Number(shared(s));
    }
    return;
  }
  if (key === "cross" && !s.playing && (s.p === 1 || s.p === 0)) {
    if (stranded(s.world)) Object.assign(s, start(), { pencil: s.pencil });
    else if (passage(s.world)) {
      s.camera = "auto";
      if (reduced) s.world = act(s.world, "cross");
      else s.cross = 1.2;
    }
  }
  if (reduced) s.glow = Number(s.world.lit && present(s));
}

export function tick(s, dt) {
  if (s.playing && dt > 0) seek(s, s.p + (s.target === 1 ? dt : -dt) / seconds);
  if (s.cross) {
    const was = s.cross;
    s.cross = Math.max(0, s.cross - dt);
    if (was > 0.6 && s.cross <= 0.6) {
      s.world = act(s.world, "cross");
      s.glow = Number(s.world.lit && present(s));
    }
  }
  if (s.academy) {
    s.speaking = Math.max(0, s.speaking - dt);
    const daylight = Number(shared(s)) - s.day;
    s.day += Math.sign(daylight) * Math.min(Math.abs(daylight), dt * 0.69);
  }
  const diff = Number(s.world.lit && present(s)) - s.glow;
  s.glow += Math.sign(diff) * Math.min(Math.abs(diff), dt * 3.9);
}
