import { expect, it } from "vitest";
import { createLandingWorld } from "../v2/card-game/pack-landing.mjs";
import { encodeSave, holdChoice, legalActions } from "../v2/card-game/world.mjs";
import { cardActions, playLabel } from "../v2/card-game/cards.mjs";
import { offerCard } from "../v2/card-game/quest-card.mjs";
import { pickedQuestAction } from "../v2/card-game/quest-action.mjs";
import { questGuidance } from "../v2/card-game/quest-step.mjs";
import { act, reload } from "./helpers/play.mjs";

function pond(seed = 17) {
  const s = createLandingWorld(null, seed);
  holdChoice(s, "vale", { item: null, revision: s.revision });
  return act(s, { kind: "move", target: "pond" });
}
const visible = () => true;
const station = () => act(pond(), { kind: "move", target: "station" });

it("quotes the Bell on the ground then trades it for Oil without a refused Ask", () => {
  const s = station();
  expect(s.actors.keeper.want.step.verb).toBe("call");
  expect(cardActions(s, ["oil"], visible)).toEqual({
    actions: [], hint: "Trade Bell for Oil flask", price: "locked",
  });
  const held = act(s, { kind: "take", item: "bell" });
  const before = encodeSave(held);
  const row = cardActions(held, ["oil"], visible);
  expect(row.price).toBe("up");
  expect(row.actions).toEqual(cardActions(held, ["bell", "oil"]).actions);
  expect(playLabel(row.actions[0])).toBe("Trade Bell for Oil flask");
  expect(encodeSave(held)).toBe(before);
  const result = reload(act(held, { key: row.actions[0].key }));
  expect(result.items.oil.holder).toBe("vale");
  expect(result.items.bell.holder).toBe("keeper");
  expect(result.log.some(e => e.actorId === "vale" && e.verb === "ask")).toBe(false);
});

it("shows the same real trade on Pip's cloth and his revealed request", () => {
  const s = pond();
  const terms = cardActions(s, ["cloth"], visible);
  expect(playLabel(terms.actions[0])).toBe("Trade Lamp for Black cloth");
  const heard = act(s, { kind: "talk", target: "moth" });
  const quest = offerCard(heard, "vale", null, "moth"), legal = legalActions(heard);
  const price = known => pickedQuestAction(quest, legal, heard.revision, null,
    questGuidance(heard, quest, legal, known));
  expect(price(visible).action.key).toBe(terms.actions[0].key);
  expect(price(id => id !== "lamp")).toBeNull();
  expect(cardActions(s, ["cloth"], id => id !== "lamp")).toMatchObject({ actions: [], price: "down" });
});

it("allows manual alternative payment and keeps a willing gift free", () => {
  const s = act(station(), { kind: "take", item: "bell" });
  expect(cardActions(s, ["oil", "lamp"], visible).actions[0]).toMatchObject({
    kind: "trade", item: "lamp", receive: "oil",
  });
  s.items.lamp.holder = "keeper";
  expect(cardActions(s, ["lamp"], visible).actions[0]).toMatchObject({ kind: "ask", item: "lamp" });
});

it("can offer a stowed payment without spending the Lamp Pip asked for", () => {
  const known = act(pond(5), { kind: "talk", target: "moth" });
  const here = act(known, { kind: "move", target: "station" });
  const s = act(here, { kind: "take", item: "bell" });
  holdChoice(s, "vale", { item: null, revision: s.revision });
  const price = cardActions(s, ["oil"], visible);
  expect(price.actions[0]).toMatchObject({ kind: "trade", item: "bell", receive: "oil" });
  const end = act(s, { key: price.actions[0].key });
  expect(end.items.lamp.holder).toBe("vale");
  expect(end.items.oil.holder).toBe("vale");
});
