import { mkdir, readFile, writeFile } from "node:fs/promises";
import { deflateSync } from "node:zlib";
import { chromium } from "playwright";
import { createServer } from "../card-game/serve.mjs";
import { availableCards } from "../card-game/cards.mjs";
import { encodeSave } from "../card-game/world.mjs";
import { ismeneOpening } from "../shore/ismene.mjs";
import { revealOpening } from "./card-browser-helpers.mjs";

const scene = "greek-seven-gates";
const out = new URL("../../research/ink-capture/seventh-gate/", import.meta.url);
const key = "cosyworld.reflected-shore.v1.shoretest";

const table = new Uint32Array(256).map((_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n >>> 0;
});
function chunk(type, body) {
  const data = Buffer.concat([Buffer.from(type), body]);
  let crc = 0xffffffff;
  for (const byte of data) crc = table[(crc ^ byte) & 255] ^ (crc >>> 8);
  const head = Buffer.alloc(4), tail = Buffer.alloc(4);
  head.writeUInt32BE(body.length);
  tail.writeUInt32BE((crc ^ 0xffffffff) >>> 0);
  return Buffer.concat([head, data, tail]);
}
function png(width, height, colour, depth, rows) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = depth;
  header[9] = colour;
  const stride = rows.length / height;
  const raw = Buffer.alloc(rows.length + height);
  for (let y = 0; y < height; y++) rows.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", header), chunk("IDAT", deflateSync(raw, { level: 9 })), chunk("IEND", Buffer.alloc(0))]);
}
// readPixels rows run bottom to top; PNG rows run top to bottom.
function flipped(pixels, width, height, pick, bytes) {
  const rows = Buffer.alloc(width * height * bytes);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++)
      pick(pixels, ((height - 1 - y) * width + x) * 4, rows, (y * width + x) * bytes);
  return rows;
}
const rgb = (p, i, o, j) => { o[j] = p[i]; o[j + 1] = p[i + 1]; o[j + 2] = p[i + 2]; };

function hooks({ key, save, seen }) {
  const context = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, options) {
    return context.call(this, type, this.id === "shore-canvas" && type === "webgl2"
      ? { ...options, preserveDrawingBuffer: true } : options);
  };
  const api = WebGL2RenderingContext.prototype;
  const sizes = new WeakMap(), targets = window.inkTargets = new Map();
  let texture = null, frame = null;
  const wrap = (name, before) => {
    const real = api[name];
    api[name] = function (...args) {
      if (this.canvas?.id === "shore-canvas") before(this, ...args);
      return real.apply(this, args);
    };
  };
  wrap("bindTexture", (gl, target, value) => { if (target === gl.TEXTURE_2D) texture = value; });
  wrap("bindFramebuffer", (gl, target, value) => { frame = value; });
  wrap("texStorage2D", (gl, target, levels, format, width, height) => {
    if (texture) sizes.set(texture, { format, width, height });
  });
  wrap("texImage2D", (gl, target, level, format, width, height) => {
    if (texture && level === 0 && typeof height === "number") sizes.set(texture, { format, width, height });
  });
  wrap("framebufferTexture2D", (gl, target, attachment, kind, value) => {
    const slot = attachment === gl.COLOR_ATTACHMENT0 ? "color" : attachment === gl.DEPTH_ATTACHMENT ? "depth" : null;
    if (!frame || !slot) return;
    const entry = targets.get(frame) ?? {};
    entry[slot] = value && { texture: value, sizes };
    targets.set(frame, entry);
  });
  let renderbuffer = null;
  wrap("bindRenderbuffer", (gl, target, value) => { renderbuffer = value; });
  wrap("renderbufferStorage", (gl, target, format, width, height) => {
    if (renderbuffer) sizes.set(renderbuffer, { format, width, height });
  });
  wrap("renderbufferStorageMultisample", (gl, target, samples, format, width, height) => {
    if (renderbuffer) sizes.set(renderbuffer, { format, width, height, samples });
  });
  wrap("framebufferRenderbuffer", (gl, target, attachment, kind, value) => {
    if (!frame || attachment !== gl.DEPTH_ATTACHMENT || !value) return;
    const entry = targets.get(frame) ?? {};
    entry.depth = value && { texture: value, sizes, renderbuffer: true };
    targets.set(frame, entry);
  });
  wrap("deleteFramebuffer", (gl, value) => targets.delete(value));
  // Attachments can be swapped on one framebuffer between passes, so pairs are noted when something is drawn.
  const drawn = window.inkDrawn = new Map();
  for (const name of ["drawArrays", "drawElements", "drawArraysInstanced", "drawElementsInstanced"])
    wrap(name, () => {
      const entry = frame && targets.get(frame);
      if (entry?.depth && entry.color) drawn.set(entry.depth.texture, { color: entry.color, depth: entry.depth });
    });
  if (!localStorage.getItem(key)) {
    localStorage.setItem(key, save);
    localStorage.setItem(key + ".seen", JSON.stringify(seen));
  }
  localStorage.setItem("cosyworld.dialogue.sound", "off");
  localStorage.setItem("cosyworld.room-music", JSON.stringify({ enabled: false, volume: 0 }));
}

