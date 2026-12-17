import { expect, it } from "vitest";
import { createWorld, legalActions } from "../v2/card-game/world.mjs";
import { levelQuest } from "../v2/card-game/world/level-quest.mjs";
import { questFor, askerOf } from "../v2/card-game/talk-quest.mjs";
import { learnTold } from "../v2/card-game/quest-learn.mjs";
import { act, lifeFor, reload } from "./helpers/play.mjs";

function request(target, step) {
  lifeFor(false);
  const s = createWorld({ opening: false, seed: 17 });
  s.actors.vale.arcana = { proved: [], did: [], questCount: 1, readings: 0 };
  s.actors.vale.place = s.actors.keeper.place = "station";
  s.actors.moth.place = "pond";
  s.actors.keeper.trust.vale = 2;
  s.actors.keeper.want = { kind: "item", target, step, since: 0, refusals: 0 };
  s.items[target].holder = "vale";
  return reload(act(s, { kind: "talk", target: "keeper" }));
}

const select = s => reload(act(s, { kind: "assist", target: "keeper" }));
const deliver = s => reload(act(s, { kind: "give", target: "keeper", item: "bell" }));

it("credits the selected handoff once before custody changes the same request to an escort", () => {
  const heard = request("bell", { verb: "give", to: "moth" });
  const helped = select(heard);
  const delivery = levelQuest(helped).assist.want;
  expect(delivery.step).toEqual({ verb: "give", to: "keeper" });
  const after = deliver(helped);
  expect(after.items.bell.holder).toBe("keeper");
  expect(levelQuest(after)).toMatchObject({ seals: 1, assist: null, receipts: [{ source: "keeper", want: delivery }] });
  expect(after.actors.vale.arcana.favors).toContain("arcanum-9");
  expect(askerOf(after, delivery)).toBeNull();
  expect(questFor(after, "keeper", after.actors.keeper.want)).toMatchObject({
    target: "keeper", step: { verb: "bring", to: "moth" },
  });
  const follow = act(after, { kind: "talk", target: "keeper" });
  expect(legalActions(follow)).toContainEqual(expect.objectContaining({ kind: "accept", holder: "keeper" }));
  expect(levelQuest(deliver(heard)).seals).toBe(0);
});

it("keeps a named supper shared from Talk through Help and completion", () => {
  const item = "greek-figs";
  const helped = select(request(item, { verb: "eat", with: "vale", at: "station" }));
  expect(levelQuest(helped).assist.want.step).toEqual({ verb: "eat", with: "keeper", at: "station" });
  const away = structuredClone(helped);
  away.actors.keeper.place = "pond";
  const alone = reload(act(away, { kind: "eat", item, target: null }));
  expect(levelQuest(alone).seals).toBe(0);
  expect(alone.actors.vale.arcana.favors).toBeUndefined();
  const after = reload(act(helped, { kind: "eat", item, target: "keeper" }));
  expect(levelQuest(after)).toMatchObject({ seals: 1, receipts: [{ source: "keeper" }] });
  expect(after.actors.vale.arcana.favors).toEqual(["arcanum-9"]);
});

it("keeps a relayed request tied to its owner as the owner moves", () => {
  lifeFor(false);
  let s = createWorld({ opening: false, seed: 17 });
  s.actors.vale.arcana = { proved: [], did: [], questCount: 1, readings: 0 };
  s.actors.vale.place = s.actors.moth.place = "station";
  s.actors.keeper.place = "greek-athens";
  s.actors.moth.want = null;
  s.actors.moth.content = true;
  s.actors.keeper.trust.vale = s.actors.keeper.trust.moth = 2;
  s.actors.keeper.want = { kind: "item", target: "bell", since: 0, refusals: 0 };
  s.items.bell.holder = "vale";
  s.turn = s.revision = s.eventSeq = 1;
  learnTold(s, "keeper", "moth");
  s = act(s, { kind: "talk", target: "moth" });
  expect(s.knowledge.known.vale["quest:keeper:bell"]).toMatchObject({ teller: "moth" });
  expect(s.actors.keeper.place).not.toBe(s.actors.vale.place);
  s = select(s);
  expect(levelQuest(s).assist).toMatchObject({ source: "keeper" });
  s.actors.keeper.place = "station";
  const resolved = deliver(s);
  expect(levelQuest(resolved)).toMatchObject({ seals: 1, receipts: [{ source: "keeper" }] });
  expect(resolved.actors.vale.arcana.favors).toEqual(["arcanum-9"]);
});
