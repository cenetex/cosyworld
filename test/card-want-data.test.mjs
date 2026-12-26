import { describe, expect, it } from "vitest";
import forest from "../v2/card-game/forest.json" with { type: "json" };
import { createWorld } from "../v2/card-game/world.mjs";
import {
  hub as hubIds,
  packDefinitions,
  packPeople,
  packThings,
} from "../v2/card-game/pack-registry.mjs";
import { packProblems } from "../v2/card-game/pack-schema.mjs";
import {
  enableMotives,
  tastes,
  tradeDecision,
  valueOf,
} from "../v2/card-game/motives.mjs";
import { act } from "./helpers/play.mjs";

const hub = ["vale", "moth", "keeper"];
const keepsPlayObject = (id) =>
  Object.entries(packThings).some(
    ([item, thing]) => thing.holder === id && item.endsWith("-object"),
  );
const things = ["lamp", "oil", "bell", "cloth"];

// Motive decisions from the hub tastes. The wanted item is worth six more.
function decisions() {
  const s = enableMotives(createWorld());
  for (const id of hub) s.actors[id].place = "station";
  const values = Object.fromEntries(
    hub.map((a) => [a, things.map((i) => valueOf(s, a, i))]),
  );
  s.items.bell.holder = "vale";
  s.items.oil.holder = "keeper";
  s.items.cloth.holder = "moth";
  const trades = [
    ["vale", "bell", "oil"],
    ["vale", "bell", "cloth"],
    ["moth", "cloth", "oil"],
    ["keeper", "oil", "cloth"],
  ].map(([r, g, w]) => tradeDecision(s, r, g, w).accepted);
  return { values, trades };
}

