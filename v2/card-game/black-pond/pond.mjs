import { act, arrival, passage, stranded } from "./route.mjs";
import { vertex, fragment } from "./light.mjs";
import { valeModel } from "./vale.mjs";

const get = (selector) => document.querySelector(selector);
const canvas = get("canvas"),
  flame = get("#flame"),
  carry = get("#carry"),
  cross = get("#cross");
const output = get("output"),
  sound = get("#sound"),
  zoom = get("#zoom");
const motion = matchMedia("(prefers-reduced-motion: reduce)");
const music = new Audio();
music.loop = true;
music.volume = 0.4;
sound.onclick = async () => {
  if (!music.src) music.src = "../assets/music-stream/pond-1.mp3";
  if (music.paused) {
    try {
      await music.play();
    } catch {
      output.textContent = "Music unavailable.";
    }
  } else music.pause();
  sound.setAttribute("aria-pressed", String(!music.paused));
  sound.setAttribute(
    "aria-label",
    music.paused ? "Play Quiet Night" : "Pause Quiet Night",
  );
};

function program(gl) {
  const pipeline = gl.createProgram();
  for (const [kind, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ]) {
    const shader = gl.createShader(kind);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
      throw Error(gl.getShaderInfoLog(shader));
    gl.attachShader(pipeline, shader);
  }
  gl.linkProgram(pipeline);
  if (!gl.getProgramParameter(pipeline, gl.LINK_STATUS))
    throw Error(gl.getProgramInfoLog(pipeline));
  gl.useProgram(pipeline);
  return Object.fromEntries(
    Array.from(
      { length: gl.getProgramParameter(pipeline, gl.ACTIVE_UNIFORMS) },
      (_, i) => {
        const { name } = gl.getActiveUniform(pipeline, i);
        return [name.split("[")[0], gl.getUniformLocation(pipeline, name)];
      },
    ),
  );
}

