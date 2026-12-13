import { loadAcademy } from "./academy.mjs";
import { studioPond } from "./pond-scene.mjs";
import { rig } from "./rig.mjs";
import { director } from "./studio.mjs";
import { passage, stranded } from "../route.mjs";
import {
  start,
  porchLine,
  shared,
  command,
  seconds,
  pose,
  present,
  shot,
  tick,
  seek,
} from "./pose.mjs";
import { paint, paper } from "./painting.mjs";
import { wide, close } from "./shore.mjs";

const get = (s) => document.querySelector(s);
const canvas = get("canvas"),
  ctx = canvas.getContext("2d", { alpha: false });
const buttons = [...document.querySelectorAll("[data-camera]")];
const s = start();
const explore = get("#explore");
const drawPond = studioPond(canvas, request);
function focusOn(key) {
  s.camera = key;
  labels();
  request();
}
explore.onchange = () => focusOn(explore.value || "wide");
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const timeline = get("#time"),
  status = get("output");
const music = new Audio();
const grain = paper();
let art,
  last = 0,
  time = 0,
  requested = 0,
  hits = [];
function hit(e) {
  if (s.playing || s.cross || !art) return;
  if (!["wide", "vista"].includes(shot(s))) return buttons[0];
  for (const { action, x, y, rx, ry } of hits) {
    if (Math.hypot((e.offsetX - x) / rx, (e.offsetY - y) / ry) > 1) continue;
    if (["oil", "cloth", "glass"].includes(action))
      return { click: () => focusOn(action) };
    const el =
      action === "face" ? get('[data-camera="face"]') : get("#" + action);
    if (!el.disabled) return el;
  }
}
canvas.onpointermove = (e) =>
  (canvas.style.cursor = hit(e) ? "pointer" : "default");
canvas.onclick = (e) => hit(e)?.click();
function request() {
  if (!requested && art) requested = requestAnimationFrame(draw);
}
function describe() {
  if (s.academy) return porchLine(s);
  const lost = stranded(s.world),
    outside = s.world.room === "pond";
  if (s.cross) return "Through the looking glass…";
  if (lost) return "The Lamp is still in the attic.";
  if (!present(s)) return "Across the water, a flame still burns.";
  if (s.p > 0 && s.p < 1) return "";
  if (!passage(s.world))
    return outside
      ? "Light the Lamp to reveal the attic."
      : "Douse the Lamp to find the pond.";
  return outside
    ? s.p === 1
      ? "The Lamp stays on the bank. The way is open."
      : "An attic glows in the glass."
    : "The pond is waiting on the other side.";
}

function labels() {
  const here = present(s);
  get("#place").disabled = !!s.cross;
  canvas.dataset.place = s.world.room;
  get("#place span").textContent = s.academy ? "Back" : "Socrates’ Porch";
  const room = s.academy
    ? "Socrates’ Porch"
    : s.world.room === "pond"
      ? "Black Pond"
      : "Mirror Attic";
  const lost = stranded(s.world);
  get("h1").textContent = room;
  const title = s.playing ? "Pause" : "Play";
  get("#play").setAttribute("aria-label", title);
  get("#glyph").setAttribute(
    "d",
    s.playing ? "M6 4H10V20H6Z M14 4H18V20H14Z" : "M7 4L20 12L7 20Z",
  );
  get("#carry span").textContent =
    s.world.lamp === "hand" ? "Set down" : "Pick up";
  get("#flame span").textContent = s.world.lit && here ? "Douse" : "Light";
  get("#cross span").textContent = s.academy
    ? shared(s)
      ? "Replay"
      : "Listen"
    : lost
      ? "Start over"
      : s.world.room === "pond"
        ? "Enter mirror"
        : "Return";
  get("#carry").disabled = !here || !!s.cross || s.playing;
  get("#flame").disabled =
    get("#play").disabled =
    timeline.disabled =
      !here || !!s.cross;
  get("#cross").disabled =
    !!s.cross ||
    s.playing ||
    (s.p > 0 && s.p < 1) ||
    (!s.academy && !passage(s.world) && !lost);
  for (const b of buttons) {
    b.disabled = !!s.cross || !here;
    b.setAttribute("aria-pressed", String(s.camera === b.dataset.camera));
  }
  const desc = describe();
  if (status.textContent !== desc) status.textContent = desc;
  canvas.dataset.shot = shot(s);
  explore.value = ["lamp", "oil", "cloth", "glass"].includes(s.camera)
    ? s.camera
    : "";
  canvas.setAttribute(
    "aria-label",
    room +
      " · " +
      shot(s) +
      " · " +
      (here
        ? s.world.lamp === "hand"
          ? (s.actor?.name || "Vale") + " holds the Lamp"
          : "The Lamp rests on the ground"
        : (s.actor?.name || "Vale") + " is alone"),
  );
}

