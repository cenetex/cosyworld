import { describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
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
        createHash("sha256").update(bytes).digest("hex"),
      );
    }
  });
});
