import { describe, expect, it, vi } from "vitest";
import { createMemoryProse, innerLifeChain, summarizePlace } from "../v2/card-game/inner-life.mjs";
import { rememberEvent } from "../v2/card-game/memory.mjs";
import { coveredTextReader } from "../v2/card-game/speech-knowledge.mjs";
import { createWorld } from "../v2/card-game/world.mjs";
import { act } from "./helpers/play.mjs";

const cards = {
  hero: ["avatar", "Hero"],
  friend: ["avatar", "Friend"],
  passerby: ["avatar", "Passerby"],
  light: ["item", "Light"],
  jar: ["item", "Jar"],
  here: ["location", "Here"],
  there: ["location", "There"],
};
const names = { nameOf: (id) => cards[id]?.[1] ?? id, kindOf: (id) => cards[id]?.[0] };
let seq = 0;
const deed = (verb, text, mentions) => ({ seq: ++seq, verb, text: `World: ${text}`, mentions });
const texts = (records) => summarizePlace(records, names).map((line) => line.text);

describe("memory summary for one place", () => {
  it("drops every arrival and departure, the avatar's own and others'", () => {
    expect(texts([
      deed("move", "Hero goes to Here.", ["hero", "there"]),
      deed("move", "Passerby goes to Here.", ["passerby", "there"]),
      deed("move", "Hero carries the Jar to Here.", ["hero", "jar", "there"]),
    ])).toEqual([]);
  });

  it("keeps only the net result of taking and putting back", () => {
    expect(texts([
      deed("drop", "Hero puts the Light in Here.", ["hero", "light"]),
      deed("take", "Hero takes the Jar.", ["hero", "jar"]),
      deed("take", "Hero takes the Light.", ["hero", "light"]),
      deed("drop", "Hero puts the Jar in Here.", ["hero", "jar"]),
      deed("drop", "Hero puts the Light in Here.", ["hero", "light"]),
    ])).toEqual(["Hero puts the Light in Here."]);
    expect(texts([
      deed("take", "Hero takes the Light.", ["hero", "light"]),
      deed("drop", "Hero puts the Light in Here.", ["hero", "light"]),
    ])).toEqual([]);
    expect(texts([
      deed("take", "Hero takes the Light.", ["hero", "light"]),
      deed("take", "Hero takes the Light.", ["hero", "light"]),
      deed("drop", "Hero puts the Light in Here.", ["hero", "light"]),
    ])).toEqual(["Hero takes the Light."]);
  });

  it("keeps a put-down that names no item as it is", () => {
    expect(texts([
      deed("drop", "Hero abandons their quest to light the Light.", ["hero", "light"]),
    ])).toEqual(["Hero abandons their quest to light the Light."]);
  });

  it("folds talks into one line per pair and never shows what was said", () => {
    const lines = summarizePlace([
      deed("talk", "Hero has a conversation with Friend.", ["hero", "friend", "light"]),
      deed("talk", "A long reply. Choose this. Or choose that.", ["hero", "friend"]),
      deed("talk", "Hero has a conversation with Friend. Friend wakes.", ["hero", "friend"]),
      deed("talk", "Passerby has a conversation with Friend.", ["passerby", "friend"]),
    ], names);
    expect(lines.map((line) => line.text)).toEqual([
      "Passerby talks with Friend.",
      "Hero talks with Friend (3 times).",
    ]);
    expect(lines[1].mentions).toEqual(["hero", "friend"]);
    expect(JSON.stringify(lines)).not.toMatch(/choose|reply|wakes/iu);
    expect(texts([deed("talk", "Private choice text.", ["hero", "jar"])])).toEqual([]);
  });

  it("collapses repeated lines and lists the newest first", () => {
    expect(texts([
      deed("accompany", "Hero asks Friend to go to There. Friend declines the trip.", ["hero", "friend", "there"]),
      deed("level", "Hero rises a level.", ["hero"]),
      deed("accompany", "Hero asks Friend to go to There. Friend declines the trip.", ["hero", "friend", "there"]),
      deed("want_met", "Friend and Hero talk at last.", ["friend", "hero"]),
    ])).toEqual([
      "Friend and Hero talk at last.",
      "Hero asks Friend to go to There. Friend declines the trip (2 times).",
      "Hero rises a level.",
    ]);
  });
});

const place = (id, ...texts) => ({
  id, name: id, lines: texts.map((text) => ({ text, marks: ["Pip"] })),
});

