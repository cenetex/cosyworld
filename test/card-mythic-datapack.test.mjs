import { expect, it } from "vitest";
import { factions } from "../v2/card-game/faction.mjs";
import { applyMythicEffect, mythicEffectOk, mythicProblems } from "../v2/card-game/pack-mythic-schema.mjs";
import { packDefinitions, validatePackDefinition } from "../v2/card-game/pack-registry.mjs";
import { createWorld, decodeSave, encodeSave, validateWorld } from "../v2/card-game/world.mjs";
import { installPackMythic } from "../v2/card-game/world/install.mjs";
import { grievancesForActor, oathNarrativeFacts, settleMythicOaths } from "../v2/card-game/world/mythic-oaths.mjs";
import { odysseyNarrativeFacts, seaLaneBlockedByGrudge } from "../v2/card-game/world/mythic-odyssey.mjs";
import { enableMythicWrath, openRansom, slightWarrior, triggerGriefFlip, wrathNarrativeFacts } from "../v2/card-game/world/mythic-wrath.mjs";
import { cardObservation, lockWords } from "../v2/card-game/cards.mjs";
import { addSeaGrudge, setRetentiveHold } from "../v2/card-game/world/mythic-odyssey.mjs";
import { registerBeast } from "../v2/card-game/world/mythic-labyrinth.mjs";
import { registerContested } from "../v2/card-game/world/mythic-oaths.mjs";
import { currentActor, exits } from "../v2/card-game/rules.mjs";

const samplePack = (mythic) => ({
  id: "sample",
  places: { harbor: {}, isle: {}, maze: {}, shore: {} },
  avatars: { hero: {}, rival: {}, king: {}, friend: {}, kin: {}, beast: {} },
  items: { prize: {}, thread: {}, key: {} },
  factions: { alpha: { members: ["hero", "king"] }, beta: { members: ["rival"] } },
  ...(mythic === undefined ? {} : { mythic }),
});

it("validates declarative pack.mythic blocks and mythic choice effects", () => {
  const valid = samplePack({
    oaths: { contested: ["prize", "hero"], coalitions: [["alpha", "beta"]] },
    wrath: { watched: ["hero"], slights: [{ actor: "hero", slightedBy: "king", prize: "prize" }] },
    odyssey: {
      anchors: [{ actor: "hero", place: "harbor" }],
      holds: [{ place: "isle", guest: "hero", host: "rival", releaseItem: "key", untilTurn: 12 }],
      grudges: [{ actor: "hero", from: "isle", to: "harbor", patron: "sea-lord" }],
    },
    labyrinth: {
      tributes: [{ place: "maze", vassalPlace: "shore", overlord: "king", period: 3, demanded: "friend" }],
      mazes: [{ place: "maze", threadItem: "thread", exitTo: "shore" }],
      beasts: [{ actor: "beast", lair: "maze" }],
    },
  });
  expect(mythicProblems(valid)).toEqual([]);
  for (const bad of [
    { unknown: {} },
    { oaths: { contested: ["missing"] } },
    { oaths: { coalitions: [["alpha", "alpha"]] } },
    { wrath: { slights: [{ actor: "hero", slightedBy: "hero" }] } },
    { odyssey: { grudges: [{ actor: "hero", from: "isle", to: "isle", patron: "p" }] } },
    { labyrinth: { tributes: [{ place: "maze", vassalPlace: "shore", period: 0 }] } },
  ]) expect(mythicProblems(samplePack(bad))).toHaveLength(1);

  for (const e of [
    { kind: "mythic_grievance", fromFaction: "alpha", againstFaction: "beta", target: "prize" },
    { kind: "mythic_slight", actor: "hero", slightedBy: "king", prize: "prize" },
    { kind: "mythic_grief", fallen: "friend", killer: "rival", kin: "kin" },
    { kind: "mythic_ransom", kin: "kin", holder: "hero", fallen: "rival" },
    { kind: "mythic_anchor", actor: "hero", place: "harbor" },
    { kind: "mythic_hold", place: "isle", guest: "hero", host: "rival", releaseItem: "key", untilTurn: 9 },
    { kind: "mythic_grudge", actor: "hero", from: "isle", to: "harbor", patron: "sea-lord" },
    { kind: "mythic_tribute", place: "maze", vassalPlace: "shore", overlord: "king", period: 2 },
  ]) expect(mythicEffectOk(valid, e), e.kind).toBe(true);
  expect(mythicEffectOk(valid, { kind: "mythic_grievance", fromFaction: "alpha", againstFaction: "alpha", target: "prize" })).toBe(false);
  expect(mythicEffectOk(valid, { kind: "mythic_anchor", actor: "hero", place: "nowhere" })).toBe(false);
  expect(mythicEffectOk(valid, { kind: "mythic_slight", actor: "hero", slightedBy: "king", extra: true })).toBe(false);

  const clone = structuredClone(packDefinitions.find((p) => Object.keys(p.factions || {}).length >= 2));
  const [f1, f2] = Object.keys(clone.factions);
  const [a1] = Object.keys(clone.avatars);
  const [p1] = Object.keys(clone.places);
  clone.mythic = { oaths: { coalitions: [[f1, f2]] }, odyssey: { anchors: [{ actor: a1, place: p1 }] } };
  expect(() => validatePackDefinition(clone)).not.toThrow();
});

