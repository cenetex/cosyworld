import { mediaUrl } from "./media.mjs";
import cast from "./assets/greek-stage/cast.json" with { type: "json" };

export const greekCast = cast.actors;
export const greekVariants = cast.variants;

export function assembleModel(shared, packet, size, stage = "Greek") {
  const view = new DataView(
    packet.buffer,
    packet.byteOffset,
    packet.byteLength,
  );
  const end = 8 + view.getUint32(0, true);
  const count = view.getUint32(4, true);
  if (
    end > packet.length ||
    end % 8 !== 0 ||
    size > 4 * 1024 * 1024 ||
    String.fromCharCode(...shared.subarray(0, 4)) !== "CW02"
  )
    throw Error(`Unknown ${stage} mesh format`);
  const bytes = new Uint8Array(size);
  let start = end,
    cursor = 0;
  for (let i = 8; i < end; i += 8) {
    const offset = view.getUint32(i, true),
      length = view.getUint32(i + 4, true);
    const src = offset ? shared : packet,
      from = offset || start;
    if (!length || from + length > src.length || cursor + length > size)
      throw Error(`Invalid ${stage} mesh block`);
    bytes.set(src.subarray(from, from + length), cursor);
    cursor += length;
    if (!offset) start += length;
  }
  if (cursor !== size || start !== packet.length)
    throw Error(`Incomplete ${stage} mesh`);
  const header = new DataView(bytes.buffer);
  const offset = 28 + header.getUint32(12, true);
  if (header.getUint32(0, true) !== 0x46546c67 || offset + count * 2 > size)
    throw Error(`Invalid ${stage} model indices`);
  const indices = new Uint16Array(bytes.buffer, offset, count);
  for (let i = 1; i < count; i++) indices[i] += indices[i - 1];
  return bytes.buffer;
}

export function greekModels(load) {
  return packedModels(cast, "Greek", load);
}

export function packedModels(
  catalogue,
  stage,
  load = (file, signal) => fetch(mediaUrl(new URL(file, import.meta.url).href), { signal }),
) {
  const path = "assets/" + stage.toLowerCase() + "-stage/";
  let library;
  const assembled = new Map();
  async function read(key, signal) {
    const length = catalogue.sizes[key];
    const response = await load(path + key + ".bin", signal);
    if (
      !response.ok ||
      !length ||
      length % 4 !== 0 ||
      length > 32 * 1024 * 1024
    )
      throw Error(`${stage} mesh unavailable`);
    const reader = response.body
      .pipeThrough(new globalThis.DecompressionStream("deflate"))
      .getReader();
    const data = new Uint8Array(length);
    let index = 0;
    try {
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        if (value.length > length - index)
          throw Error(`${stage} cast version mismatch`);
        data.set(value, index);
        index += value.length;
      }
    } finally {
      await reader.cancel();
    }
    if (index !== length) throw Error(`Incomplete ${stage} model download`);
    const block = new Uint8Array(length);
    const n = length / 4;
    for (let lane = 0; lane < 4; lane++)
      for (let word = 0; word < n; word++)
        block[4 * word + lane] = data[lane * n + word];
    return block;
  }
  return async function model(id, signal) {
    signal?.throwIfAborted();
    const key =
      typeof id === "string" &&
      (Object.hasOwn(catalogue.actors, id)
        ? catalogue.actors[id].model
        : Object.hasOwn(catalogue.variants ?? {}, id) && id);
    if (!key) throw Error(`Unknown ${stage} actor`);
    const cached = assembled.get(key);
    if (cached) {
      assembled.delete(key);
      assembled.set(key, cached);
      return cached.slice(0);
    }
    library ??= read("shared").catch((error) => {
      library = null;
      throw error;
    });
    const [bank, packet] = await Promise.all([library, read(key, signal)]);
    signal?.throwIfAborted();
    const [size, hash] = catalogue.models[key] ?? catalogue.variants[key];
    const data = assembleModel(bank, packet, size, stage);
    if (globalThis.crypto?.subtle) {
      const digest = new Uint8Array(
        await crypto.subtle.digest("SHA-256", data),
      );
      if (
        Array.from(digest, (b) => b.toString(16).padStart(2, "0")).join("") !==
        hash
      )
        throw Error(`${stage} cast version mismatch`);
    }
    signal?.throwIfAborted();
    assembled.set(key, data);
    if (assembled.size > 12) assembled.delete(assembled.keys().next().value);
    return data.slice(0);
  };
}
