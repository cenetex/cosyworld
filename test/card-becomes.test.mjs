import { describe, expect, it } from "vitest";
import { createWorld, decodeSave, encodeSave, legalActions, play, validateWorld, wantAPI } from "../v2/card-game/world.mjs";
import { entityActive } from "../v2/card-game/pack-registry.mjs";
import { rankOf } from "../v2/card-game/level-tiers.mjs";
import { nameOf } from "../v2/card-game/world/catalog.mjs";
import { residentForm, settleForms, unbecome } from "../v2/card-game/world/forms.mjs";
import { beginHistory } from "../v2/card-game/world/history.mjs";
import { changes } from "../v2/scripts/world-history.mjs";
import { settleWants, stagedNext, rankXp } from "../v2/card-game/want.mjs";
import { cardsFor } from "./fixtures/fate-stacks.mjs";
import { stagedWants } from "../v2/card-game/want-talk.mjs";
import { factionPass, factions, factionTable, membersOf } from "../v2/card-game/faction.mjs";
import senses from "../v2/card-game/senses.json" with { type: "json" };

const ismene = "greek-ismene",
  tiresias = "greek-tiresias",
  oedipus = "greek-colonus-keeper",
  jocasta = "greek-story-sophocles-oedipus-tyrannus-first",
  token = "greek-household-token";
const world = () => {
  const s = createWorld({ seed: 17, packScopes: { "greek-drama": "full" } });
  s.actors.vale.place = "pond";
  return s;
};
const at = (s, id, level) => {
  s.actors[id].level = rankOf(level);
  settleForms(s, () => {});
  return s;
};
const crown = (s, level = null) => {
  s.items[token].holder = oedipus;
  settleForms(s, () => {});
  if (level !== null) at(s, tiresias, level);
  return s;
};
const figures = (s) => [ismene, tiresias].filter((id) => entityActive(s, id));

