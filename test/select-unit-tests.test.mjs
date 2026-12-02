import { describe, expect, it } from "vitest";
import { MAX_RELATED, selectUnitTests } from "../scripts/select-unit-tests.mjs";

const pick = (...changed) => selectUnitTests(changed, () => true);

describe("fast check unit test selection", () => {
  it("runs the tests a JavaScript change imports", () => {
    expect(pick("v2/card-game/world.mjs", "test/card-game.test.mjs")).toBe(
      "v2/card-game/world.mjs\ntest/card-game.test.mjs",
    );
  });

  it("runs nothing for docs alone", () => {
    expect(pick("docs/design/quests.md", "README.md")).toBe("none");
    expect(pick()).toBe("none");
  });

  it("runs everything for data, styles, config, Rust or a large change", () => {
    for (const file of [
      "v2/card-game/packs.json",
      "v2/card-game/style.css",
      "package.json",
      "vitest.config.js",
      "test/helpers/duration-sequencer.mjs",
      "v2/orchestrator-rust/src/main.rs",
      ".github/workflows/fast-check.yml",
    ])
      expect(pick("v2/card-game/world.mjs", file), file).toBe("full");
    const many = Array.from({ length: MAX_RELATED + 1 }, (_, i) => `v2/a${i}.mjs`);
    expect(pick(...many)).toBe("full");
  });

  it("runs everything when a changed file was deleted", () => {
    const gone = (file) => file !== "v2/card-game/gone.mjs";
    expect(selectUnitTests(["v2/card-game/world.mjs", "v2/card-game/gone.mjs"], gone)).toBe("full");
  });
});
