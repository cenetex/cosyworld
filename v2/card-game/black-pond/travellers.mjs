import cast from "../shared-cast.json" with { type: "json" };
import { program } from "./light.mjs";
import { valeModel } from "./vale.mjs";

const get = (selector) => document.querySelector(selector);
const canvas = get("canvas"),
  status = get("output");
const zoom = get("#zoom"),
  play = get("#play"),
  walk = get("#walk");
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const swatches = {
  black: "#26222e",
  red: "#d53639",
  orange: "#ec802e",
  yellow: "#ffc844",
  green: "#7da04b",
  blue: "#3767ad",
  indigo: "#614e91",
  violet: "#b379bb",
};

function studio() {
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: true });
  if (!gl) throw Error("WebGL 2 unavailable");
  const u = program(gl);
  gl.enable(gl.DEPTH_TEST);
  const noModel = (value) => {
    zoom.disabled = play.disabled = walk.disabled = value;
  };
  noModel(true);
  gl.uniform1i(u.room, 2);
  gl.uniform4f(u.effect, 0, -1, 1, 1);
  gl.uniform1f(u.lit, 0.95);
  let model,
    loading,
    frame,
    drag,
    angle,
    elapsed = 0,
    previous,
    portrait = false,
    walking = false,
    playing = !reduced.matches;

  function draw(now) {
    frame = 0;
    if (!model) return;
    if (playing && previous != null) elapsed += (now - previous) / 1000;
    previous = now;
    const ratio = innerWidth / innerHeight;
    const density = Math.min(
      devicePixelRatio,
      2,
      2048 / Math.max(innerWidth, innerHeight),
    );
    const w = Math.round(innerWidth * density),
      h = Math.round(innerHeight * density);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      gl.viewport(0, 0, w, h);
    }
    const narrow = ratio <= 1;
    const floor =
      (get(narrow ? "div" : "footer").getBoundingClientRect().top - 14) /
      innerHeight;
    const top = narrow
      ? get("h2").getBoundingClientRect().bottom / innerHeight + 0.035
      : 0.056;
    const height = model.framing.height;
    const scale = Math.min(
      (floor - top) / (portrait ? 0.64 : height),
      ratio * (portrait ? 1.86 : 0.775),
    );
    const center = narrow ? 0.5 : portrait ? 0.65 : 0.626;
    const bottom = portrait
      ? top + height * scale
      : (floor + top + height * scale) / 2;
    const [x, y, z] = model.pose(elapsed, walking ? "Walk" : "Pond Idle");
    const c = Math.cos(angle),
      s = Math.sin(angle);
    gl.uniform3f(u.lamp, x * c + z * s, y, z * c - x * s);
    gl.uniform4f(u.view, scale, ratio, center, bottom);
    gl.uniform4f(u.propView, scale, angle, center, bottom);
    gl.uniform1f(u.turn, angle);
    gl.uniform1f(u.time, elapsed);
    gl.uniformMatrix4fv(u.bones, false, model.skin);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.uniform1i(u.part, -1);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    model.draw(u.part, true);
    if (playing) request();
  }
  function request() {
    if (!frame && !gl.isContextLost()) frame = requestAnimationFrame(draw);
  }
  function controls() {
    play.textContent = playing ? "Pause" : "Play";
    zoom.textContent = portrait ? "Full figure" : "Portrait";
    zoom.setAttribute("aria-pressed", portrait);
    walk.setAttribute("aria-pressed", walking);
    walk.hidden = !model?.clips.has("Walk");
    previous = null;
    request();
  }
  async function choose(actor) {
    loading?.abort();
    const job = (loading = new AbortController());
    status.removeAttribute("data-ready");
    status.textContent = "Arriving…";
    try {
      const response = await fetch(
        "../assets/black-pond/" + actor.id + ".glb",
        { signal: job.signal },
      );
      if (!response.ok) throw Error("Missing model");
      const data = await response.arrayBuffer();
      if (job.signal.aborted) return;
      const next = valeModel(gl, data);
      model?.dispose();
      model = next;
      noModel(false);
      angle = model.framing.turn;
      drag = null;
      elapsed = 0;
      walking = false;
      get("small").textContent =
        `Traveller ${String(cast.avatars.indexOf(actor) + 1).padStart(2, "0")} / ${String(cast.avatars.length).padStart(2, "0")}`;
      get("h1").textContent = actor.name;
      get("h2").textContent = actor.title;
      get("p").textContent = actor.text;
      for (const button of get("nav").children)
        button.setAttribute("aria-pressed", button.value === actor.id);
      status.textContent = "Drag to turn · Arrow keys to rotate";
      status.dataset.ready = "";
      controls();
    } catch (error) {
      if (job.signal.aborted) return;
      console.error(error);
      status.textContent =
        "Could not load " + actor.name + ". Select a traveller to retry.";
    }
  }
  for (const actor of cast.avatars) {
    const button = document.createElement("button");
    button.value = actor.id;
    button.textContent = actor.name;
    button.style.setProperty("--tone", swatches[actor.color]);
    button.onclick = () => choose(actor);
    get("nav").append(button);
  }
  play.onclick = () => {
    playing = !playing;
    controls();
  };
  walk.onclick = () => {
    walking = !walking;
    elapsed = 0;
    if (walking) playing = true;
    controls();
  };
  zoom.onclick = () => {
    portrait = !portrait;
    controls();
  };
  canvas.onpointerdown = (e) => {
    if (!model) return;
    drag = { x: e.clientX, angle };
    canvas.setPointerCapture(e.pointerId);
  };
  canvas.onpointermove = (e) => {
    if (drag) {
      angle = drag.angle + ((e.clientX - drag.x) * 6) / innerWidth;
      request();
    }
  };
  canvas.onlostpointercapture = () => {
    drag = null;
  };
  canvas.onkeydown = (e) => {
    if (!model) return;
    if (e.key === "Home") angle = model.framing.turn;
    if (e.key === "ArrowLeft" || e.key === "ArrowRight")
      angle += e.key === "ArrowLeft" ? -0.16 : 0.16;
    request();
  };
  reduced.onchange = () => {
    playing = !reduced.matches;
    controls();
  };
  window.addEventListener("resize", request);
  canvas.addEventListener("webglcontextlost", (e) => e.preventDefault());
  canvas.addEventListener("webglcontextrestored", () => location.reload());
  choose(
    cast.avatars.find((actor) => actor.id === location.hash.slice(1)) ??
      cast.avatars[0],
  );
}

try {
  studio();
} catch (error) {
  console.error(error);
  status.textContent = "Enable WebGL 2 and reload to view the travellers.";
  get("div").hidden = true;
}