it("hydrates greek-drama mythic rules on mount and keeps legacy worlds without s.mythic valid", () => {
  const s = createWorld(1);
  expect(s.mythic.oaths.contested).toEqual(expect.arrayContaining(["greek-ajax-shield", "greek-olive-branch"]));
  expect(s.mythic.oaths.coalitions["greek-athenians"]).toContain("greek-argives");
  expect(s.mythic.wrath.watched).toContain("greek-ajax");
  expect(s.mythic.odyssey.anchors["greek-odysseus"].place).toBe("greek-pagasae");
  expect(s.mythic.odyssey.holds["greek-sicily"].guest).toBe("greek-story-euripides-cyclops-first");
  expect(s.mythic.odyssey.holds["greek-egypt-tomb"].guest).toBe("greek-menelaus-egypt");
  expect(seaLaneBlockedByGrudge(s, "greek-odysseus", "greek-pagasae", "greek-sicily")).toBe(true);
  expect(s.mythic.labyrinth.tributes["greek-tauris"].vassalPlace).toBe("greek-athens");
  expect(s.mythic.labyrinth.mazes["greek-troy"].threadItem).toBe("greek-shelter-blanket");
  expect(s.mythic.labyrinth.beasts["greek-story-euripides-cyclops-second"].lair).toBe("greek-sicily");
  expect(oathNarrativeFacts(s, "greek-ajax-shield").length).toBeGreaterThan(0);
  expect(odysseyNarrativeFacts(s, "greek-odysseus").length).toBeGreaterThan(0);
  expect(() => validateWorld(s)).not.toThrow();
  expect(() => validateWorld(decodeSave(encodeSave(s)))).not.toThrow();

  const legacy = structuredClone(s);
  delete legacy.mythic;
  expect(() => validateWorld(legacy)).not.toThrow();

  s.items["greek-olive-branch"].holder = "greek-elder";
  settleMythicOaths(s, { kind: "take", actor: "greek-elder", item: "greek-olive-branch" }, "greek-theseus");
  expect(grievancesForActor(s, "greek-adrastus").some((g) => g.target === "greek-olive-branch")).toBe(true);

  const flipped = triggerGriefFlip(s, "greek-ajax-teucer", "greek-creon");
  expect(flipped).toEqual(expect.arrayContaining(["greek-ajax", "greek-ajax-tecmessa"]));
  expect(wrathNarrativeFacts(s, "greek-ajax").length).toBeGreaterThan(0);
  expect(() => validateWorld(s)).not.toThrow();

  const fresh = createWorld(1);
  delete fresh.mythic;
  const [f1, f2] = factions().map((f) => f.id);
  const [a1, a2, a3, a4, a5, a6] = Object.keys(fresh.actors);
  const [i1, i2, i3] = Object.keys(fresh.items);
  const [p1, p2, p3] = Object.keys(packDefinitions.find((p) => Object.keys(p.places).length >= 3).places);
  installPackMythic(fresh, {
    mythic: {
      oaths: { contested: [i1], coalitions: [[f1, f2]] },
      wrath: { watched: [a1], slights: [{ actor: a1, slightedBy: a2, prize: i1 }] },
      odyssey: {
        anchors: [{ actor: a2, place: p1 }],
        holds: [{ place: p2, guest: a3, host: a4, releaseItem: i2, untilTurn: 5 }],
        grudges: [{ actor: a2, from: p1, to: p3, patron: "storm-patron" }],
      },
      labyrinth: {
        tributes: [{ place: p3, vassalPlace: p1, overlord: a5, period: 2, demanded: a4 }],
        mazes: [{ place: p3, threadItem: i3, exitTo: p1 }],
        beasts: [{ actor: a6, lair: p3 }],
      },
    },
  });
  expect(fresh.mythic.oaths.coalitions[f1]).toContain(f2);
  expect(fresh.mythic.wrath.withdrawn[a1].slightedBy).toBe(a2);
  expect(fresh.mythic.odyssey.holds[p2].guest).toBe(a3);
  expect(fresh.mythic.labyrinth.beasts[a6].lair).toBe(p3);
  expect(() => validateWorld(fresh)).not.toThrow();
  expect(() => validateWorld(decodeSave(encodeSave(fresh)))).not.toThrow();
});

