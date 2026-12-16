import { expect, it } from "vitest";
import { act, lifeIn, reload } from "./helpers/play.mjs";
import { greekStart } from "./helpers/open-door.mjs";
import { handOver } from "./helpers/greek-objects.mjs";
import { enableMotives } from "../v2/card-game/motives.mjs";
import { legalActions, plan, play } from "../v2/card-game/world.mjs";
import { cardPlay } from "../v2/card-game/cards.mjs";
import { shareTrust, mealConflict, mealDecision } from "../v2/card-game/world/social.mjs";
import life from "../v2/card-game/world-life.json" with { type: "json" };

lifeIn(false);
const { baker, elder, guest, bread, road: [court] } = life.firstLoaf;
const eat = { kind: "eat", target: null, item: bread };
const diners = [baker, elder, guest];
const host = "vale";
function table(ids = diners) {
  const s = enableMotives(handOver(greekStart({ full: true }), bread));
  for (const id of ids) {
    s.actors[id].place = court;
    s.actors[id].trust[host] = 1;
  }
  return s;
}
const trust = (s, a, b) => s.actors[a].trust[b] ?? 0;

it("introduces strangers through a trusted host and raises each directed relationship once up to three", () => {
  const s = table();
  expect(trust(s, guest, baker)).toBe(0);
  expect(trust(s, baker, guest)).toBe(0);
  const next = structuredClone(s);
  shareTrust(next, host, null, diners);
  const present = [host, ...diners];
  for (const a of present) for (const b of present) {
    if (a === b) continue;
    expect(trust(next, a, b), [a, b].join(" to ")).toBe(Math.min(3, trust(s, a, b) + 1));
  }
  const result = reload(act(s, eat));
  expect(result.log.findLast(e => e.verb === "eat").sharedWithIds).toHaveLength(3);
  expect(trust(result, host, baker)).toBe(2);
  expect(trust(result, guest, elder)).toBe(1);
  expect(trust(result, elder, guest)).toBe(1);
});

it("does not raise trust for a bystander, solo meal or refused offer", () => {
  const s = table();
  for (const id of diners) s.actors[id].trust[host] = 0;
  const solo = act(s, eat);
  const refused = act(s, { ...eat, target: guest });
  expect(refused.items[bread].holder).toBe(host);
  for (const next of [solo, refused]) {
    expect(trust(next, guest, host)).toBe(0);
    expect(trust(next, host, guest)).toBe(trust(s, host, guest));
  }
  s.actors[guest].trust[host] = 1;
  const together = act(s, { ...eat, target: guest });
  expect(trust(together, guest, host)).toBe(2);
  expect(trust(together, host, guest)).toBe(2);
  expect(trust(together, host, elder)).toBe(trust(s, host, elder));
});

it("holds the whole meal for a one-sided grudge until the pair separates or makes peace", () => {
  const s = table();
  const action = cardPlay(s, [bread]).action;
  expect(action).toMatchObject(eat);
  s.actors[baker].trust[guest] = 3;
  const dispute = { other: guest, turn: s.turn, weight: 1 };
  s.motives.grievances[baker].push(dispute);
  const before = structuredClone(s);
  expect(mealConflict(s, host, bread)).toEqual(expect.arrayContaining([baker, guest]));
  expect(legalActions(s).some(a => a.kind === "eat" && a.item === bread)).toBe(false);
  expect(cardPlay(s, [bread])).toMatchObject({ action: null, hint: expect.stringMatching(/quarrel/) });
  expect(play(s, action, s.revision, host)).toMatchObject({ ok: false });
  expect(s).toEqual(before);
  s.actors[guest].place = life.firstLoaf.road[1];
  expect(cardPlay(s, [bread]).action).toMatchObject(eat);
  s.actors[guest].place = court;
  expect(cardPlay(s, [bread]).action).toBeNull();
  dispute.repaired = true;
  expect(cardPlay(s, [bread]).action).toMatchObject(eat);
  s.motives.grievances[host].push({ other: elder, turn: s.turn, weight: 1 });
  expect(cardPlay(s, [bread]).action).toBeNull();
});

it("blocks hostile factions at the same table and excludes bystanders and other players", () => {
  const rivals = ["greek-theban-guard", "greek-story-aeschylus-suppliant-women-first"];
  const s = table([...rivals, elder, "mara"]);
  s.controlledActors = [host, "mara"];
  s.presentActors = [host, "mara"];
  expect(mealConflict(s, host, bread)).toEqual(expect.arrayContaining(rivals));
  expect(cardPlay(s, [bread]).action).toBeNull();
  s.actors[rivals[1]].trust[host] = 0;
  expect(mealConflict(s, host, bread)).toBeNull();
  const { sharedWith: guests } = mealDecision(s, { ...eat, actor: host }, [...rivals, elder, "mara"], "");
  expect(guests).toContain(elder);
  expect(guests).not.toContain("mara");
  expect(guests).not.toContain(rivals[1]);
});

it("prefers a welcomed invitation after seeing a trusted host share a meal", () => {
  const s = reload(act(act(table(), eat), "wait"));
  for (const id of diners) s.actors[id].place = court;
  const item = "greek-wine-skin";
  s.items[item].holder = elder;
  s.actors[elder].want = { kind: "item", target: item, since: s.turn, refusals: 0, step: { verb: "eat" } };
  const pick = () => plan(s, elder).action;
  const target = pick().target;
  expect([baker, guest]).toContain(target);
  expect(pick()).toMatchObject({ kind: "eat", item, target });
  expect(plan(s, elder, a => !a.target).action.target).toBeNull();
  const shared = reload(act(s, "wait"));
  const invitation = shared.log.findLast(e => e.actorId === elder && e.verb === "eat");
  expect(invitation).toMatchObject({ accepted: true, itemId: item });
  expect([baker, guest]).toContain(invitation.targetId);
  expect(trust(shared, elder, invitation.targetId)).toBe(Math.min(3, trust(s, elder, invitation.targetId) + 1));
  const sample = s.placeMemory[court].find(e => e.verb === "eat");
  sample.witnesses = sample.witnesses.filter(id => id !== elder);
  expect(pick().target).toBeNull();
  sample.witnesses.push(elder);
  s.actors[elder].trust.vale = 0;
  expect(pick().target).toBeNull();
  s.actors[elder].trust.vale = 1;
  s.actors[baker].trust[elder] = s.actors[guest].trust[elder] = 0;
  expect(pick().target).toBeNull();
});
