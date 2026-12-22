import { expect, it } from "vitest";
import { greekStart } from "./helpers/open-door.mjs";
import { act, lifeIn, reload } from "./helpers/play.mjs";
import { currentSharedEngine } from "./fixtures/shared-engine.mjs";
import { dispatchShared } from "../v2/card-game/shared-world.mjs";
import { accomplishments } from "../v2/card-game/world/arc-memory.mjs";
import { DAY_TURNS } from "../v2/card-game/resident-home.mjs";
import { encodeSave, plan } from "../v2/card-game/world.mjs";
import { firstLoafCue, firstLoafFacts } from "../v2/card-game/world/first-loaf.mjs";
import { playerQuestCards, questCaption } from "../v2/card-game/quest-card.mjs";
import { cardPlay } from "../v2/card-game/cards.mjs";
import { earnTalk } from "../v2/card-game/conversation.mjs";
import { privateView } from "../v2/card-game/learning.mjs";
import life from "../v2/card-game/world-life.json" with { type: "json" };

lifeIn(true);
const { baker, elder, guest, bread, water, road: [court, well, stair, palace, home] } = life.firstLoaf;
const wantsCourt = () => {
  const s = greekStart();
  s.actors[elder].want = { kind: "place", target: court, since: 0, refusals: 0 };
  return s;
};
const talk = target => ({ kind: "talk", target });
const again = target => ({ ...talk(target), again: true });
const take = item => ({ kind: "take", item });
const give = (target, item) => ({ kind: "give", target, item });
const move = target => ({ kind: "move", target });
const lead = (target, destination) => ({ kind: "accompany", target, destination });
const walk = destination => lead(guest, destination);
const wait = { kind: "wait" }, supper = { kind: "eat", item: bread, target: null };
const bake = [move(well), talk(elder), take(water), lead(elder, court), give(baker, water), talk(guest), take(bread)];
const serve = [...bake, talk(baker), give(baker, bread)];
const quarrel = [...serve, talk(elder), again(elder)];
const there = [walk(well), walk(stair), walk(palace), walk(home)];
const back = [walk(palace), walk(stair), walk(well), walk(court), talk(elder), again(elder)];
const another = [take(water), move(court), talk(baker), give(baker, water), take(bread), move(well)];
const run = (start, steps) => steps.reduce((s, { again, ...step }) => {
  if (again) earnTalk(s, step.target, "vale");
  return reload(act(s, a =>
    !a.sleep && !a.guards && Object.entries(step).every(([key, value]) => a[key] === value)));
}, start);
const meal = s => s.log.findLast(e => e.verb === "eat").sharedWithIds;
const cue = s => firstLoafCue(s, "vale")?.label;

it("allows an ordinary supper or gift without starting a quarrel", () => {
  const s = run(greekStart(), bake);
  expect(cue(s)).toBe("Who will serve?");
  expect(run(s, [give(baker, bread)]).firstLoaf).toBeUndefined();
  expect(run(s, [supper]).firstLoaf).toBeUndefined();
  const offer = run(s, [talk(baker)]);
  expect(run(offer, [supper]).firstLoaf).not.toHaveProperty("block");
  const absent = structuredClone(s);
  absent.actors[elder].place = well;
  expect(run(absent, [talk(baker)]).firstLoaf).toBeUndefined();
});

it("separates each obstruction, the later refusal, testimony, belief and a real exchange", () => {
  const s = run(greekStart(), serve);
  expect(s.firstLoaf.phase).toBe("compete");
  expect(s.firstLoaf.contest).toBeUndefined();
  const refused = run(s, [talk(elder), again(elder)]);
  const { block, contest, refusal } = refused.firstLoaf;
  expect(block).toBeLessThan(contest);
  expect(contest).toBeLessThan(refusal);
  expect(refused.firstLoaf.report).toBeUndefined();
  expect(firstLoafFacts(refused, guest, id => id).join()).toContain("before");
  const heard = run(refused, [talk(guest), walk(well)]);
  expect(heard.firstLoaf.dissent).toBe(true);
  expect(heard.firstLoaf.exchange).toBeUndefined();
  const agreed = run(refused, [wait]);
  expect(firstLoafFacts(agreed, elder, id => id).join()).toContain("belief");
  expect(agreed.firstLoaf.report).toBeGreaterThan(refusal);
  expect(agreed.firstLoaf.exchange).toBeUndefined();
  const left = run(agreed, [walk(well)]);
  expect(left.firstLoaf.departure).toBeGreaterThan(agreed.firstLoaf.report);
  expect(left.firstLoaf.exchange).toBeGreaterThan(left.firstLoaf.departure);
  expect(left.items[bread].holder).toBe(elder);
  const late = run(agreed, Array(7).fill(wait));
  expect(late.firstLoaf.exchange).toBeUndefined();
  expect(cue(late)).toBeUndefined();
});