// Runs in the page. Draws one frame, then reads the canvas and the scene target.
async function grab() {
  const canvas = document.getElementById("shore-canvas");
  const gl = canvas.getContext("webgl2");
  const { width, height } = canvas;
  const encode = bytes => {
    let text = "";
    for (let i = 0; i < bytes.length; i += 32768) text += String.fromCharCode(...bytes.subarray(i, i + 32768));
    return btoa(text);
  };
  const read = () => {
    const pixels = new Uint8Array(width * height * 4);
    gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    return pixels;
  };
  document.dispatchEvent(new Event("visibilitychange"));
  await new Promise(requestAnimationFrame);
  await new Promise(requestAnimationFrame);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  const result = { width, height, final: encode(read()), camera: window.inkCamera,
    shot: document.getElementById("stage").dataset.cardShot ?? null, scene: document.getElementById("stage").dataset.shore,
    hour: document.getElementById("stage").dataset.hour ?? null,
    stage: { ...document.getElementById("stage").dataset }, error: gl.getError() };
  for (const t of window.inkTargets.values()) for (const k of ["color", "depth"])
    if (t[k]) Object.assign(t[k], t[k].sizes.get(t[k].texture));
  for (const t of window.inkDrawn.values()) for (const k of ["color", "depth"])
    Object.assign(t[k], t[k].sizes.get(t[k].texture));
  const found = [...window.inkDrawn.values()].filter(t => t.depth.width === width && t.depth.height === height);
  result.targets = [...window.inkDrawn.values()].map(t =>
    [t.color?.width, t.color?.height, t.color?.format, t.depth?.width, t.depth?.height, t.depth?.format,
      !!t.depth?.renderbuffer, t.depth?.samples ?? 0]);
  if (found.length !== 1) return result;
  const target = found[0], source = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, source);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, target.color.texture, 0);
  if (target.depth.renderbuffer)
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, target.depth.texture);
  else gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, target.depth.texture, 0);
  window.inkTargets.delete(source);
  result.paint = encode(read());
  const shader = (type, text) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, text);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s));
    return s;
  };
  const program = gl.createProgram();
  gl.attachShader(program, shader(gl.VERTEX_SHADER, `#version 300 es
    void main(){vec2 q=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(2.*q-1.,0.,1.);}`));
  gl.attachShader(program, shader(gl.FRAGMENT_SHADER, `#version 300 es
    precision highp float; uniform highp sampler2D z; out vec4 o;
    void main(){float d=texelFetch(z,ivec2(gl_FragCoord.xy),0).r;
      vec3 v=fract(min(d,.99999994)*vec3(1.,256.,65536.));v.xy-=v.yz/256.;o=vec4(v,d>=1.?0.:1.);}`));
  gl.linkProgram(program);
  const sampler = gl.createSampler();
  for (const name of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.samplerParameteri(sampler, name, gl.NEAREST);
  gl.samplerParameteri(sampler, gl.TEXTURE_COMPARE_MODE, gl.NONE);
  const store = gl.createTexture();
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, store);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, width, height);
  const buffer = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, buffer);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, store, 0);
  window.inkTargets.delete(buffer);
  // The depth may be a renderbuffer, so it is copied into a texture of the same format first.
  const copy = gl.createTexture(), copied = gl.createFramebuffer();
  gl.bindTexture(gl.TEXTURE_2D, copy);
  gl.texStorage2D(gl.TEXTURE_2D, 1, target.depth.format, width, height);
  gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, copied);
  gl.framebufferTexture2D(gl.DRAW_FRAMEBUFFER,
    target.depth.format === gl.DEPTH24_STENCIL8 || target.depth.format === gl.DEPTH32F_STENCIL8
      ? gl.DEPTH_STENCIL_ATTACHMENT : gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, copy, 0);
  window.inkTargets.delete(copied);
  gl.bindFramebuffer(gl.READ_FRAMEBUFFER, source);
  gl.disable(gl.SCISSOR_TEST);
  gl.blitFramebuffer(0, 0, width, height, 0, 0, width, height, gl.DEPTH_BUFFER_BIT, gl.NEAREST);
  result.blitError = gl.getError();
  result.depthFormat = target.depth.format;
  gl.bindFramebuffer(gl.FRAMEBUFFER, buffer);
  gl.bindTexture(gl.TEXTURE_2D, copy);
  gl.bindSampler(0, sampler);
  gl.useProgram(program);
  gl.uniform1i(gl.getUniformLocation(program, "z"), 0);
  gl.viewport(0, 0, width, height);
  for (const off of [gl.BLEND, gl.DEPTH_TEST, gl.SCISSOR_TEST, gl.CULL_FACE, gl.STENCIL_TEST]) gl.disable(off);
  gl.colorMask(true, true, true, true);
  gl.bindVertexArray(null);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  result.depth = encode(read());
  result.depthError = gl.getError();
  gl.bindSampler(0, null);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.deleteFramebuffer(buffer);
  gl.deleteFramebuffer(copied);
  gl.deleteFramebuffer(source);
  gl.deleteTexture(copy);
  gl.deleteTexture(store);
  gl.deleteSampler(sampler);
  gl.deleteProgram(program);
  return result;
}

