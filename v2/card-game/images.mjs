import variants from "./image-variants.json" with { type: "json" };
import { installImageRetry } from "./image-retry.mjs";
import { mediaUrl } from "./media.mjs";

installImageRetry();

const AVIF_SAMPLE =
  "data:image/avif;base64,AAAAHGZ0eXBhdmlmAAAAAGF2aWZtaWYxbWlhZgAAAYRtZXRhAAAAAAAAACFoZGxyAAAAAAAAAABwaWN0AAAAAAAAAAAAAAAAAAAAAA5waXRtAAAAAAABAAAANGlsb2MAAAAAREAAAgACAAAAAAGoAAEAAAAAAAAAEAABAAAAAAG4AAEAAAAAAAAAGQAAADhpaW5mAAAAAAACAAAAFWluZmUCAAAAAAEAAGF2MDEAAAAAFWluZmUCAAAAAAIAAGF2MDEAAAAAw2lwcnAAAACdaXBjbwAAABNjb2xybmNseAABAA0ABoAAAAAMYXYxQ4EAHAAAAAAUaXNwZQAAAAAAAAACAAAAAgAAAA5waXhpAAAAAAEIAAAAOGF1eEMAAAAAdXJuOm1wZWc6bXBlZ0I6Y2ljcDpzeXN0ZW1zOmF1eGlsaWFyeTphbHBoYQAAAAAMYXYxQ4EgAgAAAAAQcGl4aQAAAAADCAgIAAAAHmlwbWEAAAAAAAAAAgABBAGGAwcAAgSCAwSFAAAAGmlyZWYAAAAAAAAADmF1eGwAAgABAAEAAAAxbWRhdBIACgQYADYVMgYbAAABQA8SAAoHOAA2EBDQaTIMGwAAAEAAsBJUn+rA";
export async function readsAvif(Picture = globalThis.Image) {
  if (!Picture?.prototype?.decode) return false;
  const sample = Object.assign(new Picture(), { src: AVIF_SAMPLE });
  return Promise.race([
    sample.decode().then(() => sample.naturalWidth === 2, () => false),
    new Promise((resolve) => setTimeout(resolve, 500, false)),
  ]);
}
const avif = await readsAvif();

const base = new URL("./", import.meta.url);
const resolved = new Map();
// Narrow screens paint the stage from a copy at most 960 px on its long side,
// which decodes to a third of the full painting's memory.
const narrow = globalThis.matchMedia?.("(max-width: 640px)");

// Catalog paths keep their identity; each view chooses the image it needs.
export function imageUrl(source, size = "stage") {
  if (typeof source !== "string" || !source || source.startsWith("data:")) return source;
  if (size === "stage" && narrow?.matches) size = "phone";
  const key = `${size}:${source}`;
  if (resolved.has(key)) return resolved.get(key);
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
  const image = variants.images[path];
  if (!image) return mediaUrl(source);
  const view = size === "card" || size === "phone" ? size : "stage";
  const small = avif && image.avif?.files[image[view] === image.stage ? "stage" : view]?.path;
  const target = new URL(small || image[view], base);
  target.search = url.search;
  target.hash = url.hash;
  const value = mediaUrl(target.href);
  resolved.set(key, value);
  return value;
}
