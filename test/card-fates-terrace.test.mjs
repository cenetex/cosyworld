import { describe, expect, it } from "vitest";
import { createWorld, decodeSave, encodeSave, legalActions, play, wantAPI } from "../v2/card-game/world.mjs";
import { entityActive, packPeople } from "../v2/card-game/pack-registry.mjs";
import { safeAtHome } from "../v2/card-game/world/social.mjs";
import { fateAvatars } from "../v2/card-game/human-cast.mjs";
import { levelTier, rankOf, tiers } from "../v2/card-game/level-tiers.mjs";
import { levelOf } from "../v2/card-game/want.mjs";
import { exits } from "../v2/card-game/world/geography.mjs";
import { settleForms } from "../v2/card-game/world/forms.mjs";
import { armFates, fateKeeper, fatesAwake, layFate, passFateCards } from "../v2/card-game/world/fate-cards.mjs";
import { wanders } from "../v2/card-game/resident-home.mjs";

const terrace = "greek-fates-terrace", sanctuary = "greek-sanctuary", tiresias = "greek-tiresias";
const fates = fateAvatars.map((a) => a.id);
const [blind] = fateAvatars, ismene = "greek-ismene";
const world = (turn = 0) => {
  const s = createWorld({ seed: 7 });
  s.sharedVersion = 1;
  s.turn = turn;
  s.actors.vale.place = sanctuary;
  return s;
};
const withTiresias = (s, clearFates = true, visitedTerrace = true) => {
  s.items["greek-household-token"].holder = "greek-colonus-keeper";
  settleForms(s, () => {});
  if (visitedTerrace && !s.actors[tiresias].visited.includes(terrace))
    s.actors[tiresias].visited.push(terrace);
  if (clearFates) s.actors[tiresias].fateQueue = [];
  return s;
};
const open = (s, who = "vale") => exits(s, sanctuary, who).includes(terrace);

describe("the Fates' Terrace", () => {
  it("is home to the six Fates and to Tiresias", () => {
    const s = world();
    for (const id of [...fates, tiresias]) expect(packPeople[id].home).toBe(terrace);
    for (const id of fates) expect(s.actors[id].place).toBe(terrace);
  });

  it("stays shut to visitors before Ismene becomes Tiresias", () => {
    const s = world(0);
    expect(open(s)).toBe(false);
    expect(open(s, fates[0])).toBe(true);
  });

  it("keeps the six Fates from wandering until Tiresias visits the Fates' Terrace for the first time", () => {
    const s = world(0);
    expect(fatesAwake(s)).toBe(false);
    for (const id of fates) expect(wanders(s, id)).toBe(false);

    withTiresias(s, false, false);
    expect(s.actors[tiresias].place).toBe(sanctuary);
    expect(fatesAwake(s)).toBe(false);
    for (const id of fates) expect(wanders(s, id)).toBe(false);
    armFates(s, wantAPI(s).reachable);
    for (const id of fates) {
      expect(s.actors[id].fateStack).toEqual([]);
      expect(s.actors[id].want?.target).not.toBe(tiresias);
    }

    s.actors[tiresias].visited.push(terrace);
    expect(fatesAwake(s)).toBe(true);
    for (const id of fates) expect(wanders(s, id)).toBe(true);
  });

  it("opens to a visitor from 06:00 to 10:00 while Tiresias is home", () => {
    const s = withTiresias(world(0));
    s.actors[tiresias].place = terrace;
    expect(open(s)).toBe(true);
    s.turn = 7;
    expect(open(s)).toBe(true);
    s.turn = 8;
    expect(open(s)).toBe(false);
    s.turn = 0;
    s.actors[tiresias].place = "greek-palace";
    expect(open(s)).toBe(false);
  });

  it("always lets the Fates and Tiresias go home", () => {
    const s = world(10);
    s.actors[fates[0]].place = "greek-palace";
    expect(open(s)).toBe(false);
    for (const id of [...fates, tiresias]) expect(open(s, id)).toBe(true);
  });
});

