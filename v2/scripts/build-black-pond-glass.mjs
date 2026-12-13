import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { deflateSync } from "node:zlib";
import { build } from "esbuild";

const target = process.argv[2];
const pip = process.argv.includes("--pip");
if (!target?.endsWith(".html"))
  throw Error("Provide the destination path for the standalone .html file");
const root = new URL("../card-game/", import.meta.url);
const dir = new URL("black-pond/ink/", root);
const source = (name) => readFileSync(new URL(name, dir), "utf8");
const { outputFiles } = await build({
  entryPoints: [fileURLToPath(new URL("glass.mjs", dir))],
  format: "iife",
  external: pip ? [] : ["./spirits.mjs"],
  define: { "import.meta.url": "document.baseURI" },
  target: "es2022",
  bundle: true,
  minify: true,
  write: false,
});
const files = {};
const models = {};
for (const path of [
  "assets/optimized/stage/png/pond.webp",
  "assets/greek-drama/academy-porch.webp",
  "assets/greek-drama/academy-porch-night.webp",
  "assets/music/pond-1.mp3",
]) {
  const type = path.endsWith(".mp3") ? "audio/mpeg" : "image/webp";
  const data = readFileSync(new URL(path, root)).toString("base64");
  files["../../" + path] = "data:" + type + ";base64," + data;
}
const cast = ["vale", "mara"];
if (pip) cast.push("cast/pip");
for (const name of cast) {
  const path = "assets/black-pond/" + name + ".glb";
  const data = readFileSync(new URL(path, root));
  if (name === "cast/pip") hover(data);
  models[path] = deflateSync(data, { level: 9 }).toString("base64");
}
const script = [
  "globalThis.glassFiles=" + JSON.stringify(files),
  "globalThis.inkModels=" + JSON.stringify(models),
  outputFiles[0].text,
].join(";");
const html = source("glass.html")
  .replace(
    '<link rel="stylesheet" href="./glass.css" />',
    () => "<style>" + source("glass.css") + "</style>",
  )
  .replace(
    '<script type="module" src="./glass.mjs"></script>',
    () =>
      "<script>" + script.replace(/<\/script/gi, "<\\/script") + "</script>",
  );
if (!html.includes("globalThis.inkModels=") || !html.includes("<style>"))
  throw Error("The scene markup changed. Check the script and style links.");
writeFileSync(target, html, { flag: "wx" });

function hover(bytes) {
  const end = 20 + bytes.readUInt32LE(12);
  const { animations, accessors, bufferViews, nodes } = JSON.parse(
    bytes.toString("utf8", 20, end),
  );
  const clip = animations.find((a) => a.name === "Idle");
  if (!clip) throw Error("Pip needs the idle cycle");
  for (const { target, sampler } of clip.channels) {
    if (target.path !== "rotation") continue;
    const [joint, side] = nodes[target.node].name.split(".");
    if (!["Wing", "Thigh", "Shin", "Foot"].includes(joint)) continue;
    const track = accessors[clip.samplers[sampler].output];
    const view = bufferViews[track.bufferView];
    if (
      track.type !== "VEC4" ||
      track.componentType !== 5126 ||
      view.byteStride ||
      track.count < 25
    )
      throw Error("Pip's rotation keys changed");
    const start = end + 8 + (view.byteOffset ?? 0) + (track.byteOffset ?? 0);
    const sign = side === "L" ? 1 : -1;
    for (let k = 0; k < track.count; k++) {
      const phase = (k / (track.count - 1)) * Math.PI * 2;
      const beat = Math.sin(8 * phase + 0.28 * Math.sin(phase));
      const kick = Math.cos(phase) * 0.06;
      let angles;
      if (joint === "Wing")
        angles = [
          0.17,
          sign * (-0.24 + 0.47 * beat),
          sign * (0.77 + 0.28 * beat),
        ];
      if (joint === "Thigh") angles = [-0.21 + sign * (0.14 + kick), 0, 0];
      if (joint === "Shin") angles = [0.66 - sign * (0.23 + kick), 0, 0];
      if (joint === "Foot") angles = [0.28, 0, 0];
      const [x, y, z] = angles.map((v) => v * 0.5);
      const [a, b, c] = [x, y, z].map(Math.sin);
      const [d, e, f] = [x, y, z].map(Math.cos);
      const q = [
        a * e * f - d * b * c,
        d * b * f + a * e * c,
        d * e * c - a * b * f,
        d * e * f + a * b * c,
      ];
      q.forEach((v, i) => bytes.writeFloatLE(v, start + 16 * k + i * 4));
    }
  }
}
