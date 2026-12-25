import http from "node:http";
import { once } from "node:events";
import { open } from "node:fs/promises";
import { createHash } from "node:crypto";
import { pipeline } from "node:stream/promises";
import { fileURLToPath } from "node:url";
import { publicAssets } from "./public-assets.mjs";
import radioCatalog from "./assets/music/radio-catalog.json" with { type: "json" };

const playPolicy =
  "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self'; img-src 'self' data:; connect-src 'self'; media-src 'self' blob:; object-src 'none'; base-uri 'self'; frame-ancestors 'self'; form-action 'self'";
const embedPolicy = playPolicy.replace(
  "frame-ancestors 'self'",
  "frame-ancestors 'self' https://x.com https://*.x.com https://twitter.com https://*.twitter.com",
);
const authoringPolicy = playPolicy
  .replace("img-src 'self' data:", "img-src 'self' data: blob:")
  .replace(
    "connect-src 'self'",
    "connect-src 'self' https://api.github.com https://raw.githubusercontent.com",
  );

function storyBudget() {
  const value = Number(process.env.COSYWORLD_CARD_STORY_BUDGET_MS || 30_000);
  return Number.isFinite(value)
    ? Math.max(30_000, Math.min(value, 1_900_000))
    : 30_000;
}
const fingerprints = new Map();
const isMedia = (type) =>
  !type.startsWith("image/svg+xml") &&
  (/^(image|audio|video)\//.test(type) ||
    type === "model/gltf-binary" ||
    type === "application/octet-stream");

async function fingerprint(handle, key, offset) {
  const stat = await handle.stat({ bigint: true });
  if (BigInt(offset) > stat.size)
    throw new RangeError("The public asset offset exceeds its source.");
  const stamp = [stat.ino, stat.size, stat.mtimeNs, stat.ctimeNs].join(":");
  let cached = fingerprints.get(key);
  if (!cached || cached.stamp !== stamp) {
    const task = (async () => {
      const hash = createHash("sha256");
      for await (const chunk of handle.createReadStream({
        start: offset,
        autoClose: false,
      }))
        hash.update(chunk);
      return hash.digest("hex");
    })();
    cached = { stamp, task };
    fingerprints.set(key, cached);
  }
  try {
    return { length: Number(stat.size) - offset, hash: await cached.task };
  } catch (error) {
    if (fingerprints.get(key) === cached) fingerprints.delete(key);
    throw error;
  }
}

