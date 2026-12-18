import { expect, it } from "vitest";
import { createWorld, holdChoice, legalActions, play } from "../v2/card-game/world.mjs";
import { learnTold } from "../v2/card-game/quest-learn.mjs";
import { knowsFact } from "../v2/card-game/knowledge.mjs";
import { packPeople } from "../v2/card-game/pack-registry.mjs";
import { dispatchShared } from "../v2/card-game/shared-world.mjs";
import { shareRequests } from "../v2/card-game/world/talk-knowledge.mjs";
import { plan } from "../v2/card-game/world/plan.mjs";
import { withPlanRanker } from "../v2/card-game/world/ranker.mjs";
import { act, reload } from "./helpers/play.mjs";
import { earnTalk } from "../v2/card-game/conversation.mjs";

const lamp = "quest:moth:lamp";
const talk = (w, target) => act(w, { kind: "talk", target });

function arrived() {
  let s = createWorld({ seed: 5, opening: true });
  holdChoice(s, "vale", { item: null, revision: s.revision });
  s = act(s, { kind: "move", target: "pond" });
  s = act(s, { kind: "talk", target: "moth" });
  return act(s, { kind: "move", target: "station" });
}

it("tells the Keeper exactly Pip’s learned request, retaining the source and both memories", () => {
  const s = arrived();
  const actions = legalActions(s).filter(a => a.kind === "talk" && a.target === "keeper");
  expect(actions).toHaveLength(1);
  expect(actions[0].cards).toEqual(["keeper"]);
  expect(play(s, { key: actions[0].key + ":" + lamp }).ok).toBe(false);
  const after = reload(talk(s, "keeper"));
  expect(after.knowledge.known.keeper[lamp]).toMatchObject({ kind: "heard", teller: "vale" });
  expect(after.knowledge.known.vale[lamp].teller).toBe("moth");
  expect(knowsFact(after, "vale", "quest:keeper:pond")).toBe(true);
  const relayed = (w) => (w.log.findLast(e => e.verb === "talk").exchanged ?? [])
    .filter(e => e.from === "vale" && e.to === "keeper").flatMap(e => e.cards).filter(c => c.factId === lamp);
  expect(relayed(after)).toEqual([{ kind: "want", id: "lamp", owner: "moth", targetKind: "item", factId: lamp, fresh: true }]);
  expect(after.log.some(e => e.disclosedFactId === lamp || e.kind === "dialogue" && !e.generated)).toBe(false);
  expect(after.knowledge.pending.some(p => p.factId === lamp)).toBe(false);
  earnTalk(after, "keeper", "vale");
  const again = talk(after, "keeper");
  expect(relayed(again)).toEqual([]);
  expect(again.knowledge.known.keeper[lamp]).toEqual(after.knowledge.known.keeper[lamp]);
  s.actors.moth.want.lit = false;
  expect(knowsFact(talk(s, "keeper"), "keeper", lamp)).toBe(false);
});

it("only relays an active quest to someone its owner trusts enough", () => {
  const s = arrived();
  const owner = "greek-ismene", person = packPeople[owner];
  const { want, wants } = person;
  try {
    delete person.wants;
    person.want = { kind: "item", target: "lamp", minTrust: 1 };
    s.actors[owner].want = { kind: "item", target: "lamp", since: s.turn, refusals: 0 };
    s.actors[owner].trust.vale = 1;
    s.actors[owner].trust.keeper = 0;
    const id = "quest:greek-ismene:lamp";
    expect(knowsFact(talk(s, "keeper"), "keeper", id)).toBe(false);
    learnTold(s, owner, "vale");
    expect(knowsFact(talk(s, "keeper"), "keeper", id)).toBe(false);
    s.actors[owner].trust.keeper = 1;
    expect(knowsFact(talk(s, "keeper"), "keeper", id)).toBe(true);
    s.actors[owner].want = null;
    expect(knowsFact(talk(s, "keeper"), "keeper", id)).toBe(false);
  } finally {
    person.want = want;
    if (wants !== undefined) person.wants = wants;
  }
});

