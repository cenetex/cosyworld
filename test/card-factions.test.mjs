import { describe, expect, it } from "vitest";
import {
  accompanyDecision,
  canTrade,
  createWorld,
  decodeSave,
  encodeSave,
  expects,
  willingToGive,
} from "../v2/card-game/world.mjs";
import { packRouteOpen, packStatesFault, conditionsMet } from "../v2/card-game/pack-registry.mjs";
import { hostile } from "../v2/card-game/world/factions.mjs";
import { packProblems } from "../v2/card-game/pack-schema.mjs";
import { expandWars } from "../v2/card-game/pack-wars.mjs";
import compiled from "../v2/card-game/packs.json" with { type: "json" };
import {
  ATHENS_SPARTA,
  THEBES_ARGOS,
  endWar,
  givePeace,
  playWhere,
  standAt,
  takeBough,
} from "./helpers/greek-wars.mjs";

const PACK = "greek-drama";
const JOCASTA = "greek-story-euripides-phoenician-women-first";
const ADRASTUS = "greek-adrastus";
const BOUGH = "greek-olive-branch";
const THEBES_AND_ARGOS = ["greek-thebans", "greek-argives"];
const world = () => createWorld({ seed: 1, packScopes: { [PACK]: "full" } });

function meeting() {
  const s = playWhere(standAt(world(), "greek-jocasta-rooms"), (a) => a.kind === "wait" && !a.sleep);
  s.actors[ADRASTUS].place = s.actors[JOCASTA].place;
  s.items["greek-heralds-wand"].holder = ADRASTUS;
  s.items["greek-water-jar"].holder = JOCASTA;
  return s;
}

describe("factions at war", () => {
  it("starts every declared war unended, saved with the pack", () => {
    const s = world();
    expect(s.packs[PACK].peace).toEqual([]);
    expect(conditionsMet(s, PACK, [{ kind: "at_war", factions: THEBES_AND_ARGOS }])).toBe(true);
    expect(hostile(s, JOCASTA, ADRASTUS)).toBe(true);
    expect(hostile(s, JOCASTA, "greek-theseus")).toBe(false);
    expect(decodeSave(encodeSave(s))).toEqual(s);
  });

  it("refuses trades, gifts and company across the line until peace", () => {
    const s = meeting();
    const trade = () => canTrade(s, ADRASTUS, "greek-heralds-wand", "greek-water-jar");
    const gift = { kind: "give", actor: JOCASTA, target: ADRASTUS, item: "greek-water-jar" };
    expect(trade()).toBe(false);
    expect(willingToGive(s, ADRASTUS, "greek-heralds-wand", JOCASTA)).toBe(false);
    expect(expects(s, { ...gift, actor: ADRASTUS, target: JOCASTA, item: "greek-heralds-wand" })).toBe(false);
    expect(accompanyDecision(s, ADRASTUS, JOCASTA, s.actors[JOCASTA].place).accepted).toBe(false);
    s.packs[PACK].peace = [THEBES_ARGOS];
    expect(hostile(s, JOCASTA, ADRASTUS)).toBe(false);
    expect(trade()).toBe(true);
    expect(expects(s, { ...gift, actor: ADRASTUS, target: JOCASTA, item: "greek-heralds-wand" })).toBe(true);
  });

  it("makes peace when one leader's bough is carried to the other", () => {
    let s = takeBough(world(), THEBES_ARGOS);
    expect(s.log.some((e) => e.text?.startsWith("Jocasta puts an Olive Bough in your hands."))).toBe(true);
    expect(s.items[BOUGH].holder).toBe("vale");
    s = givePeace(s, THEBES_ARGOS);
    expect(s.packs[PACK].peace).toEqual([THEBES_ARGOS]);
    expect(conditionsMet(s, PACK, [{ kind: "at_peace", factions: THEBES_AND_ARGOS }])).toBe(true);
    expect(s.items[BOUGH].holder).toBe("greek-eleusis");
    expect(s.packs[PACK].receipts).toHaveProperty(`${THEBES_ARGOS}-peace`);
    expect(packStatesFault(s)).toBeNull();
    expect(decodeSave(encodeSave(s))).toEqual(s);
    const forged = structuredClone(s);
    delete forged.packs[PACK].receipts[`${THEBES_ARGOS}-peace`];
    expect(packStatesFault(forged)).toBe(`pack:${PACK}:peace`);
  });

  it("keeps a route shut until its war ends", () => {
    let s = world();
    expect(packRouteOpen(s, "greek-acharnae", "greek-acharnae-stall")).toBe(false);
    s = endWar(s, ATHENS_SPARTA);
    expect(s.packs[PACK].peace).toEqual([ATHENS_SPARTA]);
    expect(packRouteOpen(s, "greek-acharnae", "greek-acharnae-stall")).toBe(true);
  });

  it("checks factions and wars as pack data", () => {
    const greek = compiled.packs.find((p) => p.id === PACK);
    const problems = (pack) => packProblems(pack, compiled.hub, compiled.packs.flatMap((p) => Object.keys(p.places)), compiled.packs.flatMap((p) => Object.keys(p.items || {})), [], compiled.packs.flatMap((p) => Object.keys(p.avatars || {})));
    expect(problems(greek)).toEqual([]);
    expect(problems({ ...greek, wars: [{ ...greek.wars[0], factions: ["greek-thebans", "greek-thebans"] }] })).toContainEqual(expect.stringContaining("wars need"));
    const twice = { ...greek.factions, "greek-spartans": { ...greek.factions["greek-spartans"], members: [...greek.factions["greek-spartans"].members, ADRASTUS] } };
    expect(problems({ ...greek, factions: twice })).toContainEqual(expect.stringContaining("one faction each"));
    const source = { ...greek, items: { ...greek.items }, choices: greek.choices.filter((c) => !c.id.startsWith("greek-war-")) };
    expect(expandWars(source).choices.filter((c) => c.id.startsWith(THEBES_ARGOS)).map((c) => c.on)).toEqual(["talk", "give"]);
  });
});
