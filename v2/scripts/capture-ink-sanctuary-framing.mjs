import { mkdir, readFile, writeFile } from "node:fs/promises";
import { deflateSync } from "node:zlib";
import { chromium } from "playwright";
import { createServer } from "../card-game/serve.mjs";
import { availableCards } from "../card-game/cards.mjs";
import { encodeSave } from "../card-game/world.mjs";
import { settleForms } from "../card-game/world/forms.mjs";
import { ismeneOpening } from "../shore/ismene.mjs";
import { revealOpening } from "./card-browser-helpers.mjs";

const scene = "greek-sanctuary", seer = "greek-tiresias";
const out = new URL(process.env.INK_OUT || "../../research/ink-capture/sanctuary-framing/", import.meta.url);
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
function png(width, height, pixels) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  header[9] = 2;
  const raw = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const i = ((height - 1 - y) * width + x) * 4, j = y * (width * 3 + 1) + 1 + x * 3;
    raw[j] = pixels[i]; raw[j + 1] = pixels[i + 1]; raw[j + 2] = pixels[i + 2];
  }
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", header), chunk("IDAT", deflateSync(raw, { level: 9 })), chunk("IEND", Buffer.alloc(0))]);
}
function hooks({ key, save, seen, camera }) {
  window.inkCam = camera;
  const context = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, options) {
    return context.call(this, type, this.id === "shore-canvas" && type === "webgl2"
      ? { ...options, preserveDrawingBuffer: true } : options);
  };
  localStorage.setItem(key, save);
  localStorage.setItem(key + ".seen", JSON.stringify(seen));
  localStorage.setItem("cosyworld.dialogue.sound", "off");
  localStorage.setItem("cosyworld.room-music", JSON.stringify({ enabled: false, volume: 0 }));
}
async function grab() {
  const canvas = document.getElementById("shore-canvas");
  const gl = canvas.getContext("webgl2");
  const { width, height } = canvas;
  document.dispatchEvent(new Event("visibilitychange"));
  await new Promise(requestAnimationFrame);
  await new Promise(requestAnimationFrame);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  const pixels = new Uint8Array(width * height * 4);
  gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
  let text = "";
  for (let i = 0; i < pixels.length; i += 32768) text += String.fromCharCode(...pixels.subarray(i, i + 32768));
  return { width, height, final: btoa(text), seen: window.inkSeen, hour: document.getElementById("stage").dataset.hour };
}
// Research only: the served module is patched in the browser to report and override the camera.
const pick = "const camera = skyCamera(", drawn = "data.set(floorMark.projection, 8);";
const report = `window.inkSeen={c0:window.inkC0,used:Array.from(camera),w:width,h:height,figures:Object.fromEntries(
  state.actors.map(a=>{const pose=placement.get(a.figure),p=pose&&(pose.home??pose.point);if(!p)return[a.id,null];
  const head={x:p.x,y:p.y+pose.metres,z:p.z},at=q=>{const s=projectFoot(q,camera,width,height,level);return[s.left,s.top,s.depth];};
  return[a.id,{head,foot:{x:p.x,y:p.y,z:p.z},headAt:at(head),footAt:at(p),turn:pose.restTurn,slot:a.slot}];}))};`;

// Round two: absolute cameras.
const second = {
  "6-sea-arrival": [-42.3, 9.0, -10.4, -0.5, 0.9, -0.10],
  "7-look-up": [-43.6, 6.1, -15.2, 0, 0.8, 0.25],
  "8-corner": [-41.8, 7.6, -12.6, -0.55, 0.85, -0.06],
  "9-sea-arrival-wide": [-42.3, 9.0, -10.4, -0.5, 0.75, -0.10],
  ...JSON.parse(process.env.INK_EXTRA || "{}"),
};
const round = n => Math.round(n * 1000) / 1000;
function framings([x, y, z, yaw, zoom = 1, shift = 0], T, V) {
  const f = [Math.sin(yaw), -Math.cos(yaw)];
  const corner = sign => {
    const turned = yaw + sign * 0.35;
    return [x - 1.5 * Math.cos(turned), y, z - 1.5 * Math.sin(turned), turned, 0.8, -0.04];
  };
  const length = Math.hypot(V.x - T.x, V.z - T.z), d = [(V.x - T.x) / length, (V.z - T.z) / length];
  const along = Math.atan2(-d[0], d[1]);
  const bx = V.x + 2.2 * d[0] + 0.6 * Math.cos(along), bz = V.z + 2.2 * d[1] + 0.6 * Math.sin(along);
  return {
    "1-today": null,
    "2-level-distance": [x - 6 * f[0], y + 3.5, z - 6 * f[1], yaw, 0.7, -0.12],
    "3-high-distance": [x, T.y - 0.6, z, yaw, 0.75, 0.22],
    "4-one-corner": corner(-1),
    "4-one-corner+": corner(1),
    "5-back-figure": [bx, V.y + 0.3, bz, Math.atan2(T.x - bx, -(T.z - bz)), 1, 0],
    ...second,
  };
}