it("lets another player hear and repeat a quest through the shared rules", () => {
  const players = ["vale", "mara"];
  const seats = { claimed: players, present: players };
  let { world } = dispatchShared({ op: "create", ...seats });
  for (const id of [...players, "keeper"]) world.actors[id].place = "station";
  world.actors.moth.place = "pond";
  learnTold(world, "moth", "vale");
  for (const [actor, target] of [["vale", "mara"], ["mara", "keeper"]]) {
    const { actions } = dispatchShared({ op: "view", world, actor, ...seats });
    const action = actions.find(a => a.kind === "talk" && a.target === target);
    expect(action).toBeDefined();
    const request = { op: "play", world, actor, action: action.key, revision: world.revision, ...seats };
    const result = dispatchShared(request);
    expect(result.ok, result.error).toBe(true);
    world = result.world;
    expect(dispatchShared({ ...request, world }).ok).toBe(false);
    expect(world.knowledge.known[target][lamp].teller).toBe(actor);
    expect(world.knowledge.facts[lamp].source.actorId).toBe("moth");
    if (target === "mara") expect(world.actors.mara.recall).toContain(lamp);
  }
});

it("lets an idle resident pursue a trusted report without replacing its own wants", () => {
  const s = createWorld({ opening: false, seed: 5 });
  const keeper = s.actors.keeper;
  keeper.place = s.actors.vale.place = "station";
  keeper.want = null;
  keeper.content = true;
  keeper.trust.vale = 2;
  keeper.trust.moth = 3;
  s.actors.moth.place = "pond";
  s.actors.moth.want = { kind: "item", target: "cloth", since: 0, refusals: 0 };
  s.items.cloth.holder = "station";
  learnTold(s, "moth", "vale");
  const result = reload(talk(s, "keeper"));
  delete result.actors.keeper.attend;
  const choice = () => withPlanRanker(null, () => plan(result, "keeper").action);
  expect(result.actors.keeper.want).toBeNull();
  expect(choice()).toMatchObject({ kind: "take", item: "cloth" });
  result.actors.keeper.trust.vale = 0;
  expect(choice().kind).toBe("wait");
  result.actors.keeper.trust.vale = 2;
  result.actors.moth.want = null;
  expect(choice().kind).toBe("wait");
});

it("lets a trusted listener seek the offered payment instead of making a gift", () => {
  const s = arrived();
  const after = reload(talk(s, "keeper"));
  const keeper = after.actors.keeper;
  keeper.trust.vale = 2;
  keeper.want = null;
  keeper.content = true;
  after.actors.moth.place = keeper.place;
  after.items.lamp.holder = "keeper";
  const trade = withPlanRanker(null, () => plan(after, "keeper").action);
  expect(trade).toMatchObject({ kind: "trade", target: "moth", item: "lamp", receive: "cloth" });
});

it("carries the request to a different room on the next conversation, never to bystanders", () => {
  const s = createWorld();
  s.actors.keeper.place = s.actors.moth.place = "pond";
  s.items.lamp.holder = "vale";
  for (const id of ["vale", "mara"]) s.actors[id].place = "station";
  const converse = (a,b) => shareRequests(s, a, b, { seq: ++s.eventSeq, turn: s.turn });
  converse("keeper", "moth");
  expect(s.knowledge.known.keeper[lamp].teller).toBe("moth");
  s.actors.keeper.place = "station";
  converse("keeper", "vale");
  expect(knowsFact(s, "vale", lamp)).toBe(false);
  s.turn++;
  converse("keeper", "vale");
  expect(s.knowledge.known.vale[lamp].teller).toBe("keeper");
  expect(knowsFact(s, "mara", lamp)).toBe(false);
});

it("starts with the request the listener can already fill, then shares the next one", () => {
  const s = arrived();
  s.items.bell.holder = "keeper";
  const owner = "greek-ismene";
  s.actors[owner].want = { kind: "item", target: "bell", since: s.turn, refusals: 0 };
  s.actors[owner].trust.vale = s.actors[owner].trust.keeper = 3;
  learnTold(s, owner, "vale");
  const result = talk(s, "keeper");
  expect(knowsFact(result, "keeper", "quest:greek-ismene:bell")).toBe(true);
  expect(knowsFact(result, "keeper", lamp)).toBe(false);
  expect(knowsFact(talk(result, "keeper"), "keeper", lamp)).toBe(true);
});
