import { describe, expect, it } from "vitest";
import { createWorld, encodeSave, decodeSave, legalActions, questOffers, validateWorld } from "../v2/card-game/world.mjs";
import { cardPlay, playLabel } from "../v2/card-game/cards.mjs";
import { fateCardIds } from "../v2/card-game/world/fate-cards.mjs";
import { tableHolder } from "../v2/card-game/mystery-view.mjs";
import { conditionMet } from "../v2/card-game/pack-rules.mjs";
import { hub, packDefinition, packPlaces, packThings } from "../v2/card-game/pack-registry.mjs";
import { packProblems } from "../v2/card-game/pack-schema.mjs";
import { settleForms } from "../v2/card-game/world/forms.mjs";
import { rankOf } from "../v2/card-game/level-tiers.mjs";
import { levelOf } from "../v2/card-game/want.mjs";
import { goalsOf } from "../v2/card-game/world/lock-goals.mjs";
import { inspectClosedCards, isLockedBox, lockCaption } from "../v2/card-game/locked-box.mjs";
import { buildPackGraph, LATCH_KINDS } from "../scripts/lib/level-graph.mjs";
import { narrativeContext } from "../v2/card-game/narrative.mjs";
import { applyDeathCurse } from "../v2/card-game/world/prophecy.mjs";
import { act, legal, lifeIn } from "./helpers/play.mjs";

const precinct = "greek-eleusis-lower-precinct", beyond = "greek-underworld";
const curse = "greek-doom-card", prophet = "greek-tiresias", ismene = "greek-ismene";
const pack = packDefinition("greek-drama");
const route = pack.routes.find((r) => r.from === precinct && r.to === beyond);
const opened = { kind: "box_opened", box: beyond };
const canEnter = (s, actor) => legalActions(s, actor).some((a) => a.kind === "move" && a.target === beyond);
const reload = (s) => decodeSave(encodeSave(s));
function world() {
  const s = createWorld({ opening: false, seed: 17, packScopes: { "greek-drama": "full" } });
  s.sharedVersion = 1;
  s.controlledActors = s.presentActors = s.heldActors = ["vale", "mara"];
  s.items["greek-household-token"].holder = "greek-colonus-keeper";
  settleForms(s, () => {});
  s.actors[prophet].level = rankOf(6);
  for (const id of ["vale", "mara", prophet]) {
    s.actors[id].place = precinct;
    s.actors[id].visited = [...new Set([...s.actors[id].visited, precinct])];
  }
  Object.assign(s.actors[prophet].trust, { vale: 3, mara: 3 });
  s.packs[pack.id].met[prophet] = s.turn;
  validateWorld(s);
  return s;
}
const acceptAtDoor = (s) => act(s, { key: cardPlay(s, [beyond]).action.key });

