import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  packSmokes,
  runSmokes,
  selectSmokes,
} from "../scripts/select-fast-smokes.mjs";

const config = JSON.parse(
  readFileSync(new URL("../scripts/fast-smokes.json", import.meta.url), "utf8"),
);
const pick = (...changed) => selectSmokes(changed, config);

describe("fast check smoke selection", () => {
  it("selects portable receiver acceptance for its script, rules, controller and pack", () => {
    const smoke = "smoke-card-portable-radio";
    for (const path of [
      `v2/scripts/${smoke}.mjs`, "v2/card-game/radio-item.mjs",
      "v2/card-game/radio-player.mjs", "v2/card-game/radio-station.mjs",
      "v2/card-game/music.mjs", "v2/content/ratiradio/card-world.json",
    ]) expect(pick(path)).toContain(smoke);
    const selected = pick("v2/content/ratiradio/card-world.json", "v2/card-game/app.mjs");
    expect(selected.slice(config.core.length)).toEqual([
      "smoke-card-ratiradio", "smoke-card-combat", "smoke-card-shade-wake", smoke,
      "smoke-card-speech-queue", "smoke-card-read", "smoke-card-quest-offers", "smoke-card-pip",
    ]);
    const shards = JSON.parse(readFileSync("scripts/browser-shards.json", "utf8"));
    expect(shards.checks[smoke]).toBeGreaterThan(0);
  });

  it("runs smoke-card-startup-recovery for its script and owner", () => {
    const smoke = "smoke-card-startup-recovery";
    expect(pick(`v2/scripts/${smoke}.mjs`)).toContain(smoke);
    for (const file of ["start", "entry"])
      expect(pick(`v2/card-game/${file}.mjs`)).toContain(smoke);
    const shards = JSON.parse(readFileSync("scripts/browser-shards.json", "utf8"));
    expect(shards.checks[smoke]).toBeGreaterThan(0);
  });

  it("covers save validation", () => {
    for (const file of [
      "v2/card-game/world.mjs",
      "test/card-save-validation.test.mjs",
    ])
      expect(pick(file)).toContain("smoke-card-save-validation");
  });

  it("names only smoke scripts that exist", () => {
    const named = [
      config.core,
      config.needsRust,
      config.rules.map((r) => r.smokes),
    ];
    for (const smoke of named.flat(2))
      expect(existsSync(`v2/scripts/${smoke}.mjs`), smoke).toBe(true);
  });

  it("runs the core smokes on every change, first and once", () => {
    expect(config.core).toContain("smoke-card-boot");
    expect(config.core.some((s) => config.needsRust.includes(s))).toBe(false);
    for (const changed of [
      [],
      ["docs/release.md"],
      ["v2/scripts/smoke-card-boot.mjs"],
      ["v2/scripts/smoke-card-unveil.mjs", "v2/card-game/card-tiers.css"],
    ]) {
      const smokes = pick(...changed);
      expect(smokes.slice(0, config.core.length)).toEqual(config.core);
      expect(new Set(smokes).size).toBe(smokes.length);
    }
    expect(pick("docs/release.md")).toEqual(config.core);
  });

  it("runs a journey the full suite splits by width one width per job", () => {
    const checks = { "smoke-card-quest-offers@1440": 1, "smoke-card-quest-offers@390": 1 };
    expect(
      selectSmokes(["v2/scripts/smoke-card-quest-offers.mjs"], config, checks),
    ).toEqual([
      ...config.core,
      "smoke-card-quest-offers@1440",
      "smoke-card-quest-offers@390",
      "smoke-card-locked-box",
      "smoke-card-lock-quests",
    ]);
  });

  it("chooses smokes by changed path", () => {
    expect(pick("v2/card-game/dialogue.mjs")).toContain(
      "smoke-card-dialogue-timing",
    );
    expect(pick("v2/card-game/app.mjs")).toContain("smoke-card-read");
    expect(pick("v2/card-game/images.mjs")).toContain("smoke-card-image-first");
  });

  it("checks pack labels when either pack stylesheet changes", () => {
    for (const sheet of ["card-tiers", "style"])
      expect(pick(`v2/card-game/${sheet}.css`)).toContain("smoke-card-pack-opening");
  });

  it("checks dream lifetime when the sleep owner changes", () => {
    for (const owner of ["view", "presentation"])
      expect(pick(`v2/card-game/sleep-${owner}.mjs`)).toContain(
        "smoke-card-sleep-dream",
      );
  });

  it("checks layer fades and reduced motion when transitions change", () => {
    expect(pick("v2/card-game/transitions.mjs")).toEqual([
      ...config.core,
      "smoke-card-ship-fade",
      "smoke-card-reduced-fades",
    ]);
    expect(
      pick(
        "v2/card-game/transitions.mjs",
        "v2/content/ratiradio/card-world.json",
      ).slice(config.core.length),
    ).toEqual([
      "smoke-card-ratiradio",
      "smoke-card-ship-fade",
      "smoke-card-reduced-fades",
      "smoke-card-portable-radio",
    ]);
  });

  it("runs a core smoke a path selects once, and every other selected smoke", () => {
    const smokes = pick(
      "v2/card-game/beats.mjs",
      "v2/card-game/world.mjs",
      "v2/card-game/combat.mjs",
    );
    expect(smokes).toEqual([
      ...config.core,
      "smoke-card-combat",
      "smoke-card-shade-wake",
      "smoke-card-beat-stack",
      "smoke-card-dialogue-timing",
      "smoke-card-actions",
      "smoke-card-pond-access",
      "smoke-card-save-validation",
      "smoke-card-quest-offers",
    ]);
  });

  it("runs the combat smoke for every file its hand, fight and rules depend on", () => {
    for (const file of [
      "v2/scripts/smoke-card-combat.mjs",
      "v2/card-game/app.mjs",
      "v2/card-game/cards.mjs",
      "v2/card-game/scene.mjs",
      "v2/card-game/world.mjs",
      "v2/card-game/held-item.mjs",
      "v2/card-game/style.css",
      "v2/card-game/combat.css",
      "v2/card-game/combat-view.mjs",
      "v2/card-game/defeat-view.mjs",
    ])
      expect(pick(file), file).toContain("smoke-card-combat");
    expect(
      pick("v2/card-game/app.mjs", "v2/card-game/world.mjs", "v2/card-game/beats.mjs"),
    ).toContain("smoke-card-combat");
  });

  it("runs the RatiRadio route first among broad changes", () => {
    for (const file of [
      "v2/card-game/packs.json",
      "v2/content/ratiradio/card-world.json",
      "v2/card-game/assets/ratiradio/raven.webp",
      "v2/card-game/assets/music/night-shift-on-ratiradio-remastered.mp3",
      "v2/worlds/ratiradio/card-bridge.json",
    ])
      expect(pick(file, "v2/card-game/app.mjs", "v2/card-game/world.mjs",
        "v2/orchestrator-rust/src/card_shared/content.json")[config.core.length])
        .toBe("smoke-card-ratiradio");
  });

  it("runs smoke-card-avatar-menu-requests for its script and owner", () => {
    const smoke = "smoke-card-avatar-menu-requests";
    expect(pick(`v2/scripts/${smoke}.mjs`)).toContain(smoke);
    expect(pick("v2/card-game/avatar-menu.mjs")).toContain(smoke);
    const shards = JSON.parse(readFileSync("scripts/browser-shards.json", "utf8"));
    expect(shards.checks[smoke]).toBeGreaterThan(0);
  });

  it("runs a changed smoke first, skips Rust smokes, and drops none", () => {
    const smokes = pick(
      "v2/scripts/smoke-shared-cards.mjs",
      "v2/scripts/smoke-card-weather.mjs",
      "v2/card-game/beats.mjs",
      "v2/card-game/world.mjs",
    );
    expect(smokes[config.core.length]).toBe("smoke-card-weather");
    expect(smokes).not.toContain("smoke-shared-cards");
    for (const smoke of ["smoke-card-dialogue-timing", "smoke-card-pond-access",
      "smoke-card-save-validation", "smoke-card-combat"])
      expect(smokes).toContain(smoke);
  });
});

