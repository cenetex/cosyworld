import { expect, it } from "vitest";
import { roomCardOrder } from "../v2/card-game/presentation.mjs";

const local = new Set(["lower-precinct", "lamp", "cloth"]);
const ways = new Set(["upper-precinct"]);
const order = (cards, beside, featured = null) =>
  roomCardOrder(cards, null, featured, (id) => local.has(id), (id) => ways.has(id), beside);

it("puts the curse card right after the place card, ahead of the cast and the ways", () => {
  const cards = ["vale", "lower-precinct", "guard", "lamp", "upper-precinct", "death-gate"];
  expect(order(cards, () => false)).toEqual([
    "lower-precinct", "lamp", "vale", "guard", "death-gate", "upper-precinct",
  ]);
  expect(order(cards, (id) => id === "death-gate")).toEqual([
    "lower-precinct", "death-gate", "lamp", "vale", "guard", "upper-precinct",
  ]);
});

it("keeps the curse card ahead of a featured item", () => {
  const cards = ["vale", "lower-precinct", "death-gate", "cloth"];
  expect(order(cards, (id) => id === "death-gate", "cloth")).toEqual([
    "lower-precinct", "death-gate", "cloth", "vale",
  ]);
});

it("leads with the curse card when no place card is dealt", () => {
  expect(order(["vale", "death-gate"], (id) => id === "death-gate")).toEqual(["death-gate", "vale"]);
});
