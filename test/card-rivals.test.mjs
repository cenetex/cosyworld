import { afterEach, describe, expect, it } from "vitest";
import { packDefinition } from "../v2/card-game/pack-registry.mjs";
import { escortBlocksMove, needsEscort } from "../v2/card-game/resident-home.mjs";
import { settleCrowns } from "../v2/card-game/want.mjs";
import { accompanyDecision, createWorld } from "../v2/card-game/world.mjs";
import {
  claimant, crownWant, heirOf, hiddenHeirs, kingOf, learnHeirs, officeOpen, rivalData, rivalries,
} from "../v2/card-game/world/office.mjs";

const rivalry = {
  id: "test-house", office: "test-token", place: "test-seat", guard: "test-guard",
  members: ["test-giver", "test-other", "test-guard", "test-a"],
  rivals: [["test-a"], ["test-b"]],
};
const world = (seed = 5) => {
  const actors = {};
  for (const id of ["test-a", "test-b", "test-giver", "test-other", "test-guard", "test-stranger"])
    actors[id] = { place: "test-seat", trust: {}, talked: [], want: null };
  return { turn: 3, run: { seed }, packs: {}, actors, items: { "test-token": { holder: "test-giver", history: [] } } };
};
const crown = (s, id) => crownWant(s, id)?.step?.to ?? null;

afterEach(() => {
  rivalData.override = null;
});

describe("two rivals", () => {
  it("checks the heir's fate on every lookup and redraws when the roster or seed changes", () => {
    const s = world();
    const first = heirOf(s, "test-a");
    const check = () => expect(heirOf(s, "test-a")).toBe(heirOf(structuredClone(s), "test-a"));
    s.actors[first].fate = { state: "grave" };
    expect(heirOf(s, "test-a")).not.toBe(first);
    check();
    delete s.actors[first].fate;
    expect(heirOf(s, "test-a")).toBe(first);
    s.actors.replacement = s.actors[first];
    delete s.actors[first];
    check();
    for (const seed of [1, 7, 19]) {
      s.run.seed = seed;
      check();
    }
  });

  it("only a living rival holding the token is king", () => {
    rivalData.override = [rivalry];
    const s = world();
    expect(kingOf(s, rivalry)).toBeNull();
    expect(officeOpen(s, rivalry)).toBe(true);
    s.items["test-token"].holder = "test-b";
    expect(kingOf(s, rivalry)).toBe("test-b");
    expect(officeOpen(s, rivalry)).toBe(false);
    s.actors["test-b"].fate = { state: "shade", place: "test-seat", turn: 1 };
    expect(kingOf(s, rivalry)).toBeNull();
  });

  it("reads the greek pairs from faction data", () => {
    const factions = packDefinition("greek-drama").factions;
    expect(Object.fromEntries(Object.entries(factions).filter(([, f]) => f.rivals).map(([id, f]) => [id, f.rivals]))).toEqual({
      "greek-argives": ["greek-adrastus", "greek-polynices-shade"],
      "greek-creons-thebes": ["greek-creon", "greek-polynices-shade"],
      "greek-house-of-oedipus": [["greek-colonus-keeper", "greek-polynices-shade"], "greek-creon"],
      "greek-thebans": ["greek-eteocles", "greek-polynices-shade"],
    });
    expect(rivalries().map((r) => r.id).sort()).toEqual(["greek-creons-thebes", "greek-house-of-oedipus"]);
  });
});

describe("members are kingmakers", () => {
  it("want the token for the rival they trust more while the office is open", () => {
    rivalData.override = [rivalry];
    const s = world();
    expect(crownWant(s, "test-other")).toBeNull();
    s.actors["test-other"].trust = { "test-a": 1, "test-b": 2 };
    expect(crownWant(s, "test-other")).toEqual({ kind: "item", target: "test-token", since: 3, refusals: 0, step: { verb: "give", to: "test-b" } });
    s.items["test-token"].holder = "test-a";
    expect(crownWant(s, "test-other")).toBeNull();
  });

  it("break a tie for the rival they met first", () => {
    rivalData.override = [rivalry];
    const s = world();
    s.actors["test-other"].trust = { "test-b": 1, "test-a": 1 };
    expect(crown(s, "test-other")).toBe("test-b");
    s.actors["test-other"].trust = {};
    s.actors["test-other"].talked = ["test-a", "test-b"];
    expect(crown(s, "test-other")).toBe("test-a");
  });

  it("leaves out rivals, the guard and strangers to the house", () => {
    rivalData.override = [rivalry];
    const s = world();
    for (const id of ["test-a", "test-guard", "test-stranger"]) {
      s.actors[id].trust = { "test-b": 2 };
      expect(crownWant(s, id)).toBeNull();
    }
  });

  it("a member holding the open office takes the want to give it", () => {
    rivalData.override = [rivalry];
    const s = world();
    s.actors["test-giver"].trust = { "test-a": 2 };
    settleCrowns(s);
    expect(s.actors["test-giver"].want.step).toEqual({ verb: "give", to: "test-a" });
    s.items["test-token"].holder = "test-a";
    settleCrowns(s);
    expect(s.actors["test-giver"].want).toBeNull();
  });

  it("keeps Ismene loyal to Oedipus's line even if she trusts Creon, and puts her in escort mode outside Thebes", () => {
    for (const seed of [1, 2, 7, 3001, 3002]) {
      const s = {
        turn: 1,
        run: { seed },
        packs: {},
        actors: {
          "greek-ismene": { place: "greek-sanctuary", trust: { "greek-creon": 5 }, talked: ["greek-creon"], want: null },
          "greek-colonus-keeper": { place: "greek-oedipus-court", trust: {}, talked: [], want: null },
          "greek-polynices-shade": { place: "greek-polynices-hollow", trust: {}, talked: [], want: null },
          "greek-creon": { place: "greek-palace", trust: {}, talked: [], want: null },
          "greek-baker": { place: "greek-courtyard", trust: {}, talked: [], want: null },
        },
        items: { "greek-household-token": { holder: "greek-baker", history: [] } },
      };
      expect(crown(s, "greek-ismene")).toBe("greek-colonus-keeper");
    }
    const live = createWorld({ seed: 11, packScopes: { "greek-drama": "full" } });
    expect(needsEscort("greek-ismene")).toBe(true);
    expect(escortBlocksMove(live, "greek-ismene", "greek-palace")).toBe(false);
    live.actors["greek-ismene"].place = "greek-gate";
    expect(escortBlocksMove(live, "greek-ismene", "greek-battlefield")).toBe(true);
    live.actors["greek-ismene"].place = "greek-battlefield";
    expect(escortBlocksMove(live, "greek-ismene", "greek-gate")).toBe(true);
    expect(escortBlocksMove(live, "greek-ismene", "greek-cithaeron")).toBe(true);
    live.actors.vale.place = "greek-battlefield";
    live.actors["greek-ismene"].talked = ["vale"];
    expect(accompanyDecision(live, "vale", "greek-ismene", "greek-cithaeron").accepted).toBe(true);
  });
});

