import { constellations } from "../card-game/black-pond/ink/constellations.mjs";
import { amber } from "../card-game/stage-palette.mjs";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const revision = "2e75443dbd4940b5aa8d76a8e479f8e4b270b9a3";
const headers = {
  "sokol_gfx.h":
    "858bc9ceb62185cde87c2308c2695482a5cf304dc622c9c1ec0fae7188d5b9c2",
  "sokol_log.h":
    "a8d55de21694410740e752ea8e57c4103d5951d20339ba9712e24232adef9a42",
};
const src = fileURLToPath(new URL("../shore/", import.meta.url));
const dir = mkdtempSync(join(tmpdir(), "cosy-shore-"));
try {
  for (const [name, hash] of Object.entries(headers)) {
    const data = process.env.SOKOL_DIR
      ? readFileSync(join(process.env.SOKOL_DIR, name))
      : Buffer.from(
          await (
            await fetch(
              `https://raw.githubusercontent.com/floooh/sokol/${revision}/${name}`,
            )
          ).arrayBuffer(),
        );
    if (createHash("sha256").update(data).digest("hex") !== hash)
      throw new Error(`Check ${name} against floooh/sokol at ${revision}`);
    writeFileSync(join(dir, name), data);
  }
  for (const name of ["shore", "lens", "terrain", "surface"]) {
    const glsl = readFileSync(
      join(src, name + (name === "terrain" ? ".vert" : ".frag")),
      "utf8",
    ).replace(/^#include "([a-z]+\.glsl)"$/gmu, (_, file) =>
      readFileSync(join(src, file), "utf8").replace("LAMP_COLOR", amber).replace("CONSTELLATIONS", constellations),
    );
    writeFileSync(join(dir, name + ".h"), JSON.stringify(glsl));
  }
  execFileSync(
    "emcc",
    [
      "-std=c11",
      "-O3",
      "-DNDEBUG",
      "-I",
      dir,
      "-sMIN_WEBGL_VERSION=2",
      "-sMAX_WEBGL_VERSION=2",
      "-sENVIRONMENT=web",
      "-sDYNAMIC_EXECUTION=0",
      "-sMODULARIZE=1",
      "-sEXPORT_ES6=1",
      "-sFILESYSTEM=0",
      "--no-entry",
      join(src, "shore.c"),
      "-o",
      "shore-gpu.mjs",
    ],
    { cwd: dir, stdio: "inherit" },
  );
  for (const ext of ["mjs", "wasm"]) {
    const file = `shore-gpu.${ext}`;
    const compiled = readFileSync(join(dir, file));
    const output = new URL(`../card-game/${file}`, import.meta.url);
    if (process.argv.includes("--check")) {
      if (!compiled.equals(readFileSync(output)))
        throw new Error(`Rebuild ${file}`);
    } else writeFileSync(output, compiled);
  }
} finally {
  rmSync(dir, { recursive: true, force: true });
}