describe("memory prose", () => {
  it("shows factual prose immediately then applies and caches the generated paragraph", async () => {
    const update = vi.fn();
    const request = vi.fn().mockResolvedValue([{ id: "pond", text: "I still think of Pip at the pond." }]);
    const prose = createMemoryProse(update, request);
    const places = [place("pond", "Vale talks with Pip (3 times).", "Pip takes the Lamp."), place("attic")];
    const show = () => prose.show("world", "vale", places);
    expect(show()[0].text).toBe("Pip takes the Lamp. Vale talks with Pip (3 times).");
    expect(show()[1].text).toBe("");
    expect(request).toHaveBeenCalledExactlyOnceWith("vale", [
      { id: "pond", evidence: "Pip takes the Lamp.\nVale talks with Pip." },
    ], expect.any(AbortSignal));
    await vi.waitFor(() => expect(update).toHaveBeenCalledOnce());
    expect(show()[0]).toMatchObject({ text: "I still think of Pip at the pond.", marks: ["Pip"] });
    prose.close();
    expect(show()[0].text).toBe("I still think of Pip at the pond.");
    expect(request).toHaveBeenCalledOnce();

    const changed = [place("pond", "Pip puts the Lamp down.")];
    expect(prose.show("world", "vale", changed)[0].text).toBe("Pip puts the Lamp down.");
    expect(request).toHaveBeenCalledTimes(2);
  });

  it("asks for a paragraph after a pickup and drop even when the display summary is empty", async () => {
    let world = createWorld();
    const room = "greek-polynices-hollow";
    world.actors.vale.place = world.items.lamp.holder = room;
    world.actors.vale.visited.push(room);
    world = act(world, { kind: "take", item: "lamp" });
    world = act(world, { kind: "drop", item: "lamp" });
    const request = vi.fn().mockResolvedValue([{ id: room, text: "I set the Lamp back down." }]);
    const update = vi.fn(), prose = createMemoryProse(update, request);
    const { memories } = innerLifeChain(world, "vale");
    expect(memories.find(({ id }) => id === room).lines).toEqual([]);
    const show = () => prose.show("world", "vale", memories);
    expect(show().find(({ id }) => id === room).text).toBe("");
    expect(request.mock.calls[0][1]).toContainEqual({
      id: room, evidence: "Vale takes the Lamp.\nVale puts the Lamp in Polynices' Hollow.",
    });
    await vi.waitFor(() => expect(update).toHaveBeenCalledOnce());
    expect(show().find(({ id }) => id === room).text).toBe("I set the Lamp back down.");
    expect(request).toHaveBeenCalledOnce();
  });

  it("uses only deeds the avatar witnessed and sends covered names blurred", async () => {
    const world = createWorld();
    const remember = (seq, verb, text, actorId, targetId, itemId) => {
      rememberEvent(world, {
        seq, turn: seq, kind: "action", speaker: "World", locationId: "attic",
        actorId, targetId, itemId, verb, text,
      });
    };
    remember(1, "give", "Vale gives the Black cloth to Pip.", "vale", "moth", "cloth");
    remember(2, "take", "Mara takes the Oil flask.", "mara", undefined, "oil");
    remember(3, "talk", "Choice secret. Choose one path.", "vale", "moth");
    const hidden = (id) => id === "cloth";
    const read = coveredTextReader(world, hidden);
    const { memories } = innerLifeChain(world, "vale", read, (id) => !hidden(id));
    const request = vi.fn().mockResolvedValue([{ id: "attic", text: "I remember giving Pip the Black cloth." }]);
    const update = vi.fn();
    const prose = createMemoryProse(update, request);
    const show = () => prose.show("world", "vale", memories, read);
    expect(show()[0].marks).toEqual(["Pip"]);
    const evidence = request.mock.calls[0][1][0].evidence;
    expect(evidence).toContain("Vale gives something to Pip.");
    expect(evidence).toContain("Vale talks with Pip.");
    expect(evidence).not.toMatch(/Mara|Oil flask|Black cloth|Choice secret/iu);
    await vi.waitFor(() => expect(update).toHaveBeenCalledOnce());
    expect(show()[0].text).toBe("I remember giving Pip something.");
  });

  it("ignores an old request when the player changes avatar", async () => {
    const first = Promise.withResolvers();
    const second = Promise.withResolvers();
    const request = vi.fn().mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
    const update = vi.fn();
    const prose = createMemoryProse(update, request);
    const memories = [place("pond", "Pip looks for the Lamp.")];
    prose.show("world", "vale", memories);
    prose.show("world", "moth", memories);
    expect(request.mock.calls[0][2].aborted).toBe(true);
    first.resolve([{ id: "pond", text: "I remember Vale's words." }]);
    await first.promise;
    expect(update).not.toHaveBeenCalled();
    expect(prose.show("world", "moth", memories)[0].text).toBe("Pip looks for the Lamp.");
    second.resolve([{ id: "pond", text: "I looked for the Lamp." }]);
    await vi.waitFor(() => expect(update).toHaveBeenCalledOnce());
    expect(prose.show("world", "moth", memories)[0].text).toBe("I looked for the Lamp.");
  });

  it("falls back when the response is invalid or unavailable", async () => {
    const request = vi.fn()
      .mockResolvedValueOnce([{ id: "pond", text: "- I saw Pip." }, { id: "elsewhere", text: "I saw the Lamp." }])
      .mockRejectedValueOnce(new Error("offline"));
    const update = vi.fn();
    const prose = createMemoryProse(update, request);
    const show = () => prose.show("world", "vale", [place("pond", "Vale sees Pip.")])[0].text;
    expect(show()).toBe("Vale sees Pip.");
    await vi.waitFor(() => expect(update).toHaveBeenCalledOnce());
    expect(show()).toBe("Vale sees Pip.");
    expect(request).toHaveBeenCalledOnce();
    prose.close();
    expect(show()).toBe("Vale sees Pip.");
    await vi.waitFor(() => expect(update).toHaveBeenCalledTimes(2));
    expect(show()).toBe("Vale sees Pip.");
    expect(request).toHaveBeenCalledTimes(2);
  });

  it("batches whole, bounded evidence lines for the newest places first", async () => {
    const update = vi.fn();
    const request = vi.fn().mockResolvedValue([]);
    const prose = createMemoryProse(update, request);
    const places = Array.from({ length: 10 }, (_, index) =>
      place(`place-${index}`, "a".repeat(401), "b".repeat(275), "c".repeat(350), "d".repeat(300)));
    prose.show("world", "vale", places);
    const batch = request.mock.calls[0][1];
    expect(batch).toHaveLength(8);
    expect(batch[0]).toEqual({ id: "place-0", evidence: `${"d".repeat(300)}\n${"b".repeat(275)}` });
    await vi.waitFor(() => expect(update).toHaveBeenCalledOnce());
    prose.show("world", "vale", places);
    expect(request.mock.calls[1][1].map(({ id }) => id)).toEqual(["place-8", "place-9"]);
  });
});
