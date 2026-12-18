import { describe, expect, it } from "vitest";
import { FARE, LANDING } from "../v2/card-game/world/aether.mjs";
import { greekStart } from "./helpers/open-door.mjs";
import { act, lifeIn, reload } from "./helpers/play.mjs";
import { earnTalk } from "../v2/card-game/conversation.mjs";
import { talkCard } from "../v2/card-game/rules.mjs";

const poet = "greek-story-aristophanes-frogs-first";
const chorus = "greek-chorus-of-the-dead";
const talk = (s) => act(s, { kind: "talk", target: poet });
const voyage = (s, phase) => act(s, { kind: "expedition", phase });
const drama = (s) => s.packs["greek-drama"];
const returnTrip = (s) => voyage(voyage(s, "retreat"), "return-ferry");

describe("the chorus of the dead", () => {
  lifeIn(false);

  it("rewards both fields on the return trip without deciding the poets’ contest", () => {
    let s = greekStart();
    s.actors.vale.place = LANDING;
    s.actors.vale.visited.push(LANDING);
    s.items[FARE].holder = "vale";
    s = talk(s);
    expect(drama(s).flags["greek-story-aristophanes-frogs-heard"]).toBe(true);
    s = voyage(voyage(s, "pay-ferry"), "enter-aether");
    s = reload(voyage(s, "descend"));
    const early = returnTrip(s);
    earnTalk(early, poet, "vale");
    expect(drama(talk(early)).receipts[chorus]).toBeUndefined();

    s = returnTrip(voyage(s, "descend"));
    expect(talkCard(s, "vale", poet)).toMatchObject({ state: "open", story: true });
    s = reload(talk(s));
    const completed = drama(s).receipts[chorus];
    expect(completed).toBeDefined();
    expect(s.actors[poet].trust.vale).toBeGreaterThanOrEqual(2);
    expect(drama(s).choices["greek-story-aristophanes-frogs-outcome"]).toBeUndefined();
    earnTalk(s, poet, "vale");
    expect(drama(talk(s)).receipts[chorus]).toBe(completed);
  });
});
