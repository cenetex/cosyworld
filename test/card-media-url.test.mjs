import { describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import { cpSync, mkdtempSync, readFileSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { mediaUrl } from "../v2/card-game/media.mjs";
import hashes from "../v2/card-game/media-manifest.json" with { type: "json" };

const root = new URL("../v2/card-game/", import.meta.url);
describe("card media URLs", () => {
  it("uses one content-versioned URL for relative and public image paths", () => {
    const relative = mediaUrl("./assets/station.png");
    expect(mediaUrl("/card-game/assets/station.png")).toBe(relative);
    expect(mediaUrl(new URL("assets/station.png", root).href)).toBe(relative);
    expect(new URL(relative).searchParams.get("v")).toBe(
      hashes["assets/station.png"],
    );
  });
  it("shares art between builds when its module comes from a build folder", async () => {
    const temporary = realpathSync(mkdtempSync(join(tmpdir(), "card-build-")));
    const game = join(temporary, "card-game");
    const build = join(game, "build", "0123456789abcdef");
    try {
      for (const file of ["media.mjs", "media-manifest.json"])
        cpSync(new URL(file, root), join(build, file));
      const built = await import(pathToFileURL(join(build, "media.mjs")).href);
      const hash = hashes["assets/station.png"];
      const shared = `${pathToFileURL(join(game, "assets/station.png")).href}?v=${hash}`;
      for (const source of [
        "./assets/station.png",
        pathToFileURL(join(build, "assets/station.png")).href,
      ])
        expect(built.mediaUrl(source)).toBe(shared);
    } finally {
      rmSync(temporary, { recursive: true, force: true });
    }
  });
  it("versions music and keeps playback fragments and other query values", () => {
    const url = new URL(
      mediaUrl("./assets/music/station-1.mp3?v=old&test=1#t=5"),
    );
    expect(url.searchParams.get("v")).toBe(
      hashes["assets/music/station-1.mp3"],
    );
    expect(url.searchParams.get("test")).toBe("1");
    expect(url.hash).toBe("#t=5");
  });
  it("keeps remote, generated, and unknown media URLs", () => {
    for (const source of [
      "https://example.com/card-game/assets/station.png",
      "data:image/png;base64,AA==",
      "blob:https://example.com/test",
      "./generated/new.png",
      "",
      null,
    ])
      expect(mediaUrl(source)).toBe(source);
  });
  it("versions stage mesh packs and 3D models", () => {
    for (const path of [
      "assets/fate-stage/shared.bin",
      "assets/black-pond/vale.glb",
    ]) {
      const url = new URL(mediaUrl(`./${path}`));
      expect(url.searchParams.get("v")).toBe(hashes[path]);
    }
  });
  it("maps media and 3D assets to content-addressed CDN URLs when assetBase is set", () => {
    const cdn = "https://assets.lonelyforest.com/";
    expect(mediaUrl("./assets/station.png", cdn)).toBe(
      `https://assets.lonelyforest.com/sha256/${hashes["assets/station.png"]}.png`,
    );
    expect(mediaUrl("./assets/music/station-1.mp3?v=old#t=5", cdn)).toBe(
      `https://assets.lonelyforest.com/sha256/${hashes["assets/music/station-1.mp3"]}.mp3#t=5`,
    );
    expect(mediaUrl("./assets/fate-stage/shared.bin", cdn)).toBe(
      `https://assets.lonelyforest.com/sha256/${hashes["assets/fate-stage/shared.bin"]}.bin`,
    );
    expect(mediaUrl("./assets/black-pond/vale.glb", cdn)).toBe(
      `https://assets.lonelyforest.com/sha256/${hashes["assets/black-pond/vale.glb"]}.glb`,
    );
    for (const untouched of [
      "https://example.com/card-game/assets/station.png",
      "data:image/png;base64,AA==",
      "blob:https://example.com/test",
      "./generated/new.png",
    ])
      expect(mediaUrl(untouched, cdn)).toBe(untouched);
  });
  it("records the actual bytes for a scene image and a music track", () => {
    for (const path of ["assets/station.png", "assets/music/station-1.mp3"]) {
      const bytes = readFileSync(new URL(path, root));
      expect(hashes[path]).toBe(
        createHash("sha256").update(bytes).digest("hex").slice(0, 16),
      );
    }
  });
});
