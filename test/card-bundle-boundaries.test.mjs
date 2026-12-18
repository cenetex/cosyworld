import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { describe, expect, it } from "vitest";
import { sharedContentInput } from "../v2/scripts/shared-content-input.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));

async function bundleInputs(entryPoint, plugins) {
  const result = await build({
    absWorkingDir: root,
    entryPoints: [entryPoint],
    bundle: true,
    write: false,
    metafile: true,
    platform: "neutral",
    format: "iife",
    target: "es2022",
    plugins,
  });
  return Object.keys(result.metafile.inputs);
}

describe("QuickJS bundle boundaries", () => {
  it("keeps browser, storage, audio, and authoring modules out of shared rules", async () => {
    const inputs = await bundleInputs("v2/card-game/shared-world-entry.mjs", [
      sharedContentInput(root),
    ]);
    const forbidden = [
      "v2/card-game/account-reset-storage.mjs",
      "v2/card-game/local-upgrades.mjs",
      "v2/card-game/local-saves.mjs",
      "v2/card-game/app.mjs",
      "v2/card-game/scene.mjs",
      "v2/card-game/music.mjs",
      "v2/card-game/sfx.mjs",
      "v2/card-game/authoring-entry.mjs",
    ];
    for (const file of forbidden) expect(inputs).not.toContain(file);
  });

  it("keeps browser storage modules out of shared narrator", async () => {
    const content = JSON.parse(
      readFileSync(
        new URL("../v2/orchestrator-rust/src/card_shared/content.json", import.meta.url),
        "utf8",
      ),
    );
    const only = new Set(Object.keys(content.files));
    const inputs = await bundleInputs("v2/card-game/shared-narrator-entry.mjs", [
      sharedContentInput(root, { only }),
    ]);
    for (const file of [
      "v2/card-game/account-reset-storage.mjs",
      "v2/card-game/local-upgrades.mjs",
      "v2/card-game/local-saves.mjs",
    ])
      expect(inputs).not.toContain(file);
  });
});
