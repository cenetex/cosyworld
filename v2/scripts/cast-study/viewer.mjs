import { createPortrait } from "../../card-game/shore-actor-render.mjs";
import { mountFigure, sculpted } from "../../card-game/black-pond/ink/stage-figures.mjs";

const { groups, names, models } = globalThis.stageStudy;
const $ = (id) => document.getElementById(id);
const canvas = $("actor");
const gl = canvas.getContext("webgl2", { alpha: true, antialias: false, preserveDrawingBuffer: true });
const device = { gl };
const select = $("cast"),
  poses = $("poses");
const list = Object.values(groups).flat();
for (const [label, ids] of Object.entries(groups)) {
  const group = document.createElement("optgroup");
  group.label = label;
  for (const id of ids) group.append(new Option(names[id], id));
  select.append(group);
}
let generation = 0,
  drawable,
  angle = 0.23,
  seconds = 0,
  last = 0;
let playing = !matchMedia("(prefers-reduced-motion: reduce)").matches;
function draw() {
  if (!drawable) return;
  const id = select.value,
    pose = poses.value;
  if (sculpted(id)) {
    drawable.draw({
      time: seconds,
      motion: playing,
      facing: "right",
      night: false,
      yaw: angle,
      width: canvas.width,
      height: canvas.height,
    });
  } else {
    const spirit = id === "keeper" || id === "moth";
    const clip =
      pose === "Idle" ? (spirit ? "Idle" : "Ground Idle") : pose === "Walk" && !spirit ? "Walk Empty" : pose;
    drawable({
      name: clip,
      time: seconds,
      now: seconds * 1000,
      reduced: !playing,
      framing: pose === "Sleep" ? 0.88 : 0.8,
      turn: angle,
      lamp: false,
      lit: false,
      night: false,
    });
  }
  if (gl.getError() !== gl.NO_ERROR) throw Error("The graphics driver could not draw " + names[id]);
}
function loop(now) {
  if (playing && drawable && now - last >= 1000 / 24) {
    seconds += Math.min(0.08, (now - last) / 1000);
    last = now;
    draw();
  }
  requestAnimationFrame(loop);
}
async function open(reset = true) {
  const id = select.value,
    token = ++generation;
  const built = sculpted(id);
  const group = select.selectedOptions[0].parentElement.label;
  $("group").textContent = group;
  $("name").textContent = names[id];
  poses.querySelector('[value="Walk"]').textContent = id === "ada" ? "Rolling" : "Walking";
  $("folio").textContent = list.indexOf(id) + 1 + " / " + list.length;
  for (const option of poses.options) option.disabled = built && !["Sleep", "Idle"].includes(option.value);
  if (poses.selectedOptions[0].disabled) poses.value = "Idle";
  if (reset) angle = built ? 0.54 : 0.23;
  seconds = 0;
  $("angle").value = angle;
  canvas.removeAttribute("data-loaded");
  if (drawable) drawable.dispose();
  drawable = null;
  try {
    if (!gl) throw Error("This study needs WebGL 2. Open it in a current desktop browser.");
    const rest = poses.value === "Sleep" ? "Sleep" : null;
    let next;
    if (built) next = mountFigure(device, { id, rest });
    else {
      const raw = Uint8Array.from(atob(models[id]), (c) => c.charCodeAt(0));
      const stream = new Response(raw).body.pipeThrough(new DecompressionStream("deflate"));
      const bytes = await new Response(stream).arrayBuffer();
      if (generation !== token) return;
      next = await createPortrait(gl, id, bytes);
    }
    if (generation !== token) {
      next.dispose();
      return;
    }
    drawable = next;
    draw();
    $("error").hidden = true;
    canvas.dataset.loaded = id;
    canvas.dataset.pose = poses.value;
  } catch (e) {
    $("error").textContent = e.message;
    $("error").hidden = false;
    drawable?.dispose();
    drawable = null;
  }
}
function step(delta) {
  select.selectedIndex = (select.selectedIndex + delta + list.length) % list.length;
  open();
}
$("before").onclick = () => step(-1);
$("after").onclick = () => step(1);
select.onchange = () => open();
poses.onchange = () => open(false);
function toggle() {
  $("play").textContent = playing ? "Pause" : "Play";
  $("play").setAttribute("aria-pressed", String(playing));
}
$("play").onclick = () => {
  playing = !playing;
  toggle();
  draw();
};
$("angle").oninput = (e) => {
  angle = +e.target.value;
  draw();
};
let grabbed;
canvas.onpointerdown = (e) => {
  canvas.setPointerCapture(e.pointerId);
  grabbed = e.clientX;
};
canvas.onpointermove = (e) => {
  if (!canvas.hasPointerCapture(e.pointerId)) return;
  angle += (5 * (e.clientX - grabbed)) / canvas.clientWidth;
  grabbed = e.clientX;
  angle = Math.atan2(Math.sin(angle), Math.cos(angle));
  $("angle").value = angle;
  draw();
};
document.onkeydown = (e) => {
  if (e.target.matches("select,input") || e.altKey || e.metaKey || e.ctrlKey) return;
  if (e.key === "ArrowLeft") step(-1);
  if (e.key === "ArrowRight") step(1);
};
toggle();
open();
requestAnimationFrame(loop);
