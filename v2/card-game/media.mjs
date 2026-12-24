import hashes from "./media-manifest.json" with { type: "json" };

const base = new URL("./", import.meta.url);
const plain = new URL(base.href.replace(/\/build\/[0-9a-f]{16}\/$/u, "/"));
const resolved = new Map();

function defaultAssetBase() {
  const meta = globalThis.document?.querySelector?.('meta[name="cosy-asset-base"]');
  const value = meta?.getAttribute?.("content");
  return typeof value === "string" ? value.trim().replace(/\/+$/, "") : "";
}

// Media URLs carry their content hash so browsers can keep unchanged bytes.
export function mediaUrl(source, assetBase = defaultAssetBase()) {
  if (typeof source !== "string" || !source) return source;
  const cdn = typeof assetBase === "string" ? assetBase.trim().replace(/\/+$/, "") : "";
  const cacheKey = `${cdn}\0${source}`;
  if (resolved.has(cacheKey)) return resolved.get(cacheKey);
  let url;
  try {
    url = new URL(source, base);
  } catch {
    return source;
  }
  if (url.origin !== base.origin) return source;
  const path = url.pathname.startsWith(base.pathname)
    ? url.pathname.slice(base.pathname.length)
    : url.pathname.replace(/^\/card-game\//, "").replace(/^\//, "");
  const hash = hashes[path];
  if (!hash) return source;
  let value;
  if (cdn) {
    const dot = path.lastIndexOf(".");
    const ext = dot >= 0 ? path.slice(dot + 1).toLowerCase() : "";
    value = `${cdn}/sha256/${hash}${ext ? `.${ext}` : ""}${url.hash}`;
  } else {
    const target = new URL(path, plain);
    target.search = url.search;
    target.hash = url.hash;
    target.searchParams.set("v", hash);
    value = target.href;
  }
  resolved.set(cacheKey, value);
  return value;
}