describe("hidden heir", () => {
  const dead = () => {
    rivalData.override = [rivalry];
    const s = world(3);
    s.actors["test-a"].fate = { state: "grave", place: "test-seat", turn: 1 };
    s.actors["test-giver"].trust = { "test-a": 2 };
    return s;
  };

  it("is picked by the seed from any avatar and stays the same", () => {
    const s = dead();
    const heir = heirOf(s, "test-a");
    expect(heir).not.toBe("test-a");
    expect(Object.keys(s.actors)).toContain(heir);
    expect(heirOf(dead(), "test-a")).toBe(heir);
    expect(claimant(s, ["test-a"])).toEqual({ id: heir, hidden: true });
    expect(hiddenHeirs(s)).toEqual([["test-a", heir]]);
    s.actors[heir].fate = { state: "grave", place: "test-seat", turn: 1 };
    expect(heirOf(s, "test-a")).not.toBe(heir);
  });

  it("is given to only once foresight names them", () => {
    const s = dead();
    const heir = heirOf(s, "test-a");
    expect(crownWant(s, "test-giver")).toBeNull();
    expect(crownWant(s, "test-other")).toBeNull();
    s.actors["test-other"].trust = { "test-a": 1 };
    expect(crownWant(s, "test-other")).toEqual({ kind: "item", target: "test-token", since: 3, refusals: 0 });
    learnHeirs(s, "test-giver");
    expect(s.actors["test-giver"].foreseen).toEqual(["test-a"]);
    expect(heir).toBe("test-stranger");
    expect(crown(s, "test-giver")).toBe(heir);
  });
});

describe("a line of two keeps its claim until both are buried", () => {
  const house = { ...rivalry, rivals: [["test-a", "test-other"], ["test-b"]] };
  const line = house.rivals[0];
  const fate = (s, id, state) => {
    s.actors[id].fate = { state, place: "test-seat", turn: 1 };
  };

  it("passes from a shade only once he is buried, then to a hidden heir", () => {
    rivalData.override = [house];
    const s = world(3);
    expect(claimant(s, line)).toEqual({ id: "test-a", hidden: false });
    fate(s, "test-a", "shade");
    expect(claimant(s, line)).toEqual({ id: "test-a", hidden: false });
    fate(s, "test-a", "grave");
    expect(claimant(s, line)).toEqual({ id: "test-other", hidden: false });
    fate(s, "test-other", "shade");
    expect(claimant(s, line)).toEqual({ id: "test-other", hidden: false });
    expect(hiddenHeirs(s)).toEqual([]);
    fate(s, "test-other", "grave");
    const heir = heirOf(s, "test-other");
    expect(line).not.toContain(heir);
    expect(heirOf(world(3), "test-other")).toBe(heir);
    expect(claimant(s, line)).toEqual({ id: heir, hidden: true });
    expect(hiddenHeirs(s)).toEqual([["test-other", heir]]);
  });

  it("names the hidden heir only to one who learned it from the prophet", () => {
    rivalData.override = [house];
    const s = world(5);
    fate(s, "test-a", "grave");
    fate(s, "test-other", "grave");
    const heir = heirOf(s, "test-other");
    expect(heir).not.toBe("test-giver");
    s.actors["test-giver"].trust = { "test-other": 2 };
    expect(crownWant(s, "test-giver")).toBeNull();
    learnHeirs(s, "test-giver");
    expect(crown(s, "test-giver")).toBe(heir);
  });

  it("lists a buried line once when another line ends in the same avatar", () => {
    rivalData.override = [house, { ...rivalry, id: "test-seat-two", rivals: [["test-other"], ["test-b"]] }];
    const s = world(3);
    fate(s, "test-other", "grave");
    expect(hiddenHeirs(s)).toEqual([["test-other", heirOf(s, "test-other")]]);
  });
});
