import { beforeAll, describe, expect, it } from "vitest";
import { cardPlay } from "../v2/card-game/cards.mjs";
import { seatActors } from "../v2/card-game/human-cast.mjs";
import { itemCopies } from "../v2/card-game/pack-registry.mjs";
import { legalActions, play, validateWorld } from "../v2/card-game/world.mjs";
import { AJAX, AJAX_GRAVE, ajaxCrossing } from "../v2/card-game/world/ajax-grave.mjs";
import { ajaxBuried } from "./helpers/greek-ajax.mjs";
import { act, lifeIn, reload } from "./helpers/play.mjs";

const FARE = "greek-jurors-pay", WATER = "greek-water-jar", BREAD = "greek-bread";
let burial;
function oldGrave() {
  const s = structuredClone(burial);
  delete s.ajaxGrave;
  return s;
}
function carry(s, item, actor) {
  s.items[item].holder = actor;
  s.usedUp = s.usedUp.filter((id) => id !== item);
}

describe("Ajax’s named grave", () => {
  beforeAll(() => { burial = ajaxBuried(); });
  lifeIn(false);

  it("accepts a drink and a loaf before the fare and records each mourner across reloads", () => {
    let s = reload(oldGrave());
    expect(ajaxCrossing(s)).toBeNull();
    s.sharedVersion = 1;
    seatActors(s, ["vale", "mara"], ["vale", "mara"]);
    s.actors.mara.place = AJAX_GRAVE;
    s.actors.mara.visited.push(AJAX_GRAVE);
    for (const [kind, actor] of [[WATER, "mara"], [BREAD, "vale"], [FARE, "vale"]]) {
      const item = itemCopies(kind).at(-1);
      carry(s, item, actor);
      s.playerActorId = actor;
      const { action } = cardPlay(s, [AJAX_GRAVE, item]);
      expect(action).toMatchObject({ kind: "drop", item, actor, ritual: "ajax", target: AJAX_GRAVE });
      s = reload(act(s, { key: action.key }, actor));
      expect(s.items[item].holder).not.toBe(actor);
      expect(s.items[item].holder).not.toBe(AJAX_GRAVE);
      carry(s, item, actor);
      expect(play(s, action, s.revision, actor).ok).toBe(false);
      expect(cardPlay(s, [item, AJAX_GRAVE]).action).toMatchObject({ kind: "drop", item });
      expect(cardPlay(s, [item, AJAX_GRAVE]).action.ritual).toBeUndefined();
      s = act(s, { kind: "drop", item }, actor);
    }
    expect(ajaxCrossing(s)).toEqual({ fareBy: "vale", boarded: false, waterBy: "mara", breadBy: "vale" });
    expect(s.actors[AJAX].fate.place).toBe(AJAX_GRAVE);
  });

  it("keeps ordinary drops until Ajax is buried here and rejects a seat with no fare", () => {
    const s = oldGrave();
    carry(s, FARE, "vale");
    for (const fate of [{ state: "shade", place: AJAX_GRAVE }, { state: "grave", place: "greek-ajax-household" }]) {
      s.actors[AJAX].fate = fate;
      expect(legalActions(s).some((action) => action.ritual === "ajax")).toBe(false);
    }
    const valid = oldGrave();
    valid.ajaxGrave = { fareBy: null, boarded: true, waterBy: null, breadBy: null };
    expect(() => validateWorld(valid)).toThrow();
  });
});
