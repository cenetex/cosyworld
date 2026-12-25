import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { createHash } from "node:crypto";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { publicAssets } from "../card-game/public-assets.mjs";
import { bundleAssets } from "./build-card-bundle.mjs";

const manifestPath = new URL(
  "../card-game/media-manifest.json",
  import.meta.url,
);
const option = (name) => {
  const index = process.argv.indexOf(name);
  if (index < 0) return null;
  if (!process.argv[index + 1]) throw new Error(`${name} needs a path`);
  return process.argv[index + 1];
};
const check = process.argv.includes("--check");
const manifestOut = option("--manifest");
const releaseOut = option("--release");
const hash = (body) => createHash("sha256").update(body).digest("hex");
const source = (file) => new URL(`../card-game/${file}`, import.meta.url);
function assetBytes(asset) {
  const bytes = readFileSync(source(asset.source || asset.file));
  const offset = asset.offset || 0;
  if (!Number.isSafeInteger(offset) || offset < 0 || offset > bytes.length)
    throw new Error(`Invalid source offset for ${asset.file}`);
  if (asset.sourceHash && hash(bytes) !== asset.sourceHash)
    throw new Error(
      `Music source changed: ${asset.source}. Run npm run v2:card:music:build.`,
    );
  if (
    asset.source &&
    !publicAssets.some((entry) => entry.file === asset.source && !entry.source)
  )
    throw new Error(`Publish the original source for ${asset.file}`);
  return bytes.subarray(offset);
}
const knownPath = option("--known");
const known = knownPath && JSON.parse(readFileSync(knownPath, "utf8")).files;
function measure(asset) {
  if (known && !existsSync(source(asset.source || asset.file))) {
    const entry = known[`card-game/${asset.file}`];
    if (!entry) throw new Error(`${asset.file} is not checked out or known`);
    return { hash: entry.sha256, size: entry.size };
  }
  const bytes = assetBytes(asset);
  return { hash: hash(bytes), size: bytes.length };
}
const measured = new Map(publicAssets.map((asset) => [asset, measure(asset)]));
const media = Object.fromEntries(
  publicAssets
    .filter(
      ({ contentType }) =>
        /^(image|audio)\//.test(contentType) ||
        contentType === "model/gltf-binary" ||
        contentType === "application/octet-stream",
    )
    .map((asset) => [asset.file, measured.get(asset).hash.slice(0, 16)]),
);
const manifest = `${JSON.stringify(media, null, 2)}\n`;
if (check || manifestOut || releaseOut) {
  if (readFileSync(manifestPath, "utf8") !== manifest)
    throw new Error(
      "Card media hashes changed. Run npm run v2:card:assets:build.",
    );
} else writeFileSync(manifestPath, manifest);
const assets = publicAssets.map((asset) => ({
  ...asset,
  ...measured.get(asset),
}));
if (manifestOut || releaseOut) assets.push(...bundleAssets());
const identity = hash(JSON.stringify(assets.map(({ file, hash }) => [file, hash])));

const isMedia = (type) =>
  !type.startsWith("image/svg+xml") &&
  (/^(image|audio|video)\//.test(type) ||
    type === "model/gltf-binary" ||
    type === "application/octet-stream");
const files = Object.fromEntries(
  assets.map(({ file, contentType, hash, size, source, offset }) => [
    `card-game/${file}`,
    {
      type: contentType,
      sha256: hash,
      size,
      ...(source && { source: `card-game/${source}`, offset }),
    },
  ]),
);
const dirs = {
  "card-game": new URL("../card-game/", import.meta.url),
  card_shared: new URL(
    "../orchestrator-rust/src/card_shared/",
    import.meta.url,
  ),
  card_narrative: new URL(
    "../orchestrator-rust/src/card_narrative/",
    import.meta.url,
  ),
};
const server = [
  "card-game/senses.json",
  "card-game/generic-nouns.json",
  "card-game/unfound-blurs.json",
  "card-game/elysium-encounters.json",
  "card-game/assets/discord-faces.json",
  "card-game/assets/music/radio-catalog.json",
  "card_narrative/authored-text.json",
  "card_shared/content.json",
  "card_shared/narrator.js",
  "card_shared/engine.js",
];
const split = (key) => [key.split("/")[0], key.slice(key.indexOf("/") + 1)];
for (const key of server) {
  const [dir, file] = split(key);
  const bytes = readFileSync(new URL(file, dirs[dir]));
  files[key] ??= { sha256: hash(bytes), size: bytes.length };
}
const full = (located) =>
  `${JSON.stringify({ sha256: identity, dirs: located, files }, null, 1)}\n`;
const here = Object.fromEntries(
  Object.entries(dirs).map(([dir, url]) => [dir, fileURLToPath(url)]),
);
if (manifestOut === "-") process.stdout.write(full(here));
else if (manifestOut) writeFileSync(manifestOut, full(here));
if (releaseOut) {
  const copy = (layer, dir, file) => {
    const out = join(releaseOut, layer, dir, file);
    mkdirSync(dirname(out), { recursive: true });
    copyFileSync(new URL(file, dirs[dir]), out);
  };
  for (const { file, contentType, source } of assets)
    if (!source)
      copy(isMedia(contentType) ? "media" : "text", "card-game", file);
  for (const key of server) copy("text", ...split(key));
  const named = Object.fromEntries(Object.keys(dirs).map((dir) => [dir, dir]));
  writeFileSync(join(releaseOut, "text", "manifest.json"), full(named));
}
(manifestOut === "-" ? console.error : console.log)(
  `Card assets ${identity}: ${publicAssets.length} files${releaseOut ? ` -> ${releaseOut}` : ""}.`,
);