async function start() {
  const gl = canvas.getContext("webgl2", { antialias: true, alpha: false });
  if (!gl) throw Error("WebGL 2 unavailable");
  const u = program(gl);
  async function texture(file) {
    const image = new Image();
    image.src = "../assets/" + file;
    await image.decode();
    const id = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, id);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    gl.generateMipmap(gl.TEXTURE_2D);
    return id;
  }
  const [model, pond, attic, dark] = await Promise.all([
    fetch("../assets/black-pond/vale.glb")
      .then((r) => r.arrayBuffer())
      .then((data) => valeModel(gl, data)),
    texture("optimized/stage/png/pond.webp"),
    texture("attic/attic-lit.webp"),
    texture("attic/attic-doused.webp"),
  ]);
  gl.uniform1i(u.beyond, 1);
  gl.enable(gl.DEPTH_TEST);
  let mirror,
    handle,
    state = arrival(),
    angle = 0.11,
    portrait = false,
    refresh = 0,
    press,
    ripple = [0, 0],
    at = -1000;
  function draw(now) {
    refresh = 0;
    const t = motion.matches ? 0 : now / 1000;
    const ratio = innerWidth / innerHeight,
      density = Math.min(
        devicePixelRatio,
        2,
        1700 / Math.max(innerWidth, innerHeight),
      );
    const w = Math.round(innerWidth * density),
      h = Math.round(innerHeight * density);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      gl.viewport(0, 0, w, h);
    }
    const inside = state.room === "attic",
      held = state.lamp === "hand",
      present = held || state.room === state.lamp;
    const lit = present && state.lit;
    const margin = innerHeight < 560 ? 0.135 : ratio < 0.95 ? 0.157 : 0.104;
    const available =
      (1 - margin - (get("footer").offsetHeight + 12) / innerHeight - 0.041) /
      1.79;
    const scale = Math.min(
      portrait ? 1.19 : Math.min(0.409, Math.max(0.18, available)),
      ratio * (portrait ? 1.07 : 0.78),
    );
    const center = portrait
      ? ratio < 0.96
        ? 0.393
        : 0.427
      : inside && ratio > 0.92
        ? 0.32
        : ratio < 0.9
          ? 0.413
          : 0.373;
    const floor = 1.773 * scale + (portrait && ratio > 0.98 ? 0.079 : margin);
    const [x, y, z] = model.pose(t),
      c = Math.cos(angle),
      s = Math.sin(angle);
    const fx = Math.min(1, ratio / 1.77778),
      fy = Math.min(1, 1.77778 / ratio);
    mirror = [
      ((inside ? 0.536 : 0.721) - (inside ? 0.444 : 0.681) * (1 - fx)) / fx,
      ((inside ? 0.333 : 0.18) - 0.012 * (1 - fy)) / fy,
    ];
    const lamp = held ? [x * c + z * s, y, z * c - x * s] : [0.49, 0.002, 0.12];
    handle = present
      ? [
          center + (lamp[0] * scale) / ratio,
          floor - (lamp[1] + 0.09 - 0.058 * lamp[2]) * scale,
        ]
      : null;
    gl.uniform4f(u.view, scale, ratio, center, floor);
    gl.uniform1f(u.time, t);
    gl.uniform1f(u.turn, angle);
    gl.uniform1f(u.age, t - at);
    gl.uniform2fv(u.ripple, ripple);
    gl.uniform3fv(u.lamp, lamp);
    gl.uniform1f(
      u.lit,
      lit ? 0.977 + 0.016 * Math.sin(t * 8) + 0.007 * Math.cos(t * 13) : 0,
    );
    gl.uniform1i(u.room, inside ? 1 : 0);
    gl.uniformMatrix4fv(u.bones, false, model.skin);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, inside ? (lit ? attic : dark) : pond);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, inside ? pond : attic);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.uniform1i(u.part, -1);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    model.draw(u.part, present);
    if (!motion.matches) request();
  }
  function request() {
    if (!refresh && !gl.isContextLost()) refresh = requestAnimationFrame(draw);
  }
  function change(action) {
    if (action === "restart") angle = 0.11;
    state = act(state, action);
    const inside = state.room === "attic",
      present = state.lamp === "hand" || state.lamp === state.room;
    get("h1").textContent = inside ? "Mirror Attic" : "Black Pond";
    get("#carry span").textContent =
      state.lamp === "hand" ? "Set down" : "Pick up";
    get("#flame span").textContent =
      state.lit && present ? "Douse lamp" : "Light lamp";
    flame.disabled = carry.disabled = !present;
    get("#cross span").textContent = stranded(state)
      ? "Start over"
      : "Enter mirror";
    cross.disabled = !passage(state) && !stranded(state);
    output.textContent = inside
      ? cross.disabled
        ? "Douse the lamp to see the pond."
        : "The path back to the pond is open."
      : stranded(state)
        ? "You left the lamp in the attic."
        : cross.disabled
          ? "Light the lamp to reveal the way."
          : "The mirror opens into the attic.";
    if (action === "carry" && portrait && state.lamp !== "hand") zoom.click();
    if (action === "cross" && !motion.matches)
      canvas.animate([{ opacity: 0.16 }, { opacity: 1 }], { duration: 630 });
    request();
  }
  for (const button of [flame, carry, cross])
    button.onclick = () =>
      change(button === cross && stranded(state) ? "restart" : button.id);
  zoom.onclick = () => {
    portrait = !portrait;
    zoom.setAttribute("aria-pressed", String(portrait));
    zoom.setAttribute("aria-label", portrait ? "Full figure" : "Portrait view");
    request();
  };
  canvas.onpointerdown = (e) => {
    press = { start: e.clientX, angle };
    canvas.setPointerCapture(e.pointerId);
  };
  canvas.onpointermove = (e) => {
    if (!press) return;
    angle = press.angle + ((e.clientX - press.start) * 6) / innerWidth;
    request();
  };
  canvas.onpointerup = (e) => {
    if (press && Math.abs(e.clientX - press.start) < 5) {
      ripple = [e.clientX / innerWidth, e.clientY / innerHeight];
      const hit = (v, r) =>
        v &&
        Math.hypot(
          (v[0] - ripple[0]) * innerWidth,
          (v[1] - ripple[1]) * innerHeight,
        ) < r;
      if (hit(handle, Math.max(27, innerHeight * 0.056))) change("flame");
      else if (hit(mirror, innerHeight * 0.102) && passage(state))
        change("cross");
      else {
        at = performance.now() / 1000;
        request();
      }
    }
    press = null;
  };
  canvas.onpointercancel = () => {
    press = null;
  };
  canvas.onkeydown = (e) => {
    if (e.key === "ArrowLeft" || e.key === "ArrowRight")
      angle += e.key === "ArrowLeft" ? -0.19 : 0.19;
    if (e.key === "Home") angle = 0.11;
    request();
  };
  motion.addEventListener("change", request);
  window.addEventListener("resize", request);
  change();
}
canvas.addEventListener("webglcontextlost", (e) => e.preventDefault());
canvas.addEventListener("webglcontextrestored", () => location.reload());
start().catch((error) => {
  console.error(error);
  output.textContent = "Could not open the scene. Enable WebGL 2 and reload.";
  get("nav").hidden = true;
  zoom.disabled = true;
});
