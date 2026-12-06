import { expect, it } from "vitest";
import { bringBack, useUp } from "../v2/card-game/item-use.mjs";
import { decodeSave, legalActions } from "../v2/card-game/world.mjs";
import { tableOwner, tableQuests } from "../v2/card-game/quest-hand.mjs";
import { pickedQuestAction } from "../v2/card-game/quest-action.mjs";
import { offerWords } from "../v2/card-game/quest-card.mjs";
import { greekStart } from "./helpers/open-door.mjs";

const LOOM = "greek-loom", WOOL = "greek-wool-fillets";
const PEN = "greek-penelope", JOCASTA = "greek-story-euripides-phoenician-women-first";
const PAGE = "greek-pagasae", STRING = "greek-bowstring", STRUNG = "greek-strung-bow";
const table = (s) => tableQuests(s, "vale", [LOOM]);

it("shows a selectable Wool errand on the shared Loom for each waiting weaver in reach", () => {
  const s = greekStart();
  s.actors.vale.place = PAGE;
  expect(table(s)).toEqual([]);
  s.items[LOOM].holder = "vale";
  s.actors[JOCASTA].place = PAGE;
  useUp(s, "willows-rope", "willows-camp");
  const offers = table(s);
  expect(offers.map((e) => e.quest.step.to)).toEqual([PEN, JOCASTA]);
  for (const { id, quest } of offers) {
    expect(tableOwner(id, s, "vale")).toBe(LOOM);
    expect(quest).toMatchObject({ tool: LOOM, target: WOOL, step: { verb: "give" } });
    expect(pickedQuestAction(quest, legalActions(s)).action.box).toBe(quest.offer);
  }
  expect(offerWords(offers[0].quest)).toMatch(/Wool to Penelope for the Bowstring/);
  bringBack(s, STRUNG, "greek-odysseus");
  expect(table(s).map((entry) => entry.id)).toEqual([offers[1].id]);
});

it("preserves an existing spare on upgrade and surfaces the job only after the Bow and spare are spent", () => {
  const s = greekStart();
  s.packs["greek-drama"].revision = 103;
  s.actors.vale.place = s.items[LOOM].holder = PAGE;
  bringBack(s, STRUNG, "greek-odysseus");
  bringBack(s, STRING, "vale");
  const restored = decodeSave(JSON.stringify(s));
  expect(restored.items[STRING].holder).toBe("vale");
  expect(table(restored)).toEqual([]);
  useUp(restored, STRUNG, "greek-lemnos");
  expect(table(restored)).toEqual([]);
  useUp(restored, STRING, "greek-piraeus");
  expect(table(restored)[0].quest.step.to).toBe(PEN);
});

it("retires the old heirloom errand while leaving the Loom with its carrier", () => {
  const s = greekStart();
  s.packs["greek-drama"].revision = 103;
  s.items[LOOM].holder = "greek-odysseus";
  s.actors["greek-odysseus"].want = { kind: "item", target: LOOM, since: s.turn, refusals: 0 };
  const loaded = decodeSave(JSON.stringify(s));
  expect(loaded.actors["greek-odysseus"].want?.target).not.toBe(LOOM);
  expect(loaded.items[LOOM].holder).toBe("greek-odysseus");
});

it("reroutes already accepted Wool deliveries to the new maker of each product", () => {
  const s = greekStart();
  s.packs["greek-drama"].revision = 103;
  s.packs.willows.revision = 11;
  const delivery = (id, to) => ({ kind: "item", target: WOOL, since: s.turn, refusals: 0,
    from: `quest:box:${id}`, story: true, step: { verb: "give", to } });
  s.actors.vale.want = delivery(STRING, JOCASTA);
  s.actors.vale.under = [delivery("willows-rope", "willows-swede")];
  const restored = decodeSave(JSON.stringify(s));
  expect(restored.actors.vale.want.step.to).toBe(PEN);
  expect(restored.actors.vale.under[0].step.to).toBe(JOCASTA);
});
