import { expect, it } from "vitest";
import { createWorld, holdChoice, legalActions } from "../v2/card-game/world.mjs";
import { STALL_TURNS } from "../v2/card-game/want.mjs";
import { ownerCard, questCaption, questVerb } from "../v2/card-game/quest-card.mjs";
import { questStep } from "../v2/card-game/quest-step.mjs";
import { cardPlay } from "../v2/card-game/cards.mjs";
import { act, reload } from "./helpers/play.mjs";
import { talkCard } from "../v2/card-game/rules.mjs";

it("keeps Pip's trade past the stall limit and completes it with the ordinary pair", () => {
  let s = createWorld({ opening: true, seed: 5 });
  holdChoice(s, "vale", { item: null, revision: s.revision });
  s = act(act(s, { kind: "move", target: "pond" }), { kind: "talk", target: "moth" });
  const pip = () => ownerCard(s, "vale", "moth");
  expect(questCaption(pip())).toBe("Trade Lamp for Black cloth");
  for (let i = 0; i <= STALL_TURNS; i++) s = act(s, a => a.kind === "wait" && !a.sleep);
  s = reload(s);
  expect(questVerb(s, pip())).toBe("Trade");
  expect(s.actors.moth.want.refusals).toBe(0);
  expect(s.items.cloth.holder).toBe("moth");
  expect(s.items.lamp.holder).toBe("vale");
  expect(s.log.some(e => e.actorId === "moth" && e.verb === "threaten")).toBe(false);
  if (s.actors.moth.sleeping) {
    expect(talkCard(s, "vale", "moth").lock).toBe("Asleep");
    expect(legalActions(s).some(a => a.kind === "talk" && a.target === "moth")).toBe(false);
    while (s.actors.moth.sleeping) s = act(s, a => a.kind === "wait" && !a.sleep);
  }
  const trade = cardPlay(s, ["cloth", "lamp"]).action;
  expect(trade).toMatchObject({ kind: "trade", target: "moth", item: "lamp", receive: "cloth" });
  expect(questStep(s, pip(), false)?.action).toEqual(trade);
  expect(cardPlay(s, ["lamp", "cloth"]).action).toEqual(trade);
  expect(legalActions(s).some(a => a.kind === "keep")).toBe(false);
  s = reload(act(s, { key: trade.key }));
  expect(s.items.cloth.holder).toBe("vale");
  expect(s.items.lamp.holder).toBe("moth");
  expect(s.actors.vale.arcana.questCount).toBe(1);
  expect(pip()?.target).not.toBe("lamp");
});
