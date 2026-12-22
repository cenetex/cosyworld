import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const root = fileURLToPath(new URL("../card-game/", import.meta.url));
const indexFile = new URL("../card-game/index.html", import.meta.url);

const { metafile } = await build({
  absWorkingDir: root,
  entryPoints: ["entry.mjs"],
  bundle: true,
  write: false,
  metafile: true,
  format: "esm",
  outdir: "unwritten",
  logLevel: "silent",
});
const seen = new Set(["entry.mjs"]);
for (const file of seen)
  for (const { path, kind } of metafile.inputs[file].imports)
    if (kind === "import-statement") seen.add(path);
seen.delete("entry.mjs");

const links = [...seen].sort().map((file) => {
  const as = file.endsWith(".json") ? ' as="json"' : "";
  return `    <link rel="modulepreload"${as} href="./${file}" />\n`;
});
const entry = '    <script type="module" src="./entry.mjs"></script>';
const listed = / *<link rel="modulepreload"[^\n]*\n/g;
const index = await readFile(indexFile, "utf8");
if (!index.includes(entry)) throw new Error("Keep the entry module script in index.html.");
const updated = index.replace(listed, "").replace(entry, () => links.join("") + entry);
if (process.argv.includes("--check")) {
  if (index !== updated)
    throw new Error("The module preload list is stale. Run npm run regen.");
} else if (index !== updated) await writeFile(indexFile, updated);
console.log(`Module preload list: ${links.length} files.`);
