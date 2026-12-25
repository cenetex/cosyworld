import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { publicAssets } from "../card-game/public-assets.mjs";

const defaultCardGameDir = fileURLToPath(
  new URL("../card-game/", import.meta.url),
);

const isCdnAsset = (contentType) =>
  /^(image|audio)\//.test(contentType) ||
  contentType === "model/gltf-binary" ||
  contentType === "application/octet-stream";

const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");

function extensionOf(file) {
  const dot = file.lastIndexOf(".");
  return dot >= 0 ? file.slice(dot + 1).toLowerCase() : "";
}

export function stageCdnAssets(
  outDir,
  { assets = publicAssets, cardGameDir = defaultCardGameDir } = {},
) {
  const objects = new Map();
  let fileCount = 0;
  let totalBytes = 0;
  for (const asset of assets) {
    if (!isCdnAsset(asset.contentType)) continue;
    const raw = readFileSync(join(cardGameDir, asset.source || asset.file));
    const offset = asset.offset || 0;
    const body = offset ? raw.subarray(offset) : raw;
    const hash = sha256(body);
    const ext = extensionOf(asset.file);
    const key = `sha256/${hash.slice(0, 16)}${ext ? `.${ext}` : ""}`;
    fileCount += 1;
    let record = objects.get(key);
    if (!record) {
      const target = join(outDir, key);
      mkdirSync(dirname(target), { recursive: true });
      writeFileSync(target, body);
      totalBytes += body.length;
      record = {
        sha256: hash,
        contentType: asset.contentType,
        size: body.length,
        files: [],
      };
      objects.set(key, record);
    }
    record.files.push(asset.file);
  }
  const manifestPath = join(outDir, "cdn-manifest.json");
  const sorted = Object.fromEntries(
    [...objects.entries()].sort(([a], [b]) => a.localeCompare(b)),
  );
  writeFileSync(manifestPath, `${JSON.stringify(sorted, null, 2)}\n`);
  return {
    objects: objects.size,
    files: fileCount,
    bytes: totalBytes,
    manifestPath,
  };
}

function option(name) {
  const index = process.argv.indexOf(name);
  if (index < 0) return null;
  if (!process.argv[index + 1]) throw new Error(`${name} needs a value`);
  return process.argv[index + 1];
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const stageDir = option("--stage");
  const bucket = option("--bucket");
  const endpointUrl = option("--endpoint-url");
  const dryRun = process.argv.includes("--dry-run");
  if (!stageDir && !bucket) {
    throw new Error("Pass --stage <dir> or --bucket s3://<bucket>[/prefix].");
  }
  if (stageDir) {
    const summary = stageCdnAssets(stageDir);
    console.log(
      `Staged ${summary.objects} CDN objects (${summary.files} files, ${summary.bytes} bytes) to ${stageDir}.`,
    );
  }
  if (bucket) {
    const scratch = mkdtempSync(join(tmpdir(), "cosyworld-cdn-sync-"));
    try {
      const summary = stageCdnAssets(scratch);
      const target = `${bucket.replace(/\/+$/, "")}/sha256`;
      const args = [
        "s3",
        "sync",
        join(scratch, "sha256"),
        target,
        "--size-only",
        "--cache-control",
        "public, max-age=31536000, immutable",
      ];
      if (endpointUrl) args.push("--endpoint-url", endpointUrl);
      if (dryRun) args.push("--dryrun");
      execFileSync("aws", args, { stdio: "inherit" });
      console.log(
        `Synced ${summary.objects} CDN objects (${summary.files} files, ${summary.bytes} bytes) to ${target}.`,
      );
    } finally {
      rmSync(scratch, { recursive: true, force: true });
    }
  }
}
