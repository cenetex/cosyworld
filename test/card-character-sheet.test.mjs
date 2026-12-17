import { describe, expect, it } from "vitest";
import { characterSheet } from "../v2/card-game/character-sheet.mjs";
import { createWorld, decodeSave, encodeSave, legalActions, play } from "../v2/card-game/world.mjs";
import { createPipWorld } from "../v2/card-game/pip-landing.mjs";

describe("character sheet", () => {
  it("keeps the Scarf tied to earned trust in known people from the active player's perspective", () => {
    const s = createWorld();
    s.items.lamp.holder = s.items.oil.holder = "vale";
    const known = id => ["moth", "keeper", "lamp", "oil"].includes(id);
    s.actors.vale.trust.moth = 2;
    s.actors.vale.trust.keeper = 1;
    s.actors.keeper.trust.vale = 3;
    s.actors.vale.trust.listener = 3;
    s.actors.vale.heldItem = "oil";
    const sheet = characterSheet(s, { known });
    expect(sheet.relationships).toEqual([{ id: "moth", name: "Pip", trust: 1 }]);
    expect(sheet.items.map(card => card.id).sort()).toEqual(["lamp", "oil"]);
    expect(sheet.items.find(card => card.held).id).toBe("oil");
    expect(characterSheet(s).items).toEqual(Array(2).fill({ name: "An unrevealed item" }));
    expect(characterSheet(s).relationships).toEqual([]);
    s.playerActorId = "mara";
    expect(characterSheet(s, { known }).relationships).toEqual([]);
  });

  it("keeps every known bond without sharing the resident's current state", () => {
    const s = createWorld();
    const peers = ["keeper", "moth", "listener", "badger", "greek-baker", "greek-elder"];
    for (const id of peers) s.actors.vale.trust[id] = id === "keeper" ? 3 : 2;
    const read = () => characterSheet(s, { known: id => peers.includes(id) }).relationships;
    const cards = read();
    expect(cards.map(card => card.id).sort()).toEqual(peers.slice().sort());
    expect(cards[0]).toEqual({ id: "keeper", name: expect.any(String), trust: 2 });
    s.actors.keeper.place = "pond";
    s.actors.keeper.sleeping = { since: s.turn };
    expect(read()).toEqual(cards);
  });

  it("shows a tarot back for an unfinished journey even at a familiar destination", () => {
    const s = createWorld({ opening: false, seed: 17 }), vale = s.actors.vale;
    vale.arcana = { proved: [], did: [], questCount: 12, readings: 0 };
    vale.levelQuest = { level: 5, since: 0, target: vale.place, earned: [] };
    const card = characterSheet(s).quests.find(q => q.key === "level:vale:5:root");
    expect(card.picture.art).toBe("./assets/arcana/tarot-back.png");
    expect(card.heading).toBe("Request");
    expect(card.words).toContain("Earn trust");
  });

  it("keeps initial collection distinct from the Fool's later quest", () => {
    let s = createPipWorld(5);
    s.actors.vale.arcana = { proved: [], did: [], calls: 3, dreamt: true };
    const talk = legalActions(s).find((a) => a.kind === "talk" && a.target === "listener");
    s = play(s, talk, s.revision).state;
    expect(characterSheet(s).slots[0]).toEqual({ state: "unknown" });
    const accept = legalActions(s).find((a) => a.kind === "accept" && a.tarot === "offer");
    s = play(s, accept, s.revision).state;
    expect(characterSheet(s).slots[0]).toEqual({ state: "locked", art: "./assets/arcana/tarot-back-locked.png" });
    expect(characterSheet(s).slots.slice(1)).toEqual(Array(21).fill({ state: "unknown" }));
    const turn = legalActions(s).find((a) => a.label === "Turn over");
    s = play(s, turn, s.revision).state;
    expect(characterSheet(s).cards).toEqual([]);
    expect(characterSheet(s).slots[0]).toEqual({ state: "unlocked", art: "./assets/arcana/tarot-back.png" });
    const revealed = characterSheet(s, { known: (id) => id === "tarot:vale:arcanum-0" });
    expect(revealed.slots[0]).toMatchObject({ state: "reward", name: "The Fool" });
    expect(revealed.cards).toEqual([]);
    expect(revealed.quests[0].picture.art).toBe(revealed.slots[0].art);
    expect(characterSheet(s).quests[0].picture.art).toBe("./assets/arcana/tarot-back.png");
    expect(characterSheet(s).quests[0].words).not.toContain("The Fool");
    const action = legalActions(s).find((a) => a.label === "Collect");
    s = play(s, action, s.revision).state;
    const before = encodeSave(s), sheet = characterSheet(s);
    expect(sheet.cards.map((card) => card.name)).toEqual(["The Fool"]);
    expect(sheet.slots).toEqual([{ ...sheet.cards[0], state: "collected" }, ...Array(21).fill({ state: "unknown" })]);
    expect(sheet.level).toBe(1);
    expect(s.actors.vale.arcana.proved).toEqual([]);
    expect(characterSheet(decodeSave(before)).slots).toEqual(sheet.slots);
    expect(encodeSave(s)).toBe(before);
  });

  it("reads only the current player's deck in numeric order", () => {
    const s = createWorld();
    s.actors.vale.upgrades = ["arcanum-10", "scarf", "arcanum-2", "arcanum-0"];
    s.actors.mara.upgrades = ["arcanum-1"];
    const sheet = characterSheet(s);
    expect(sheet.cards.map((card) => card.id)).toEqual(["arcanum-0", "arcanum-2", "arcanum-10"]);
    expect(sheet.cards.every((card) => card.art && card.name)).toBe(true);
    expect(sheet.slots).toHaveLength(22);
    expect(sheet.slots.flatMap((card, i) => card.id ? [i] : [])).toEqual([0, 2, 10]);
    expect(sheet.slots[1]).toEqual({ state: "unknown" });
    expect(sheet.slots[21]).toEqual({ state: "unknown" });
    s.playerActorId = "mara";
    expect(characterSheet(s).cards.map((card) => card.id)).toEqual(["arcanum-1"]);
    expect(characterSheet(s).slots.flatMap((card, i) => card.id ? [i] : [])).toEqual([1]);
    expect(characterSheet(s).name).toBe("Mara");
  });

  it("projects the active spread ahead of collection ownership", () => {
    const s = createWorld();
    s.actors.vale.upgrades = ["arcanum-0", "arcanum-1"];
    s.actors.vale.arcana = { proved: [], did: [], level: 2, spread: [
      { card: "arcanum-0", face: "up" },
      { card: "arcanum-1", face: "locked" },
      { card: "arcanum-2", face: "locked" },
    ] };
    const sheet = characterSheet(s, { known: () => true });
    expect(sheet.cards).toHaveLength(2);
    expect(sheet.slots.slice(0, 4)).toEqual([
      { ...sheet.cards[0], state: "active" },
      { state: "locked", art: "./assets/arcana/tarot-back-locked.png" },
      { state: "locked", art: "./assets/arcana/tarot-back-locked.png" },
      { state: "unknown" },
    ]);
    s.actors.vale.arcana.spread = [];
    expect(characterSheet(s).slots[1]).toMatchObject({ state: "collected", id: "arcanum-1" });
    expect(characterSheet(s).slots[2]).toEqual({ state: "unknown" });
  });

  it("hides undiscovered names while retaining owned art", () => {
    const s = createWorld();
    s.actors.vale.upgrades = ["arcanum-0"];
    s.items.lamp.holder = "vale";
    const sheet = characterSheet(s);
    expect(sheet.place).toBe("Somewhere unfamiliar");
    expect(sheet.home).toBe("Undiscovered");
    expect(sheet.items).toContainEqual({ name: "An unrevealed item" });
    expect(sheet.cards[0].name).toBe("The Fool");
    expect(sheet.condition).toBe("Awake");
    s.actors.vale.sleeping = { since: s.turn };
    expect(characterSheet(s).condition).toBe("Resting");
  });

  it("includes a learned request that stays on its resident", () => {
    let s = createPipWorld(23);
    const talk = legalActions(s).find((action) => action.kind === "talk" && action.target === "moth");
    s = play(s, talk, s.revision).state;
    expect(characterSheet(s, { known: () => true }).quests)
      .toContainEqual(expect.objectContaining({ heading: "Pip", words: expect.stringMatching(/Lamp/u) }));
    const story = (known) => characterSheet(s, { known }).quests.find(quest => quest.key === "offer:moth:arcanum-0");
    expect(story(() => false).words).toBe("Someone");
    expect(story(id => id === "moth").words).toBe("Pip");
    expect(story(() => true).words).toBe("Pip");
    const request = (known) => characterSheet(s, { known }).quests.find((quest) => quest.key === "offer:vale:moth:item:lamp");
    expect(request((id) => id !== "lamp").picture).toMatchObject({ covered: true, to: "moth", toCovered: false });
    expect(request(() => true).picture).toMatchObject({ target: "lamp", covered: false });
    expect(characterSheet(s).quests.some((quest) => quest.heading === "Pip")).toBe(false);
  });

  it("shows the Minor copy curve in a complete Major collection", () => {
    const s = createWorld();
    const vale = s.actors.vale;
    vale.upgrades = Array.from({ length: 21 }, (_, n) => `arcanum-${n}`).sort();
    expect(characterSheet(s).cards[0].advancement).toBeUndefined();
    vale.upgrades.push("arcanum-21");
    vale.upgrades.sort();
    s.turn = s.revision = 4;
    vale.majorCounts = { "arcanum-1": 5 };
    const sheet = characterSheet(s);
    expect(sheet.cards).toHaveLength(22);
    expect(sheet.slots[1]).toMatchObject({
      level: 2, advancement: { copies: 5, progress: 1, needed: 5 },
    });
    expect(sheet.slots[0].advancement).toMatchObject({ copies: 1, progress: 0, needed: 3 });
    expect(sheet.level).toBe(0);
  });

  it("shows duplicate tarot card levels and sums them into avatar level", () => {
    const s = createWorld();
    s.actors.vale.upgrades = ["arcanum-0", "arcanum-1"];
    s.actors.vale.arcana = { proved: ["arcanum-0"], did: [], cards: { "arcanum-0": 6, "arcanum-1": 2 } };
    const sheet = characterSheet(s);
    expect(sheet.level).toBe(8);
    expect(sheet.cards[0]).toMatchObject({ id: "arcanum-0", level: 6, tier: expect.objectContaining({ id: "uncommon" }) });
    expect(sheet.cards[1]).toMatchObject({ id: "arcanum-1", level: 2, tier: expect.objectContaining({ id: "common" }) });
    expect(sheet.slots[0]).toMatchObject({ state: "collected", id: "arcanum-0", level: 6 });
  });

  it("frames a 1-of-3 tarot spread choice clearly on the character sheet", () => {
    const s = createWorld();
    s.actors.vale.upgrades = ["arcanum-0"];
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
    const sheet = characterSheet(s, { known: () => true });
    expect(sheet.progress).toBe("Choose 1 of 3 tarot cards — the others return to the deck");
    expect(sheet.quests.slice(0, 3).map((q) => q.heading)).toEqual([
      "Choose 1 of 3",
      "Choose 1 of 3",
      "Choose 1 of 3",
    ]);
  });
});
