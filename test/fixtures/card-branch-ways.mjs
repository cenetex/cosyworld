import { createWorld, legalActions, play } from "../../v2/card-game/world.mjs";
import { findPerson } from "../helpers/find-person.mjs";

export const act = (w, kind, test = () => true) => {
  const action = legalActions(w, "vale").find((a) => a.kind === kind && !a.sleep && test(a));
  if (!action) throw new Error(`vale cannot ${kind}`);
  return play(w, action).state;
};
export const wait = (w) => act(w, "wait");
export const greek = (place = "greek-harbor") => {
  const w = createWorld({ packScopes: { "greek-drama": "full" } });
  w.crossings["pond-greek-harbor"].discovered = true;
  w.actors.vale.place = place;
  return w;
};
export const committed = (value) => {
  const w = wait(greek());
  w.packs["greek-drama"].flags["greek-helen-songs-heard"] = true;
  w.packs["greek-drama"].receipts["greek-helen-hear-two-songs"] = w.turn;
  const v = wait(w);
  v.packs["greek-drama"].choices["greek-helen-account"] = value;
  v.packs["greek-drama"].receipts[`greek-helen-${value}`] = v.turn;
  return wait(v);
};
export const witnessed = (value) => {
  const [at, subject] =
    value === "egypt" ? ["greek-harbor", "greek-shipmaster"] : ["greek-well", "greek-elder"];
  const w = act(greek("greek-argos-sanctuary"), "talk",
    (a) => a.target === "greek-story-aeschylus-suppliant-women-second");
  w.actors.vale.place = at;
  const after = act(findPerson(w, subject), "talk", (a) => a.target === subject);
  after.actors.vale.place = "greek-harbor";
  return wait(after);
};
