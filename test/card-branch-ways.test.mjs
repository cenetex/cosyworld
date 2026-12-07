import { describe, expect, it } from "vitest";
import { decodeSave, exits, legalActions, nameOf } from "../v2/card-game/world.mjs";
import { sawBranch } from "../v2/card-game/claims.mjs";
import { narrativeContext } from "../v2/card-game/narrative.mjs";
import { packDefinition } from "../v2/card-game/pack-registry.mjs";
import { learnLane } from "../v2/card-game/pack-transport.mjs";
import { perception } from "../v2/card-game/perception.mjs";
import { knowsPackChoice } from "../v2/card-game/speech-knowledge.mjs";
import { act, committed, greek, wait, witnessed } from "./fixtures/card-branch-ways.mjs";
import { ajaxTalk } from "./helpers/greek-ajax.mjs";

const TOMB = "greek-egypt-tomb",
  BEACH = "greek-troy-beach";
const HARBOR = "greek-harbor",
  SHIPMASTER = "greek-shipmaster",
  PAGASAE = "greek-pagasae",
  PILOT = "greek-pagasae-pilot",
  SCYLLA = "greek-scylla",
  LEMNOS = "greek-lemnos",
  AJAX = "greek-ajax-landing";
const openWay = (place) => `The way to ${nameOf(place)} is open.`;
const said = (w, id) =>
  narrativeContext(w).entities.find((e) => e.id === id).facts.join("\n");
const named = (w, place) => JSON.stringify(narrativeContext(w)).includes(nameOf(place));
const pull = (w, to) =>
  perception(w, "vale", {
    speakers: ["vale"],
    entries: [],
    actor: "vale",
    present: [],
    desire: { location: to },
    location: w.actors.vale.place,
  }).pull;

describe("Helen's far shores open through learned Scylla lanes, not harbor exits", () => {
  it("keeps neither shore as a harbor exit or unlearned pull", () => {
    const w = wait(wait(greek()));
    expect(w.actors[SHIPMASTER].place).toBe(HARBOR);
    expect(exits(w, HARBOR, "vale")).not.toContain(TOMB);
    expect(exits(w, HARBOR, "vale")).not.toContain(BEACH);
    expect([named(w, TOMB), named(w, BEACH)]).toEqual([false, false]);
    expect(pull(w, TOMB)).toBeUndefined();
    expect(pull(w, BEACH)).toBeUndefined();
  });

  it("retires the old Trojan account cleanly for a pre-revision-47 save", () => {
    const old = greek();
    old.packs["greek-drama"].revision = 46;
    old.packs["greek-drama"].choices["greek-helen-account"] = "troy";
    const loaded = decodeSave(JSON.stringify(old));
    expect(loaded.packs["greek-drama"].choices["greek-helen-account"]).toBeUndefined();
    expect(sawBranch(loaded, "vale", "greek-drama", "greek-helen-account")).toBe(false);
  });

  it("offers the Homecoming Beach course at Thrace only after its lane is learned", () => {
    for (const taught of [false, true]) {
      const w = greek();
      w.actors.vale.place = PAGASAE;
      const informed = ajaxTalk(w, `lane:${PAGASAE}>${LEMNOS}`, { target: PILOT });
      learnLane(informed, "vale", LEMNOS, "greek-thrace");
      if (taught) learnLane(informed, "vale", "greek-thrace", BEACH);
      const aboard = act(informed, "move", (a) => a.target === SCYLLA);
      const courses = (world) => legalActions(world, "vale")
        .filter((a) => a.kind === "course").map((a) => a.target);
      expect(courses(aboard)).not.toContain(BEACH);
      const atLemnos = wait(act(aboard, "course", (a) => a.target === LEMNOS));
      expect(courses(atLemnos)).not.toContain(BEACH);
      expect(courses(atLemnos)).not.toContain(AJAX);
      const atThrace = wait(act(atLemnos, "course", (a) => a.target === "greek-thrace"));
      expect(courses(atThrace).includes(BEACH)).toBe(taught);
    }
  });

  it("offers the Egypt Tomb course at Pagasae only after its lane is learned", () => {
    for (const taught of [false, true]) {
      const w = greek();
      w.actors.vale.place = PAGASAE;
      const briefed = ajaxTalk(w, `lane:${PAGASAE}>greek-lemnos`, {
        target: PILOT,
      });
      if (taught) learnLane(briefed, "vale", PAGASAE, TOMB);
      const aboard = act(briefed, "move", (a) => a.target === SCYLLA);
      expect(aboard.actors.vale.place).toBe(SCYLLA);
      expect(
        legalActions(aboard, "vale").some((a) => a.kind === "course" && a.target === TOMB),
      ).toBe(taught);
    }
  });
});
