import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  createWorld,
  decodeSave,
  encodeSave,
  legalActions,
  plan,
  play,
  wantAPI,
} from "../v2/card-game/world.mjs";
import { dormant, packPeople, packPlaces } from "../v2/card-game/pack-registry.mjs";
import { LEVEL_CAP, rankOf } from "../v2/card-game/level-tiers.mjs";
import { levelOf, levelReturnHome, newWant, rankXp, RESIDENT_DREAM_TURNS, settleHomeLevels } from "../v2/card-game/want.mjs";
import { residentDreamSpread } from "../v2/card-game/world/arcana-record.mjs";
import { runHash } from "../v2/card-game/pack-rules.mjs";

const resident = "greek-rhapsode",
  home = "greek-sanctuary";
const original = structuredClone(packPeople[resident]);
const homeRequires = packPlaces[home].requires;
const restore = () => {
  for (const key of Object.keys(packPeople[resident]))
    delete packPeople[resident][key];
  Object.assign(packPeople[resident], structuredClone(original));
  if (homeRequires === undefined) delete packPlaces[home].requires;
  else packPlaces[home].requires = homeRequires;
};
const fixture = () => {
  const s = createWorld({ seed: 17 });
  s.actors.vale.place = "pond";
  Object.assign(s.actors[resident], {
    place: "greek-well",
    sanctuary: "attic",
    want: newWant("place", "greek-palace", 0),
  });
  return s;
};
const apply = (s, action) => {
  expect(action).toBeDefined();
  const result = play(s, action);
  expect(result.ok, result.error).toBe(true);
  return result.state;
};
const advance = (s, kind = "wait", target) =>
  apply(
    s,
    legalActions(s).find(
      (a) => a.kind === kind && (!target || a.target === target),
    ),
  );