describe("the Underworld door opens once for the whole world", () => {
  lifeIn(false);

  it("starts locked for both travelers and keeps the doom card off Tiresias's ordinary item actions", () => {
    const s = reload(world());
    expect(conditionMet(s, opened, null)).toBe(false);
    expect(goalsOf(s, pack.id, route.travelerRequires, "vale"))
      .toEqual([{ kind: "item", target: curse }]);
    for (const id of ["vale", "mara"]) expect(canEnter(s, id)).toBe(false);
    expect(isLockedBox(s, beyond)).toBe(true);
    expect(legalActions(s, "vale").some((a) => a.item === curse || a.receive === curse)).toBe(false);
    expect(legalActions(s, prophet).some((a) => a.item === curse || a.receive === curse)).toBe(false);
  });

  it("applies Death and opens access to the other traveler only when accepted at the Underworld door", () => {
    const s = acceptAtDoor(world());
    expect(s.items[curse].holder).toBe(prophet);
    expect(s.actors.vale.doom).toMatchObject({ by: prophet, card: curse, turn: s.turn });
    expect(s.actors.vale.fateCards.death).toBe(s.turn);
    expect(s.opened[beyond]).toEqual(["vale"]);
    expect(conditionMet(s, opened, null)).toBe(true);
    expect(s.actors.mara.doom).toBeUndefined();
    for (const id of ["vale", "mara"]) expect(canEnter(s, id)).toBe(true);
  });

  it("puts the speaker's star first when they talk to Tiresias in a world full of omens", () => {
    const s = acceptAtDoor(world());
    for (const id of ["greek-baker", "greek-creon", "greek-ajax", "greek-theban-guard", "greek-market-neighbor", "greek-elder"])
      applyDeathCurse(s, id, prophet);
    const talk = legal(s, { kind: "talk", target: prophet });
    const context = narrativeContext(act(s, { key: talk.key }), talk);
    const reading = context.entities.find((e) => e.id === prophet).facts.filter((fact) => fact.startsWith("I hear the "));
    expect(reading[0]).toBe("I hear the Lamp. I know Vale will die at the fourth dusk.");
    expect(reading).toHaveLength(5);
  });

  it("offers the Death Curse on the Lower Precinct door even before Ismene becomes Tiresias and opens the gate for the world", () => {
    const s = createWorld({ opening: false, seed: 17, packScopes: { "greek-drama": "full" } });
    s.sharedVersion = 1;
    s.controlledActors = s.presentActors = s.heldActors = ["vale", "mara"];
    for (const id of ["vale", "mara"]) {
      s.actors[id].place = precinct;
      s.actors[id].visited = [...new Set([...s.actors[id].visited, precinct])];
    }
    expect(questOffers(s)).toEqual([]);
    expect(lockCaption(s, beyond, () => false)).toBe("Take the Death Curse");
    const closed = inspectClosedCards(s, [beyond], null, () => false, () => false);
    expect(closed).toMatchObject({ id: beyond, curse, fate: "death", text: "Take the Death Curse", status: "Curse" });
    expect(tableHolder(s, beyond)).toBeNull();
    expect(playLabel(closed.accept)).toBe("Take the Death Curse");
    const door = cardPlay(s, [beyond]);
    expect(playLabel(door.action)).toBe("Take the Death Curse");
    const next = reload(act(s, { key: door.action.key }));
    expect(next.items[curse].holder).toBe(prophet);
    expect(next.actors.vale.doom).toMatchObject({ by: prophet, card: curse });
    expect(next.actors.vale.fateCards.death).toBe(next.turn);
    expect(fateCardIds(next, "vale")).toEqual(["fate:vale:death"]);
    expect(next.opened[beyond]).toEqual(["vale"]);
    for (const id of ["vale", "mara"]) expect(canEnter(next, id)).toBe(true);
    expect(cardPlay(next, [beyond]).action).toMatchObject({ kind: "move", target: beyond });
  });

  it("offers the Death Curse on the door itself, with Tiresias far away", () => {
    const s = world();
    s.actors[prophet].place = "greek-fates-terrace";
    expect(questOffers(s)).toEqual([]);
    const door = cardPlay(s, [beyond]);
    expect(playLabel(door.action)).toBe("Take the Death Curse");
    const next = reload(act(s, { key: door.action.key }));
    expect(next.items[curse].holder).toBe(prophet);
    expect(next.actors.vale.doom).toMatchObject({ by: prophet, card: curse });
    expect(next.actors.vale.fateCards.death).toBe(next.turn);
    expect(fateCardIds(next, "vale")).toEqual(["fate:vale:death"]);
    expect(next.opened[beyond]).toEqual(["vale"]);
    for (const id of ["vale", "mara"]) expect(canEnter(next, id)).toBe(true);
    expect(cardPlay(next, [beyond]).action).toMatchObject({ kind: "move", target: beyond });
  });

  it("still lets a traveler accept the Death lacquer card at the door when hands are full", () => {
    const s = world();
    for (const id of Object.keys(s.items).filter((id) => id !== curse && s.items[id].holder !== "vale").slice(0, 3))
      s.items[id].holder = "vale";
    const door = cardPlay(s, [beyond]);
    expect(playLabel(door.action)).toBe("Take the Death Curse");
    const next = reload(act(s, { key: door.action.key }));
    expect(next.items[curse].holder).toBe(prophet);
    expect(next.actors.vale.fateCards.death).toBe(next.turn);
    expect(next.opened[beyond]).toEqual(["vale"]);
  });

  it("stays open across both travelers entering and reloading", () => {
    let s = reload(acceptAtDoor(world()));
    expect(s.opened[beyond]).toEqual(["vale"]);
    expect(goalsOf(s, pack.id, route.travelerRequires, "mara")).toEqual([]);
    for (const id of ["vale", "mara"]) {
      expect(canEnter(s, id)).toBe(true);
      s = act(s, { kind: "move", target: beyond }, id);
      expect(s.actors[id].place).toBe(beyond);
    }
    expect(reload(s).opened[beyond]).toEqual(["vale"]);
  });

  it("keeps the latch when Tiresias rises to his next level", () => {
    let s = acceptAtDoor(world());
    s.actors[prophet].level = rankOf(levelOf(s, prophet) + 1);
    s = act(s, { kind: "wait" });
    expect(s.items[curse].holder).toBe(prophet);
    expect(reload(s).opened[beyond]).toEqual(["vale"]);
    for (const id of ["vale", "mara"]) expect(canEnter(s, id)).toBe(true);
  });

  it("validates a box reference and rejects missing references and extra fields", () => {
    const candidate = structuredClone(pack);
    const door = candidate.routes.find((r) => r.from === precinct && r.to === beyond);
    const problems = (condition) => {
      door.travelerRequires = [condition];
      return packProblems(candidate, hub, Object.keys(packPlaces), Object.keys(packThings))
        .filter((p) => p.includes("closed condition vocabulary"));
    };
    expect(problems(opened)).toEqual([]);
    expect(problems({ ...opened, box: "missing-door" })).not.toEqual([]);
    expect(problems({ ...opened, actor: "vale" })).not.toEqual([]);
  });

  it("models the permanent record separately from the live card custody in maps", () => {
    const graph = buildPackGraph(pack, hub);
    const gate = graph.mission.gates.find((g) => g.id === `route:${precinct}>${beyond}`);
    expect(LATCH_KINDS).toContain("box_opened");
    expect(gate.latch).toContain(`box_opened(box=${beyond})`);
    expect(gate.live).toContain(`holding(item=${curse},role=actor)`);
    expect(gate.words).toContain("has been opened in this world");
  });
});