describe("fast check time budget", () => {
  const { packing } = config;
  const over = Object.keys(packing.seconds).filter(
    (smoke) => packing.seconds[smoke] > packing.budgetSeconds,
  );

  it("lists every smoke measured over budget, and the list only shrinks", () => {
    expect(packing.overBudget.toSorted()).toEqual(over.toSorted());
    expect(packing.overBudget.length).toBeLessThanOrEqual(4);
  });

  it("keeps the core fast", () => {
    for (const smoke of config.core)
      expect(packing.seconds[smoke], smoke).toBeLessThanOrEqual(60);
  });

  it("runs an over-budget smoke only when its own script changes", () => {
    for (const file of ["v2/card-game/hum.mjs", "v2/card-game/opening.mjs"])
      expect(pick(file)).not.toContain("smoke-card-music");
    expect(pick("v2/scripts/smoke-card-music.mjs")).toEqual([
      ...config.core,
      "smoke-card-music",
    ]);
  });
});

describe("fast check smoke packing", () => {
  const shards = JSON.parse(readFileSync("scripts/browser-shards.json", "utf8"));
  const { packing } = config;
  const every = [...new Set([
    ...config.core,
    ...config.rules.flatMap((rule) => rule.smokes),
  ])].flatMap((smoke) => selectSmokes([`v2/scripts/${smoke}.mjs`], config, shards.checks));
  const split = (packs) => packs.flatMap((pack) => pack.split(" "));

  it("has a measured time for every smoke it can choose", () => {
    for (const smoke of new Set(every))
      expect(packing.seconds[smoke], smoke).toBeGreaterThan(0);
  });

  it("packs every chosen smoke once into at most the job budget", () => {
    const smokes = [...new Set(every)];
    const packs = packSmokes(smokes, config);
    expect(packs).toHaveLength(packing.jobs);
    const runs = smokes.flatMap(name => packing.sections[name]
      ? Object.keys(packing.sections[name]).map(section => name + ":" + section)
      : [name]);
    expect(split(packs).sort()).toEqual(runs.sort());
    const times = packs.map((pack) =>
      pack.split(" ").reduce((sum, smoke) => {
        const [name, section] = smoke.split(":");
        return sum + (section ? packing.sections[name][section] : packing.seconds[name]);
      }, 0));
    expect(Math.max(...times) - Math.min(...times))
      .toBeLessThanOrEqual(Math.max(...Object.values(packing.seconds)));
  });

  it("shares checkout and Chromium setup while keeping each width and section independent", () => {
    const smokes = selectSmokes(["scripts/fast-smokes.json"], config, shards.checks);
    const packs = packSmokes(smokes, config);
    expect(packs.length).toBeLessThan(smokes.length);
    expect(split(packs).sort()).toEqual([...smokes].sort());
    for (const paths of [
      ["v2/card-game/world.mjs", "v2/card-game/app.mjs", "scripts/fast-smokes.json"],
      ["v2/scripts/smoke-card-stage-fill.mjs"],
    ]) {
      for (const pack of packSmokes(selectSmokes(paths, config, shards.checks), config)) {
        const journeys = pack.split(" ").map((name) => name.split(/[@:]/)[0]);
        expect(new Set(journeys).size, pack).toBe(journeys.length);
      }
    }
  });

  it("checks both pond crossings independently when the journey changes", () => {
    const smoke = "smoke-card-pond-crossings";
    const selected = selectSmokes([`v2/scripts/${smoke}.mjs`], config, shards.checks);
    const packs = packSmokes(selected, config);
    const widths = [1440, 390].map(width => `${smoke}@${width}`);
    expect(split(packs).sort()).toEqual([...config.core, ...widths].sort());
    expect(packs.filter(pack => pack.includes(smoke))).toHaveLength(2);
  });

  it("runs every WebGL section once when the shore journey changes", () => {
    const packs = packSmokes(pick("v2/scripts/smoke-card-shore.mjs"), config);
    const sections = ["mirrorTap", "station", "figureTap", "moves", "crossings", "coastWalk", "escortWalk", "pairPreview", "meetings", "trades", "standoff"];
    expect(split(packs).sort()).toEqual([
      ...config.core, ...sections.map(name => "smoke-card-shore:" + name),
    ].sort());
    expect(packs.length).toBeLessThanOrEqual(packing.jobs);
  });

  it("uses fewer jobs for fewer smokes, longest first", () => {
    const packs = packSmokes(config.core, config);
    expect(packs.length).toBeLessThan(packing.jobs);
    expect(packs).toEqual(["check-card-awakening smoke-card-boot"]);
    expect(split(packs).sort()).toEqual([...config.core].sort());
    const [first] = packs[0].split(" ");
    expect(first).toBe("check-card-awakening");
    expect(packSmokes(["smoke-card-boot"], config)).toEqual(["smoke-card-boot"]);
  });

  it("runs a pack a lane at a time and reports each failure", async () => {
    let running = 0, most = 0;
    const lines = [];
    const start = async (smoke) => {
      most = Math.max(most, ++running);
      await new Promise((done) => setTimeout(done, 5));
      running--;
      return { code: smoke.includes("bad") ? 1 : 0, output: smoke, seconds: 1 };
    };
    const failed = await runSmokes(["a", "bad-1", "c", "bad-2", "e"], 2, start,
      (line) => lines.push(line));
    expect(most).toBe(2);
    expect(failed.sort()).toEqual(["bad-1", "bad-2"]);
    expect(lines.filter((line) => line.startsWith("::error"))).toHaveLength(2);
    expect(lines.filter((line) => line.endsWith("::endgroup::"))).toHaveLength(3);
  });
});