function unchanged(value, etag) {
  return String(value || "")
    .split(",")
    .some((candidate) => {
      candidate = candidate.trim();
      return candidate === "*" || candidate.replace(/^W\//, "") === etag;
    });
}

function byteRange(value, length) {
  if (typeof value !== "string" || !value.startsWith("bytes=")) return;
  const range = value.slice(6);
  if (range.includes(",")) return;
  const match = /^(\d*)-(\d*)$/.exec(range);
  if (!match || length === 0) return { invalid: true };
  const total = BigInt(length);
  if (!match[1]) {
    if (!match[2] || BigInt(match[2]) === 0n) return { invalid: true };
    const count = BigInt(match[2]);
    return {
      start: Number(count >= total ? 0n : total - count),
      end: length - 1,
    };
  }
  const start = BigInt(match[1]);
  const requestedEnd = match[2] ? BigInt(match[2]) : total - 1n;
  const end = requestedEnd >= total ? total - 1n : requestedEnd;
  return start > end
    ? { invalid: true }
    : { start: Number(start), end: Number(end) };
}

// The local server uses the Rust endpoint's UTC clock contract too.
export function radioSchedule(now = Date.now()) {
  let offset =
    now % radioCatalog.tracks.reduce((sum, track) => sum + track.durationMs, 0);
  for (const { file, title, durationMs } of radioCatalog.tracks) {
    if (offset < durationMs)
      return {
        station: "ratiradio",
        version: radioCatalog.version,
        serverTimeMs: now,
        track: { file, title, durationMs },
        startedAtMs: now - offset,
        endsAtMs: now - offset + durationMs,
      };
    offset -= durationMs;
  }
}

function embedPlayerPath(pathname, searchParams) {
  const base = /^\/(?:embed\/)?pip\/?$/u.test(pathname)
    ? "/embed/pip"
    : "/embed";
  const forwarded = [];
  for (const key of ["pack", "table"]) {
    const value = searchParams.get(key);
    if (value && /^[a-z0-9_-]{1,64}$/i.test(value))
      forwarded.push(`${key}=${value}`);
  }
  return forwarded.length ? `${base}?${forwarded.join("&amp;")}` : base;
}

export function createServer({
  assetRoot = new URL("./", import.meta.url),
  assetList = publicAssets,
  page = "index.html",
} = {}) {
  const assets = new Map(
    assetList.map(({ file, contentType, source = file, offset = 0 }) => {
      if (!Number.isSafeInteger(offset) || offset < 0)
        throw new RangeError("A public asset needs a whole source offset.");
      return [`/${file}`, { file, contentType, source, offset }];
    }),
  );
  assets.set("/", assets.get(`/${page}`));
  assets.set("/pip", assets.get(`/${page}`));
  assets.set("/pip/", assets.get(`/${page}`));
  assets.set("/embed", assets.get(`/${page}`));
  assets.set("/embed/", assets.get(`/${page}`));
  assets.set("/embed/pip", assets.get(`/${page}`));
  assets.set("/embed/pip/", assets.get(`/${page}`));
  assets.set("/privacy", assets.get("/privacy.html"));
  return http.createServer(async (req, res) => {
    const url = new URL(req.url, "http://localhost");
    const pathname = url.pathname;
    if (pathname === "/card-game/radio" && req.method === "GET") {
      res.writeHead(200, {
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
      });
      res.end(JSON.stringify(radioSchedule()));
      return;
    }
    const authoring = pathname === "/make" || pathname === "/make/";
    const embedded = pathname === "/embed" || pathname.startsWith("/embed/");
    const path = authoring
      ? `/${page}`
      : pathname.startsWith("/card-game/")
        ? pathname.slice("/card-game".length)
        : pathname;
    if (pathname === "/card-game/metrics" && req.method === "POST") {
      req.resume();
      res.writeHead(204);
      res.end();
      return;
    }
    if (
      ["/card-game/text", "/card-game/memory-summaries"].includes(pathname) &&
      req.method === "POST"
    ) {
      // Use the same Rust service as production. Keep provider keys there.
      const origin = process.env.COSYWORLD_CARD_TEXT_ORIGIN;
      if (!origin) {
        res.writeHead(503, { "Content-Type": "application/json" });
        res.end(
          JSON.stringify({
            error: "Set COSYWORLD_CARD_TEXT_ORIGIN to the Rust game server.",
          }),
        );
        return;
      }
      try {
        const chunks = [];
        let size = 0;
        for await (const chunk of req) {
          size += chunk.length;
          if (size > 64 * 1024) {
            res.writeHead(413);
            res.end();
            return;
          }
          chunks.push(chunk);
        }
        const abort = new AbortController();
        res.on("close", () => abort.abort());
        const response = await fetch(new URL(pathname, origin), {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Accept: req.headers.accept || "application/json",
          },
          body: Buffer.concat(chunks),
          signal: AbortSignal.any([
            abort.signal,
            AbortSignal.timeout(storyBudget() - 2_000),
          ]),
        });
        res.writeHead(response.status, {
          "Content-Type":
            response.headers.get("content-type") || "application/json",
          "Cache-Control": "no-store, no-transform",
          "X-Accel-Buffering": "no",
        });
        res.flushHeaders();
        for await (const chunk of response.body) {
          if (!res.write(chunk))
            await once(res, "drain", { signal: abort.signal });
        }
        res.end();
      } catch {
        if (res.headersSent) {
          res.end();
          return;
        }
        res.writeHead(503);
        res.end(
          JSON.stringify({ error: "The story service is taking a moment." }),
        );
      }
      return;
    }
    const asset = assets.get(path);
    if (!asset || !["GET", "HEAD"].includes(req.method)) {
      res.writeHead(404);
      res.end("Choose the card table at /.");
      return;
    }
    let handle;
    try {
      const file = new URL(asset.source, assetRoot);
      handle = await open(file);
      const headers = {
        "Content-Type": asset.contentType,
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": authoring
          ? authoringPolicy
          : embedded
            ? embedPolicy
            : playPolicy,
        "Referrer-Policy": "no-referrer",
      };
      if (asset.file === page) {
        const source = await handle.readFile();
        if (asset.offset > source.length)
          throw new RangeError("The public asset offset exceeds its source.");
        const playerPath = embedPlayerPath(pathname, url.searchParams);
        let html = source
          .subarray(asset.offset)
          .toString()
          .replace(
            'name="cosy-story-budget-ms" content="30000"',
            `name="cosy-story-budget-ms" content="${storyBudget()}"`,
          );
        if (playerPath !== "/embed")
          html = html.replace(
            'name="twitter:player" content="https://lonelyforest.com/embed"',
            `name="twitter:player" content="https://lonelyforest.com${playerPath}"`,
          );
        const body = Buffer.from(html);
        res.writeHead(200, { ...headers, "Content-Length": body.length });
        res.end(req.method === "HEAD" ? undefined : body);
        return;
      }
      const { length, hash } = await fingerprint(
        handle,
        `${file.href}#offset=${asset.offset}`,
        asset.offset,
      );
      const etag = `"${hash}"`;
      const media = isMedia(asset.contentType);
      headers.ETag = media ? etag : `W/${etag}`;
      headers["Cache-Control"] =
        /^\?v=[0-9a-f]{16,}$/u.test(url.search) && hash.startsWith(url.search.slice(3))
          ? "public, max-age=31536000, immutable"
          : "public, no-cache";
      if (media) headers["Accept-Ranges"] = "bytes";
      else headers.Vary = "Accept-Encoding";
      if (unchanged(req.headers["if-none-match"], etag)) {
        res.writeHead(304, headers);
        res.end();
        return;
      }
      const range =
        req.method === "GET" &&
        media &&
        (!req.headers["if-range"] || req.headers["if-range"] === etag)
          ? byteRange(req.headers.range, length)
          : undefined;
      if (range?.invalid) {
        res.writeHead(416, {
          ...headers,
          "Content-Range": `bytes */${length}`,
          "Content-Length": 0,
        });
        res.end();
        return;
      }
      res.writeHead(range ? 206 : 200, {
        ...headers,
        "Content-Length": range ? range.end - range.start + 1 : length,
        ...(range
          ? { "Content-Range": `bytes ${range.start}-${range.end}/${length}` }
          : {}),
      });
      if (req.method === "HEAD") res.end();
      else
        await pipeline(
          handle.createReadStream({
            start: asset.offset + (range?.start || 0),
            ...(range ? { end: asset.offset + range.end } : {}),
            autoClose: false,
          }),
          res,
        );
    } catch {
      if (res.headersSent) res.destroy();
      else {
        res.writeHead(500);
        res.end(
          "The card table is taking a moment. Please restart the local server.",
        );
      }
    } finally {
      await handle?.close();
    }
  });
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const port = Number(process.env.COSYWORLD_CARD_PORT || 4177);
  const page = process.env.COSYWORLD_CARD_BUNDLE === "1" ? "bundle/index.html" : undefined;
  const { bundleAssets } = page ? await import("../scripts/build-card-bundle.mjs") : {};
  const server = createServer({ page, assetList: page && [...publicAssets, ...bundleAssets()] });
  server.on("error", (error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
  server.listen(port, "127.0.0.1", () =>
    console.log(`CosyWorld card table: http://127.0.0.1:${port}`),
  );
}
