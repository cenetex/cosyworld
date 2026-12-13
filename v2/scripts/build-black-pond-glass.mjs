import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { deflateSync } from "node:zlib";
import { build } from "esbuild";

const target = process.argv[2];
if (!target?.endsWith(".html"))
  throw Error("Provide the destination path for the standalone .html file");
const root = new URL("../card-game/", import.meta.url);
const dir = new URL("black-pond/ink/", root);
const source = (name) => readFileSync(new URL(name, dir), "utf8");
const { outputFiles } = await build({
  entryPoints: [fileURLToPath(new URL("glass.mjs", dir))],
  format: "iife",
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
for (const name of ["vale", "mara"]) {
  const path = "assets/black-pond/" + name + ".glb";
  const data = readFileSync(new URL(path, root));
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
