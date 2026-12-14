import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { deflateSync } from "node:zlib";
import { build } from "esbuild";
import { castIds } from "../card-game/black-pond/ink/anime-story.mjs";

const output = process.argv[2];
if (!output?.endsWith(".html"))
  throw Error("Choose a new .html file for the studio.");
const base = new URL("../card-game/", import.meta.url);
const folder = new URL("black-pond/ink/", base);
const read = (name) => readFileSync(new URL(name, folder), "utf8");
const { outputFiles } = await build({
  entryPoints: [fileURLToPath(new URL("anime.mjs", folder))],
  target: "es2022",
  bundle: true,
  format: "iife",
  minify: true,
  write: false,
  define: { "import.meta.url": "document.baseURI" },
});
const models = {};
for (const id of castIds) {
  const path = "assets/black-pond/" + id + ".glb";
  models[path] = deflateSync(readFileSync(new URL(path, base)), {
    level: 9,
  }).toString("base64");
}
const js =
  "globalThis.inkModels=" + JSON.stringify(models) + ";" + outputFiles[0].text;
const html = read("anime.html")
  .replace(
    '<link rel="stylesheet" href="./anime.css" />',
    () => "<style>" + read("anime.css") + "</style>",
  )
  .replace(
    '<script type="module" src="./anime.mjs"></script>',
    () => "<script>" + js.replace(/<\/script/gi, "<\\/script") + "</script>",
  );
if (!html.includes("<style>") || !html.includes("globalThis.inkModels="))
  throw Error("Recheck studio entry points.");
writeFileSync(output, html, { flag: "wx" });
console.log(
  "Packed",
  castIds.length,
  "travellers into",
  Buffer.byteLength(html),
  "bytes.",
);
