import { passage, stranded } from "./route.mjs";
import { opening, planAction, sampleAction, smooth } from "./sequence.mjs";
import { vertex, fragment } from "./light.mjs";
import { valeModel } from "./vale.mjs";

const get = (selector) => document.querySelector(selector);
const canvas = get("canvas"),
  flame = get("#flame"),
  carry = get("#carry"),
  walk = get("#walk"),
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
    stage = opening(),
    angle = 0.11,
    portrait = false,
    refresh = 0,
    press,
    ripple = [0, 0],
    at = -1000,
    queue = [],
    startTime = 0,
    idleTime = 0,
    firstAngle = 0.11,
    previousIdle = 0;
  const ground = model.pose(0, "Ground Idle");
  const idle = (state) => (state.lamp === "hand" ? "Pond Idle" : "Ground Idle");
  const mix = (a, b, x) => a + (b - a) * x;
  function turnTo(a, b, x) {
    return a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * x;
  }
  function advance(now) {
    while (
      queue.length &&
      (motion.matches || now - startTime >= queue[0].duration)
    ) {
      const done = queue.shift();
      stage = done.after;
      angle = firstAngle = 0.11;
      startTime += done.duration;
      previousIdle = 0;
      idleTime = motion.matches ? now : startTime;
      labels();
    }
  }
  function draw(now) {
    refresh = 0;
    const seconds = now / 1000;
    advance(seconds);
    const t = motion.matches ? 0 : seconds;
    const move = queue[0];
    const elapsed = Math.max(0, seconds - startTime);
    const sample = move ? sampleAction(move, elapsed) : null;
    const shown = sample?.stage ?? stage;
    const state = shown.world;
    const entering = sample?.crossing && elapsed >= move.cue;
    const title = state.room === "attic" ? "Mirror Attic" : "Black Pond";
    if (get("h1").textContent !== title) get("h1").textContent = title;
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
    const narrow = 1 - smooth((ratio - 0.75) / 0.52);
    const margin = innerHeight < 560 ? 0.135 : ratio < 0.95 ? 0.157 : 0.104;
    const available =
      (1 - margin - (get("footer").offsetHeight + 12) / innerHeight - 0.041) /
      1.79;
    const fullHeight = Math.max(0.18, available);
    const portraitScale = held ? Math.min(0.92, 2.18 * fullHeight) : 1.19;
    const scale = Math.min(
      portrait ? portraitScale : Math.min(0.409, fullHeight),
      ratio * (portrait ? 1.07 : 0.675),
    );
    const center = portrait
      ? ratio < 0.96
        ? 0.393
        : 0.427
      : mix(inside ? 0.32 : 0.373, 0.3, narrow);
    const floor =
      1.773 * scale +
      (portrait && ratio > 0.98 ? 0.079 : margin) +
      (!portrait ? Math.max(0, available - scale) * 0.92 : 0);
    const offset = portrait ? 0 : narrow;
    const height = (side) => scale * (1 - 0.115 * offset * side);
    const bank = (side) => floor - 0.32 * offset * side * scale;
    const distance = portrait
      ? 0
      : Math.min(
          (1.08 * scale) / ratio,
          0.655 - center,
          0.96 - center - (0.52 * scale) / ratio,
        );
    const place = (side) => center + distance * side;
    const fx = Math.min(1, ratio / 1.77778),
      fy = Math.min(1, 1.77778 / ratio);
    mirror = [
      ((inside ? 0.536 : 0.721) - (inside ? 0.444 : 0.681) * (1 - fx)) / fx,
      ((inside ? 0.333 : 0.18) - 0.012 * (1 - fy)) / fy,
    ];
    const door = sample?.door ?? 0;
    const side = sample?.side ?? stage.side;
    const size = mix(height(side), (inside ? 0.184 : 0.115) / fy, door);
    const foot = mix(
      bank(side),
      mirror[1] + (inside ? 0.19 : 0.122) / fy,
      door,
    );
    const centerX = mix(place(side), mirror[0], door);
    let rotation = angle,
      socket;
    if (move) {
      const { blend, settle, walking, crossing } = sample;
      const direction = move.after.side > move.before.side ? 1 : -1;
      const horizon = mirror[0] - place(shown.side);
      const departure = Math.PI - Math.atan2(horizon * ratio, 0.42);
      const travel = crossing
        ? entering
          ? -Math.atan2(horizon * ratio, 0.42)
          : departure
        : direction * 1.57 + 0.61 * offset;
      const facing = walking ? travel : 0.11;
      rotation = turnTo(firstAngle, facing, blend);
      if (settle < 1) rotation = turnTo(facing, 0.11, 1 - settle);
      const prior = {
        name: idle(move.before.world),
        time: blend < 1 ? previousIdle + elapsed : 0,
      };
      const meters =
        Math.abs(sample.side - move.before.side) *
        Math.hypot((distance * ratio) / scale, offset * 0.62);
      const phase = crossing
        ? elapsed * 1.22
        : (meters / 0.89) * model.clips.get(move.name).duration;
      socket = model.pose(
        walking ? phase : elapsed,
        move.name,
        prior,
        walking ? blend * settle : blend,
      );
    } else
      socket = model.pose(
        motion.matches ? 0 : Math.max(0, t - idleTime),
        idle(state),
      );
    const [x, y, z] = held ? socket : ground;
    const lampTurn = held ? rotation : 0.11;
    const c = Math.cos(lampTurn),
      s = Math.sin(lampTurn);
    const lamp = [x * c + z * s, y, z * c - x * s];
    const lampScale = held ? size : height(shown.lampSide),
      lampCenter = held ? centerX : place(shown.lampSide),
      lampFloor = held ? foot : bank(shown.lampSide);
    handle = present
      ? [
          lampCenter + (lamp[0] * lampScale) / ratio,
          lampFloor - (lamp[1] + 0.09 - 0.058 * lamp[2]) * lampScale,
        ]
      : null;
    gl.uniform4f(u.view, size, ratio, centerX, foot);
    gl.uniform4f(u.propView, lampScale, lampTurn, lampCenter, lampFloor);
    gl.uniform4f(
      u.effect,
      sample?.veil ?? 0,
      sample?.eventAge ?? -1,
      state.lit ? 1 : 0,
      held
        ? 1
        : Math.max(
            0,
            1 - 2 * door - (Math.abs(lampCenter - centerX) * ratio) / scale,
          ),
    );
    gl.uniform3fv(u.soles, model.feet);
    gl.uniform1f(u.time, t);
    gl.uniform1f(u.turn, rotation);
    gl.uniform1f(u.age, t - at);
    gl.uniform2fv(u.ripple, ripple);
    gl.uniform3fv(u.lamp, lamp);
    const lit = present && (sample?.glow ?? Number(state.lit));
    gl.uniform1f(
      u.lit,
      lit * (0.977 + 0.016 * Math.sin(t * 8) + 0.007 * Math.cos(t * 13)),
    );
    gl.uniform1i(u.room, inside ? 1 : 0);
    gl.uniformMatrix4fv(u.bones, false, model.skin);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(
      gl.TEXTURE_2D,
      inside ? (state.lit && present ? attic : dark) : pond,
    );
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
  function labels() {
    const state = stage.world;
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
    zoom.disabled = walk.disabled = Boolean(queue.length);
    if (queue.length) {
      flame.disabled = carry.disabled = cross.disabled = true;
      output.textContent = queue[0].caption;
    }
  }
  function change(action) {
    if (queue.length) return;
    const now = performance.now() / 1000;
    if (action === "restart") {
      stage = opening();
      angle = 0.11;
      idleTime = now;
    } else {
      queue = planAction(stage, action, model.clips);
      if (!queue.length) return;
      previousIdle = now - idleTime;
      firstAngle = angle;
      startTime = now;
      press = null;
      if (portrait && (action !== "flame" || stage.world.lamp !== "hand"))
        zoom.click();
      if (motion.matches) advance(now);
    }
    labels();
    request();
  }
  for (const button of [flame, carry, cross, walk])
    button.onclick = () =>
      change(button === cross && stranded(stage.world) ? "restart" : button.id);
  zoom.onclick = () => {
    portrait = !portrait;
    zoom.setAttribute("aria-pressed", String(portrait));
    zoom.setAttribute("aria-label", portrait ? "Full figure" : "Portrait view");
    request();
  };
  canvas.onpointerdown = (e) => {
    if (queue.length) return;
    press = { start: e.clientX, angle };
    canvas.setPointerCapture(e.pointerId);
  };
  canvas.onpointermove = (e) => {
    if (!press) return;
    angle = press.angle + ((e.clientX - press.start) * 6) / innerWidth;
    request();
  };
  canvas.onpointerup = (e) => {
    if (queue.length) return;
    if (press && Math.abs(e.clientX - press.start) < 5) {
      ripple = [e.clientX / innerWidth, e.clientY / innerHeight];
      const distanceTo = (v) =>
        v
          ? Math.hypot(
              (v[0] - ripple[0]) * innerWidth,
              (v[1] - ripple[1]) * innerHeight,
            )
          : Infinity;
      const lightDistance = distanceTo(handle),
        doorDistance = passage(stage.world) ? distanceTo(mirror) : Infinity;
      if (
        lightDistance < Math.max(27, innerHeight * 0.056) &&
        lightDistance <= doorDistance
      )
        change("flame");
      else if (doorDistance < innerHeight * 0.102) change("cross");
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
    if (queue.length) return;
    if (e.key === "ArrowLeft" || e.key === "ArrowRight")
      angle += e.key === "ArrowLeft" ? -0.19 : 0.19;
    if (e.key === "Home") angle = 0.11;
    request();
  };
  motion.addEventListener("change", request);
  window.addEventListener("resize", request);
  labels();
  request();
}
canvas.addEventListener("webglcontextlost", (e) => e.preventDefault());
canvas.addEventListener("webglcontextrestored", () => location.reload());
start().catch((error) => {
  console.error(error);
  output.textContent = "Could not open the scene. Enable WebGL 2 and reload.";
  get("nav").hidden = true;
  zoom.disabled = true;
});
