import { describe, expect, it } from "vitest";
import { characterSheet } from "../v2/card-game/character-sheet.mjs";
import { createWorld, encodeSave, play } from "../v2/card-game/world.mjs";
import { minorChart } from "../v2/card-game/world/minor-chart.mjs";
import { minorProgress } from "../v2/card-game/minor-arcana.mjs";
import { LEVEL_CAP, tiers } from "../v2/card-game/level-tiers.mjs";
import { playMinor } from "../v2/card-game/world/minor-quests.mjs";
import { talkContext } from "../v2/card-game/world/aftermath.mjs";
import { act, legal, reload } from "./helpers/play.mjs";
import { appeal, electra, orestes } from "./fixtures/card-appeal.mjs";

const talk = target => ({ kind: "talk", target });

describe("a traveler's Minor Arcana chart", () => {
  it("starts empty even with all quest artwork revealed", () => {
    const s = createWorld({ seed: 7 });
    expect(characterSheet(s, { known: () => true }).minors).toEqual({});
    expect(s.actors.vale.minorChart).toBeUndefined();
  });

  it("records the conversation played, never its preview or the unchosen alternative", () => {
    const s = appeal(3, true, 3, true), prior = encodeSave(s);
    expect(characterSheet(s).minorLevels["two-of-bells"].copies).toBe(1);
    expect(characterSheet(s).minorLevels["eight-of-bells"].copies).toBe(2);
    for (const id of [electra, orestes]) {
      const a = legal(s, talk(id));
      const card = playMinor(s, "vale", a, talkContext(s, "vale", id));
      expect(characterSheet(s).minors[card.id]).toBeUndefined();
      expect(play(s, a, s.revision - 1).ok).toBe(false);
    }
    expect(encodeSave(s)).toEqual(prior);
    const a = reload(act(s, talk(electra))), b = reload(act(s, talk(orestes)));
    expect(minorChart(a)["three-of-bells"]).toBe(a.turn);
    expect(minorChart(a)["seven-of-bells"]).toBeUndefined();
    expect(minorChart(b)["seven-of-bells"]).toBe(b.turn);
    expect(minorChart(b)["three-of-bells"]).toBeUndefined();
    expect(minorChart(b, "mara")).toEqual({});
    expect(minorChart(a)["ace-of-scarves"]).toBe(1);
    expect(encodeSave(s)).toEqual(prior);
  });

  it("backfills witnessed journal entries on older saves and keeps them after the source is gone", () => {
    const s = appeal(3, true, 3, true);
    delete s.actors.vale.minorCounts;
    delete s.actors.vale.minorChart;
    const old = reload(s);
    expect(characterSheet(old).minors["two-of-bells"]).toBe(6);
    expect(old.actors.vale.minorChart).toBeUndefined();
    const after = act(old, talk(electra));
    delete after.actors.vale.arcMemory;
    expect(characterSheet(reload(after)).minors["two-of-bells"]).toBe(6);
    expect(characterSheet(after).minorLevels["two-of-bells"].copies).toBe(1);
  });

  it("spends one discovery then successive odd primes per level through Mythic", () => {
    const costs = [1, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37, 41, 43, 47, 53, 59, 61, 67, 71, 73];
    let total = 0;
    for (let n = 0; n < LEVEL_CAP; n++) {
      total += costs[n];
      expect(minorProgress(total - 1)).toMatchObject({ level: n, progress: costs[n] - 1, needed: costs[n] });
      expect(minorProgress(total)).toMatchObject({
        level: n + 1, progress: 0, tier: tiers.findLast(t => t.minLevel <= n + 1),
      });
    }
    expect(minorProgress(total + 1)).toMatchObject({ level: LEVEL_CAP, needed: 0, tier: { label: "Mythic" } });
  });

  it("levels the card played across reloads without leveling other cards or the traveler", () => {
    let s = createWorld({ seed: 7, opening: false });
    for (let turn = 1; turn <= 10; turn++) {
      s = act(s, { kind: "move", target: turn % 2 ? "behind-station" : "station" });
      if (turn === 2) {
        expect(s.actors.vale.minorCounts).toBeUndefined();
        s = reload(s);
      }
      if (turn === 5) {
        expect(characterSheet(s).minorLevels["six-of-moths"]).toMatchObject({ copies: 4, level: 2, progress: 0, needed: 5 });
        s = reload(s);
      }
    }
    const before = encodeSave(s);
    const sheet = characterSheet(s);
    expect(sheet.minors["six-of-moths"]).toBe(2);
    expect(sheet.minorLevels["six-of-moths"]).toMatchObject({ copies: 9, level: 3, progress: 0, needed: 7 });
    expect(sheet.minorLevels["ace-of-moths"].copies).toBe(1);
    expect(characterSheet(s).minorLevels).toEqual(sheet.minorLevels);
    expect(encodeSave(s)).toBe(before);
  });

  it("rejects repeat counts without enough turns or a matching discovery", () => {
    const s = appeal(3, true, 3, true);
    for (const counts of [null, [], { bogus: 2 }, { "two-of-bells": 4 }, { "ace-of-scarves": 1.5 }]) {
      s.actors.vale.minorCounts = counts;
      expect(() => encodeSave(s)).toThrow(expect.objectContaining({ check: "actor:vale:minor-chart" }));
    }
  });

  it("distinguishes a return to the scene of a choice from a detour and an uneventful retrace", () => {
    const walk = (world, target) => act(world, a => a.kind === "move" && !a.item && a.target === target);
    const yard = "greek-argive-jury", farm = "greek-argive-farm", sanctuary = "greek-argos-sanctuary";
    const first = walk(appeal(3, true, 3, true), yard);
    const returned = walk(first, farm);
    expect(minorChart(returned)["six-of-bells"]).toBe(10);
    const again = walk(reload(returned), yard);
    expect(minorChart(again)).toEqual(minorChart(returned));
    const explored = walk(walk(walk(first, sanctuary), yard), farm);
    expect(minorChart(explored)["five-of-moths"]).toBeUndefined();
    const detour = walk(walk(walk(first, sanctuary), yard), "greek-mycenae-palace");
    expect(minorChart(detour)["five-of-moths"]).toBe(detour.turn);
  });

  it("rejects unknown cards and impossible turns in a saved chart", () => {
    const s = createWorld({ seed: 7 });
    for (const chart of [{ hidden: 0 }, { "ace-of-moths": 1 }, { "ace-of-lamps": -1 }, [], null]) {
      s.actors.vale.minorChart = chart;
      expect(() => encodeSave(s)).toThrow(expect.objectContaining({ check: "actor:vale:minor-chart" }));
    }
  });
});
