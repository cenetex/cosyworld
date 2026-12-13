import { stage } from "./glass-stage.mjs";
import { menu } from "./glass-menu.mjs";
import { advance, choice, ending } from "./glass-story.mjs";
const el = (id) => document.getElementById(id);
const canvas = el("view");
const files = globalThis.glassFiles || {};
const source = (path) => files[path] || path;
const score = new Audio(source("../../assets/music/pond-1.mp3"));
score.volume = 0.42;
score.loop = true;
let mode = "intro",
  over = "",
  route = null,
  time = 0,
  last = 0,
  clock = 0,
  paint,
  timeout;
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
function sound() {
  if (
    score.muted ||
    mode === "end" ||
    mode === "paused" ||
    mode === "intro" ||
    document.hidden
  )
    score.pause();
  else
    score.play().catch(() => {
      score.muted = true;
      icon();
    });
}
function icon() {
  el("waves").setAttribute(
    "d",
    score.muted
      ? "M17 9L22 15M17 15L22 9"
      : "M16 8Q20 12 16 16M19 5Q26 12 19 19",
  );
  el("sound").setAttribute(
    "aria-label",
    score.muted ? "Enable music" : "Mute music",
  );
}
function controls() {
  const pause = mode === "paused";
  el("start").hidden = mode !== "intro" && mode !== "end";
  el("start").setAttribute(
    "aria-label",
    mode === "end" ? "Play again" : "Play Across the Glass",
  );
  el("low").hidden = el("high").hidden = mode !== "choose";
  el("pause").hidden = mode !== "playing" && !pause;
  el("restart").hidden = mode === "intro";
  el("pause").setAttribute("aria-label", pause ? "Resume" : "Pause");
  el("pause")
    .querySelector("path")
    .setAttribute("d", pause ? "M7 4V20L19 12Z" : "M8 5V19M16 5V19");
  over = "";
  sound();
}
function go(id) {
  if (!paint) return;
  if (id === "start" || id === "restart") {
    route = null;
    time = 0;
    clock = 0;
    score.currentTime = 0;
  } else if (id === "low" || id === "high") {
    route = id;
    time = id === "low" ? choice : ending;
  }
  mode = "playing";
  show();
  controls();
}
function draw(now) {
  requestAnimationFrame(draw);
  if (document.hidden || now - last < 32) return;
  const dt = last ? Math.min(0.1, (now - last) / 1000) : 0;
  last = now;
  if (mode === "paused" && canvas.dataset.mode === "paused") return;
  if (mode === "playing") {
    time = advance(time, dt, route);
    score.volume =
      route === "low" ? 0.42 * Math.min(1, (ending - time) / 2) : 0.42;
    if (time === choice && route !== "low") {
      mode = "choose";
      route = null;
      controls();
    } else if (time === ending && route === "low") {
      mode = "end";
      controls();
    }
  }
  const animate = mode === "playing" || (!reduced.matches && mode !== "paused");
  if (animate) clock += dt;
  const beat = paint(
    time,
    route,
    clock,
    animate ? dt : 0,
    mode === "choose" || mode === "intro",
  );
  menu(canvas.getContext("2d"), mode, over, clock);
  const line =
    mode === "choose"
      ? "Choose where the light falls"
      : beat.text
        ? beat.who + " — " + beat.text
        : "";
  if (el("live").textContent !== line) el("live").textContent = line;
  canvas.dataset.mode = mode;
}
for (const id of ["high", "low", "start", "restart"]) {
  const b = el(id);
  b.onclick = () => go(id);
  b.onfocus = b.onpointerenter = () => {
    over = id;
  };
  b.onblur = b.onpointerleave = () => {
    over = "";
  };
}
el("sound").onclick = () => {
  score.muted = !score.muted;
  icon();
  sound();
};
el("pause").onclick = () => {
  mode = mode === "paused" ? "playing" : "paused";
  controls();
};
el("full").hidden = !document.fullscreenEnabled;
el("full").onclick = () =>
  document.fullscreenElement
    ? document.exitFullscreen()
    : document.documentElement.requestFullscreen();
document.onvisibilitychange = () => {
  last = 0;
  sound();
};
function show() {
  el("controls").classList.remove("idle");
  clearTimeout(timeout);
  timeout = setTimeout(() => {
    if (mode === "playing") el("controls").classList.add("idle");
  }, 1800);
}
document.addEventListener("pointermove", show);
document.addEventListener("pointerdown", show);
document.addEventListener("keydown", (e) => {
  show();
  if (e.key !== " " || document.activeElement?.tagName === "BUTTON") return;
  e.preventDefault();
  if (!el("start").hidden) go("start");
  else if (!el("pause").hidden) el("pause").click();
});
stage(canvas, source)
  .then((render) => {
    paint = render;
    controls();
    el("notice").hidden = true;
    requestAnimationFrame(draw);
  })
  .catch((err) => {
    console.error(err);
    el("notice").textContent =
      "The scene could not load. Please reopen this page.";
  });
