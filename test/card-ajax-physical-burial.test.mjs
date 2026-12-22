import { describe, expect, it } from "vitest";
import { availableCards, cardPlay, playLabel } from "../v2/card-game/cards.mjs";
import { seatActors } from "../v2/card-game/human-cast.mjs";
import { entityActive } from "../v2/card-game/pack-registry.mjs";
import { decodeSave, legalActions, play } from "../v2/card-game/world.mjs";
import { AJAX, AJAX_GRAVE, ajaxCrossing } from "../v2/card-game/world/ajax-grave.mjs";
import { ajaxGrave } from "./helpers/greek-ajax.mjs";
import { greekStart } from "./helpers/open-door.mjs";
import { act, lifeFor, lifeIn, reload } from "./helpers/play.mjs";

const pack = "greek-drama", camp = "greek-greek-camp", lane = "greek-trojan-camp-lane";
const tent = "greek-ajax-household", tools = "greek-ajax-tools", linen = "greek-shelter-blanket";
const burial = (s) => legalActions(s).find((a) => a.kind === "bury" && a.target === AJAX);

function reachGrave() {
  let s = greekStart();
  s.actors.vale.place = "greek-harbor";
  s = act(s, { kind: "talk", target: "greek-shipmaster" });
  s.actors.vale.place = camp;
  s.actors.vale.visited.push(camp);
  s.items[linen].holder = "vale";
  s.usedUp = s.usedUp.filter((id) => id !== linen);
  expect(entityActive(s, AJAX)).toBe(true);
  s.actors[AJAX].doom = { by: AJAX, turn: 0, remaining: 0 };
  s = act(s, { kind: "take", item: tools });
  expect(s.actors[AJAX].fate).toMatchObject({ state: "shade", place: tent });
  for (const target of ["greek-road-ditch-path", lane, AJAX_GRAVE]) s = act(s, { kind: "move", target });
  return s;
}

describe("the physical burial at Troy", () => {
  lifeIn(false);

  it("reaches the body by day without testimony, buries it, and leaves Ajax ready for offerings", () => {
    let s = reachGrave();
    expect(availableCards(s)).toContain(AJAX);
    s = act(s, { kind: "drop", item: tools, target: AJAX_GRAVE });
    const { action } = cardPlay(s, [AJAX]);
    expect(action).toMatchObject({ kind: "bury", target: AJAX, choiceId: "greek-ajax-bury" });
    expect(playLabel(action, s)).toBe("Bury");
    s = reload(act(s, { key: action.key }));
    expect(s.actors[AJAX].fate).toMatchObject({ state: "grave", place: AJAX_GRAVE });
    expect(s.usedUp).toContain(linen);
    expect(s.items[tools].holder).toBe(AJAX_GRAVE);
    expect(s.packs[pack].choices["greek-ajax-ending"]).toBeUndefined();
    expect(s.packs[pack].flags["greek-ajax-buried"]).toBe(true);
    expect(ajaxCrossing(s)).toEqual({ fareBy: null, boarded: false, waterBy: null, breadBy: null });
    expect(play(s, action, s.revision).ok).toBe(false);
  });

  it("leaves other mourners’ materials in their hands and makes Wait a plain wait", () => {
    let s = reachGrave();
    s.sharedVersion = 1;
    seatActors(s, ["vale", "mara"], ["vale", "mara"]);
    s.actors.mara.place = AJAX_GRAVE;
    s.items[linen].holder = "mara";
    expect(burial(s)).toBeUndefined();
    s = act(s, { kind: "drop", item: linen }, "mara");
    s = act(s, { kind: "wait" });
    expect(s.actors[AJAX].fate.state).toBe("shade");
    for (const id of ["prepare-grave", "lay-cloth", "bury"])
      expect(s.packs[pack].receipts[`greek-ajax-${id}`]).toBeUndefined();
    expect(burial(s)?.choiceId).toBe("greek-ajax-bury");
    s.items[tools].holder = "mara";
    expect(burial(s)).toBeUndefined();
  });

  it("retains old preparation receipts and moves a legacy household grave to its named site", () => {
    lifeFor(true);
    const s = ajaxGrave("appeal", false);
    lifeFor(false);
    const state = s.packs[pack];
    state.revision = 116;
    state.flags["greek-ajax-grave-prepared"] = true;
    state.receipts["greek-ajax-prepare-grave"] = s.turn;
    const resumed = decodeSave(JSON.stringify(s));
    expect(resumed.packs[pack].receipts["greek-ajax-prepare-grave"]).toBe(s.turn);
    const action = burial(resumed);
    expect(action?.choiceId).toBe("greek-ajax-bury");
    const buried = act(resumed, { key: action.key });
    expect(buried.actors[AJAX].fate.state).toBe("grave");
    expect(buried.packs[pack].choices["greek-ajax-ending"]).toBeUndefined();
    s.actors[AJAX].place = tent;
    Object.assign(s.actors[AJAX].fate, { state: "grave", place: tent, home: tent, buriedAt: s.turn });
    const old = decodeSave(JSON.stringify(s));
    expect(old.actors[AJAX].fate).toMatchObject({ state: "grave", place: AJAX_GRAVE, buriedAt: s.turn });
    expect(ajaxCrossing(old)).toBeNull();
  });
});
