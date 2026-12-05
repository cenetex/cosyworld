import { describe, expect, it } from "vitest";
import { summarizePlace } from "../v2/card-game/inner-life.mjs";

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
