import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { retire } from "../v2/scripts/retire-shared-rules.mjs";

const RULES = "v2/orchestrator-rust/src/card_shared";
const hex = (n) => String(n).repeat(64).slice(0, 64);

function scratch() {
  const root = mkdtempSync(join(tmpdir(), "retire-rules-"));
  mkdirSync(join(root, RULES), { recursive: true });
  mkdirSync(join(root, "test"));
  const pins = {};
  for (const n of [5, 6, 7, 8]) {
    writeFileSync(join(root, RULES, `engine-v${n}.js`), `rules ${n}`);
    pins[n] = hex(n);
  }
  writeFileSync(
    join(root, RULES, "rules.json"),
    `${JSON.stringify(pins, null, 2)}\n`,
  );
  writeFileSync(
    join(root, RULES, "full_floor.rs"),
    "/// The floor.\npub(super) const FLOOR: u32 = 5;\n",
  );
  const lines = [5, 6, 7, 8].map((n) => `  ${n}: "${hex(n)}",`);
  writeFileSync(
    join(root, "test/card-released-rules.test.mjs"),
    `const released = {\n${lines.join("\n")}\n};\n`,
  );
  const read = (path) => readFileSync(join(root, path), "utf8");
  return { root, read };
}

describe("retiring shared rules below a new floor", () => {
  it("removes the bundles, pins and released hashes below it and raises the floor", () => {
    const { root, read } = scratch();
    expect(retire(root, 7, 7)).toEqual([5, 6]);
    expect(JSON.parse(read(`${RULES}/rules.json`))).toEqual({
      7: hex(7),
      8: hex(8),
    });
    for (const n of [5, 6])
      expect(existsSync(join(root, RULES, `engine-v${n}.js`))).toBe(false);
    for (const n of [7, 8])
      expect(existsSync(join(root, RULES, `engine-v${n}.js`))).toBe(true);
    expect(read("test/card-released-rules.test.mjs")).toBe(
      `const released = {\n  7: "${hex(7)}",\n  8: "${hex(8)}",\n};\n`,
    );
    expect(read(`${RULES}/full_floor.rs`)).toContain(
      "pub(super) const FLOOR: u32 = 7;",
    );
  });

  it("refuses a floor past the rules stored worlds still use, and changes nothing", () => {
    const { root, read } = scratch();
    const before = read(`${RULES}/rules.json`);
    expect(() => retire(root, 7, 6)).toThrow(/still use rules 6/u);
    expect(() => retire(root, 7, Number.NaN)).toThrow(/still use/u);
    expect(() => retire(root, 5, 8)).toThrow(/above 5 and at most 8/u);
    expect(() => retire(root, 9, 9)).toThrow(/above 5 and at most 8/u);
    expect(read(`${RULES}/rules.json`)).toBe(before);
    expect(existsSync(join(root, RULES, "engine-v5.js"))).toBe(true);
  });

  it("reads this repository's own floor, pins and released hashes", () => {
    const { root, read } = scratch();
    const real = (path) =>
      readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
    for (const path of [
      `${RULES}/rules.json`,
      `${RULES}/full_floor.rs`,
      "test/card-released-rules.test.mjs",
    ])
      writeFileSync(join(root, path), real(path));
    const pins = JSON.parse(real(`${RULES}/rules.json`));
    const [lowest, next] = Object.keys(pins).map(Number);
    for (const n of [lowest, next])
      writeFileSync(join(root, RULES, `engine-v${n}.js`), "");
    expect(retire(root, next, next)).toContain(lowest);
    expect(Object.keys(JSON.parse(read(`${RULES}/rules.json`)))).not.toContain(
      String(lowest),
    );
    expect(read("test/card-released-rules.test.mjs")).not.toContain(
      `  ${lowest}: "`,
    );
    expect(read(`${RULES}/full_floor.rs`)).toContain(
      `pub(super) const FLOOR: u32 = ${next};`,
    );
  });
});
