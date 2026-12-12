import { imageUrl } from "./images.mjs";
import {
  depthAt,
  depthMapFor,
  easeToward,
  frameMeter,
  parallaxMode,
  parallaxOffset,
  parallaxZoom,
  tiltAim,
  weakDevice,
} from "./depth-parallax.mjs";
import { weatherUniforms } from "./weather-shader.mjs";

const vertex = `
attribute vec2 a_position;
varying vec2 v_uv;
void main() { v_uv = a_position * 0.5 + 0.5; gl_Position = vec4(a_position, 0.0, 1.0); }
`;

const fragment = `
precision mediump float;
uniform sampler2D u_paint;
uniform sampler2D u_depth;
uniform vec2 u_shift;
uniform float u_zoom;
uniform float u_mist;
uniform vec3 u_tint;
uniform float u_dark;
varying vec2 v_uv;
void main() {
  vec2 uv = (v_uv - 0.5) / u_zoom + 0.5;
  float d = texture2D(u_depth, uv).r;
  d = texture2D(u_depth, uv + u_shift * (d - 0.5)).r;
  vec3 color = texture2D(u_paint, uv + u_shift * (d - 0.5)).rgb;
  float haze = u_mist * pow(1.0 - d, 1.6) * 0.5;
  color = mix(color, u_tint * mix(1.0, 0.42, u_dark), haze);
  gl_FragColor = vec4(color, 1.0);
}
`;

const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const live = new Set();
const meter = frameMeter();
const aim = { target: [0, 0] };
let listening = false;
let mouseActive = false;

globalThis.cosyDepthFrames = () => ({ mean: meter.mean(), worst: meter.worst() });

function listen() {
  if (listening) return;
  listening = true;
  addEventListener("pointermove", ({ clientX, clientY, pointerType }) => {
    if (pointerType && pointerType !== "mouse") return;
    mouseActive = true;
    aim.target = [(clientX / innerWidth) * 2 - 1, 1 - (clientY / innerHeight) * 2];
  });
  document.addEventListener("pointerleave", () => (aim.target = [0, 0]));
  if (typeof globalThis.DeviceOrientationEvent?.requestPermission !== "function")
    addEventListener("deviceorientation", (event) => {
      if (mouseActive) return;
      aim.target = tiltAim(event);
    });
  document.addEventListener("visibilitychange", () => {
    for (const state of live) state.wake?.();
  });
  reducedMotion.addEventListener("change", () => {
    if (reducedMotion.matches) for (const state of [...live]) state.stop();
  });
}

function texture(gl, unit, image) {
  const tex = gl.createTexture();
  gl.activeTexture(gl.TEXTURE0 + unit);
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
  for (const name of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER])
    gl.texParameteri(gl.TEXTURE_2D, name, gl.LINEAR);
  for (const name of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
    gl.texParameteri(gl.TEXTURE_2D, name, gl.CLAMP_TO_EDGE);
}

function renderer(canvas, paint, depth) {
  const gl = canvas.getContext("webgl", { alpha: false, antialias: false, depth: false });
  if (!gl) return null;
  const program = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return null;
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const position = gl.getAttribLocation(program, "a_position");
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
  texture(gl, 0, paint);
  texture(gl, 1, depth);
  const at = (name) => gl.getUniformLocation(program, `u_${name}`);
  gl.uniform1i(at("paint"), 0);
  gl.uniform1i(at("depth"), 1);
  gl.uniform1f(at("zoom"), parallaxZoom());
  const [shift, mist, tint, dark] = ["shift", "mist", "tint", "dark"].map(at);
  return {
    lost: () => gl.isContextLost(),
    release: () => gl.getExtension("WEBGL_lose_context")?.loseContext(),
    draw(offset, weather) {
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(shift, offset[0], offset[1]);
      gl.uniform1f(mist, weather.mist);
      gl.uniform3fv(tint, weather.tint);
      gl.uniform1f(dark, weather.dark);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
  };
}

const load = (source) => {
  const image = new Image();
  image.src = imageUrl(source);
  return image.decode().then(() => image);
};

// Small per-painting texture. No extra renderer or frame loop.
function projectedDepth(profile) {
  const map = new ImageData(160, 90);
  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      const d = depthAt(profile, (x + 0.5) * 100 / map.width, (y + 0.5) * 100 / map.height);
      map.data.set([255 * d, 0, 0, 255], (y * map.width + x) * 4);
    }
  }
  return map;
}

