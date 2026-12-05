import { execFile } from "node:child_process";
import { promisify } from "node:util";
import vm from "node:vm";
import { describe, expect, it } from "vitest";
import { createWorld, decodeSave, legalActions, play } from "../v2/card-game/world.mjs";
import { packDefinition } from "../v2/card-game/pack-registry.mjs";
import { fateOf, fateTraits, formHome, settleForms, unbelieved } from "../v2/card-game/world/forms.mjs";
import { foresight } from "../v2/card-game/world/prophecy.mjs";

const greek = "greek-drama";
const cassandra = "greek-story-aeschylus-agamemnon-second";
const pentheus = "greek-story-euripides-bacchae-second";
const cadmus = "greek-story-euripides-bacchae-first";
const agamemnon = "greek-story-aeschylus-agamemnon-outcome";
const bacchae = "greek-story-euripides-bacchae-outcome";

const opened = (s) => {
  const state = s.packs[greek];
  state.choices = { ...state.choices, "greek-atreid-account": "aeschylus" };
  state.flags = {
    ...state.flags,
    "greek-story-aeschylus-agamemnon-heard": true,
    "greek-story-euripides-bacchae-heard": true,
  };
  s.actors.vale.place = "pond";
  return s;
};
const world = (seed = 7) => opened(createWorld({ seed, packScopes: { [greek]: "full" } }));
const fresh = () => {
  const s = createWorld({ seed: 7, packScopes: { [greek]: "full" } });
  s.actors.vale.place = "pond";
  return s;
};
const settle = (s) => {
  settleForms(s, () => {});
  return s;
};
const wait = (s) => {
  const result = play(s, legalActions(s).find((a) => a.kind === "wait"));
  expect(result.ok, result.error).toBe(true);
  return result.state;
};
const choose = (s, key, value) => {
  s.packs[greek].choices = { ...s.packs[greek].choices, [key]: value };
  return s;
};

describe("Act 1 starting fates", () => {
  it("Cassandra is unbelieved from the start and nobody else gains a fate", () => {
    const s = wait(fresh());
    expect(unbelieved(s, cassandra)).toBe(true);
    expect(fateOf(s, cassandra)).toBe("alive");
    expect(unbelieved(s, pentheus)).toBe(false);
    expect(fateTraits(s, cadmus).exile).toBeUndefined();
    expect(Object.keys(s.actors).some((id) => fateTraits(s, id).mad)).toBe(false);
  });

  it("Tiresias foresees Cassandra's and Pentheus's deaths before they happen", () => {
    const s = world();
    const lines = foresight(s, "greek-tiresias", (id) => id);
    expect(lines).toContain(`I know ${cassandra} will die at home.`);
    expect(lines).toContain(`I know ${pentheus} will die at home.`);
  });

  it("Cassandra dies at the palace when the cloth is laid, still unbelieved", () => {
    const s = settle(choose(world(), agamemnon, "first"));
    expect(s.actors[cassandra].fate).toMatchObject({ state: "shade", place: "greek-argos-palace" });
    expect(unbelieved(s, cassandra)).toBe(true);
    const spared = settle(settle(choose(world(), agamemnon, "second")));
    expect(fateOf(spared, cassandra)).toBe("alive");
    expect(unbelieved(spared, cassandra)).toBe(true);
  });

  it("Pentheus dies on Cithaeron after he takes the staff, and Cadmus goes into exile", () => {
    const s = settle(choose(world(), bacchae, "second"));
    expect(s.actors[pentheus].fate).toMatchObject({ state: "shade", place: "greek-cithaeron-shrine" });
    settle(s);
    expect(fateTraits(s, cadmus).exile).toBe(true);
    expect(Object.hasOwn(s.actors[cadmus], "exile")).toBe(true);
    expect(formHome(s, cadmus)).not.toBe("greek-cithaeron-shrine");
    const spared = settle(settle(choose(world(), bacchae, "first")));
    expect(fateOf(spared, pentheus)).toBe("alive");
    expect(Object.hasOwn(spared.actors[cadmus], "exile")).toBe(false);
  });

  it("loads a world saved by rules 302 at Greek revision 70", async () => {
    const git = promisify(execFile);
    const prior = (name) =>
      git("git", ["show", `39de23880:v2/orchestrator-rust/src/card_shared/${name}`], {
        encoding: "utf8",
        maxBuffer: 64 << 20,
      }).then(({ stdout }) => stdout);
    const [content, source] = await Promise.all([prior("content.json"), prior("engine-v302.js")]);
    const runtime = vm.createContext({ cardContent: JSON.parse(content) });
    vm.runInContext(
      source.replace("globalThis.cardShared = (json) => {", "globalThis.local = { createWorld, validateWorld }; globalThis.cardShared = (json) => {"),
      runtime,
    );
    const saved = runtime.local.createWorld({ seed: 7, packScopes: { [greek]: "full" } });
    saved.actors.vale.place = "pond";
    expect(saved.packs[greek].revision).toBe(70);
    runtime.local.validateWorld(saved);
    const loaded = decodeSave(JSON.stringify(saved));
    expect(loaded.packs[greek].revision).toBe(packDefinition(greek).revision);
    expect(unbelieved(loaded, cassandra)).toBe(true);
    expect(fateOf(loaded, pentheus)).toBe("alive");
    expect(wait(loaded).actors[cassandra].fate).toBeUndefined();
  });
});
