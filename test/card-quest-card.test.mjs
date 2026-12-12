import { questing } from "./helpers/first-quest.mjs";
import { describe, expect, it } from "vitest";
import {
  createWorld as baseCreateWorld,
  legalActions,
  nameOf,
  play,
  validateWorld,
} from "../v2/card-game/world.mjs";
// Play here starts past the pond, where the first quest begins.
const createWorld = (...args) => questing(baseCreateWorld(...args));
import { availableCards } from "../v2/card-game/cards.mjs";
import { createPipWorld } from "../v2/card-game/pip-landing.mjs";
import {
  discardable,
  isQuestId,
  levelCards,
  questCaption,
  questHeading,
  questLabel,
  questCard,
  questBox,
  questCards,
  questDistance,
  questGround,
  handWithQuest,
  questId,
  questNear,
  questTier,
  questVerb,
  spreadLocks,
  tarotArtSeen,
  tarotArtKey,
  isTarotArtKey,
} from "../v2/card-game/quest-card.mjs";
import { createLockedBoxes } from "../v2/card-game/locked-box.mjs";
import { pickedQuestAction } from "../v2/card-game/quest-action.mjs";
import { cardLevel, levelTier } from "../v2/card-game/rarity.mjs";
import { UNKNOWN } from "../v2/card-game/world/want-words.mjs";
import { homeOf } from "../v2/card-game/world/home.mjs";
import { dealSpread } from "../v2/card-game/world/arcana.mjs";

// An undiscovered card is worded by its kind, never by name.
const { person: PERSON, place: PLACE } = UNKNOWN;

