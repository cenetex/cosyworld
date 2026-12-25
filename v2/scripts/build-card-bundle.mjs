import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { basename, extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { brotliCompressSync, constants } from "node:zlib";

const root = fileURLToPath(new URL("../card-game/", import.meta.url));
const SHEET = / *<link rel="stylesheet" href="\.\/([^"]+)" \/>\n/g;
const START = '    <script type="module" async fetchpriority="high" src="./start.mjs"></script>\n';
const HEAD = `    <link rel="stylesheet" href="./bundle/style.css" />
    <link rel="preload" as="fetch" href="/auth/account" crossorigin />
`;
const LATER = ["shore-entry.mjs", "shore-gpu.mjs", "shore-actors.mjs", "shore-actor-render.mjs", "realm-geometry.mjs"];
const BASE = "cosyModuleBase";
const TYPES = {
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
};

export function bundleAssets(folder = join(root, "bundle")) {
  if (!existsSync(folder)) throw new Error("Run node v2/scripts/build-card-bundle.mjs first.");
  return readdirSync(folder)
    .sort()
    .map((name) => {
      const bytes = readFileSync(join(folder, name));
      return {
        file: `bundle/${name}`,
        contentType: TYPES[extname(name.replace(/\.br$/u, ""))],
        hash: createHash("sha256").update(bytes).digest("hex"),
        size: bytes.length,
      };
    });
}

const slim = {
  "image-variants.json": ({ images }) => ({
    images: Object.fromEntries(
      Object.entries(images).map(([file, { stage, card, phone, avif }]) => [
        file,
        {
          stage,
          card,
          phone,
          ...(avif && {
            avif: { files: Object.fromEntries(Object.entries(avif.files).map(([size, { path }]) => [size, { path }])) },
          }),
        },
      ]),
    ),
  }),
};
const parsedJson = {
  name: "parsed-json",
  setup({ onLoad }) {
    onLoad({ filter: /\.json$/ }, ({ path }) => {
      const value = JSON.parse(readFileSync(path, "utf8"));
      const text = JSON.stringify(slim[basename(path)]?.(value) ?? value);
      if (text.length < 10_000) return { contents: text, loader: "json" };
      return { contents: `export default /* @__PURE__ */ JSON.parse(${JSON.stringify(text)});`, loader: "js" };
    });
  },
};

export async function bundleFiles() {
  const { build } = await import("esbuild");
  const page = readFileSync(join(root, "index.html"), "utf8");
  if (!page.includes(START)) throw new Error("Keep the start module script in index.html.");
  const sheets = [...page.matchAll(SHEET)].map(([, file]) => file);
  const shared = { absWorkingDir: root, bundle: true, write: false, minify: true, legalComments: "none" };
  const [code, style] = await Promise.all([
    build({
      ...shared,
      entryPoints: ["start.mjs", "play-worker.mjs"],
      splitting: true,
      metafile: true,
      format: "esm",
      target: "es2022",
      outdir: "bundle",
      outExtension: { ".js": ".mjs" },
      chunkNames: "[name]-[hash]",
      define: { "import.meta.url": BASE, "import.meta.worker": '"./bundle/play-worker.mjs"' },
      banner: { js: `const ${BASE}=new URL("../module",import.meta.url).href;` },
      plugins: [parsedJson],
    }),
    build({
      ...shared,
      stdin: { contents: sheets.map((file) => `@import "./${file}";`).join("\n"), loader: "css", resolveDir: root },
    }),
  ]);
  const { outputs } = code.metafile;
  const named = (entry) => Object.keys(outputs).find((file) => outputs[file].entryPoint === entry);
  const reached = (entries) => {
    const found = new Set(entries.map(named));
    for (const file of found)
      for (const { path, kind } of outputs[file].imports) if (kind === "import-statement") found.add(path);
    return found;
  };
  const needed = reached(["entry.mjs", "app.mjs"]);
  const later = reached(LATER).difference(needed);
  if (outputs[named("start.mjs")].imports.some(({ kind }) => kind === "import-statement"))
    throw new Error("The start module must load alone, so it can retry the other files.");
  const link = (rel) => (file) => `    <link rel="${rel}" href="./${file}" />\n`;
  const links = [...[...needed].map(link("modulepreload")), ...[...later].map(link("cosy-later"))];
  const files = new Map(code.outputFiles.map(({ path, contents }) => [basename(path), Buffer.from(contents)]));
  files.set("style.css", Buffer.from(style.outputFiles[0].contents));
  let placed = false;
  files.set(
    "index.html",
    Buffer.from(
      page
        .replace(SHEET, () => (placed ? "" : ((placed = true), HEAD)))
        .replace(START, () => links.join("") + START.replace("./", "./bundle/")),
    ),
  );
  return files;
}

export async function writeBundle(out = join(root, "bundle")) {
  const files = await bundleFiles();
  const scratch = `${out}.${process.pid}`;
  mkdirSync(scratch, { recursive: true });
  for (const [name, bytes] of files) {
    writeFileSync(join(scratch, name), bytes);
    if (name !== "index.html")
      writeFileSync(
        join(scratch, `${name}.br`),
        brotliCompressSync(bytes, { params: { [constants.BROTLI_PARAM_SIZE_HINT]: bytes.length } }),
      );
  }
  rmSync(out, { recursive: true, force: true });
  renameSync(scratch, out);
  return files;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const files = await writeBundle(process.argv[2] && resolve(process.argv[2]));
  console.log(`Page bundle: ${files.size} files.`);
}
