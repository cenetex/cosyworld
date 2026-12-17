import { describe, expect, it } from "vitest";
import { createPipWorld } from "../v2/card-game/pip-landing.mjs";
import {
  homeOf,
  legalActions,
  LONG_SLEEP_TURNS,
  play,
  questOffers,
  validateWorld,
} from "../v2/card-game/world.mjs";
import {
  DREAM_FROM,
  heldOf,
  holdQuest,
  newWant,
  sleepQuest,
} from "../v2/card-game/want.mjs";
import { questCards } from "../v2/card-game/quest-card.mjs";
import { act, reload } from "./helpers/play.mjs";

const tell = (s) => act(s, (a) => a.kind === "talk" && a.target === "moth");
const asked = (offer) => offer.kind !== "box";
const FROM = "quest:home:moth";
const hold = (s) => {
  holdQuest(s, "vale", { ...newWant("item", "lamp", s.turn), step: { verb: "give", to: "moth" } }, FROM);
  return s;
};
const talk = (s) => hold(tell(s));
const wait = (s) => act(s, (a) => a.kind === "wait" && !a.sleep && !a.guards);
const discard = (s) => act(s, (a) => a.kind === "drop" && !a.item);
const sources = (s) => heldOf(s.actors.vale).map((w) => w.from);

describe("Talk tells a quest without holding it", () => {
  it("leaves Pip's request unheld and offers only his tarot story", () => {
    const before = createPipWorld(5);
    const told = tell(before);
    expect(told.turn).toBe(before.turn + 1);
    expect(heldOf(told.actors.vale)).toEqual([]);
    expect(questOffers(told).filter(asked)).toEqual([]);
    expect(legalActions(told).filter((a) => a.kind === "accept" && !a.box)).toMatchObject([{ holder: "moth", label: "Help Pip" }]);
    expect(told.actors.vale.recall?.some((id) => id.startsWith("quest:moth:"))).toBe(true);
    expect(validateWorld(reload(told))).toBeTruthy();
  });

  it("offers a discard for each held quest", () => {
    let s = talk(createPipWorld(5));
    const drops = legalActions(s).filter((a) => a.kind === "drop" && !a.item);
    expect(drops).toHaveLength(1);
    expect(drops[0].quest).toBe(0);
    expect(questCards(s)).toHaveLength(1);
  });
});

describe("quests stack", () => {
  const piped = () => talk(createPipWorld(5));
  const dreaming = () => {
    const s = piped();
    s.actors.moth.place = "pond";
    sleepQuest(s, "vale", { home: homeOf });
    return wait(s);
  };

  it("holds the sleep quest like any other, stacked on top of Pip's", () => {
    const s = dreaming();
    expect(sources(s)).toEqual([DREAM_FROM, FROM]);
    expect(s.actors.vale.want).toMatchObject({
      kind: "place",
      target: homeOf("vale"),
      step: { verb: "rest" },
    });
    expect(s.actors.vale.under).toHaveLength(1);
    expect(s.actors.vale.under[0].target).toBe("lamp");
    expect(validateWorld(reload(s))).toBeTruthy();
  });

  it("holds one sleep quest at a time", () => {
    const s = dreaming();
    expect(sleepQuest(s, "vale", { home: homeOf })).toBeNull();
    expect(sources(s)).toEqual([DREAM_FROM, FROM]);
  });

  it("shows the next quest when the top one is discarded", () => {
    let s = dreaming();
    s = discard(s);
    expect(sources(s)).toEqual([FROM]);
    expect(s.actors.vale.want.target).toBe("lamp");
    expect(s.actors.vale.under).toBeUndefined();
    s = discard(s);
    expect(heldOf(s.actors.vale)).toEqual([]);
    expect(s.actors.vale.want).toBeNull();
  });

  it("meets the sleep quest from beneath another quest", () => {
    let s = dreaming();
    s.actors.vale.place = "attic";
    s = wait(s);
    holdQuest(s, "vale", newWant("place", "pond", s.turn), "quest:box:test");
    expect(s.actors.vale.want.target).toBe("pond");
    for (let i = 0; i < LONG_SLEEP_TURNS + 2 && sources(s).includes(DREAM_FROM); i++) {
      const sleep = legalActions(s).find((a) => a.sleep);
      if (!sleep) break;
      s = play(s, sleep, s.revision).state;
    }
    expect(sources(s)).not.toContain(DREAM_FROM);
    expect(sources(s)).toContain("quest:box:test");
    expect(s.actors.vale.glimpse).toMatchObject({ kind: "arcanum" });
  });
});