const server = createServer();
await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const url = "http://127.0.0.1:" + server.address().port + "/?table=shoretest&shore=3d";
const browser = await chromium.launch({
  args: process.platform === "darwin" && !process.env.SWIFTSHADER
    ? ["--use-angle=metal", "--enable-gpu"] : ["--enable-unsafe-swiftshader"],
});
const notes = [];
try {
  for (const [name, turn] of [["day", 0], ["night", 24]]) {
    const world = ismeneOpening(true);
    // Research only: set Vale and Ismene down at the gate and pick the hour, without playing the walk.
    for (const id of ["vale", "greek-ismene"]) if (world.actors[id]) world.actors[id].place = scene;
    world.turn = Math.floor(world.turn / 48) * 48 + 48 + turn;
    world.revision = Math.max(world.revision, world.turn);
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, reducedMotion: "reduce" });
    page.setDefaultTimeout(30000);
    page.on("pageerror", error => notes.push(name + ": page error: " + error.message));
    // The camera array never leaves the draw loop, so the served module is patched for this capture only.
    await page.route("**/shore-view.mjs*", async route => {
      const response = await route.fetch();
      const mark = "data.set(floorMark.projection, 8);";
      const body = await response.text();
      if (!body.includes(mark)) notes.push(name + ": camera hook not found");
      await route.fulfill({ response, body: body.replace(mark, mark + "window.inkCamera=Array.from(camera);") });
    });
    // Main at 06f27937b imports this module but its server does not list it, so the page gets it from disk.
    await page.route("**/card-game/world/talk-cards.mjs", async route => route.fulfill({
      contentType: "text/javascript",
      body: await readFile(new URL("../card-game/world/talk-cards.mjs", import.meta.url), "utf8"),
    }));
    await page.addInitScript(hooks, { key, save: encodeSave(world), seen: [...availableCards(world), scene] });
    await page.goto(url);
    await revealOpening(page);
    await page.locator('#stage[data-shore="' + scene + '"] #shore-canvas').waitFor();
    await revealOpening(page);
    await page.waitForSelector('#cast [data-shore-model="vale"]');
    await page.waitForTimeout(1500);
    const shot = await page.evaluate(grab);
    const { width, height } = shot;
    const dir = new URL(name + "/", out);
    await mkdir(dir, { recursive: true });
    const bytes = text => Buffer.from(text, "base64");
    const final = bytes(shot.final);
    await writeFile(new URL("final.png", dir), png(width, height, 2, 8, flipped(final, width, height, rgb, 3)));
    // With no card in play the stage has no data-card-shot: this is the scene's own wide framing.
    const camera = { scene: shot.scene, shot: shot.shot ?? "wide", cardShot: shot.shot, timeOfDay: shot.stage.timeOfDay,
      weather: shot.stage.weather, hour: shot.hour, turn: world.turn, width, height,
      camera: shot.camera ?? null, cameraFields: ["x", "y", "z", "yaw", "zoom", "lensShift"] };
    if (shot.depth) {
      const packed = bytes(shot.depth);
      let far = 0;
      const metres = new Float64Array(width * height);
      for (let i = 0; i < metres.length; i++) {
        const d = (packed[i * 4] + packed[i * 4 + 1] / 256 + packed[i * 4 + 2] / 65536) / 255;
        metres[i] = packed[i * 4 + 3] ? 0.1 / (1 - d) : Infinity;
        if (packed[i * 4 + 3]) far = Math.max(far, metres[i]);
      }
      far = Math.ceil(far);
      const grey = Buffer.alloc(width * height * 2);
      for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
        const z = metres[(height - 1 - y) * width + x];
        grey.writeUInt16BE(Math.round(65535 * Math.min(1, z / far)), (y * width + x) * 2);
      }
      await writeFile(new URL("depth.png", dir), png(width, height, 0, 16, grey));
      camera.depth = { metresAtWhite: far, encoding: "grey16 = 65535 * min(1, forward metres / metresAtWhite); empty sky is white",
        linearize: "metres = 0.1 / (1 - depth), as forwardDepth in v2/shore/shore.frag" };
      const paint = bytes(shot.paint);
      await writeFile(new URL("ids.png", dir), png(width, height, 0, 8,
        flipped(paint, width, height, (p, i, o, j) => { o[j] = p[i + 3]; }, 1)));
      await writeFile(new URL("scene-colour.png", dir), png(width, height, 2, 8, flipped(paint, width, height, rgb, 3)));
    } else notes.push(name + ": no single full-size scene target found: " + JSON.stringify(shot.targets));
    const actors = await page.locator("#cast [data-shore-model]").evaluateAll(all => all.map(el => el.dataset.shoreModel));
    camera.actors = actors;
    for (const id of actors) {
      const figure = page.locator('#cast [data-shore-model="' + id + '"]').first();
      const old = await figure.getAttribute("aria-hidden");
      await figure.evaluate(el => el.setAttribute("aria-hidden", "true"));
      const without = bytes((await page.evaluate(grab)).final);
      await figure.evaluate((el, old) => old === null ? el.removeAttribute("aria-hidden") : el.setAttribute("aria-hidden", old), old);
      await page.evaluate(grab);
      let covered = 0;
      const mask = flipped(final, width, height, (p, i, o, j) => {
        const delta = Math.abs(p[i] - without[i]) + Math.abs(p[i + 1] - without[i + 1]) + Math.abs(p[i + 2] - without[i + 2]);
        covered += delta > 0;
        o[j] = Math.min(255, delta);
      }, 1);
      if (!covered) notes.push(name + ": actor " + id + " mask is empty");
      await writeFile(new URL("actor-" + id + ".png", dir), png(width, height, 0, 8, mask));
    }
    await writeFile(new URL("camera.json", dir), JSON.stringify(camera, null, 2) + "\n");
    console.log(name, JSON.stringify({ ...camera, glError: shot.error, depthError: shot.depthError, blitError: shot.blitError, depthFormat: shot.depthFormat }));
    await page.close();
  }
} finally {
  await browser.close();
  server.close();
}
for (const note of notes) console.log("NOTE " + note);