it("keeps a completed walk distinct from consent, even when the hosts help each other", () => {
  const s = run(greekStart(), [...quarrel, talk(guest), ...there]);
  expect(cue(s)).toBe("Ask about supper");
  expect(s.actors[elder].trust.vale).toBe(0);
  const withoutInvitation = run(s, back);
  expect(cue(withoutInvitation)).toBeUndefined();
  expect(withoutInvitation.actors[elder].trust.vale).toBe(0);
  const declined = run(withoutInvitation, [supper]);
  expect(declined.firstLoaf.joined).toBe(true);
  expect(meal(declined)).not.toContain(guest);
  expect(declined.firstLoaf.taught).toBeUndefined();
  const invited = run(s, [talk(guest)]);
  expect(cue(invited)).toBe("Walk back together");
  const homeAgain = run(invited, back);
  expect(invited.actors[elder].trust.vale).toBe(0);
  expect(homeAgain.actors[elder].trust.vale).toBe(1);
  expect(homeAgain.firstLoaf.repair).toBeGreaterThan(homeAgain.firstLoaf.refusal);
  expect(cue(homeAgain)).toBe("Share Bread");
  const blocked = run(homeAgain, [wait, wait, wait]);
  expect(cardPlay(blocked, [bread]).action).toBeNull();
  const stalled = playerQuestCards(blocked).find(q => q.ritual === "first-loaf");
  expect(questCaption(stalled)).toMatch(/Dione.*Ismene.*won't eat together/);
  expect(questCaption(stalled, false, null, id => id !== guest)).not.toContain("Ismene");
  expect(blocked.items[bread].holder).toBe("vale");
  const smaller = run(blocked, [walk(well), move(court), supper]);
  expect(meal(smaller)).toEqual(expect.arrayContaining([baker, elder]));
  expect(meal(smaller)).not.toContain(guest);
  expect(smaller.firstLoaf.taught).toBeUndefined();
  const ate = run(homeAgain, [supper]);
  expect(meal(ate)).toEqual(expect.arrayContaining([guest, baker, elder]));
  expect(ate.firstLoaf.practice).toBeUndefined();
  const left = run(ate, [walk(well)]);
  const missed = structuredClone(left);
  const walkEvent = missed.log.findLast(e => e.verb === "accompany");
  walkEvent.witnesses = walkEvent.witnesses.filter(id => id !== elder);
  expect(run(missed, another).actors[elder].place).not.toBe(well);
  const ready = run(left, another);
  expect(cue(ready)).toBe("Who will walk back?");
  const next = run(ready, [talk(elder), move(court), supper]);
  expect(next.firstLoaf).toMatchObject({
    practice: "welcome", copied: { by: "vale" }, taught: { by: elder, kind: "welcome" },
  });
  expect(next.firstLoaf.taught.seq).toBeGreaterThan(next.firstLoaf.copied.seq);
  expect(meal(next)).toContain(guest);
}, 15000);

it("lets the Elder fetch and feed Ismene while the guide leaves the next loaf untouched", () => {
  const first = run(greekStart(), [...quarrel, talk(guest), ...there, talk(guest), ...back, supper]);
  const cards = s => accomplishments(s, "vale").filter(e => e.memory?.id === "first-welcome");
  expect(cards(first)).toMatchObject([{ place: court, seq: first.firstLoaf.taught.seq }]);
  const fresh = run(first, [walk(well), take(water), move(court), talk(baker), give(baker, water)]);
  expect(fresh.actors[elder].place).toBe(well);
  expect(fresh.items[bread].holder).toBe(court);
  const dawn = reload(act(run(fresh, [wait]), a => a.sleep));
  expect(dawn.turn).toBe(DAY_TURNS);
  const ready = run(dawn, [move(well), move(stair), move(palace), move(home), wait, talk(guest), walk(palace), walk(stair), walk(well), wait]);
  expect(ready.log.find(e => e.seq === ready.firstLoaf.welcomed)).toMatchObject({
    actorId: elder, verb: "accompany", targetId: guest, accepted: true, destinationId: court,
  });
  expect(plan(ready, elder).action).toMatchObject(take(bread));
  for (const alter of [
    f => { f.firstLoaf.taught.seen = f.firstLoaf.taught.seen.filter(id => id !== elder); },
    f => { f.actors[elder].trust.vale = 0; },
    f => { f.actors[guest].trust[elder] = 0; },
  ]) {
    const s = structuredClone(ready);
    alter(s);
    expect(plan(s, elder).action).not.toMatchObject(take(bread));
  }
  const serving = run(ready, [move(court), wait]);
  expect(serving.items[bread].holder).toBe(elder);
  const together = run(serving, [wait]);
  expect(together.log.find(e => e.seq === together.firstLoaf.taught.seq)).toMatchObject({
    actorId: elder, verb: "eat", targetId: guest, itemId: bread, accepted: true,
  });
  expect(together.firstLoaf.copied).toEqual(first.firstLoaf.taught);
  expect(together.actors[guest].trust[elder]).toBe(serving.actors[guest].trust[elder] + 1);
  expect(together.usedUp).toContain(bread);
  const repeated = structuredClone(ready);
  repeated.firstLoaf.copied = repeated.firstLoaf.taught;
  repeated.firstLoaf.taught = { ...together.firstLoaf.taught, seq: ready.firstLoaf.welcomed };
  repeated.firstLoaf.practice = "welcome";
  expect(plan(reload(repeated), elder).action).toMatchObject(take(bread));
  const thirdDay = run(together, [move(well), ...Array(2 * DAY_TURNS - together.turn - 2).fill(wait), move(court)]);
  expect(thirdDay.firstLoaf.practice).toBe("welcome");
  expect(cards(thirdDay)).toEqual(cards(first));
  expect(privateView(thirdDay, "mara").actors.vale.arcMemory).toBeUndefined();
}, 20000);

it("requires a second witnessed exchange at the table after the earlier truce", () => {
  const s = run(greekStart(), [...quarrel, wait, ...there, talk(guest), ...back, supper]);
  expect(s.firstLoaf.repair).toBeGreaterThan(s.firstLoaf.exchange);
  expect(s.firstLoaf.taught.kind).toBe("welcome");
});

it("teaches the Elder to leave only a freshly baked loaf at the well and keeps the source private", () => {
  const lay = { kind: "drop", target: well, item: bread };
  const first = run(wantsCourt(), [...quarrel, wait, walk(well), move(court), talk(elder), lead(elder, well), lay]);
  expect(first.firstLoaf.taught.seen).toContain(elder);
  expect(run(first, [take(bread), lay]).firstLoaf.practice).toBeUndefined();
  const second = run(first, [take(bread), supper, ...another]);
  expect(cue(second)).toBe("Let the Elder offer");
  const copied = run(second, [give(elder, bread)]);
  expect(copied.firstLoaf).toMatchObject({ practice: "outside", copied: { by: "vale" }, taught: { by: elder } });
  expect(copied.items[bread].holder).toBe(well);
  const view = privateView(copied, "vale");
  expect(view.firstLoaf).toBeUndefined();
  expect(() => act(view, wait)).not.toThrow();
});

it("replays the walk and meal identically in the shared host bundle, including the projected cue", () => {
  const engine = currentSharedEngine();
  const both = req => {
    const local = dispatchShared(structuredClone(req));
    const remote = JSON.parse(engine.cardShared(JSON.stringify(req)));
    expect(remote.ok).toBe(true);
    expect(remote.world.firstLoaf).toEqual(local.world.firstLoaf);
    expect(remote.world.loafHint).toEqual(local.world.loafHint);
    expect(remote.world.revision).toBe(local.world.revision);
    return remote;
  };
  const seats = { actor: "vale", claimed: ["vale"], present: ["vale"] };
  let world = both({ op: "create", seed: 7, save: encodeSave(greekStart()), ...seats }).world;
  for (const { again, ...step } of [...quarrel, talk(guest), ...there, talk(guest), ...back, supper]) {
    if (again) earnTalk(world, step.target, "vale");
    const view = both({ op: "view", world, ...seats });
    expect(view.world.firstLoaf).toBeUndefined();
    expect(cue(view.world)).toEqual(cue(world));
    const action = view.actions.find(a => !a.sleep && !a.guards &&
      Object.entries(step).every(([key, value]) => a[key] === value));
    expect(action).toBeDefined();
    world = both({ op: "play", world, action, ...seats }).world;
  }
  expect(world.firstLoaf.taught.kind).toBe("welcome");
  expect(meal(world)).toContain(guest);
}, 30000);