describe("a closed quest stays closed", () => {
  it("closes a quest that was met, so it is not held again", () => {
    let s = talk(createPipWorld(5));
    s.actors.vale.want.refusals = 0;
    s.items.lamp.holder = "vale";
    const give = legalActions(s).find((a) => a.kind === "give" && a.target === "moth");
    expect(give).toBeTruthy();
    const xp = s.actors.vale.xp;
    s = play(s, give, s.revision).state;
    expect(s.actors.vale.xp).toBe(xp);
    expect(sources(s)).not.toContain(FROM);
    expect(s.actors.vale.closed[FROM]).toBeTruthy();
  });
});

describe("the stack is validated", () => {
  it("refuses a stack on a resident, a stack with no top, and a duplicate", () => {
    const base = wait(talk(createPipWorld(5)));
    const lamp = base.actors.vale.want;
    const bad = [
      (s) => (s.actors.moth.under = [structuredClone(lamp)]),
      (s) => ((s.actors.vale.want = null), (s.actors.vale.under = [structuredClone(lamp)])),
      (s) => (s.actors.vale.under = [structuredClone(lamp)]),
      (s) => (s.actors.vale.closed = {}),
      (s) => (s.actors.vale.closed = { other: "x" }),
    ];
    for (const corrupt of bad) {
      const s = structuredClone(base);
      corrupt(s);
      expect(() => validateWorld(s)).toThrow();
    }
  });
});

describe("every held quest is live", () => {
  const pip = () => talk(createPipWorld(5));

  it("meets a buried quest while another is on top", () => {
    let s = pip();
    holdQuest(s, "vale", newWant("place", "station", s.turn), "quest:from:test");
    expect(sources(s)).toEqual(["quest:from:test", FROM]);
    s.items.lamp.holder = "vale";
    s.actors.moth.place = "pond";
    s.actors.vale.place = "pond";
    const xp = s.actors.vale.xp;
    const give = legalActions(s).find((a) => a.kind === "give" && a.target === "moth");
    s = play(s, give, s.revision).state;
    expect(sources(s)).toEqual(["quest:from:test"]);
    expect(s.actors.vale.want.target).toBe("station");
    expect(s.actors.vale.closed[FROM]).toBeTruthy();
    expect(s.actors.vale.xp).toBe(xp);
  });

  it("meets two quests with one play, top first", () => {
    let s = pip();
    s.items.lamp.holder = "vale";
    holdQuest(s, "vale", newWant("item", "lamp", s.turn), "quest:from:test");
    expect(sources(s)).toEqual(["quest:from:test", FROM]);
    const xp = s.actors.vale.xp;
    s = wait(s);
    expect(sources(s)).toEqual([FROM]);
    expect(s.actors.vale.xp).toBe(xp);
    s.actors.moth.place = "pond";
    s.actors.vale.place = "pond";
    const give = legalActions(s).find((a) => a.kind === "give" && a.target === "moth");
    const before = s.actors.vale.xp;
    s = play(s, give, s.revision).state;
    expect(sources(s)).not.toContain(FROM);
    expect(s.opened.attic).toEqual(["vale"]);
    expect(s.actors.vale.xp).toBe(before);
  });

  it("clears buried quests the world already satisfies", () => {
    let s = pip();
    holdQuest(s, "vale", newWant("item", "lamp", s.turn), "quest:box:test");
    holdQuest(s, "vale", newWant("place", "pond", s.turn), "quest:box:other");
    s.items.lamp.holder = "vale";
    s = wait(s);
    expect(sources(s)).toEqual([FROM]);
    expect(s.actors.vale.closed["quest:box:test"]).toBeTruthy();
    expect(s.actors.vale.closed["quest:box:other"]).toBeTruthy();
  });
});
