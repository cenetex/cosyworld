import { expect, it } from "vitest";
import { factions } from "../v2/card-game/faction.mjs";
import { applyMythicEffect, mythicEffectOk, mythicProblems } from "../v2/card-game/pack-mythic-schema.mjs";
import { packDefinitions, validatePackDefinition } from "../v2/card-game/pack-registry.mjs";
import { createWorld, decodeSave, encodeSave, validateWorld } from "../v2/card-game/world.mjs";
import { installPackMythic } from "../v2/card-game/world/install.mjs";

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

it("leaves s.mythic undefined by default and hydrates pack.mythic cleanly on mount", () => {
  const s = createWorld(1);
  expect(s.mythic).toBeUndefined();
  const [f1, f2] = factions().map((f) => f.id);
  const [a1, a2, a3, a4, a5, a6] = Object.keys(s.actors);
  const [i1, i2, i3] = Object.keys(s.items);
  const [p1, p2, p3] = Object.keys(packDefinitions.find((p) => Object.keys(p.places).length >= 3).places);
  installPackMythic(s, {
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
  expect(s.mythic.oaths.coalitions[f1]).toContain(f2);
  expect(s.mythic.wrath.withdrawn[a1].slightedBy).toBe(a2);
  expect(s.mythic.odyssey.holds[p2].guest).toBe(a3);
  expect(s.mythic.labyrinth.beasts[a6].lair).toBe(p3);
  expect(() => validateWorld(s)).not.toThrow();
  expect(() => validateWorld(decodeSave(encodeSave(s)))).not.toThrow();
});

it("applies all dynamic mythic choice effects and preserves world validity", () => {
  const s = createWorld(2);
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
