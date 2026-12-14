import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { deflateSync } from "node:zlib";
import { build } from "esbuild";
import { people } from "../card-game/rules.mjs";
import { greekModels, packedModels } from "../card-game/greek-models.mjs";
import { voidModels } from "../card-game/void-models.mjs";
import { sculpted } from "../card-game/black-pond/ink/stage-figures.mjs";

const output = process.argv[2];
if (!output?.endsWith(".html")) throw Error("Supply a new output .html path");
const game = new URL("../card-game/", import.meta.url);
const file = (path) => readFileSync(new URL(path, game));
const response = (path) => new Response(file(path));
const groups = {},
  names = {},
  models = {};
function add(group, id, name, bytes) {
  (groups[group] ??= []).push(id);
  names[id] = name;
  if (bytes) models[id] = deflateSync(new Uint8Array(bytes)).toString("base64");
}
for (const [family, label] of Object.entries({
  Fate: "The Fates",
  Ruby: "Ruby High",
  Solar: "Solar Temple",
  Visitors: "Visitors",
})) {
  const cast = JSON.parse(file("assets/" + family.toLowerCase() + "-stage/cast.json"));
  const load = packedModels(cast, family, response);
  for (const [id, actor] of Object.entries(cast.actors)) add(label, id, actor.name, await load(id));
}
for (const [id, actor] of Object.entries(people)) if (sculpted(id)) add("Woodland & archive", id, actor.name);
for (const { id, name } of JSON.parse(file("shared-cast.json")).avatars)
  add("Travellers", id, name, file("assets/black-pond/" + id + ".glb"));
for (const [id, key] of [
  ["moth", "pip"],
  ["keeper", "keeper"],
])
  add("Spirits", id, people[id].name, file("assets/black-pond/cast/" + key + ".glb"));
const greek = greekModels(response);
for (const id of ["greek-shipmaster", "greek-antigone", "greek-guard"])
  add("Greek Drama", id, people[id].name, await greek(id));
add(
  "The Void",
  "elysium-claude",
  people["elysium-claude"].name,
  await voidModels(response)("elysium-claude"),
);

const { outputFiles } = await build({
  entryPoints: [fileURLToPath(new URL("./cast-study/viewer.mjs", import.meta.url))],
  bundle: true,
  write: false,
  minify: true,
  format: "iife",
  target: "es2022",
  define: { "import.meta.url": "document.baseURI" },
});
const source =
  "globalThis.stageStudy=" + JSON.stringify({ groups, names, models }) + ";" + outputFiles[0].text;
const html = file("../scripts/cast-study/index.html")
  .toString()
  .replace("</body>", () => "<script>" + source.replace(/<\/script/gi, "<\\/script") + "</script></body>");
writeFileSync(output, html, { flag: "wx" });
console.log(Object.keys(names).length + " models, " + Buffer.byteLength(html) + " bytes");
