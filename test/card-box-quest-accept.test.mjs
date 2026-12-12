import { expect, it, vi } from "vitest";
import "./helpers/still-cast.mjs";
vi.mock("../v2/card-game/packs.json", async (original) => {
  const compiled = structuredClone((await original()).default);
  const { sampleSource } = await import("../v2/card-game/authoring-sample.mjs");
  const { pack, bridge } = sampleSource();
  compiled.packs.push({
    ...pack,
    bridge: { id: bridge.id, description: bridge.description },
    crossings: bridge.crossings,
  });
  return { default: compiled };
});
import {
  boxOffer,
  createWorld,
  legalActions,
  residentOffer,
} from "../v2/card-game/world.mjs";
import { act } from "./helpers/play.mjs";
import { MAX_HELD, heldOf, holdQuest, newWant } from "../v2/card-game/want.mjs";
import { offerCard } from "../v2/card-game/quest-card.mjs";
import { lockedQuest } from "../v2/card-game/locked-box.mjs";
import { recalled } from "../v2/card-game/quest-recall.mjs";
import { questFactId } from "../v2/card-game/knowledge.mjs";

const BOX = "sample-garden",
  KEEPER = "sample-keeper",
  FROM = `quest:box:${BOX}`;
const sources = (s) => heldOf(s.actors.vale).map((w) => w.from);
const arrive = () => {
  let s = createWorld();
  s.actors.vale.place = "pond";
  s = act(s, { kind: "move", target: "sample-shore" });
  s = act(s, { kind: "take", item: "sample-bell" });
  return act(s, { kind: "move", target: "sample-station" });
};

it("holds nothing on arriving where a shut box lies", () => {
  const s = arrive();
  expect(sources(s)).toEqual([]);
  expect(sources(act(s, "wait"))).toEqual([]);
  expect(boxOffer(s, BOX)).toMatchObject({ id: FROM, full: false });
  expect(lockedQuest(s, BOX, () => true).text).toBeTruthy();
});

it("offers no Accept for a box's quest, and opening the box pays it", () => {
  const s = arrive();
  expect(offerCard(s, "vale", BOX)).toMatchObject({ offer: BOX, box: true, full: false });
  expect(legalActions(s).some((a) => a.kind === "accept")).toBe(false);
  const open = act(s, { kind: "give", item: "sample-bell", target: KEEPER });
  expect(sources(open)).toEqual([]);
  expect(open.opened[BOX]).toEqual(["vale"]);
});

it("credits opening a box whose quest was never taken", () => {
  const open = act(arrive(), { kind: "give", item: "sample-bell", target: KEEPER });
  expect(open.opened[BOX]).toEqual(["vale"]);
});

it("remembers a resident's offer after Talk and holds nothing", () => {
  const told = act(arrive(), { kind: "talk", target: KEEPER });
  expect(residentOffer(told, "vale", KEEPER)).toMatchObject({ source: KEEPER, full: false });
  expect(sources(told)).toEqual([]);
  expect(recalled(told, "vale")).toContain(questFactId(KEEPER, told.actors[KEEPER].want));
  expect(legalActions(told).some((a) => a.kind === "accept")).toBe(false);
});

it("offers no Accept for a box when the slots are full, and keeps an old held one", () => {
  const s = arrive();
  for (const [i, place] of ["pond", "sample-shore", "sample-station"].entries())
    holdQuest(s, "vale", newWant("place", place, s.turn), i ? `quest:x:${i}` : FROM);
  expect(heldOf(s.actors.vale)).toHaveLength(MAX_HELD);
  expect(boxOffer(s, BOX)).toMatchObject({ full: true });
  expect(legalActions(s).some((a) => a.kind === "accept")).toBe(false);
  expect(sources(act(s, "wait"))).toContain(FROM);
});
