import { describe, expect, it } from "vitest";
import { createWorld, decodeSave, encodeSave, legalActions, play, validateWorld, wantAPI } from "../v2/card-game/world.mjs";
import { availableCards } from "../v2/card-game/cards.mjs";
import { fateAvatars } from "../v2/card-game/human-cast.mjs";
import { rankOf } from "../v2/card-game/level-tiers.mjs";
import { packPeople } from "../v2/card-game/pack-registry.mjs";
import { backdrop, portrait, sceneStaging } from "../v2/card-game/scene.mjs";
import { realmSite } from "../v2/card-game/realm-scenes.mjs";
import { sleepingPortrait } from "../v2/card-game/sleep-portraits.mjs";
import { armFates, passFateCards } from "../v2/card-game/world/fate-cards.mjs";
import { settleForms } from "../v2/card-game/world/forms.mjs";
import { settleGuardShields } from "../v2/card-game/guard-shields.mjs";
import { settleProphecy, tickDoom } from "../v2/card-game/world/prophecy.mjs";

const JOCASTA = "greek-story-euripides-phoenician-women-first", OLD_JOCASTA = "greek-story-sophocles-oedipus-tyrannus-first";
const LOOM = "greek-jocasta-rooms", OEDIPUS = "greek-colonus-keeper", TIRESIAS = "greek-tiresias", TOKEN = "greek-household-token";
const OIL = "greek-oil-flask", LINEN = "greek-shelter-blanket", SHOVEL = "greek-shovel";
const DEATH = fateAvatars.find((f) => f.fate === "death").id;
const OPEN_ART = "./assets/greek-drama/repertoire-greek-story-euripides-phoenician-women-first.png", TIRED_ART = "./assets/greek-drama/repertoire-greek-story-sophocles-oedipus-tyrannus-first.png";
const OPEN_SLEEP = "assets/sleep/residents/greek-story-euripides-phoenician-women-first-sleeping.webp", TIRED_SLEEP = "assets/sleep/residents/greek-story-sophocles-oedipus-tyrannus-first-sleeping.webp";

const freshWorld = (turn = 6) => {
  const s = createWorld({ seed: 17, packScopes: { "greek-drama": "full" } });
  s.turn = s.revision = turn;
  s.actors.vale.place = LOOM;
  s.packs["greek-drama"].met[JOCASTA] = 0;
  return s;
};
const doomJocasta = (s) => {
  s.items[TOKEN].holder = OEDIPUS;
  settleForms(s, () => {});
  s.actors[TIRESIAS].level = rankOf(6);
  s.actors[TIRESIAS].visited = [...new Set([...(s.actors[TIRESIAS].visited || []), "greek-fates-terrace"])];
  settleForms(s, () => {});
  s.actors[DEATH].place = s.actors[TIRESIAS].place;
  armFates(s, wantAPI(s).reachable);
  s.actors[DEATH].place = s.actors[JOCASTA].place;
  passFateCards(s, () => 1);
  return s;
};
const triggerDeath = (s) => {
  for (let i = 0; i < 3; i++) tickDoom(s, JOCASTA);
  settleProphecy(s, { level: () => 1, rank: () => 0, home: (w, id) => packPeople[id]?.home ?? w.actors[id].place });
  return settleGuardShields(s);
};
const giveItem = (s, id) => {
  s.items[id].holder = "vale";
  s.usedUp = s.usedUp.filter((other) => other !== id);
  return play(s, legalActions(s, "vale").find((a) => a.kind === "give" && a.item === id && a.target === JOCASTA)).state;
};