export function renderDepth(stage, backdrop, depth, source) {
  const map = depthMapFor(depth, source);
  const mode = parallaxMode({
    webgl: Boolean(globalThis.WebGLRenderingContext),
    reduced: reducedMotion.matches,
    weak: weakDevice({
      deviceMemory: navigator.deviceMemory,
      hardwareConcurrency: navigator.hardwareConcurrency,
      saveData: navigator.connection?.saveData,
    }),
  });
  const kept = stage.depthView;
  const wanted = map && mode === "live";
  if (kept?.source === source && wanted) return;
  kept?.stop();
  if (!wanted) return;
  listen();
  const state = { source, canvas: null, frame: 0, gone: false };
  stage.depthView = state;
  state.stop = () => {
    state.gone = true;
    cancelAnimationFrame(state.frame);
    state.resize?.disconnect();
    state.watch?.disconnect();
    live.delete(state);
    state.canvas?.remove();
    delete backdrop.dataset.depthHidden;
    if (stage.depthView === state) stage.depthView = null;
    state.gl?.release();
  };
  Promise.all([load(source), typeof map === "string" ? load(map) : projectedDepth(map)])
    .then(([paint, depthImage]) => {
      if (state.gone || !stage.isConnected) return;
      const canvas = document.createElement("canvas");
      canvas.dataset.depth = "live";
      canvas.setAttribute("aria-hidden", "true");
      backdrop.after(canvas);
      state.canvas = canvas;
      state.gl = renderer(canvas, paint, depthImage);
      if (!state.gl) return state.stop();
      canvas.addEventListener("webglcontextlost", state.stop);
      const size = () => {
        const scale = Math.min(devicePixelRatio || 1, 1.5);
        canvas.width = Math.max(1, Math.round(canvas.clientWidth * scale));
        canvas.height = Math.max(1, Math.round(canvas.clientHeight * scale));
      };
      state.resize = new ResizeObserver(size);
      state.resize.observe(canvas);
      size();
      let eased = [0, 0];
      let last = performance.now();
      const start = last;
      const syncVisibility = () => {
        const shown = !stage.dataset.combat && stage.dataset.placeCovered !== "true";
        canvas.style.visibility = shown ? "" : "hidden";
        if (shown) backdrop.dataset.depthHidden = "true";
        else delete backdrop.dataset.depthHidden;
        return shown;
      };
      state.run = () => {
        if (state.gone || state.frame || document.hidden || !syncVisibility()) return;
        state.frame = requestAnimationFrame(frame);
      };
      state.wake = () => {
        if (state.gone || document.hidden) return;
        last = performance.now();
        state.run();
      };
      state.watch = new MutationObserver(() => state.wake());
      state.watch.observe(stage, {
        attributes: true,
        attributeFilter: ["data-combat", "data-place-covered"],
      });
      const frame = (now) => {
        state.frame = 0;
        if (state.gone || document.hidden || !syncVisibility()) return;
        eased = easeToward(eased, aim.target, (now - last) / 1000);
        const { weather, exposure, timeOfDay } = stage.dataset;
        state.gl.draw(
          parallaxOffset({ aim: eased, time: now - start }),
          weatherUniforms({ condition: weather, exposure }, Number(timeOfDay === "night")),
        );
        meter.add(now - last);
        last = now;
        state.run();
      };
      live.add(state);
      state.run();
    })
    .catch(() => state.stop());
}