describe("resident levels earned at a fixed home", () => {
  beforeEach(() =>
    Object.assign(packPeople[resident], { home }),
  );
  afterEach(restore);

  it("banks XP away, walks home, then rests content with identical replay", () => {
    let s = fixture();
    const start = encodeSave(s),
      journal = [];
    const act = (kind = "wait", target) => {
      const action = legalActions(s).find(
        (a) => a.kind === kind && (!target || a.target === target),
      );
      journal.push(structuredClone(action));
      s = apply(s, action);
    };
    act("move", "station");
    for (let i = 0; i < 24 && s.actors[resident].place !== "greek-palace"; i++) act();
    expect(s.actors[resident]).toMatchObject({
      place: "greek-palace",
      xp: 1,
      level: 1,
    });
    expect(levelReturnHome(s, resident)).toBe(home);
    expect(wantAPI(s).home(resident)).toBe(home);
    s = decodeSave(encodeSave(s));
    expect(levelOf(s, resident)).toBe(1);
    expect(plan(s, resident).action.kind).toBe("wait");
    // Two moves, each after a stay: wait for her, not for a count of turns.
    for (let i = 0; i < 200 && s.actors[resident].place !== home; i++) act();
    expect(s.actors[resident]).toMatchObject({ place: home, level: 1 });
    expect(s.actors[resident].sleeping).toMatchObject({ place: home });
    const spread = residentDreamSpread(s, resident, 2, runHash);
    expect(spread).toHaveLength(3);
    for (let i = 0; i < RESIDENT_DREAM_TURNS + 2 && s.actors[resident].level < 2; i++) act();
    expect(s.actors[resident]).toMatchObject({ place: home, level: 2 });
    expect(s.actors[resident].sleeping).toBeUndefined();
    expect(s.actors[resident].arcana?.proved).toHaveLength(1);
    expect(spread).toContain(s.actors[resident].arcana.proved[0]);
    expect(s.actors[resident].glimpse).toMatchObject({ kind: "arcanum", id: s.actors[resident].arcana.proved[0], at: home });
    expect(s.memories[resident].innerLife?.dreams?.at(-1)?.card).toBe(s.actors[resident].arcana.proved[0]);
    expect(s.actors[resident].xp).toBeGreaterThanOrEqual(1);
    expect(levelReturnHome(s, resident)).toBeNull();
    act();
    expect(s.actors[resident].place).toBe(home);
    expect(levelOf(s, resident)).toBe(2);
    const replay = journal.reduce(apply, decodeSave(start));
    expect(encodeSave(replay)).toBe(encodeSave(s));
    expect(decodeSave(encodeSave(s)).actors[resident]).toEqual(
      s.actors[resident],
    );
  });

  it("waits for a closed home without losing XP or gaining a level elsewhere", () => {
    packPlaces[home].requires = [
      { kind: "flag", key: "test-home-open", value: true },
    ];
    let s = fixture();
    for (const [id, actor] of Object.entries(s.actors))
      if (actor.place === home && !dormant(s, id)) actor.place = "greek-palace";
    for (const [id, item] of Object.entries(s.items))
      if (item.holder === home && !s.usedUp.includes(id))
        item.holder = "greek-palace";
    s = advance(s, "move", "station");
    for (let i = 0; i < 24 && s.actors[resident].place !== "greek-palace"; i++)
      s = advance(s);
    expect(s.actors[resident]).toMatchObject({
      place: "greek-palace",
      xp: 1,
      level: 1,
    });
    expect(plan(s, resident).action.kind).toBe("wait");
    s = advance(s);
    expect(s.actors[resident]).toMatchObject({
      place: "greek-palace",
      xp: 1,
      level: 1,
    });
    delete packPlaces[home].requires;
    for (let i = 0; i < 200 && s.actors[resident].place !== home; i++)
      s = advance(s);
    for (let i = 0; i < RESIDENT_DREAM_TURNS + 2 && s.actors[resident].level < 2; i++)
      s = advance(s);
    // Walking two stops meets a want on the way, so xp is 1 or more.
    expect(s.actors[resident]).toMatchObject({ place: home, level: 2 });
    expect(s.actors[resident].arcana?.proved).toHaveLength(1);
    expect(s.actors[resident].xp).toBeGreaterThanOrEqual(1);
  });

  it("preserves earned levels in older saves without an explicit level", () => {
    const s = fixture();
    s.turn = s.revision = 1;
    s.actors[resident].xp = 3;
    delete s.actors[resident].level;
    const restored = decodeSave(encodeSave(s));
    expect(levelOf(restored, resident)).toBe(3);
    expect(levelReturnHome(restored, resident)).toBeNull();
  });

  it.each([null, "greek-harbor"])("never levels an exile (%s), who still earns XP, and keeps a traveler's level on cards", (exile) => {
    let s = fixture();
    s.turn = s.revision = 1;
    s.actors[resident].exile = exile;
    Object.assign(s.actors.vale, { xp: 3, level: 1 });
    s = advance(s, "move", "station");
    for (let i = 0; i < 24 && s.actors[resident].xp < 1; i++)
      s = advance(s);
    expect(s.actors[resident].xp).toBe(1);
    expect(levelOf(s, resident)).toBe(1);
    expect(levelReturnHome(s, resident)).toBeNull();
    for (let i = 0; i < 48; i++) s = advance(s);
    expect(levelOf(s, resident)).toBe(1);
    expect(levelOf(s, "vale")).toBe(0);
  });

  it("caps stored rank at LEVEL_CAP and skips homeward trips on non-leveling rank steps", () => {
    const s = fixture();
    s.actors[resident].place = home;
    s.actors[resident].level = 10;
    s.actors[resident].xp = rankXp(11);
    expect(levelReturnHome(s, resident)).toBeNull();
    s.actors[resident].xp = rankXp(12);
    expect(levelReturnHome(s, resident)).toBe(home);
    settleHomeLevels(s);
    expect(s.actors[resident].sleeping).toMatchObject({ place: home });
    expect(s.actors[resident].level).toBe(10);
    s.turn += RESIDENT_DREAM_TURNS;
    s.revision += RESIDENT_DREAM_TURNS;
    settleHomeLevels(s);
    expect(s.actors[resident].level).toBe(12);
    expect(levelOf(s, resident)).toBe(7);

    const capRank = rankOf(LEVEL_CAP);
    s.actors[resident].xp = rankXp(capRank + 15);
    settleHomeLevels(s);
    s.turn += RESIDENT_DREAM_TURNS;
    s.revision += RESIDENT_DREAM_TURNS;
    settleHomeLevels(s);
    expect(s.actors[resident].level).toBe(capRank);
    expect(levelOf(s, resident)).toBe(LEVEL_CAP);
    expect(levelReturnHome(s, resident)).toBeNull();
  });

  it("plays the Listener dream visibly when a traveler watches the resident wake at home", () => {
    let s = fixture();
    s.actors.vale.place = home;
    s.actors[resident].place = home;
    s.actors[resident].xp = 1;
    s.actors[resident].level = 1;
    s = advance(s);
    expect(s.actors[resident].sleeping).toMatchObject({ place: home });
    for (let i = 0; i < RESIDENT_DREAM_TURNS && s.actors[resident].level < 2; i++) s = advance(s);
    expect(s.actors[resident].level).toBe(2);
    expect(s.actors[resident].arcana.proved).toHaveLength(1);
    expect(s.log.some((e) => e.actorId === resident && e.dream === "glimpse" && e.rest === "long")).toBe(true);
    expect(decodeSave(encodeSave(s)).actors[resident].arcana).toEqual(s.actors[resident].arcana);
  });
});