describe("Jocasta consolidated at the loom", () => {
  it("keeps one Jocasta at the loom and switches to her tired art on Uncommon or the Death curse", () => {
    const s = freshWorld();
    expect([packPeople[OLD_JOCASTA], s.actors[OLD_JOCASTA]]).toEqual([undefined, undefined]);
    expect([packPeople[JOCASTA].home, s.actors[JOCASTA].place]).toEqual([LOOM, LOOM]);
    expect([portrait(JOCASTA, null, s), sleepingPortrait(s, JOCASTA, true)]).toEqual([OPEN_ART, OPEN_SLEEP]);
    const leveled = structuredClone(s);
    leveled.actors[JOCASTA].level = rankOf(6);
    expect([portrait(JOCASTA, null, leveled), sleepingPortrait(leveled, JOCASTA, true)]).toEqual([TIRED_ART, TIRED_SLEEP]);
    doomJocasta(s);
    expect(s.actors[JOCASTA].doom).toMatchObject({ by: TIRESIAS, remaining: 3 });
    expect([portrait(JOCASTA, null, s), sleepingPortrait(s, JOCASTA, true)]).toEqual([TIRED_ART, TIRED_SLEEP]);
  });

  it("changes the loom across hanging, shrouded, and buried scenes through Tiresias's Death Fate and the 3-step rite", () => {
    let s = freshWorld();
    expect(backdrop(LOOM, s)).toContain("repertoire-greek-jocasta-rooms");
    expect(backdrop(LOOM, doomJocasta(s))).toContain("repertoire-greek-jocasta-rooms");
    s.turn = s.revision = 30;
    triggerDeath(s);
    expect([s.actors[JOCASTA].fate.state, s.actors[JOCASTA].fate.home, backdrop(LOOM, s)]).toEqual(["shade", LOOM, "./assets/greek-drama/jocasta-rooms-hanging.webp"]);
    s = play(s, legalActions(s, "vale").find((a) => a.kind === "talk" && a.target === JOCASTA)).state;
    s.turn = s.revision = 54;
    expect([s.actors[JOCASTA].fate.heard, availableCards(s).includes(JOCASTA), sceneStaging(s).paintedResident, sceneStaging(s).actors.some((a) => a.id === JOCASTA)]).toEqual([true, true, JOCASTA, false]);
    s = giveItem(s, OIL);
    expect(backdrop(LOOM, s)).toBe("./assets/greek-drama/jocasta-rooms-shrouded.webp");
    const world = decodeSave(encodeSave(s));
    const view = { id: LOOM, world, painting: backdrop(LOOM, world), resident: !!sceneStaging(world).paintedResident };
    expect(view.resident).toBe(true);
    expect(realmSite(view)?.region.describe(view).painting).toBe(view.painting);
    expect(realmSite({ ...view, blocked: true })).toBeNull();
    expect(realmSite({ ...view, painting: "./assets/greek-drama/jocasta-rooms-hanging.webp" })).toBeNull();
    s = giveItem(s, LINEN);
    expect(backdrop(LOOM, s)).toBe("./assets/greek-drama/jocasta-rooms-shrouded.webp");
    s = giveItem(s, SHOVEL);
    expect([s.actors[JOCASTA].fate.state, s.actors[JOCASTA].fate.place, backdrop(LOOM, s)]).toEqual(["grave", LOOM, "./assets/greek-drama/jocasta-rooms-buried.webp"]);
    expect(decodeSave(encodeSave(s))).toEqual(s);
  });

  it("supports the loom death scene and burial when she died away from home", () => {
    let s = freshWorld(6);
    s.actors[JOCASTA].place = "greek-oedipus-court";
    triggerDeath(doomJocasta(s));
    expect(backdrop(LOOM, s)).toBe("./assets/greek-drama/jocasta-rooms-hanging.webp");
    expect(backdrop(LOOM, giveItem(structuredClone(s), OIL))).toBe("./assets/greek-drama/jocasta-rooms-shrouded.webp");
    for (const id of [OIL, LINEN, SHOVEL]) {
      s.items[id].holder = LOOM;
      s.usedUp = s.usedUp.filter((other) => other !== id);
    }
    for (const rite of ["anoint", "shroud", undefined]) {
      const action = legalActions(s, "vale").find((a) => a.kind === "bury" && a.target === JOCASTA);
      expect(action?.rite).toBe(rite);
      s = play(s, action).state;
    }
    expect(backdrop(LOOM, s)).toBe("./assets/greek-drama/jocasta-rooms-buried.webp");
  });

  it("migrates older saves containing both Jocastas cleanly into the loom Jocasta", () => {
    const s = freshWorld(30);
    s.packs["greek-drama"].revision = 105;
    s.actors[OLD_JOCASTA] = { ...structuredClone(s.actors[JOCASTA]), place: "greek-oedipus-court", fate: { state: "shade", place: "greek-oedipus-court", turn: 5 }, trust: { vale: 2 } };
    s.memories[OLD_JOCASTA] = structuredClone(s.memories[JOCASTA]);
    Object.assign(s.peaceUntil, { [OLD_JOCASTA]: 0 });
    Object.assign(s.motives.grievances, { [OLD_JOCASTA]: [] });
    s.actors.vale.trust[OLD_JOCASTA] = 2;
    s.actors[TIRESIAS].fateQueue = [{ fate: "death", for: OLD_JOCASTA, by: TIRESIAS, turn: 1 }];
    s.conversations = [{ actors: [OLD_JOCASTA, "vale"].sort(), seq: 1, turn: 1 }];
    s.eventSeq = Math.max(s.eventSeq, 1);
    const migrated = decodeSave(JSON.stringify(s));
    expect(() => validateWorld(migrated)).not.toThrow();
    expect([migrated.actors[OLD_JOCASTA], migrated.actors[JOCASTA].fate.state, migrated.actors[JOCASTA].fate.home]).toEqual([undefined, "shade", LOOM]);
    expect([migrated.actors[JOCASTA].trust.vale, migrated.actors.vale.trust[JOCASTA], migrated.actors[TIRESIAS].fateQueue, backdrop(LOOM, migrated)]).toEqual([2, 2, [], "./assets/greek-drama/jocasta-rooms-hanging.webp"]);
  });
});