describe("a form that becomes another person", () => {
  it("turns Ismene into Common Tiresias immediately when Oedipus holds the token", () => {
    const s = world();
    expect(figures(s)).toEqual([ismene]);
    s.items[token].holder = ismene;
    at(s, ismene, 7);
    expect(figures(s)).toEqual([ismene]);
    s.items[token].holder = oedipus;
    settleForms(s, () => {});
    expect(figures(s)).toEqual([tiresias]);
    expect(s.became).toEqual({ [ismene]: tiresias });
  });

  it("keeps her talks in order under his name", () => {
    const s = world();
    s.eventSeq = Math.max(s.eventSeq, 1);
    s.conversations = [{ actors: [ismene, "greek-shipmaster"], seq: 1, turn: 0 }];
    crown(s);
    expect(s.conversations[0].actors).toEqual(["greek-shipmaster", tiresias]);
    expect(() => validateWorld(s)).not.toThrow();
    expect(unbecome(s).conversations[0].actors).toEqual([ismene, "greek-shipmaster"]);
  });

  it("keeps her place, trust and memories under his name and pronouns", () => {
    const s = world();
    Object.assign(s.actors[ismene], { place: "greek-well", trust: { ...s.actors[ismene].trust, vale: 2 } });
    s.actors.vale.trust[ismene] = 3;
    const memory = structuredClone(s.memories[ismene]);
    crown(s);
    expect(s.actors[tiresias].place).toBe("greek-well");
    expect(s.actors[tiresias].trust.vale).toBe(2);
    expect(s.actors.vale.trust[tiresias]).toBe(3);
    expect(s.memories[tiresias]).toEqual(memory);
    expect(s.items[token].holder).toBe(oedipus);
    expect(s.items["greek-doom-card"].holder).toBe(tiresias);
    expect([nameOf(tiresias), senses.pronouns[tiresias]]).toEqual(["Tiresias", "he/him"]);
    const next = play(s, legalActions(s).find((a) => a.kind === "wait"));
    expect(next.ok, next.error).toBe(true);
    expect(figures(next.state)).toEqual([tiresias]);
    expect(decodeSave(encodeSave(next.state))).toEqual(next.state);
  });

  it("sends the Death Fate to Jocasta when Tiresias reaches Uncommon, and blinds Oedipus at his next tier after she dies", () => {
    const s = at(world(), oedipus, 7);
    crown(s, 6);
    expect(figures(s)).toEqual([tiresias]);
    expect(cardsFor(s, jocasta)).toEqual([{ fate: "death", for: jocasta, by: tiresias, turn: s.turn }]);
    at(s, oedipus, 10);
    expect(residentForm(s, oedipus)).toBeNull();
    s.actors[jocasta].fate = { state: "shade", place: "greek-oedipus-court", turn: s.turn };
    at(s, oedipus, 10);
    expect(residentForm(s, oedipus)).toBeNull();
    at(s, oedipus, 11);
    expect(residentForm(s, oedipus).senses).toEqual(["blind"]);
  });

  it("costs Oedipus the Household Token when his blind form lands at home", () => {
    const s = at(world(), oedipus, 7);
    crown(s, 6);
    s.actors[jocasta].fate = { state: "shade", place: "greek-oedipus-court", turn: s.turn };
    at(s, oedipus, 10);
    s.actors[tiresias].fateQueue = [];
    s.items[token].holder = oedipus;
    s.actors[oedipus].place = "greek-oedipus-court";
    s.actors[oedipus].xp = rankXp(rankOf(11));
    let cur = s;
    for (let i = 0; i < 20 && !residentForm(cur, oedipus); i++) {
      const next = play(cur, legalActions(cur).find((a) => a.kind === "wait"));
      expect(next.ok, next.error).toBe(true);
      cur = next.state;
    }
    expect(residentForm(cur, oedipus).senses).toEqual(["blind"]);
    expect(cur.actors[oedipus].fateCards?.blind).toBe(cur.turn);
    expect(cur.items[token].holder).not.toBe(oedipus);
  });

  it("puts the painting of Tiresias in the Bard's hands once Tiresias reaches Uncommon", () => {
    const s = world(),
      painting = "greek-painting-tiresias";
    crown(s);
    expect(figures(s)).toEqual([tiresias]);
    expect(s.items[painting].holder).toBe("greek-rhapsode");
    expect(entityActive(s, painting)).toBe(false);
    at(s, tiresias, 6);
    expect(s.items[painting].holder).toBe("greek-rhapsode");
    expect(entityActive(s, painting)).toBe(true);
    delete s.items[painting];
    expect(entityActive(decodeSave(JSON.stringify(s)), painting)).toBe(true);
  });

  it("turns wants for Ismene into wants for Tiresias once she has changed", () => {
    const s = world();
    s.items["greek-creon-writ"].holder = "greek-creon";
    crown(s);
    expect(stagedWants(s, "greek-creon")[0].want.target).toBe(tiresias);
    expect(stagedNext(s, "greek-creon")).toMatchObject({ kind: "person", target: tiresias });
  });

  it("keeps her place in the House of Oedipus as Tiresias", () => {
    const s = world();
    const house = factions().find((f) => f.members.includes(ismene));
    expect(membersOf(s, house)).toContain(ismene);
    expect(membersOf(s, house)).toContain(oedipus);
    crown(s);
    expect(membersOf(s, house)).toContain(tiresias);
    expect(membersOf(s, house)).not.toContain(ismene);
    expect(factionPass(s, house, tiresias)).toBe(true);
    expect(factionTable(s).find((f) => f.id === house.id).members).toContain(tiresias);
  });

  it("replays a history in which Ismene became Tiresias", () => {
    const start = world(),
      end = structuredClone(start);
    crown(end, 6);
    const replay = beginHistory(structuredClone(start), changes(start, unbecome(end), new Set()));
    expect(figures(replay)).toEqual([ismene]);
    settleForms(replay, () => {});
    expect(figures(replay)).toEqual([tiresias]);
    expect(replay.actors[tiresias].level).toBe(rankOf(6));
  });

  it("loads a save where Tiresias walked beside Ismene with only her left", () => {
    const s = world();
    s.turn = s.revision = 5;
    Object.assign(s.actors[tiresias], { place: "greek-well", crossed: 2, lastTalk: 3 });
    s.packs["greek-drama"].met[tiresias] = 3;
    const branch = s.items["greek-olive-branch"].holder;
    s.items["greek-olive-branch"].holder = tiresias;
    const loaded = decodeSave(JSON.stringify(s));
    expect(figures(loaded)).toEqual([ismene]);
    expect(loaded.actors[tiresias].place).toBe("greek-fates-terrace");
    expect(loaded.items["greek-olive-branch"].holder).toBe(branch);
  });
});

describe("a form that lays a fate on the one given to", () => {
  it("records who received the gift that met a want", () => {
    const s = world();
    s.actors[ismene].want = { kind: "item", target: token, since: s.turn, refusals: 0, step: { verb: "give", to: oedipus } };
    settleWants(s, [ismene], wantAPI(s), { kind: "give", actor: ismene, target: oedipus, item: token, accepted: true });
    expect(s.actors[ismene].gift).toBe(oedipus);
  });

  it("sends blindness to the blind Fate for Oedipus when crowning him turns Ismene into Tiresias", () => {
    const s = world();
    s.actors[ismene].gift = oedipus;
    crown(s);
    expect(s.became).toEqual({ [ismene]: tiresias });
    expect(cardsFor(s, oedipus)).toEqual([{ fate: "blind", for: oedipus, by: tiresias, turn: s.turn }]);
    expect(s.actors[oedipus].curses).toBeUndefined();
    expect(() => validateWorld(s)).not.toThrow();
  });

  it("still sends blindness to Oedipus when someone else hands him the token", () => {
    const s = world();
    crown(s);
    expect(s.became).toEqual({ [ismene]: tiresias });
    expect(cardsFor(s, oedipus)).toEqual([{ fate: "blind", for: oedipus, by: tiresias, turn: s.turn }]);
  });

  it("sends blindness to whoever she crowned if her gift named another rival", () => {
    const s = world();
    s.actors[ismene].gift = "greek-creon";
    crown(s);
    expect(cardsFor(s, "greek-creon")).toEqual([{ fate: "blind", for: "greek-creon", by: tiresias, turn: s.turn }]);
    expect(cardsFor(s, oedipus)).toEqual([]);
  });
});
