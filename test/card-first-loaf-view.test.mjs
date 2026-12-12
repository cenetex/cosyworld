import { expect, it } from "vitest";
import { questCaption, questLabel, questHeading } from "../v2/card-game/quest-card.mjs";
import { questSceneView } from "../v2/card-game/quest-screen.mjs";

const baker = "greek-baker", elder = "greek-elder", bread = "greek-bread", well = "greek-well";
const give = {
  actor: "vale", ritual: "first-loaf", owner: baker, model: elder,
  kind: "item", target: bread, step: { verb: "give", to: baker }, label: "Let Dione serve",
};
const lay = {
  actor: "vale", ritual: "first-loaf", owner: well,
  kind: "place", target: well, step: { verb: "lay", items: [bread] }, label: "Bread for the Well",
};
const known = () => true;

it("shows both hosts with one loaf and names the source on the accessible card", () => {
  const caption = questCaption(give);
  expect(questHeading(give)).toBe("First Loaf");
  expect(questLabel(give, true, caption)).toBe("First Loaf · Let Dione serve · from The Chorus Elder");
  expect(questSceneView({}, give, known)).toMatchObject({ actor: elder, target: bread, to: baker });
});

it("keeps a hidden source or recipient off the face and out of the caption", () => {
  const noSource = (id) => id !== elder, noBaker = (id) => id !== baker;
  expect(questCaption(give, false, null, noSource)).toBe(give.label);
  expect(questSceneView({}, give, noSource).actor).toBe("vale");
  expect(questCaption(give, false, null, noBaker)).not.toContain("Dione");
  expect(questSceneView({}, give, noBaker).toCovered).toBe(true);
});

it("shows bread at the well only once both cards are known", () => {
  const noBread = (id) => id !== bread;
  expect(questSceneView({}, lay, known)).toMatchObject({ here: well, target: bread, covered: false });
  expect(questSceneView({}, lay, noBread).covered).toBe(true);
  expect(questCaption(lay, false, null, noBread)).not.toContain("Bread");
  expect(questSceneView({}, lay, (id) => id !== well)).toMatchObject({ kind: "place", covered: true });
});