describe("Fates fetch their curses from Tiresias", () => {
  it("queues a new curse with Tiresias, not the Fate, even before Ismene becomes him", () => {
    const s = world();
    expect(fateKeeper(s)).toBe(tiresias);
    expect(layFate(s, "greek-creon", "vale", blind.fate)).toBe(true);
    expect(s.actors[blind.id].fateStack).toEqual([]);
    expect(s.actors[tiresias].fateQueue.map((card) => card.for)).toEqual(["greek-creon"]);
    withTiresias(s, false);
    armFates(s, wantAPI(s).reachable);
    expect(s.actors[tiresias].fateQueue.map((card) => card.for)).toEqual(["greek-colonus-keeper", "greek-creon"]);
  });

  it("sends an empty-handed Fate to find Tiresias and hands it one curse of its kind for someone in the world, with an errand to them", () => {
    const s = withTiresias(world());
    s.actors[tiresias].place = sanctuary;
    layFate(s, "greek-patroclus", "vale", blind.fate);
    layFate(s, "greek-creon", "vale", blind.fate);
    armFates(s, wantAPI(s).reachable);
    expect(s.actors[blind.id].want).toMatchObject({ kind: "person", target: tiresias });
    expect(s.actors[blind.id].fateStack).toEqual([]);
    s.actors[blind.id].place = sanctuary;
    armFates(s, wantAPI(s).reachable);
    expect(s.actors[blind.id].fateStack.map((card) => card.for)).toEqual(["greek-creon"]);
    expect(s.actors[tiresias].fateQueue.map((card) => card.for)).toEqual(["greek-patroclus"]);
    expect(s.actors[blind.id].want).toEqual({ kind: "person", target: "greek-creon", since: s.turn, refusals: 0 });
  });

  it("keeps its errand while it carries the curse, passes it in a shared room, then goes back for the next", () => {
    const s = withTiresias(world());
    layFate(s, "greek-creon", "vale", blind.fate);
    layFate(s, "greek-antigone", "vale", blind.fate);
    s.actors[blind.id].place = s.actors[tiresias].place;
    armFates(s, wantAPI(s).reachable);
    s.actors[blind.id].want = { kind: "place", target: sanctuary, since: s.turn, refusals: 0 };
    armFates(s, wantAPI(s).reachable);
    expect(s.actors[blind.id].want).toMatchObject({ kind: "person", target: "greek-creon" });
    s.actors[blind.id].place = s.actors["greek-creon"].place;
    passFateCards(s, () => 1);
    expect(Object.keys(s.actors["greek-creon"].fateCards ?? {})).toContain(blind.fate);
    expect(s.actors[blind.id].fateStack).toEqual([]);
    armFates(s, wantAPI(s).reachable);
    expect(s.actors[blind.id].want).toMatchObject({ kind: "person", target: tiresias });
  });

  it("hands over only a curse whose target the Fate can reach", () => {
    const s = withTiresias(world());
    layFate(s, "greek-creon", "vale", blind.fate);
    s.actors[blind.id].place = s.actors[tiresias].place;
    s.actors["greek-creon"].place = "greek-palace";
    armFates(s, () => []);
    expect(s.actors[blind.id].fateStack).toEqual([]);
    armFates(s, () => ["greek-palace"]);
    expect(s.actors[blind.id].fateStack.map((card) => card.for)).toEqual(["greek-creon"]);
  });

  it("runs Fates, Death delivery, and safeAtHome in solo worlds without unlocking locked visitors", () => {
    const s = createWorld({ seed: 7, opening: true });
    expect(s.sharedVersion).toBeUndefined();
    for (const id of fates) expect(entityActive(s, id)).toBe(true);
    expect(entityActive(s, "ada")).toBe(false);
    expect(entityActive(s, "mara")).toBe(false);
    expect(safeAtHome(s, "vale")).toBe(true);
    s.actors.vale.place = "pond";
    expect(safeAtHome(s, "vale")).toBe(false);

    withTiresias(s);
    const death = fateAvatars.find((f) => f.fate === "death");
    layFate(s, "greek-creon", "vale", "death");
    s.actors[death.id].place = s.actors[tiresias].place;
    armFates(s, wantAPI(s).reachable);
    expect(s.actors[death.id].fateStack.map((card) => card.for)).toEqual(["greek-creon"]);
    s.actors[death.id].place = s.actors["greek-creon"].place;
    passFateCards(s, () => 1);
    expect(Object.keys(s.actors["greek-creon"].fateCards ?? {})).toContain("death");
    s.packs["shared-homes"].met[death.id] = s.turn;
    expect(decodeSave(encodeSave(s)).actors["greek-creon"].fateCards?.death).toBeDefined();
  });

  it("advances Tiresias one tier per Fate delivery at home all the way from Common to Mythic", () => {
    let s = withTiresias(world());
    s.actors[tiresias].place = terrace;
    expect(levelTier(levelOf(s, tiresias)).id).toBe("common");
    const targets = ["greek-creon", "greek-elder", "greek-baker", "greek-antigone", "greek-rhapsode"];
    const expected = ["uncommon", "rare", "epic", "legendary", "mythic"];
    for (let i = 0; i < expected.length; i++) {
      const target = targets[i];
      layFate(s, target, "vale", blind.fate);
      s.actors[blind.id].place = s.actors[tiresias].place;
      armFates(s, wantAPI(s).reachable);
      s.actors[blind.id].place = s.actors[target].place;
      passFateCards(s, levelOf);
      expect(levelTier(levelOf(s, tiresias)).id).toBe(tiers[i].id);
      s.actors[tiresias].place = terrace;
      for (let step = 0; step < 20 && levelTier(levelOf(s, tiresias)).id !== expected[i]; step++) {
        const next = play(s, legalActions(s).find((a) => a.kind === "wait"));
        expect(next.ok, next.error).toBe(true);
        s = next.state;
      }
      expect(levelTier(levelOf(s, tiresias)).id).toBe(expected[i]);
      if (i === 0) {
        const death = fateAvatars.find((f) => f.fate === "death").id;
        const jocasta = "greek-story-euripides-phoenician-women-first";
        expect(s.actors[jocasta].curses?.death).toBeUndefined();
        expect(s.actors[jocasta].doom).toBeUndefined();
        expect(s.actors[death].fateStack.map((card) => ({ fate: card.fate, for: card.for }))).toEqual([
          { fate: "death", for: jocasta },
        ]);
        expect(s.actors[death].want).toMatchObject({ kind: "person", target: jocasta });
      }
    }
    expect(s.actors[tiresias].lastWalk).toBeDefined();
  });

  it("lets a player accompany Ismene to Oedipus's Forecourt and crown Oedipus after learning Ismene's want", () => {
    let s = createWorld({ seed: 1, packScopes: { "greek-drama": "full" } });
    s.sharedVersion = 1;
    s.packs["greek-drama"].met[ismene] = 0;
    s.actors.vale.place = "greek-cadmea-street";
    s.actors[ismene].place = "greek-cadmea-street";
    s.items["greek-household-token"].holder = ismene;
    s.actors[ismene].trust.vale = 3;
    s.actors[ismene].want = {
      kind: "item",
      target: "greek-household-token",
      since: 0,
      refusals: 0,
      step: { verb: "give", to: "greek-colonus-keeper" },
    };
    const talk = legalActions(s, "vale").find((a) => a.kind === "talk" && a.target === ismene);
    s = play(s, talk, s.revision, "vale").state;
    expect(Object.keys(s.knowledge.facts)).toContain(`quest:${ismene}:greek-household-token`);
    s.actors.vale.place = "greek-cadmea-street";
    s.actors[ismene].place = "greek-cadmea-street";
    const escort = legalActions(s, "vale").find(
      (a) => a.kind === "accompany" && a.target === ismene && a.destination === "greek-oedipus-court",
    );
    const res = play(s, escort, s.revision, "vale");
    expect(res.ok, res.error).toBe(true);
    expect(res.state.became?.[ismene]).toBe(tiresias);
    expect(Object.keys(res.state.knowledge.facts)).toContain(`quest:${tiresias}:greek-household-token`);
    expect(decodeSave(encodeSave(res.state)).became?.[ismene]).toBe(tiresias);
  });
});
