import { expect, it } from "vitest";
import { graveMarks, renderGraveMarks } from "../v2/card-game/grave-remembrance.mjs";
import { AJAX, AJAX_GRAVE, DAYLIGHT_TURNS, packThings } from "../v2/card-game/rules.mjs";

const day = "./assets/greek-drama/repertoire-greek-ajax-grave.webp";
const night = "./assets/greek-drama/repertoire-greek-ajax-grave-night.webp";
const visible = () => false;
const grave = () => ({
  turn: 0,
  actors: {
    [AJAX]: { fate: { state: "grave", place: AJAX_GRAVE } },
    vale: { place: AJAX_GRAVE },
    mara: { place: AJAX_GRAVE },
  },
  ajaxGrave: { fareBy: "vale", waterBy: "mara", breadBy: null, boarded: false },
});

it("remembers only the current traveler's confirmed gifts on both grave paintings", () => {
  const s = grave();
  const marks = (art) => graveMarks(s, AJAX_GRAVE, art, visible).map(mark => mark.art);
  expect(marks(day)).toEqual([packThings["greek-jurors-pay"].art]);
  s.ajaxGrave.breadBy = "vale";
  s.ajaxGrave.boarded = true;
  s.turn = DAYLIGHT_TURNS;
  expect(marks(night)).toEqual([packThings["greek-jurors-pay"].art, packThings["greek-bread"].art]);
  s.playerActorId = "mara";
  expect(marks(night)).toEqual([packThings["greek-water-jar"].art]);
});

it("keeps covered cards, other rooms, alternate paintings and unfinished rites blank", () => {
  const s = grave();
  for (const closed of [AJAX_GRAVE, AJAX, "greek-jurors-pay"])
    expect(graveMarks(s, AJAX_GRAVE, day, id => id === closed)).toEqual([]);
  expect(graveMarks(s, AJAX_GRAVE, "custom.webp", visible)).toEqual([]);
  expect(graveMarks(s, "pond", day, visible)).toEqual([]);
  expect(graveMarks({ ...s, ajaxGrave: undefined }, AJAX_GRAVE, day, visible)).toEqual([]);
  s.actors.vale.place = "pond";
  expect(graveMarks(s, AJAX_GRAVE, day, visible)).toEqual([]);
  s.actors.vale.place = AJAX_GRAVE;
  s.actors[AJAX].fate.state = "shade";
  expect(graveMarks(s, AJAX_GRAVE, day, visible)).toEqual([]);
});

it("clears the remembered images from the existing stage when sight is withheld", () => {
  const values = new Map();
  const figures = {
    style: { setProperty: (k, v) => values.set(k, v), removeProperty: k => values.delete(k) },
    setAttribute: k => values.set(k, true), removeAttribute: k => values.delete(k),
    hasAttribute: k => values.has(k),
  };
  renderGraveMarks(figures, grave(), AJAX_GRAVE, day, visible);
  expect(values.get("--grave-marks")).toContain("frogs-object");
  expect(values.get("--grave-marks")).not.toContain("water-jar");
  renderGraveMarks(figures, null, AJAX_GRAVE, day, visible);
  expect(values.size).toBe(0);
});
