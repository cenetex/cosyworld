import { expect, it } from "vitest";
import { createWorld, holdChoice, legalActions, play } from "../v2/card-game/world.mjs";
import { learnTold } from "../v2/card-game/quest-learn.mjs";
import { knowsFact } from "../v2/card-game/knowledge.mjs";
import { packPeople } from "../v2/card-game/pack-registry.mjs";
import { dispatchShared } from "../v2/card-game/shared-world.mjs";
import { plan } from "../v2/card-game/world/plan.mjs";
import { withPlanRanker } from "../v2/card-game/world/ranker.mjs";
import { act, reload } from "./helpers/play.mjs";

const lamp = "quest:moth:lamp";
const tell = (w, target, factId) => legalActions(w).find(a => a.kind === "talk" && a.target === target && a.factId === factId);

function arrived() {
  let s = createWorld({ seed: 5, opening: true });
  holdChoice(s, "vale", { item: null, revision: s.revision });
  s = act(s, { kind: "move", target: "pond" });
  s = act(s, { kind: "talk", target: "moth" });
  return act(s, { kind: "move", target: "station" });
}

it("tells the Keeper exactly Pip’s learned request, retaining the source and both memories", () => {
  const s = arrived();
  const action = tell(s, "keeper", lamp);
  expect(action).toMatchObject({ cards: [lamp, "keeper"], questOwner: "moth" });
  expect(tell(s, "keeper", undefined)).toBeDefined();
  expect(tell(s, "moth", lamp)).toBeUndefined();
  const after = reload(act(s, { key: action.key }));
  expect(after.knowledge.known.keeper[lamp]).toMatchObject({ kind: "heard", teller: "vale" });
  expect(after.knowledge.known.vale[lamp].teller).toBe("moth");
  expect(knowsFact(after, "vale", "quest:keeper:pond")).toBe(false);
  expect(after.log.filter(e => e.disclosedFactId === lamp)).toMatchObject([
    { actorId: "vale", targetId: "keeper", text: "Pip wants the lit Lamp.", witnesses: ["vale", "keeper"] },
  ]);
  expect(tell(after, "keeper", lamp)).toBeUndefined();
  expect(play(after, action).ok).toBe(false);
  s.actors.moth.want.lit = false;
  expect(play(s, action).ok).toBe(false);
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
    expect(tell(s, "keeper", id)).toBeUndefined();
    learnTold(s, owner, "vale");
    expect(tell(s, "keeper", id)).toBeUndefined();
    s.actors[owner].trust.keeper = 1;
    expect(tell(s, "keeper", id)).toBeDefined();
    s.actors[owner].want = null;
    expect(tell(s, "keeper", id)).toBeUndefined();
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
    const action = actions.find(a => a.target === target && a.factId === lamp);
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
  const result = reload(act(s, { key: tell(s, "keeper", "quest:moth:cloth").key }));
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
  const after = reload(act(s, { key: tell(s, "keeper", lamp).key }));
  const keeper = after.actors.keeper;
  keeper.trust.vale = 2;
  keeper.want = null;
  keeper.content = true;
  after.actors.moth.place = keeper.place;
  after.items.lamp.holder = "keeper";
  const trade = withPlanRanker(null, () => plan(after, "keeper").action);
  expect(trade).toMatchObject({ kind: "trade", target: "moth", item: "lamp", receive: "cloth" });
});
