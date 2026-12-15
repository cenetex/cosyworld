import "./helpers/still-cast.mjs";
import { expect, it } from "vitest";
import { createWorld, validateWorld } from "../v2/card-game/world.mjs";
import { askPrice, copyQuote, priorRefusal, quotedPayment } from "../v2/card-game/world/social.mjs";
import { offerCard, offerWords, ownerCard } from "../v2/card-game/quest-card.mjs";
import { questStep } from "../v2/card-game/quest-step.mjs";
import { toldWant } from "../v2/card-game/talk-quest.mjs";
import { learnTold } from "../v2/card-game/quest-learn.mjs";
import { act, reload } from "./helpers/play.mjs";

const request = { kind: "ask", target: "keeper", item: "oil" };
function station() {
  const s = createWorld();
  s.actors.vale.place = s.actors.keeper.place;
  s.actors.keeper.want = { kind: "item", target: "bell", since: s.turn, refusals: 0 };
  s.items.bell.holder = "vale";
  return s;
}

it("reveals a price directly on Ask and pays it only through ordinary Trade", () => {
  let s = station();
  const card = () => offerCard(s, "vale", null, "keeper");
  expect(card()).toBeNull();
  s = reload(act(s, request));
  expect(toldWant(s, "vale", "keeper")).toBe(true);
  expect(s.items.oil.holder).toBe("keeper");
  expect(offerWords(card())).toBe("Trade Bell for Oil flask");
  expect(offerWords(card(), id => id !== "bell")).not.toContain("Bell");

  const { action } = questStep(s, card(), false);
  expect(action).toMatchObject({kind: "trade", item: "bell", receive: "oil"});
  s = reload(act(s, { key: action.key }));
  expect(s.items.bell.holder).toBe("keeper");
  expect(s.items.oil.holder).toBe("vale");
  expect(card()).toBeNull();
});

it("quotes a future trade when the Bell is still elsewhere", () => {
  const start = station();
  start.items.bell.holder = "attic";
  const s = reload(act(start, request));
  const card = offerCard(s, "vale", null, "keeper");
  expect(offerWords(card)).toBe("Trade Bell for Oil flask");
  expect(questStep(s, card, false)).toBeNull();
});

it("keeps terms private until passed along and drops stale prices", () => {
  const s = act(station(), request);
  const item = who => quotedPayment(s, "keeper", who);
  expect(item("vale")).toBe("oil");
  learnTold(s, "keeper", "moth");
  expect(item("moth")).toBeNull();
  copyQuote(s, "keeper", "vale", "moth");
  expect(item("moth")).toBe("oil");
  expect(ownerCard(reload(s), "moth", "keeper").step.for).toBe("oil");
  s.items.oil.holder = "vale";
  expect(item("vale")).toBeNull();
  s.items.oil.holder = "keeper";
  s.actors.keeper.want.since++;
  expect(item("moth")).toBeNull();
});

it("never promises a keepsake, another resident's property, or a complex request", () => {
  const s = station();
  const price = item => askPrice(s, "keeper", "vale", item);
  expect(price("oil")).toBe("bell");
  expect(price("cloth")).toBeNull();
  s.actors.keeper.want.step = { verb: "give", to: "moth" };
  expect(price("oil")).toBeNull();
  delete s.actors.keeper.want.step;
  s.life.actors.keeper.attachments.oil = { from: "vale", turn: 0 };
  expect(price("oil")).toBeNull();
});

it("rejects fabricated goods in quote memories", () => {
  const s = act(station(), request);
  s.knowledge.known.vale["quest:keeper:bell"].quote.item = "missing";
  expect(() => validateWorld(s)).toThrow();
});

it("can name a known quest to someone just spoken to, without reopening a generic Talk", () => {
  const start = createWorld();
  for (const who of ["vale", "moth", "keeper"]) start.actors[who].place = "station";
  start.items.lamp.holder = "vale";
  start.actors.keeper.want = null;
  learnTold(start, "moth", "vale");
  const talk = { kind: "talk", target: "keeper" };
  const s = act(start, talk);
  expect(priorRefusal(s, "vale", talk)).toBeTruthy();
  expect(priorRefusal(s, "vale", { ...talk, factId: "quest:moth:lamp", questOwner: "moth" })).toBe("");
});