function draw(now) {
  requested = 0;
  if (last && now - last < 30 && !reduced.matches) {
    request();
    return;
  }
  const dt = last ? Math.min((now - last) / 1000, 0.08) : 0;
  last = now;
  const before = [s.playing, shot(s), s.world, Boolean(s.cross)];
  tick(s, dt);
  if (s.academy && reduced.matches) s.day = Number(shared(s));
  if (!reduced.matches) time += dt;
  if (
    before[0] !== s.playing ||
    before[1] !== shot(s) ||
    before[2] !== s.world ||
    before[3] !== Boolean(s.cross)
  )
    labels();
  const w = canvas.clientWidth,
    h = canvas.clientHeight;
  if (!w || !h) {
    request();
    return;
  }
  const density = Math.min(devicePixelRatio, 2, 2100 / Math.max(w, h));
  const width = Math.round(w * density),
    height = Math.round(h * density);
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
  ctx.save();
  ctx.setTransform(width / w, 0, 0, height / h, 0, 0);
  ctx.lineJoin = ctx.lineCap = "round";
  const blink = Math.max(0, 1 - Math.abs((time % 4.3) - 3.85) / 0.128);
  const params = {
    ...pose(s.p),
    ...acting(time, reduced.matches, dt),
    motion: !reduced.matches,
    dt,
    progress: s.p,
    actor: s.actor,
    time,
    blink,
    glow: s.glow,
    pencil: s.pencil,
    attic: s.world.room === "attic",
    academy: s.academy,
    day: s.day,
    shot: shot(s),
    cross: s.cross,
    here: present(s),
  };
  if (s.p < 0.05)
    params.look =
      (0.75 + 0.22 * Math.sin(time * 0.68)) * Math.max(0, 1 - 20 * s.p);
  if (s.academy && s.speaking > 0 && !reduced.matches && !s.playing) {
    params.talk = Math.max(
      params.talk,
      0.38 + 0.24 * Math.sin(time * 13) + 0.13 * Math.cos(time * 17),
    );
  }
  params.mesh = renderModel(params);
  ctx.pencil = s.pencil;
  const pondHits = drawPond(ctx, w, h, params);
  explore.hidden = !pondHits || !!s.cross || !params.here;
  if (pondHits) hits = pondHits;
  else if (
    ["wide", "vista", "lamp", "oil", "cloth", "glass"].includes(params.shot)
  )
    hits = wide(ctx, w, h, art, params);
  else close(ctx, w, h, art, params);
  ctx.restore();
  ctx.save();
  ctx.globalCompositeOperation = "overlay";
  ctx.fillStyle = grain;
  ctx.fillRect(0, 0, width, height);
  ctx.restore();
  if (s.cross) {
    ctx.fillStyle =
      "rgba(248,224,175," +
      Math.pow(Math.sin((s.cross * Math.PI) / 1.2), 5) +
      ")";
    ctx.fillRect(0, 0, width, height);
  }
  timeline.value = Math.round(s.p * 1000);
  timeline.style.setProperty("--t", s.p * 100 + "%");
  get("#counter").textContent = (s.p * seconds).toFixed(1) + " / " + seconds;
  if (
    !reduced.matches ||
    s.playing ||
    s.cross ||
    (s.academy && s.day !== Number(shared(s))) ||
    s.glow !== Number(s.world.lit && present(s))
  )
    request();
  else last = 0;
}

function action(id) {
  command(s, id, reduced.matches);
  labels();
  request();
}
for (const id of ["cross", "carry", "play", "flame"])
  get("#" + id).onclick = () => action(id);
for (const b of buttons) b.onclick = () => focusOn(b.dataset.camera);
timeline.oninput = () => {
  s.playing = false;
  seek(s, Number(timeline.value) / 1000);
  if (s.p > 0 && s.p < 1) s.target = 1;
  labels();
  request();
};
get("#pencil").onclick = () => {
  s.pencil = !s.pencil;
  get("#pencil").setAttribute("aria-pressed", String(s.pencil));
  request();
};
document.addEventListener("fullscreenchange", () =>
  get("#screen").setAttribute(
    "aria-label",
    document.fullscreenElement ? "Exit fullscreen" : "Fullscreen",
  ),
);
get("#screen").hidden = !document.fullscreenEnabled;
get("#screen").onclick = async () => {
  if (document.fullscreenElement) await document.exitFullscreen();
  else await document.documentElement.requestFullscreen();
};
music.loop = true;
music.volume = 0.35;
get("#music").onclick = async () => {
  if (!music.src) music.src = "../../assets/music/pond-1.mp3";
  try {
    if (music.paused) await music.play();
    else music.pause();
    get("#music").setAttribute("aria-pressed", String(!music.paused));
    get("#music").setAttribute(
      "aria-label",
      music.paused ? "Play Quiet Night" : "Pause Quiet Night",
    );
  } catch {
    status.textContent = "Music unavailable.";
  }
};
window.addEventListener("keydown", (e) => {
  if (
    e.target.closest("button,input,select") ||
    e.metaKey ||
    e.ctrlKey ||
    e.altKey
  )
    return;
  if (e.code === "Space") {
    e.preventDefault();
    action("play");
  }
  if (/^[1-6]$/.test(e.key)) {
    const name = ["auto", "wide", "hand", "face", "vista", "talk"][
      Number(e.key) - 1
    ];
    get('[data-camera="' + name + '"]').click();
  }
});
window.addEventListener("resize", request);
new ResizeObserver(request).observe(canvas);
reduced.addEventListener("change", request);
async function load(url, pond = false) {
  const image = new Image();
  image.src = url;
  await image.decode();
  return paint(image, pond);
}
async function init() {
  const [academy, pond, attic, dark] = await Promise.all([
    loadAcademy(),
    load("../../assets/optimized/stage/png/pond.webp", true),
    load("../../assets/attic/attic-lit.webp"),
    load("../../assets/attic/attic-doused.webp"),
  ]);
  art = { pond, attic, dark, academy };
  labels();
  request();
}
const renderModel = rig(request);
const acting = director(s, () => {
  labels();
  request();
});
init().catch((error) => {
  console.error(error);
  status.textContent = "The paintings could not be loaded.";
});