describe("want data", () => {
  it("authors a want for Pip, the keeper and the desiring residents, none for the player", () => {
    expect(
      Object.fromEntries(hub.map((id) => [id, forest.people[id].want])),
    ).toEqual({
      vale: undefined,
      moth: {
        kind: "item",
        target: "lamp",
        lit: true,
        tradeFor: "cloth",
        then: { kind: "place", target: "pond", step: { verb: "lay", items: ["lamp"] }, before: "pond-greek-harbor" },
      },
      keeper: {
        kind: "place",
        target: "pond",
        step: { verb: "call", crossing: "pond-greek-harbor" },
      },
    });
    expect(
      Object.fromEntries(
        Object.entries(packPeople)
          .filter(([id, a]) => a.want && !keepsPlayObject(id))
          .map(([id, a]) => [id, a.want]),
      ),
    ).toEqual({
      "greek-polynices-shade": {
        kind: "place",
        target: "greek-polynices-hollow",
        step: {
          verb: "lay",
          items: ["greek-oil-flask", "cloth", "greek-shovel"],
          finish: "greek-burial-performed",
        },
      },
      "greek-baker": {
        kind: "place",
        target: "greek-courtyard",
        step: { verb: "lay", items: ["greek-water-jar"] },
      },
      "greek-menelaus-egypt": {
        kind: "place",
        target: "greek-egypt-tomb",
        step: { verb: "lay", items: ["greek-provisions"] },
      },
      "greek-electra-aeschylus": {
        kind: "place",
        target: "greek-argive-farm",
        step: { verb: "lay", items: ["greek-agora-cheese"] },
      },
      "greek-orestes-aeschylus": {
        kind: "place",
        target: "greek-argive-farm",
        step: { verb: "lay", items: ["greek-agora-cheese"] },
      },
      "greek-story-aristophanes-acharnians-first": {
        kind: "place",
        target: "greek-wine-press",
        step: { verb: "lay", items: ["greek-grapes"] },
      },
      // Myrto makes the provisions and wants them laid aboard The Charybdis.
      "greek-shipmaster": {
        kind: "place",
        target: "greek-ship",
        step: { verb: "lay", items: ["greek-provisions"] },
      },
      // Patroclus wants bread, and tells it once he trusts the traveler.
      "greek-patroclus": { kind: "item", target: "greek-bread", minTrust: 1 },
      "greek-piraeus-pilot": { kind: "item", target: "greek-pitch-jar" },
      "greek-pagasae-pilot": {
        kind: "item",
        target: "greek-agora-cheese",
        step: { verb: "eat" },
      },
      // The Open Door: each resident wants a person, a thing or a place.
      "greek-rhapsode": { kind: "person", target: "greek-adrastus" },
      "greek-market-neighbor": {
        kind: "item",
        target: "greek-bread",
        step: { verb: "eat" },
      },
      "greek-aethra": { kind: "person", target: "greek-theseus" },
      "greek-adrastus": { kind: "item", target: "greek-olive-branch" },
      "greek-argive-mother": { kind: "item", target: "greek-ash-urn" },
      "greek-iphis": {
        kind: "place",
        target: "greek-piraeus",
        step: { verb: "lay", items: ["greek-ash-urn"] },
      },
      "greek-story-aristophanes-lysistrata-second": {
        kind: "item",
        target: "greek-olive-branch",
      },
      "greek-theseus": { kind: "person", target: "greek-aethra" },
      "greek-story-sophocles-women-of-trachis-first": {
        kind: "place",
        target: "greek-trachis",
        step: { verb: "lay", items: ["greek-wool-fillets"] },
      },
      "greek-story-aeschylus-seven-thebes-first": {
        kind: "place",
        target: "greek-seven-gates",
        step: {
          verb: "lay", items: ["greek-ember-pot"],
          finish: "greek-story-aeschylus-seven-thebes-heard",
        },
      },
      "greek-story-aeschylus-suppliant-women-second": {
        kind: "place",
        target: "greek-argos-sanctuary",
        step: { verb: "lay", items: ["greek-hearth-charcoal"] },
      },
      "greek-story-euripides-alcestis-first": {
        kind: "item",
        target: "greek-water-jar",
      },
      "greek-story-euripides-heracles-first": {
        kind: "item",
        target: "greek-wool-fillets",
      },
      "greek-story-euripides-hippolytus-second": {
        kind: "item",
        target: "greek-delphi-wreath",
      },
      "greek-story-euripides-medea-first": {
        kind: "item",
        target: "greek-shelter-blanket",
      },
      "greek-story-euripides-trojan-women-first": {
        kind: "place",
        target: "greek-troy",
        step: { verb: "lay", items: ["greek-shelter-blanket"] },
      },
      "greek-story-aeschylus-eumenides-first": {
        kind: "place",
        target: "greek-areopagus",
        step: { verb: "lay", items: ["greek-olive-sprig"] },
      },
      "greek-story-aeschylus-prometheus-bound-first": { kind: "item", target: "greek-healing-earth" },
      "greek-story-aristophanes-peace-second": { kind: "item", target: "greek-gold-cup" },
      "greek-story-euripides-hecuba-second": { kind: "item", target: "greek-muster-seal" },
      "greek-story-euripides-rhesus-first": { kind: "item", target: "greek-water-jar" },
      "greek-quay-host": { kind: "person", target: "greek-household-witness" },
      "greek-household-witness": { kind: "place", target: "greek-piraeus" },
      "willows-swede": { kind: "item", target: "willows-map" },
      "willows-vodnik": { kind: "item", target: "willows-pipe", minTrust: 1 },
      "hoppycat-hoppy-cat": {
        kind: "item",
        target: "hoppycat-red-thread-spool",
      },
      "ruby-high-lyra": { kind: "item", target: "ruby-high-flashcards" },
      "ruby-high-ravi": { kind: "item", target: "ruby-high-lab-flask" },
      "ruby-high-indra": { kind: "item", target: "ruby-high-library-card" },
      "ruby-high-mika": { kind: "item", target: "ruby-high-hall-pass" },
      "ruby-high-noor": { kind: "item", target: "ruby-high-notebook" },
      "ruby-high-sally-science": { kind: "item", target: "ruby-high-lab-flask" },
      "wilderness-briar-boar": { kind: "item", target: "wilderness-moss-locket" },
      "wilderness-brook-serpent": { kind: "item", target: "wilderness-amber-fragment" },
      "wilderness-scree-harpy": { kind: "item", target: "wilderness-tarn-compass" },
      "wilderness-frost-stalker": { kind: "item", target: "wilderness-opal-fragment" },
      "wilderness-moss-guardian": { kind: "item", target: "wilderness-cairn-idol" },
      "ruby-high-professor-edward": {
        kind: "place",
        target: "ruby-high-library",
        step: { verb: "lay", items: ["ruby-high-library-card"] },
      },
      boardyai: { kind: "connect", target: "humans" },
      ...(packPeople["ratiradio-rati"]
        ? {
            "ratiradio-raven": { kind: "place", target: "pond" },
          }
        : {}),
    });
  });

  it("validates a pack resident's want", () => {
    const pack = structuredClone(packDefinitions[0]);
    delete pack.avatars.badger.wants;
    const ok = [
      { kind: "item", target: hubIds.items[0] },
      { kind: "place", target: pack.avatars.badger.place },
      { kind: "person", target: hubIds.player },
      { kind: "connect", target: "humans" },
    ];
    for (const want of ok) {
      pack.avatars.badger.want = want;
      expect(packProblems(pack, hubIds)).toEqual([]);
    }
    for (const want of [
      { kind: "feeling", target: "lamp" },
      { kind: "item", target: "nowhere" },
      { kind: "person", target: "badger" },
      { kind: "place", target: "lamp" },
      { kind: "item", target: "lamp", since: 3 },
      { kind: "connect", target: "lamp" },
    ]) {
      pack.avatars.badger.want = want;
      expect(packProblems(pack, hubIds).join(" ")).toContain("want needs");
    }
  });

  it("keeps the hub tastes and decisions", () => {
    expect(
      Object.fromEntries(hub.map((id) => [id, tastes[id]])),
    ).toMatchSnapshot();
    expect(Object.keys(tastes).slice(0, 3)).toEqual(hub);
    expect(decisions()).toMatchSnapshot();
  });
});

