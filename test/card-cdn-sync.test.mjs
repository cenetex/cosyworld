import { createHash } from "node:crypto";
import {
  mkdtempSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { stageCdnAssets } from "../v2/scripts/sync-cdn-assets.mjs";

const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
let root;
afterEach(() => root && rmSync(root, { recursive: true, force: true }));

describe("CDN asset staging", () => {
  it("deduplicates content-addressed objects and materializes sliced music streams", () => {
    root = mkdtempSync(join(tmpdir(), "cosyworld-cdn-"));
    const cardGameDir = join(root, "card-game");
    const outDir = join(root, "cdn");
    mkdirSync(join(cardGameDir, "assets/music"), { recursive: true });
    mkdirSync(join(cardGameDir, "assets/fate-stage"), { recursive: true });

    const webp = Buffer.from("RIFFWEBPTEST");
    const bin = Buffer.from("BINMESHTEST");
    const mp3Header = Buffer.from("ID3HEADER1234567");
    const mp3Audio = Buffer.from("AUDIOFRAMESDATA");
    const mp3 = Buffer.concat([mp3Header, mp3Audio]);

    writeFileSync(join(cardGameDir, "assets/a.webp"), webp);
    writeFileSync(join(cardGameDir, "assets/b.webp"), webp);
    writeFileSync(join(cardGameDir, "assets/fate-stage/shared.bin"), bin);
    writeFileSync(join(cardGameDir, "assets/music/theme.mp3"), mp3);

    const assets = [
      { file: "app.mjs", contentType: "text/javascript; charset=utf-8" },
      { file: "assets/a.webp", contentType: "image/webp" },
      { file: "assets/b.webp", contentType: "image/webp" },
      { file: "assets/fate-stage/shared.bin", contentType: "application/octet-stream" },
      { file: "assets/music/theme.mp3", contentType: "audio/mpeg" },
      {
        file: "assets/music-stream/theme.mp3",
        contentType: "audio/mpeg",
        source: "assets/music/theme.mp3",
        offset: mp3Header.length,
      },
    ];

    const summary = stageCdnAssets(outDir, { assets, cardGameDir });
    expect(summary.files).toBe(5);
    expect(summary.objects).toBe(4);
    expect(summary.bytes).toBe(
      webp.length + bin.length + mp3.length + mp3Audio.length,
    );

    const manifest = JSON.parse(readFileSync(summary.manifestPath, "utf8"));
    const webpKey = `sha256/${sha256(webp).slice(0, 16)}.webp`;
    const binKey = `sha256/${sha256(bin).slice(0, 16)}.bin`;
    const fullMp3Key = `sha256/${sha256(mp3).slice(0, 16)}.mp3`;
    const streamMp3Key = `sha256/${sha256(mp3Audio).slice(0, 16)}.mp3`;

    expect(manifest[webpKey].files).toEqual(["assets/a.webp", "assets/b.webp"]);
    expect(manifest[binKey].contentType).toBe("application/octet-stream");
    expect(readFileSync(join(outDir, fullMp3Key))).toEqual(mp3);
    expect(readFileSync(join(outDir, streamMp3Key))).toEqual(mp3Audio);
  });
});
