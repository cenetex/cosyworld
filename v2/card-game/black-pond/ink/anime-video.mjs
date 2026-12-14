import { rate } from "./anime-score.mjs";
import { fps } from "./anime-story.mjs";

const bytes = (...args) => Uint8Array.of(...args);
const str = (value) => new TextEncoder().encode(value);

function integer(n, count = Math.max(1, Math.ceil(Math.log2(n + 1) / 8))) {
  const out = new Uint8Array(count);
  for (let j = count - 1; j >= 0; j--) {
    out[j] = n % 256;
    n = Math.floor(n / 256);
  }
  return out;
}
function double(n) {
  const out = new Uint8Array(8);
  new DataView(out.buffer).setFloat64(0, n);
  return out;
}
function tag(id, ...payload) {
  const blob = new Blob(payload);
  let size = 1;
  while (blob.size >= 2 ** (size * 7) - 1) size++;
  return new Blob([
    integer(id),
    integer(2 ** (size * 7) + blob.size, size),
    blob,
  ]);
}
const num = (id, n) => tag(id, integer(n));
function webm(width, height, duration, frames, withAudio) {
  const header = tag(
    0x1a45dfa3,
    num(0x4286, 1),
    num(0x42f7, 1),
    num(0x42f2, 4),
    num(0x42f3, 8),
    tag(0x4282, str("webm")),
    num(0x4287, 4),
    num(0x4285, 2),
  );
  const info = tag(
    0x1549a966,
    num(0x2ad7b1, 1000000),
    tag(0x4489, double(duration)),
    tag(0x4d80, str("Stroke Trace")),
    tag(0x5741, str("CosyWorld")),
  );
  const tracks = [
    tag(
      0xae,
      num(0xd7, 1),
      num(0x73c5, 1),
      num(0x83, 1),
      tag(0x86, str("V_VP8")),
      num(0x23e383, Math.round(1e9 / fps)),
      tag(0xe0, num(0xb0, width), num(0xba, height)),
    ),
  ];
  if (withAudio)
    tracks.push(
      tag(
        0xae,
        num(0xd7, 2),
        num(0x73c5, 2),
        num(0x83, 2),
        tag(0x86, str("A_OPUS")),
        tag(
          0x63a2,
          str("OpusHead"),
          bytes(1, 1, 56, 1, 128, 187, 0, 0, 0, 0, 0),
        ),
        num(0x56aa, 6500000),
        num(0x56bb, 80000000),
        tag(0xe1, tag(0xb5, double(rate)), num(0x9f, 1)),
      ),
    );
  const list = tag(0x1654ae6b, ...tracks);
  const clusters = [],
    cues = [];
  let blocks = [],
    offset = info.size + list.size,
    base = 0;
  function close() {
    if (!blocks.length) return;
    const cluster = tag(0x1f43b675, num(0xe7, base), ...blocks);
    cues.push(
      tag(0xbb, num(0xb3, base), tag(0xb7, num(0xf7, 1), num(0xf1, offset))),
    );
    clusters.push(cluster);
    offset += cluster.size;
    blocks = [];
  }
  frames.sort((a, b) => a.ms - b.ms || a.track - b.track);
  for (const { data, track, ms, key } of frames) {
    if (track === 1 && key) {
      close();
      base = ms;
    }
    blocks.push(
      tag(
        0xa3,
        bytes(128 + track),
        integer(ms - base, 2),
        bytes(key ? 128 : 0),
        data,
      ),
    );
  }
  close();
  return new Blob(
    [
      header,
      tag(0x18538067, info, list, ...clusters, tag(0x1c53bb6b, ...cues)),
    ],
    { type: "video/webm" },
  );
}

export async function encodeMovie(
  canvas,
  count,
  render,
  { samples, signal, onProgress } = {},
) {
  if (!globalThis.VideoEncoder || !globalThis.VideoFrame)
    throw Error(
      "Video export needs WebCodecs. Open this studio in Chrome or Edge.",
    );
  const { width, height } = canvas;
  const config = {
    codec: "vp8",
    width,
    height,
    framerate: fps,
    bitrate: Math.round(width * height * 6.5),
  };
  if (!(await globalThis.VideoEncoder.isConfigSupported(config)).supported)
    throw Error("This browser has no VP8 encoder. Try Chrome or Edge.");
  const frames = [];
  let failed;
  const callbacks = (track) => ({
    error: (e) => {
      failed = e;
    },
    output: (chunk) => {
      const data = new Uint8Array(chunk.byteLength);
      chunk.copyTo(data);
      frames.push({
        data,
        track,
        key: chunk.type === "key",
        ms: Math.max(0, Math.round(chunk.timestamp / 1000)),
      });
    },
  });
  const video = new globalThis.VideoEncoder(callbacks(1));
  let audio;
  try {
    if (samples) {
      const ac = {
        codec: "opus",
        sampleRate: rate,
        numberOfChannels: 1,
        bitrate: 96000,
      };
      if (
        !globalThis.AudioEncoder ||
        !(await globalThis.AudioEncoder.isConfigSupported(ac)).supported
      )
        throw Error(
          "This browser cannot encode sound. Mute the score or export in Chrome.",
        );
      audio = new globalThis.AudioEncoder(callbacks(2));
      audio.configure(ac);
      for (let i = 0; i < samples.length; i += 960) {
        signal?.throwIfAborted();
        const data = samples.subarray(i, i + 960);
        const block = new globalThis.AudioData({
          format: "f32",
          sampleRate: rate,
          numberOfChannels: 1,
          numberOfFrames: data.length,
          timestamp: Math.round((i * 1e6) / rate),
          data,
        });
        audio.encode(block);
        block.close();
        if (audio.encodeQueueSize > 50)
          await new Promise((r) => setTimeout(r, 5));
        if (failed) throw failed;
      }
      await audio.flush();
    }
    video.configure(config);
    for (let i = 0; i < count; i++) {
      signal?.throwIfAborted();
      if (failed) throw failed;
      render(i);
      const frame = new globalThis.VideoFrame(canvas, {
        timestamp: Math.round((i * 1e6) / fps),
        duration: Math.round(1e6 / fps),
      });
      try {
        video.encode(frame, { keyFrame: i % fps === 0 });
      } finally {
        frame.close();
      }
      onProgress?.((i + 1) / count);
      if (i % 3 === 0 || video.encodeQueueSize > 4)
        await new Promise((r) => setTimeout(r, 0));
      while (video.encodeQueueSize > 8 && !failed)
        await new Promise((r) => setTimeout(r, 8));
    }
    await video.flush();
    if (failed) throw failed;
    signal?.throwIfAborted();
    if (frames.filter((f) => f.track === 1).length !== count)
      throw Error("Missing encoded frames");
    return webm(width, height, (count * 1000) / fps, frames, !!audio);
  } finally {
    for (const encoder of [audio, video])
      if (encoder && encoder.state !== "closed") encoder.close();
  }
}