describe("things that wait for a traveler", () => {
  const waiting = Object.entries(packThings).filter(([id, thing]) =>
    id.startsWith("ruby-high-") && thing.reservedUntil);

  it.each([1, 23, 77])("stay where they start while the traveler only waits, seed %i", (seed) => {
    let s = createWorld({ seed, opening: false });
    s.crossings["station-ruby-high-courtyard"].discovered = true;
    for (let turn = 0; turn < 30; turn++) s = act(s, { kind: "wait" });
    expect(waiting.length).toBeGreaterThanOrEqual(3);
    for (const [id, thing] of waiting) expect(s.items[id].holder, id).toBe(thing.holder);
  });

  it("can each be taken where they lie", () => {
    for (const [id, thing] of waiting) {
      const s = createWorld({ seed: 23, opening: false });
      s.crossings["station-ruby-high-courtyard"].discovered = true;
      s.actors.vale.place = thing.holder;
      expect(act(s, { kind: "take", item: id }).items[id].holder).toBe("vale");
    }
  });
});

describe("school wants that lead on", () => {
  const school = (place) => {
    const s = createWorld({ seed: 23, opening: false });
    s.crossings["station-ruby-high-courtyard"].discovered = true;
    s.actors.vale.place = place;
    return s;
  };

  it("meets a want about a place when the thing is put down there", () => {
    const [id, person] = Object.entries(packPeople).find(([who, a]) =>
      who.startsWith("ruby-high-") && a.want?.kind === "place" && a.want.step?.verb === "lay");
    const [item] = person.want.step.items;
    let s = school(packThings[item].holder);
    s = act(s, { kind: "take", item });
    s.actors.vale.place = person.want.target;
    s = act(s, { kind: "drop", item });
    expect(s.log.some((e) => e.actorId === id && e.wantMet?.target === person.want.target)).toBe(true);
  });

  it("turns to a person once the thing is in the resident's hands", () => {
    const followed = Object.entries(packPeople).filter(([id, a]) =>
      id.startsWith("ruby-high-") && a.wants?.some((w) => w.want.kind === "person"));
    expect(followed.length).toBeGreaterThan(0);
    for (const [id, person] of followed) {
      const item = person.wants[0].want.target;
      let s = school(packThings[item].holder);
      s = act(s, { kind: "take", item });
      s.actors.vale.place = s.actors[id].place;
      s = act(s, { kind: "give", item, target: id });
      expect(s.actors[id].want?.kind, id).toBe("person");
    }
  });
});