const server = createServer();
await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const url = "http://127.0.0.1:" + server.address().port + "/?table=shoretest&shore=3d&ink=1";
const browser = await chromium.launch({ args: ["--use-angle=metal", "--enable-gpu"] });
const notes = [];
async function shoot(name, turn, camera) {
  const world = ismeneOpening(true);
  // Research only: Ismene becomes Tiresias by the game's own rule once the keeper holds her token.
  world.actors["greek-ismene"].heldItem = null;
  world.items["greek-household-token"].holder = "greek-colonus-keeper";
  settleForms(world, () => {});
  for (const id of ["vale", seer]) world.actors[id].place = scene;
  world.turn = Math.floor(world.turn / 48) * 48 + 48 + turn;
  world.revision = Math.max(world.revision, world.turn);
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, reducedMotion: "reduce" });
  page.setDefaultTimeout(45000);
  page.on("console", message => { if (!/404/.test(message.text())) notes.push(name + ": console " + message.type() + ": " + message.text()); });
  page.on("pageerror", error => notes.push(name + ": page error: " + error.message));
  await page.route("**/shore-view.mjs*", async route => {
    const response = await route.fetch();
    let body = await response.text();
    if (!body.includes(pick) || !body.includes(drawn)) notes.push(name + ": camera hook not found");
    body = body.replace(pick, "let camera = skyCamera(").replace(drawn,
      drawn + report).replace(/(let camera = skyCamera\([^;]*;)/, "$1window.inkC0=Array.from(camera);if(window.inkCam)camera=window.inkCam;");
    await route.fulfill({ response, body });
  });
  // Main at 421a69132 imports these two modules but its server does not list them, so the page gets them from disk.
  for (const file of ["resting-place.mjs", "grave-obols.mjs"])
    await page.route("**/card-game/world/" + file, async route => route.fulfill({
      contentType: "text/javascript", body: await readFile(new URL("../card-game/world/" + file, import.meta.url), "utf8") }));
  await page.addInitScript(hooks, { key, save: encodeSave(world), seen: [...availableCards(world), scene], camera });
  await page.goto(url);
  await revealOpening(page);
  await page.locator('#stage[data-shore="' + scene + '"] #shore-canvas').waitFor();
  await revealOpening(page);
  await page.waitForSelector('#cast [data-shore-model="' + seer + '"]');
  await page.waitForTimeout(2500);
  const shot = await page.evaluate(grab);
  await page.close();
  return shot;
}
try {
  for (const [time, turn] of [["day", 0], ["night", 24]]) {
    const dir = new URL(time + "/", out);
    await mkdir(dir, { recursive: true });
    const first = await shoot(time + " today", turn, null);
    const { c0, figures } = first.seen;
    const T = figures[seer].head, V = figures.vale.head;
    const record = { scene, timeOfDay: time, hour: first.hour, canvas: [first.width, first.height], stage: [first.seen.w, first.seen.h],
      fields: ["x", "y", "z", "yaw", "zoom", "shift"], forward: "(sin yaw, -cos yaw)", C0: c0.map(round),
      T: Object.values(T).map(round), V: Object.values(V).map(round), points: "T and V are head points [x, y, z]", framings: {} };
    const inside = shot => [seer, "vale"].some(id => {
      const [left, top] = shot.seen.figures[id].headAt;
      return left >= 0 && left <= shot.seen.w && top >= 0 && top <= shot.seen.h;
    });
    const lines = [];
    for (const [key, camera] of Object.entries(framings(c0, T, V))) {
      if (process.env.INK_ONLY && camera && !new RegExp(process.env.INK_ONLY).test(key)) continue;
      const name = key.replace("+", "");
      if (key.endsWith("+") && record.cornerYaw) continue;
      const shot = camera ? await shoot(time + " " + key, turn, camera) : first;
      if (name === "4-one-corner") {
        if (!inside(shot) && !key.endsWith("+")) continue;
        record.cornerYaw = key.endsWith("+") ? "yaw0 + 0.35" : "yaw0 - 0.35";
      }
      await writeFile(new URL(name + ".png", dir), png(shot.width, shot.height, Buffer.from(shot.final, "base64")));
      const screen = Object.fromEntries(Object.entries(shot.seen.figures).map(([id, at]) =>
        [id, at && { head: at.headAt.map(round), foot: at.footAt.map(round), turn: round(at.turn) }]));
      lines.push("  " + JSON.stringify(name) + ": " + JSON.stringify({ camera: shot.seen.used.map(round), screen }));
      console.log(time, lines.at(-1));
    }
    record.screenFields = "head and foot are [left px, top px, forward metres] on the stage; the canvas is the stage at 1.43 device pixels";
    await writeFile(new URL("camera.json", dir), JSON.stringify(record).slice(0, -1).replaceAll(',"', ',\n "').replace('{"', '{\n "')
      .replace('"framings":{}', '"framings": {\n' + lines.join(",\n") + "\n }") + "\n}\n");
    console.log(time, JSON.stringify({ C0: record.C0, T: record.T, V: record.V }));
  }
} finally {
  await browser.close();
  server.close();
}
for (const note of notes) console.log("NOTE " + note);
