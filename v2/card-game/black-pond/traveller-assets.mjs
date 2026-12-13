import packs from "./clips.json" with { type: "json" };

async function matches(buffer, expected) {
  if (!globalThis.crypto?.subtle) return false;
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", buffer));
  return (
    Array.from(digest, (b) => b.toString(16).padStart(2, "0")).join("") ===
    expected
  );
}

// Standalone GLBs end in the same aligned track data. Request just the new
// geometry once a complete actor has supplied the shared tracks. Verify the
// entire result before use, even if a deployment changes between selections.
export function travellerAssets(
  load = (path, options) => fetch(path, options),
  catalog = packs,
) {
  let library;
  return async (id, signal) => {
    const file = "../assets/black-pond/" + id + ".glb";
    const info = catalog.models[id];
    if (info && library) {
      const response = await load(file, {
        signal,
        headers: { Range: "bytes=0-" + (info.bytes - library.length - 1) },
      });
      if (response.status === 200) return response.arrayBuffer();
      if (response.status === 206) {
        const chunk = await response.arrayBuffer();
        if (chunk.byteLength + library.length === info.bytes) {
          const all = new Uint8Array(info.bytes);
          all.set(new Uint8Array(chunk));
          all.set(library, chunk.byteLength);
          if (await matches(all, info.digest)) return all.buffer;
        }
      }
    }
    const response = await load(file, { signal });
    if (response.status !== 200) throw Error("Missing traveller model");
    const data = await response.arrayBuffer();
    if (
      info &&
      !library &&
      data.byteLength === info.bytes &&
      (await matches(data, info.digest))
    ) {
      library = new Uint8Array(data.slice(-catalog.shared));
    }
    return data;
  };
}
