import { readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { SAVE_MIGRATIONS } from "../v2/card-game/migrations/manifest.mjs";

const dir = new URL("../v2/card-game/migrations/", import.meta.url);

describe("save migration manifest", () => {
  it("lists every migration shim and its exported functions", async () => {
    const files = readdirSync(dir)
      .filter((name) => name.endsWith(".mjs") && name !== "manifest.mjs")
      .sort();
    expect(SAVE_MIGRATIONS.map((entry) => entry.module).sort()).toEqual(files);
    for (const entry of SAVE_MIGRATIONS) {
      expect(Number.isSafeInteger(entry.introducedRules)).toBe(true);
      expect(entry.introducedRules).toBeGreaterThan(0);
      expect(
        entry.appliesBelowRevision !== undefined ||
          typeof entry.retireWhen === "string",
      ).toBe(true);
      const mod = await import(new URL(entry.module, dir));
      for (const name of entry.exports) {
        expect(typeof mod[name], `${entry.module}#${name}`).toBe("function");
      }
    }
  });
});
