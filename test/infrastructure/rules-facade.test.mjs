import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { build } from "esbuild";
import { describe, expect, it } from "vitest";
import { publicAssets } from "../../v2/card-game/public-assets.mjs";

const dir = "v2/card-game";
const facade = `${dir}/rules.mjs`;
const walk = (d) =>
  readdirSync(d, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)],
  );
const specifiers = (source) =>
  [
    ...source.matchAll(
      /(?:import|export)\b[^;]*?from\s*["'](\.[^"']+)["']|import\(\s*["'](\.[^"']+)["']\s*\)/gs,
    ),
  ].map((m) => m[1] || m[2]);

describe("rules facade", () => {
  it("is the only doorway from browser UI modules into the rules", async () => {
    const result = await build({
      entryPoints: [`${dir}/shared-world-entry.mjs`],
      bundle: true,
      write: false,
      metafile: true,
      format: "esm",
      logLevel: "silent",
    });
    const rules = new Set(
      Object.keys(result.metafile.inputs).filter((f) => f.endsWith(".mjs")),
    );
    const served = new Set(publicAssets.map((a) => `${dir}/${a.file}`));
    expect(served.has(facade)).toBe(true);
    const direct = [];
    for (const file of walk(dir)) {
      if (!file.endsWith(".mjs") || rules.has(file) || file === facade) continue;
      if (!served.has(file)) continue;
      for (const spec of specifiers(readFileSync(file, "utf8"))) {
        const target = path.normalize(path.join(path.dirname(file), spec));
        if (rules.has(target)) direct.push(`${file} imports ${target}`);
      }
    }
    expect(direct).toEqual([]);
  });
});