it("upgrades mounted packs without replaying resolved mythic events", () => {
  const s = createWorld({ seed: 9 });
  const initial = s.mythic;
  delete s.mythic;
  const upgraded = decodeSave(encodeSave(s));
  expect(upgraded.mythic).toEqual(initial);
  delete upgraded.mythic.odyssey.holds["greek-sicily"];
  delete upgraded.mythic.odyssey.anchors["greek-odysseus"];
  delete upgraded.mythic.labyrinth.tributes["greek-tauris"];
  delete upgraded.mythic.wrath;
  const loaded = decodeSave(encodeSave(upgraded));
  expect(loaded.mythic).toEqual({ ...upgraded.mythic, wrath: initial.wrath });
  expect(decodeSave(encodeSave(loaded)).mythic).toEqual(loaded.mythic);
});

it("applies all dynamic mythic choice effects and preserves world validity", () => {
  const s = createWorld(2);
  delete s.mythic;
  const [f1, f2] = factions().map((f) => f.id);
  const [a1, a2, a3, a4, a5] = Object.keys(s.actors);
  const [i1, i2] = Object.keys(s.items);
  const [p1, p2, p3] = Object.keys(packDefinitions.find((p) => Object.keys(p.places).length >= 3).places);
  s.actors[a1].trust[a3] = 2;
  installPackMythic(s, { mythic: { oaths: { coalitions: [[f1, f2]] } } });
  expect(applyMythicEffect(s, { kind: "mythic_grievance", fromFaction: f1, againstFaction: a4, target: i1 })).toBe(true);
  expect(s.mythic.oaths.grievances.map((g) => g.fromFaction)).toEqual([f1, f2]);
  expect(applyMythicEffect(s, { kind: "mythic_slight", actor: a1, slightedBy: a2, prize: i1 })).toBe(true);
  expect(applyMythicEffect(s, { kind: "mythic_grief", fallen: a3, killer: a4, kin: a5 })).toBe(true);
  expect(s.mythic.wrath.withdrawn[a1]).toBeUndefined();
  expect(s.mythic.wrath.vengeance[a1].target).toBe(a4);
  expect(applyMythicEffect(s, { kind: "mythic_ransom", kin: a5, holder: a1, fallen: a4 })).toBe(true);
  expect(applyMythicEffect(s, { kind: "mythic_anchor", actor: a2, place: p1 })).toBe(true);
  expect(applyMythicEffect(s, { kind: "mythic_hold", place: p2, guest: a2, host: a4, releaseItem: i2, untilTurn: 4 })).toBe(true);
  expect(applyMythicEffect(s, { kind: "mythic_grudge", actor: a2, from: p1, to: p2, patron: "wave-lord" })).toBe(true);
  expect(applyMythicEffect(s, { kind: "mythic_tribute", place: p3, vassalPlace: p1, overlord: a4, period: 3 })).toBe(true);
  expect(() => validateWorld(s)).not.toThrow();
});

it("names active mythic states on cards and why a way is barred", () => {
  const s = createWorld(3);
  const player = currentActor(s), here = s.actors[player].place;
  const [way] = exits(s, here);
  enableMythicWrath(s);
  slightWarrior(s, "moth", "keeper");
  expect(cardObservation(s, "moth")).toBe("Withdrawn from duty.");
  s.actors.badger.trust = { ...(s.actors.badger.trust || {}), keeper: 2 };
  triggerGriefFlip(s, "keeper", "listener");
  expect(cardObservation(s, "badger")).toBe("Sworn to vengeance.");
  openRansom(s, "keeper", "badger", "listener");
  expect(cardObservation(s, "keeper")).toBe("Unarmed on ransom truce.");
  registerBeast(s, "wittgenstein", s.actors.wittgenstein.place);
  expect(cardObservation(s, "wittgenstein")).toBe("Stalks its lair.");
  const item = Object.keys(s.items)[0];
  registerContested(s, item);
  expect(cardObservation(s, item)).toContain("Contested prize.");
  addSeaGrudge(s, player, here, way, "sea-lord");
  expect(lockWords(s, way)).toBe("Sea lane barred by grudge.");
  s.mythic.odyssey.grudges = {};
  setRetentiveHold(s, here, { guest: player, untilTurn: s.turn + 9 });
  expect(cardObservation(s, player)).toBe("Held here.");
  expect(lockWords(s, way)).toBe("Held here until released.");
});