describe("the quest card", () => {
  it("shows a Give's place only when the gift is bound to one", () => {
    const s = baseCreateWorld();
    s.actors.vale.place = "greek-gate";
    s.items["greek-creon-writ"].holder = "vale";
    const give = (step) => ({
      actor: "vale",
      kind: "item",
      target: "greek-creon-writ",
      step: { verb: "give", to: "greek-guard", ...step },
    });
    // Unbound: the player, the thing and the recipient, with no place.
    expect(questGround(s, give(), false)).toBe(null);
    // Bound to a place: that place, once it is known.
    expect(questGround(s, give({ at: "greek-gate" }), false)).toBe(
      "greek-gate",
    );
    expect(questGround(s, give({ at: "greek-gate" }), false, () => false)).toBe(
      null,
    );
    // A held thing with no step still stands where the player is.
    expect(questGround(s, { ...give(), step: null }, false)).toBe("greek-gate");
  });

  it("shows a person quest's place only when the quest names one", () => {
    const s = { actors: { a: { place: "court" }, b: { place: "court" } }, items: {} };
    const person = (step) => ({ actor: "a", kind: "person", target: "b", ...(step ? { step } : {}) });
    expect(questGround(s, person(), false)).toBe(null);
    expect(questGround(s, person({ verb: "meet" }), false)).toBe(null);
    expect(questGround(s, person({ verb: "bring", to: "c" }), false)).toBe(null);
    expect(questGround(s, person({ verb: "meet", at: "court" }), false)).toBe("court");
    expect(questGround(s, person({ verb: "bring", at: "forecourt" }), false)).toBe("forecourt");
    expect(questGround(s, person({ verb: "bring", at: "forecourt" }), false, () => false)).toBe(null);
  });

  it("shows the carved box, not the place here, for a home not yet found", () => {
    // Cass carries the board at the station; the pavilion is still unknown.
    const s = baseCreateWorld();
    s.actors.orin.place = "pond";
    s.items.board.holder = "orin";
    const bring = {
      actor: "orin",
      kind: "item",
      target: "board",
      step: { verb: "bring", at: "pavilion" },
    };
    const unknown = (id) => id !== "pavilion";
    expect(questGround(s, bring, false, unknown)).toBe(null);
    expect(questBox(bring, unknown)).toBe(true);
    // Once found, the card shows the home itself, wherever Cass stands.
    expect(questGround(s, bring, false)).toBe("pavilion");
    expect(questBox(bring)).toBe(false);
    // A step with a recipient shows the recipient in that slot instead.
    const give = {
      ...bring,
      step: { verb: "give", to: "moth", at: "pavilion" },
    };
    expect(questBox(give, unknown)).toBe(false);
    // A quest with no place keeps the rule it had.
    expect(questBox({ ...bring, step: null }, unknown)).toBe(false);
    expect(questGround(s, { ...bring, step: null }, false, unknown)).toBe(
      "pond",
    );
  });

  it("names a gift by its verb and takes its parts' highest tier", () => {
    const s = createWorld();
    const quest = {
      actor: "vale",
      kind: "item",
      target: "greek-olive-branch",
      step: { verb: "give", to: "greek-guard" },
    };
    // The label is the verb; the caption is the card's accessible name.
    expect(questVerb(s, quest)).toBe("Give");
    expect(questCaption(quest)).toBe(
      "Give Olive Bough to the Gate Guard",
    );
    const top = Math.max(
      cardLevel(s, "greek-olive-branch"),
      cardLevel(s, "greek-guard"),
    );
    expect(questTier(quest, s).id).toBe(levelTier(top).id);
    expect(questTier(quest, s).id).not.toBe("common");
    // Parts not yet found give no colour away.
    expect(questTier(quest, s, () => false).id).toBe("common");
  });

  it("shows the player's want in the rules' words, covered until uncovered", () => {
    const s = createWorld();
    const quest = questCard(s);
    expect(quest).toMatchObject({
      actor: "vale",
      kind: "item",
      target: "lamp",
    });
    expect(questCaption(quest)).toBe("Hold Lamp");
    expect(questCaption(quest, true)).toBe("Find something");
  });

  it("explains an undiscovered destination without naming it", () => {
    const s = createWorld();
    const quest = { ...questCard(s), kind: "place", target: "clearing" };
    expect(questCaption(quest, true)).toBe("Discover somewhere");
    expect(questCaption(quest)).toBe("Go to Forest Clearing");
    expect(questVerb(s, quest, true)).toBe("Discover");
  });

  it("keeps a Find step short while naming its known place", () => {
    const quest = {
      ...questCard(createWorld()),
      level: 3,
      step: { verb: "find" },
    };
    expect(questCaption(quest, true)).toBe("Level III: Find something");
    quest.step.at = "pond";
    expect(questCaption(quest, true)).toBe(
      "Level III: Find something at Black pond",
    );
  });

  it("uses the visible place verb for covered, known, and visited destinations", () => {
    const s = createWorld();
    const quest = { ...questCard(s), kind: "place", target: "clearing" };
    const caption = (covered) =>
      questCaption(quest, covered, questVerb(s, quest, covered));
    expect(caption(true)).toBe("Discover somewhere");
    expect(caption(false)).toBe("Discover Forest Clearing");
    s.actors.vale.visited.push("clearing");
    expect(caption(false)).toBe("Go to Forest Clearing");
  });

  it("keeps the level and rest instruction alongside the visible place verb", () => {
    const s = createWorld();
    const quest = {
      ...questCard(s),
      kind: "place",
      target: "pond",
      level: 3,
      step: { verb: "rest" },
    };
    expect(questCaption(quest, true, questVerb(s, quest, true))).toBe(
      `Level III: Rest ${PLACE}`,
    );
    expect(questCaption(quest, false, questVerb(s, quest))).toBe(
      "Level III: Go to Black pond and rest there",
    );
  });

  it("describes an unmet person without revealing their name", () => {
    const quest = {
      ...questCard(createWorld()),
      kind: "person",
      target: "moth",
    };
    expect(questCaption(quest, true)).toBe("Meet someone");
    expect(questCaption(quest)).toBe("Talk with Pip");
  });

  it("keeps the homecoming action and home when its belonging is covered", () => {
    const quest = {
      ...questCard(createWorld()),
      actor: "mara",
      target: "mask",
      story: true,
      step: { verb: "bring", at: "theatre" },
    };
    expect(questCaption(quest, true)).toBe(
      "Find something, and bring it to Paper theatre",
    );
    expect(questCaption(quest)).toBe("Bring Theatre mask to Paper theatre");
  });

  it("names the homecoming item and home only after each card is revealed", () => {
    const quest = {
      ...questCard(createWorld()),
      actor: "rue",
      target: "routes",
      story: true,
      step: { verb: "bring", at: "train" },
    };
    const revealed = new Set();
    const caption = () =>
      questCaption(quest, false, null, (id) => revealed.has(id));
    expect(caption()).toBe(`Find something, and bring it ${PLACE}`);
    revealed.add("routes");
    expect(caption()).toBe(`Bring Route board ${PLACE}`);
    revealed.add("train");
    expect(caption()).toBe("Bring Route board to Between-hours carriage");
    revealed.delete("routes");
    expect(caption()).toBe(
      "Find something, and bring it to Between-hours carriage",
    );
  });

  it("checks the recipient and place of an item quest separately", () => {
    const quest = {
      ...questCard(createWorld()),
      step: { verb: "bring", to: "moth", at: "pond" },
    };
    expect(questCaption(quest, false, null, (id) => id !== "moth")).toBe(
      `Bring Lamp to ${PERSON} at Black pond`,
    );
    expect(questCaption(quest, false, null, (id) => id !== "pond")).toBe(
      `Bring Lamp to Pip ${PLACE}`,
    );
  });

  it("keeps level and step context while covering only the target", () => {
    const quest = {
      ...questCard(createWorld()),
      level: 3,
      step: { verb: "bring", to: "moth", at: "pond" },
    };
    expect(questCaption(quest, true)).toBe(
      "Level III: Find something, and bring it to Pip at Black pond",
    );
    expect(questCaption(quest)).toBe(
      "Level III: Bring Lamp to Pip at Black pond",
    );
    expect(
      questCaption(
        { ...quest, kind: "place", target: "pond", step: { verb: "rest" } },
        true,
      ),
    ).toBe(`Level III: Rest ${PLACE}`);
  });

  it("keeps a connection quest without inventing an undiscovered target", () => {
    const quest = {
      ...questCard(createWorld()),
      kind: "connect",
      target: null,
    };
    expect(questCaption(quest, true)).toBe("Introduce two people");
  });

  it("shows only near or far, never who holds the target or how far", () => {
    const s = createWorld();
    const quest = questCard(s);
    s.items.lamp.holder = "moth";
    s.actors.moth.place = s.actors.vale.place;
    expect(questNear(s, quest)).toBe(true);
    const place = { ...quest, kind: "place", target: s.actors.vale.place };
    expect(questNear(s, place)).toBe(true);
    const exit = legalActions(s).find((a) => a.kind === "move");
    expect(questDistance(s, "vale", exit.target)).toBe(1);
    expect(questNear(s, { ...place, target: exit.target })).toBe(true);
    expect(questNear(s, { ...quest, kind: "connect", target: null })).toBe(
      false,
    );
  });

  it("names the quest with one short verb", () => {
    const s = createWorld();
    const quest = questCard(s);
    expect(questVerb(s, quest)).toBe("Hold");
    expect(questVerb(s, { ...quest, kind: "person", target: "moth" })).toBe(
      "Talk",
    );
    const here = { ...quest, kind: "place", target: s.actors.vale.place };
    expect(questVerb(s, here)).toBe("Go to");
    expect(questVerb(s, here, true)).toBe("Discover");
  });

  it("names a rest step Rest once the player stands at its sanctuary (#2255)", () => {
    const s = createWorld();
    s.actors.vale.place = "greek-sanctuary";
    s.actors.vale.visited = ["greek-sanctuary"];
    const rest = {
      ...questCard(s),
      kind: "place",
      target: "greek-sanctuary",
      step: { verb: "rest" },
    };
    expect(questVerb(s, rest)).toBe("Rest");
    expect(questCaption(rest, false, questVerb(s, rest))).toBe(
      "Rest at the Hillside Sanctuary",
    );
    // Away from it, the card still shows the way there.
    s.actors.vale.place = "greek-palace";
    expect(questVerb(s, rest)).toBe("Go to");
    expect(questCaption(rest, false, questVerb(s, rest))).toBe(
      "Go to the Hillside Sanctuary and rest there",
    );
  });

  it("places the quest card left of the player's avatar and belongings (#2295)", () => {
    const s = createWorld();
    s.items.lamp.holder = "vale";
    s.items.cloth.holder = "vale";
    const ids = [questId()];
    expect(ids).toEqual(["quest:0"]);
    const hand = handWithQuest(availableCards(s), s, ids);
    expect(hand.filter(isQuestId)).toEqual(ids);
    const at = hand.indexOf("vale");
    expect(hand.slice(at + 1, at + 3).sort()).toEqual([
      "cloth",
      "lamp",
    ]);
    expect(hand[at - 1]).toBe(ids[0]);
    // Drawn again it stays put, and with no quest the hand holds none.
    expect(handWithQuest(hand, s, ids).filter(isQuestId)).toEqual(ids);
    expect(handWithQuest(hand, s).some(isQuestId)).toBe(false);
  });

  it("shows the one held quest", () => {
    const s = createWorld();
    expect(questCards(s).map((q) => [q.index, q.target])).toEqual([
      [0, "lamp"],
    ]);
    expect(questCard(s).target).toBe("lamp");
    s.actors.vale.want = null;
    expect(questCards(s)).toEqual([]);
  });

  it("drops the card when the rules meet the quest, on that play", () => {
    let s = createWorld();
    s.actors.vale.place = "station";
    s.items.lamp.holder = "vale";
    s.actors.vale.heldItem = "lamp";
    s.actors.vale.want = {
      kind: "place",
      target: "pond",
      since: 0,
      refusals: 0,
    };
    expect(questCards(s).map((q) => q.target)).toEqual(["pond"]);
    const xp = s.actors.vale.xp;
    s = play(
      s,
      legalActions(s).find((a) => a.kind === "move" && a.target === "pond"),
    ).state;
    expect(questCards(s)).toEqual([]);
    expect(s.actors.vale.xp).toBe(xp);
    expect(
      legalActions(s).some((a) => ["claim", "focus"].includes(a.kind)),
    ).toBe(false);
  });

  it("drops a discarded quest without paying", () => {
    let s = createWorld();
    s.actors.vale.want = {
      kind: "place",
      target: "pond",
      since: 0,
      refusals: 0,
    };
    s = play(
      s,
      legalActions(s).find((a) => a.kind === "drop" && !a.item),
    ).state;
    expect(questCards(s)).toEqual([]);
  });

  describe.sequential("quest cards through one 400-turn run", () => {
    let checkpoint, completed = 0;
    it.each([100, 200, 300, 400])("shows every held quest through turn %i", (end) => {
      expect(completed).toBe(end - 100);
      let s = checkpoint ? structuredClone(checkpoint) : createWorld();
      for (let turn = end - 100; turn < end; turn++) {
        const actions = legalActions(s);
        s = play(s, actions[(turn * 7919) % actions.length]).state;
        const cards = questCards(s);
        expect(cards.length).toBeLessThanOrEqual(
          1 + (s.actors.vale.under?.length ?? 0),
        );
        for (const quest of cards) {
          expect(questCaption(quest)).toMatch(/^[A-Z]/);
          expect(typeof questNear(s, quest)).toBe("boolean");
        }
      }
      expect(validateWorld(s)).toBe(s);
      checkpoint = s;
      completed = end;
    });
  });

  it("shows no level card before the Listener gives one", () => {
    const s = createWorld({ seed: 7 });
    expect(levelCards(s, "vale")).toEqual([]);
  });

  it("shows each tarot of the spread, a level up with its woodcut, and names no face-down card", () => {
    const s = createWorld({ seed: 7 });
    s.actors.vale.arcana = {
      proved: ["arcanum-5"],
      did: [],
      spread: [
        {
          card: "arcanum-0",
          face: "up",
          base: { visited: s.actors.vale.visited.length },
        },
        { card: "arcanum-2", face: "down", base: { heard: 0 } },
      ],
    };
    const [card, down] = levelCards(s, "vale");
    expect(card).toMatchObject({
      key: "tarot:vale:arcanum-0",
      index: 0,
      actor: "vale",
      kind: "arcanum",
      face: "up",
      target: "arcanum-0",
      level: 1,
      left: 1,
      step: null,
      art: "./assets/arcana/full-size/arcanum-0.png",
      home: homeOf("vale"),
    });
    expect(questCaption(card)).toBe(
      "Level I: Enter a place new to you with empty hands",
    );
    expect(questTier(card, s)).toEqual(levelTier(1));
    expect(questNear(s, card)).toBe(false);
    expect(down).toMatchObject({
      key: "tarot:vale:down:0",
      index: 1,
      face: "down",
      target: null,
      conditions: [{ kind: "count", of: "helped", min: 3 }],
    });
    expect(JSON.stringify(down)).not.toContain("arcanum-2");
    expect(down.art).toBe("./assets/arcana/tarot-back-locked.png");
    expect(questCaption(down)).toBe("Level I: Help three people complete their goals");
  });

  const dealtFool = () => {
    const s = createPipWorld(5);
    s.actors.vale.arcana = { proved: [], did: [], calls: 3, dreamt: true };
    const talk = legalActions(s, "vale").find((a) => a.kind === "talk" && a.target === "listener");
    const offered = play(s, talk, s.revision, "vale").state;
    const accept = legalActions(offered, "vale").find((a) => a.label === "Accept card");
    return play(offered, accept, offered.revision, "vale").state;
  };

  it("offers the dealt tarot for turning without naming the card", () => {
    const s = dealtFool();
    const fool = () => levelCards(s, "vale")[0];
    expect(fool()).toMatchObject({ face: "down", target: null, turnable: true, conditions: [],
      art: "./assets/arcana/tarot-back-locked.png" });
    expect(questCaption(fool())).toBe("The Listener dealt you a card");
    expect(questLabel(fool(), false)).toBe("Turn over the face-down card");
    expect(JSON.stringify(fool())).not.toMatch(/arcanum-0|[Ll]istener/u);
    expect(discardable(fool())).toBe(false);
    s.actors.vale.arcana.spread[0].face = "up";
    expect(discardable(fool())).toBe(true);
  });

  const turnFool = (s) => {
    const turn = legalActions(s, "vale").find((a) => a.label === "Turn over");
    const quest = levelCards(s, "vale")[0];
    expect(pickedQuestAction(quest, [turn], s.revision, null))
      .toMatchObject({ action: turn, confirmKey: null, label: "Turn over", tap: "Turn over" });
    return play(s, turn, s.revision, "vale").state;
  };

  it("shows the Fool as a reward without a second reveal after the turn-over action", () => {
    let s = dealtFool();
    const boxes = createLockedBoxes({ retainAbsent: false });
    expect(boxes.draw(...spreadLocks(s, "vale"))).toEqual([]);
    const [down] = levelCards(s, "vale");
    s = turnFool(s);
    const [up] = levelCards(s, "vale");
    expect(up).toMatchObject({ face: "reward", target: "arcanum-0", art: "./assets/arcana/full-size/arcanum-0.png", conditions: [] });
    expect(up.key).not.toBe(down.key);
    expect(boxes.draw(...spreadLocks(s, "vale"))).toEqual([]);
    expect(questCaption(up)).toBe("The Fool · Enter a place new to you with empty hands");
  });

  it("forgets a completed hidden Fool before the next spread deals it face up", () => {
    let s = dealtFool();
    const boxes = createLockedBoxes({ retainAbsent: false });
    expect(boxes.draw(...spreadLocks(s, "vale"))).toEqual([]);
    s.actors.vale.arcana.spread[0].done = true;
    s = turnFool(s);
    expect(levelCards(s, "vale")[0].face).toBe("reward");
    const collect = legalActions(s, "vale").find((action) => action.kind === "accept" && action.tarot === 0);
    s = play(s, collect, s.revision, "vale").state;
    expect(levelCards(s, "vale")).toEqual([]);
    expect(boxes.draw(...spreadLocks(s, "vale"))).toEqual([]);
    expect(boxes.boxed("tarot:vale:arcanum-0")).toBe(false);
    expect(dealSpread(s, "vale")).toBe(true);
    expect(levelCards(s, "vale").find((card) => card.target === "arcanum-0"))
      .toMatchObject({ face: "up" });
    expect(boxes.draw(...spreadLocks(s, "vale"))).toEqual([]);
  });

  it("presents a saved reward as Collect without a second quest or Discard", () => {
    const s = dealtFool();
    s.actors.vale.arcana.spread[0].face = "reward";
    s.actors.vale.upgrades = ["arcanum-0"];
    const [reward] = levelCards(s, "vale");
    expect(reward.key).toBe("tarot:vale:arcanum-0");
    expect(reward.conditions).toEqual([]);
    expect(questCaption(reward)).toBe("The Fool · Enter a place new to you with empty hands");
    expect(questHeading(reward)).toBe("Collect");
    expect(questLabel(reward, false)).toBe("Collect The Fool");
    expect(discardable(reward)).toBe(false);
  });

  it("uses only the offered Collect action and keeps a reward when an offer is stale", () => {
    const reward = { kind: "arcanum", face: "reward", index: 0, key: "tarot:vale:arcanum-0" };
    const collect = { kind: "accept", actor: "vale", tarot: 0, label: "Collect", text: "Vale collects The Fool.", key: "collect:0:arcanum-0" };
    const drop = { kind: "drop", actor: "vale", tarot: 0, item: null };
    const picked = pickedQuestAction(reward, [drop, collect], 7, "6:old-quest");
    expect(picked).toMatchObject({ action: collect, confirmKey: null, label: "Collect", tap: "Collect" });
    expect(picked.action).toBe(collect);
    expect(pickedQuestAction(reward, [drop], 8, null)).toBeNull();
    expect(pickedQuestAction(reward, [{ ...collect, tarot: 1 }], 8, null)).toBeNull();
    expect(reward).toEqual({ kind: "arcanum", face: "reward", index: 0, key: "tarot:vale:arcanum-0" });
    expect(pickedQuestAction(reward, [collect], 8, null).action).toBe(collect);
  });

  it("unlocks a keyhole tarot into an unseen reward without forgetting revealed art", () => {
    const s = dealtFool();
    s.actors.vale.arcana.level = 1;
    s.actors.vale.arcana.spread[0].face = "locked";
    const [locked] = levelCards(s, "vale");
    const seen = new Set([locked.key]);
    const boxes = createLockedBoxes({ retainAbsent: false });
    expect(boxes.draw(...spreadLocks(s, "vale"))).toEqual([]);
    expect(tarotArtSeen(s, locked.key, seen)).toBeNull();
    s.actors.vale.arcana.spread[0].face = "reward";
    const [reward] = levelCards(s, "vale");
    expect(reward.key).toBe(locked.key);
    expect(boxes.draw(...spreadLocks(s, "vale"))).toEqual([reward.key]);
    expect(boxes.draw(...spreadLocks(s, "vale"))).toEqual([]);
    expect(tarotArtSeen(s, reward.key, seen)).toBe(false);
    expect(tarotArtSeen(s, reward.key, new Set([reward.target]))).toBe(false);
    expect(isTarotArtKey(tarotArtKey(reward.target))).toBe(true);
    expect(isTarotArtKey("tarot-art:not-a-card")).toBe(false);
    seen.add(tarotArtKey(reward.target));
    expect(tarotArtSeen(s, reward.key, new Set([...seen]))).toBe(true);
    s.actors.vale.upgrades = [reward.target];
    expect(tarotArtSeen(s, reward.key, new Set())).toBe(true);
    s.actors.vale.arcana.spread[0].face = "up";
    expect(tarotArtSeen(s, reward.key, new Set())).toBe(true);
  });

  it("keeps later required and bonus known cards as canonical quests", () => {
    const s = dealtFool();
    s.actors.vale.upgrades = ["arcanum-0"];
    s.actors.vale.arcana.spread[0].face = "up";
    const [required] = levelCards(s, "vale");
    const caption = questCaption({ ...required, level: null });
    expect(caption).toBe("Enter a place new to you with empty hands");
    expect(questHeading(required)).toBe("Level Up");
    expect(discardable(required)).toBe(true);
    s.actors.vale.arcana.spread[0].bonus = true;
    const [bonus] = levelCards(s, "vale");
    expect(bonus.bonus).toBe(true);
    expect(questHeading(bonus)).toBe("Bonus quest");
    expect(questCaption(bonus)).toBe(caption);
    expect(questLabel(bonus, false, caption)).toBe(`Bonus quest: ${caption}`);
    expect(discardable(bonus)).toBe(true);
    const drop = { kind: "drop", actor: "vale", tarot: bonus.index, item: null };
    const picked = pickedQuestAction(bonus, [drop], 9, null);
    expect(picked).toMatchObject({ action: drop, label: "Discard", tap: "Discard" });
    expect(pickedQuestAction(bonus, [drop], 9, picked.confirmKey).label).toBe("Confirm?");
  });

  it("draws a locked tarot with the keyhole back and keeps its words", () => {
    const s = createWorld({ seed: 7 });
    s.actors.vale.arcana = {
      proved: [],
      did: [],
      spread: [{ card: "arcanum-21", face: "locked" }],
    };
    const [locked] = levelCards(s, "vale");
    expect(locked).toMatchObject({ face: "locked", target: "arcanum-21", art: "./assets/arcana/tarot-back-locked.png" });
    expect(questCaption({ ...locked, level: null })).toBe("Rest at home");
  });

  it("draws the World with its woodcut", () => {
    const s = createWorld({ seed: 7 });
    s.actors.vale.arcana = {
      proved: [],
      did: [],
      spread: [{ card: "arcanum-21", face: "up" }],
    };
    expect(levelCards(s, "vale")[0]).toMatchObject({ target: "arcanum-21", art: "./assets/arcana/full-size/arcanum-21.png", level: 1 });
    expect(questCaption({ ...levelCards(s, "vale")[0], level: null })).toBe("Rest at home");
  });

  it("frames choice cards as Choose 1 of N in heading and accessible label", () => {
    const s = createWorld({ seed: 7 });
    s.actors.vale.arcana = {
      proved: ["arcanum-0"],
      did: [],
      cards: { "arcanum-0": 1 },
      spread: [
        { card: "arcanum-0", face: "up", choice: true },
        { card: "arcanum-1", face: "up", choice: true },
        { card: "arcanum-2", face: "locked", choice: true },
      ],
    };
    const cards = levelCards(s, "vale");
    expect(cards.every((c) => c.choices === 3)).toBe(true);
    expect(questHeading(cards[0])).toBe("Choose 1 of 3");
    expect(questHeading(cards[2])).toBe("Choose 1 of 3");
    expect(questLabel(cards[0], false, "Enter a place")).toBe("Choose 1 of 3: Enter a place");
  });
});
