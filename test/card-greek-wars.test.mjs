import { describe, expect, it } from "vitest";
import {
  canTrade,
  createWorld,
  decodeSave,
  encodeSave,
  legalActions,
} from "../v2/card-game/world.mjs";
import {
  entityActive,
  packDefinition,
  packGiveChoice,
  packRouteOpen,
  packTalkChoice,
} from "../v2/card-game/pack-registry.mjs";
import { lockWords } from "../v2/card-game/cards.mjs";
import {
  ATHENS_SPARTA,
  THEBES_ARGOS,
  endWar,
  givePeace,
  playWhere,
  standAt,
  takeBough,
} from "./helpers/greek-wars.mjs";
import { waitBeside } from "./helpers/b-thebes.mjs";

const PACK = "greek-drama";
const JOCASTA = "greek-story-euripides-phoenician-women-first";
const PHOENICIAN = "greek-story-euripides-phoenician-women";
const DICAEOPOLIS = "greek-story-aristophanes-acharnians-first";
const MEGARIAN = "greek-story-aristophanes-acharnians-second";
const ACHARNIANS = "greek-story-aristophanes-acharnians";
const URN = "greek-ash-urn";
const OIL = "greek-oil-flask";
const world = () => createWorld({ seed: 2, packScopes: { [PACK]: "full" } });
const talk = (s, who) =>
  playWhere(s, (a) => a.kind === "talk" && a.target === who);
const said = (s) =>
  s.log.findLast((e) => e.verb === "talk" && e.actorId === "vale").text;
const wait = (s) => playWhere(s, (a) => a.kind === "wait" && !a.sleep);
const offered = (s, id) => {
  const c = packDefinition(PACK).choices.find((choice) => choice.id === id);
  const story = c.on === "talk" ? packTalkChoice : packGiveChoice;
  return legalActions(s).some((a) => a.kind === c.on && a.target === c.subject &&
    story(s, a)?.choiceId === id);
};
const hold = (s, ...items) => {
  for (const id of items) {
    s.items[id].holder = "vale";
    s.usedUp = s.usedUp.filter((other) => other !== id);
  }
  return s;
};
const give = (s, item, target) =>
  playWhere(
    s,
    (a) => a.kind === "give" && a.item === item && a.target === target,
  );

describe("Thebes and Argos", () => {
  it("settles Jocasta's sons only once Adrastus has her bough", () => {
    let s = playWhere(
      standAt(world(), "greek-jocasta-rooms"),
      (a) => a.kind === "wait" && !a.sleep,
    );
    s = talk(s, JOCASTA);
    expect(said(s)).toContain(
      "Will you carry an olive bough to King Adrastus for me?",
    );
    expect(offered(s, `${PHOENICIAN}-first-answer`)).toBe(false);
    s = takeBough(s, THEBES_ARGOS);
    s = standAt(givePeace(s, THEBES_ARGOS), "greek-jocasta-rooms");
    expect(
      s.log.some((e) => e.text?.includes("Thebes gives up the Argive dead")),
    ).toBe(true);
    expect(offered(s, `${PHOENICIAN}-first-answer`)).toBe(true);
    Object.assign(s.actors["greek-antigone"], { level: 30, place: "greek-jocasta-rooms" });
    s = wait(s);
    s = talk(s, "greek-antigone");
    expect(s.packs[PACK].choices[`${PHOENICIAN}-outcome`]).toBe("second");
    expect(decodeSave(encodeSave(s))).toEqual(s);
  });

  it("lets Aethra make the Funeral Urn only after the Argive dead are given up", () => {
    let s = playWhere(
      standAt(world(), "greek-eleusis"),
      (a) => a.kind === "wait" && !a.sleep,
    );
    expect(entityActive(s, "greek-theseus")).toBe(false);
    s = wait(hold(s, OIL, "greek-olive-branch"));
    s = give(
      give(s, OIL, "greek-aethra"),
      "greek-olive-branch",
      "greek-aethra",
    );
    expect(s.usedUp).toContain(URN);
    s.items["greek-olive-branch"].holder = "greek-jocasta-rooms";
    s = endWar(s, THEBES_ARGOS);
    const bough = "greek-olive-branch";
    expect(s.actors[s.items[bough].holder]).toBeUndefined();
    s = standAt(s, s.items[bough].holder);
    s = playWhere(s, (a) => a.kind === "take" && a.item === bough);
    s = waitBeside(standAt(s, "greek-eleusis"), "greek-aethra");
    s = give(s, bough, "greek-aethra");
    expect(s.usedUp).not.toContain(URN);
    expect(["greek-eleusis", "greek-argive-mother"]).toContain(s.items[URN].holder);
    expect(entityActive(s, "greek-theseus")).toBe(true);
  });
});

