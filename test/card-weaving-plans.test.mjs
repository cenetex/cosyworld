import { describe, expect, it } from "vitest";
import { usedUp, useUp } from "../v2/card-game/item-use.mjs";
import { packThings } from "../v2/card-game/pack-registry.mjs";
import { holdQuest, settleWeavingWants } from "../v2/card-game/want.mjs";
import { createWorld, decodeSave, encodeSave, legalActions, plan, play } from "../v2/card-game/world.mjs";
import { weavingWant } from "../v2/card-game/world/weaving-work.mjs";
import { expects } from "../v2/card-game/world/social.mjs";
import { dwellRule } from "../v2/card-game/world/dwell.mjs";

const LOOM = "greek-loom", WOOL = "greek-wool-fillets", STRING = "greek-bowstring";
const BOW = "greek-story-sophocles-philoctetes-object", STRUNG = "greek-strung-bow";
const PENELOPE = "greek-penelope", ODYSSEUS = "greek-odysseus";
const TRACHIS = "greek-trachis", PHERAE = "greek-pherae", PAGASAE = "greek-pagasae";

function start() {
  const state = createWorld({ seed: 17, packScopes: { "greek-drama": "full" } });
  state.crossings["pond-greek-harbor"].discovered = true;
  return state;
}
function wait(s) {
  const actor = "vale", action = legalActions(s, actor).find((a) => a.kind === "wait" && !a.sleep && !a.guards);
  const played = play(s, action);
  expect(played.ok, played.error).toBe(true);
  return played.state;
}

describe("resident weaving plans", () => {
  it.each(["greek-shelter-blanket", STRING, "willows-rope"])(
    "follows live custody of the Loom and Wool for %s",
    (output) => {
      const s = start(), maker = packThings[output].locked.by;
      useUp(s, output, packThings[output].holder);
      s.items[LOOM].holder = "vale";
      s.items[WOOL].holder = PHERAE;
      s.actors[maker].place = PAGASAE;
      s.actors[maker].want = null;
      settleWeavingWants(s);
      expect(s.actors[maker].want).toMatchObject({ kind: "item", target: LOOM });
      s.actors.vale.place = PAGASAE;
      settleWeavingWants(s);
      expect(s.actors[maker].want).toMatchObject({ kind: "item", target: WOOL });
      s.actors[maker].place = PHERAE;
      settleWeavingWants(s);
      expect(s.actors[maker].want).toMatchObject({ kind: "item", target: WOOL });
      s.items[WOOL].holder = maker;
      settleWeavingWants(s);
      expect(s.actors[maker].want).toMatchObject({ kind: "item", target: LOOM });
      s.usedUp = s.usedUp.filter((id) => id !== output);
      settleWeavingWants(s);
      expect(weavingWant(s.actors[maker].want)).toBe(false);
    },
  );

  it("keeps an anchored maker's story want while accepting delivery of the Loom", () => {
    const s = start(), rope = "willows-rope", maker = packThings[rope].locked.by;
    useUp(s, rope, packThings[rope].holder);
    settleWeavingWants(s);
    expect(s.actors[maker].want).toMatchObject({ kind: "item", target: "greek-heralds-wand" });
    expect(s.actors[maker].under).toBeUndefined();
    expect(expects(s, { kind: "give", actor: "vale", target: maker, item: LOOM })).toBe(true);
    s.items[LOOM].holder = maker;
    settleWeavingWants(s);
    expect(s.actors[maker].want).toMatchObject({ kind: "item", target: WOOL });
    expect(s.actors[maker].under).toMatchObject([{ kind: "item", target: "greek-heralds-wand" }]);
  });

  it("keeps a player's accepted story errand with the Loom already at the maker", () => {
    let s = start();
    const rope = "willows-rope", maker = packThings[rope].locked.by;
    const wand = "greek-heralds-wand", from = `quest:from:${maker}`;
    holdQuest(s, "vale", {
      kind: "item", target: wand, since: s.turn, refusals: 0, step: { verb: "give", to: maker },
    }, from);
    useUp(s, rope, packThings[rope].holder);
    s.items[LOOM].holder = maker;
    s = wait(s);
    expect(s.actors[maker].want).toMatchObject({ kind: "item", target: wand });
    expect(s.actors.vale.want).toMatchObject({ kind: "item", target: wand, from });
    expect(s.actors[maker].under).toBeUndefined();
  });

  it("leaves untouched Wool for a human at a working Loom", () => {
    let s = start();
    const field = "greek-cithaeron-shrine";
    s.actors.vale.place = field;
    s.actors[PENELOPE].place = field;
    s.items[LOOM].holder = field;
    s.items[WOOL].holder = field;
    s.items[WOOL].history = [];
    for (let turn = 0; turn < 2; turn++) s = wait(s);
    expect(s.items[WOOL].holder).toBe(field);
    expect(usedUp(s, STRING)).toBe(true);
    expect(legalActions(s, "vale")).toContainEqual(expect.objectContaining({ kind: "take", item: WOOL }));
  });

  it("lets the mobile weaver fetch Wool offstage and return to a Loom", () => {
    const previous = dwellRule.on;
    dwellRule.on = false;
    try {
      let s = start();
      s.actors[PENELOPE].place = TRACHIS;
      s.items[WOOL].holder = PHERAE;
      const xp = s.actors[PENELOPE].xp;
      settleWeavingWants(s);
      expect(plan(s, PENELOPE).action).toMatchObject({ kind: "move", target: PHERAE });
      for (let turn = 0; turn < 12 && usedUp(s, STRING); turn++) s = wait(s);
      expect(usedUp(s, STRING)).toBe(false);
      expect(s.items[STRING].holder).toBe(TRACHIS);
      expect(s.items[LOOM].holder).toBe(TRACHIS);
      expect(s.actors[PENELOPE].xp).toBe(xp);
      expect(decodeSave(encodeSave(s))).toEqual(s);
    } finally {
      dwellRule.on = previous;
    }
  });

  it("lets Odysseus supply the named maker then collect the finished Bowstring", () => {
    let s = start();
    s.actors[ODYSSEUS].place = PAGASAE;
    for (const id of [LOOM, WOOL, BOW]) s.items[id].holder = ODYSSEUS;
    settleWeavingWants(s);
    expect(s.actors[ODYSSEUS].want).toMatchObject({ kind: "person", target: PENELOPE });
    expect(plan(s, ODYSSEUS).action).toMatchObject({ kind: "give", target: PENELOPE });
    for (let turn = 0; turn < 22 && usedUp(s, STRUNG); turn++) s = wait(s);
    expect(s.items[LOOM].holder).toBe(PENELOPE);
    expect(usedUp(s, STRUNG)).toBe(false);
    expect(s.items[STRUNG].holder).toBe(ODYSSEUS);
    expect(weavingWant(s.actors[ODYSSEUS].want)).toBe(false);
  });
});
