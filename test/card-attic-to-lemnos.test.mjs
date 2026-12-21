import { expect, it } from "vitest";
import { createWorld, holdChoice, legalActions, play } from "../v2/card-game/world.mjs";
import { knowsLane } from "../v2/card-game/pack-transport.mjs";
import { createQuestTable, previewRequest } from "../v2/card-game/quest-hand.mjs";
import { pickedQuestAction } from "../v2/card-game/quest-action.mjs";
import { trailNeedsDaylight } from "./helpers/greek-travel.mjs";
import { reload } from "./helpers/play.mjs";

it("travels from the Attic via both ships to Lemnos, reloading after each play", () => {
  let s = createWorld({ opening: true, seed: 17 });
  const table = createQuestTable(text => text);
  const hold = item => holdChoice(s, "vale", { item, revision: s.revision });
  function commit(action) {
    const result = play(s, action);
    expect(result.ok, result.error).toBe(true);
    s = reload(result.state);
  }
  function reveal(owner) {
    const card = table(s, "vale", [owner]).find(entry => entry.owner === owner && !entry.quest);
    expect(card, owner).toBeDefined();
    const quest = previewRequest(card, "vale").quest;
    commit(pickedQuestAction(quest, legalActions(s)).action);
  }
  function act(kind, target = null, item = null) {
    const action = legalActions(s).find(a => kind === "sleep" ? a.sleep :
      a.kind === kind && (!target || a.target === target) && a.item === item && !a.sleep && !a.guards);
    expect(action, `${s.actors.vale.place}: ${kind} ${target ?? item}`).toBeDefined();
    commit(action);
  }
  function walk(...stops) {
    for (const stop of stops) {
      const target = "greek-" + stop;
      if (trailNeedsDaylight(s, target)) {
        act("wait");
        act("sleep");
      }
      act("move", target);
    }
  }

  hold(null);
  act("move", "pond");
  hold("lamp");
  reveal("moth");
  act("give", "moth", "lamp");
  act("ask", "moth", "cloth");
  act("ask", "moth", "lamp");
  hold("lamp");
  act("move", "station");
  act("move", "pond");
  hold("cloth");
  act("drop", null, "lamp");
  walk("ship");
  act("course", "greek-harbor");
  act("wait");
  walk("harbor");
  reveal("greek-shipmaster");
  expect(knowsLane(s, "vale", "greek-harbor", "greek-piraeus")).toBe(false);
  reveal("greek-shipmaster");
  expect(knowsLane(s, "vale", "greek-harbor", "greek-piraeus")).toBe(true);
  expect(knowsLane(s, "mara", "greek-harbor", "greek-piraeus")).toBe(false);
  expect(s.knowledge.known.vale["lane:greek-harbor>greek-piraeus"].teller).toBe("greek-shipmaster");

  walk("road-thebes", "courtyard");
  act("take", null, "greek-wine-skin");
  walk("gate");
  act("give", "greek-guard", "greek-wine-skin");
  for (let i = 0; i < 9 && !legalActions(s).some(a => a.kind === "move" && a.target === "greek-battlefield"); i++)
    act("wait");
  walk("battlefield", "cithaeron", "cithaeron-shrine", "road-cithaeron-eleusis", "eleusis", "road-athens-eleusis",
    "athens", "civic-avenue", "road-sacred-way", "delphi", "oeta", "trachis", "pherae", "pagasae");
  act("talk", "greek-pagasae-pilot");
  walk("scylla");
  act("course", "greek-lemnos");
  act("wait");
  walk("lemnos");
  expect(s.actors.vale.place).toBe("greek-lemnos");
  expect(s.transports["greek-scylla"].dock).toBe("greek-lemnos");
});