describe("Athens and Sparta", () => {
  it("opens the Megarian's stall and Dicaeopolis's toast when Lampito takes his bough", () => {
    let s = playWhere(
      standAt(world(), "greek-acharnae"),
      (a) => a.kind === "wait" && !a.sleep,
    );
    s = talk(s, DICAEOPOLIS);
    expect(said(s)).toContain("Will you carry an olive bough to Lampito");
    expect(packRouteOpen(s, "greek-acharnae", "greek-acharnae-stall")).toBe(
      false,
    );
    expect(lockWords(s, "greek-acharnae-stall", () => true)).toMatch(
      /Olive Bough/u,
    );
    s = hold(s, "greek-wine-skin");
    expect(offered(s, `${ACHARNIANS}-second-answer`)).toBe(false);
    s.items["greek-olive-branch"].holder = "greek-acharnae";
    s = takeBough(s, ATHENS_SPARTA);
    expect(said(s)).toContain("Dicaeopolis puts an Olive Bough in your hands.");
    s = standAt(givePeace(s, ATHENS_SPARTA), "greek-acharnae");
    expect(s.items["greek-olive-branch"].holder).toBe("greek-acropolis");
    expect(packRouteOpen(s, "greek-acharnae", "greek-acharnae-stall")).toBe(
      true,
    );
    s = give(s, "greek-wine-skin", MEGARIAN);
    expect(s.packs[PACK].choices[`${ACHARNIANS}-outcome`]).toBe("second");
  });

  it("keeps the Megarian from trading with an Athenian until the peace", () => {
    const s = wait(talk(wait(standAt(world(), "greek-acharnae")), DICAEOPOLIS));
    s.items["greek-water-jar"].holder = DICAEOPOLIS;
    s.items["greek-figs"].holder = MEGARIAN;
    s.usedUp = s.usedUp.filter(
      (id) => !["greek-water-jar", "greek-figs"].includes(id),
    );
    s.actors[DICAEOPOLIS].want = {
      kind: "item",
      target: "greek-figs",
      since: 0,
      refusals: 0,
    };
    const trade = () => canTrade(s, MEGARIAN, "greek-figs", "greek-water-jar");
    expect(trade()).toBe(false);
    s.packs[PACK].peace = [ATHENS_SPARTA];
    expect(trade()).toBe(true);
  });
});

describe("a revision 56 save", () => {
  it("ends the war its settled play already ended and carries Jocasta's old bough", () => {
    let s = wait(wait(wait(wait(standAt(world(), "greek-acharnae")))));
    const state = s.packs[PACK];
    Object.assign(state.receipts, {
      [`${ACHARNIANS}-hear`]: 1,
      [`${ACHARNIANS}-second-answer`]: 2,
    });
    state.flags[`${ACHARNIANS}-heard`] = true;
    state.choices[`${ACHARNIANS}-outcome`] = "second";
    state.revision = 56;
    delete state.peace;
    const old = "greek-story-euripides-phoenician-women-object";
    s.items[old] = { holder: "vale", history: ["Turn 1: taken."] };
    s.memories[old] = structuredClone(s.memories["greek-olive-branch"]);
    s.items["greek-olive-branch"].holder = "greek-theseus";
    s = decodeSave(JSON.stringify(s));
    expect(s.packs[PACK].revision).toBe(packDefinition(PACK).revision);
    expect(s.packs[PACK].peace).toEqual([ATHENS_SPARTA]);
    expect(s.packs[PACK].receipts[`${ATHENS_SPARTA}-peace`]).toBeGreaterThan(2);
    expect(s.items[old]).toBeUndefined();
    expect(s.items["greek-olive-branch"]).toMatchObject({
      holder: "vale",
      history: ["Turn 1: taken."],
    });
    expect(packRouteOpen(s, "greek-acharnae", "greek-acharnae-stall")).toBe(
      true,
    );
  });
});
