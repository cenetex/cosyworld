import { describe, expect, it } from "vitest";
import { createWorld, expects, legalActions, plan, play, wantAPI } from "../v2/card-game/world.mjs";
import { tableQuest, tableQuests } from "../v2/card-game/quest-hand.mjs";
import { askerOf, pruneTalkQuests, questFor } from "../v2/card-game/talk-quest.mjs";
import { completionWords } from "../v2/card-game/quest-call.mjs";
import { revealed } from "../v2/card-game/want-talk.mjs";
import { holdQuest, levelReturnHome, newWant } from "../v2/card-game/want.mjs";
import { rankOf } from "../v2/card-game/level-tiers.mjs";
import { crownWant } from "../v2/card-game/world/office.mjs";
import { greekStart } from "./helpers/open-door.mjs";

const ISMENE = "greek-ismene";
const OEDIPUS = "greek-colonus-keeper";
const TOKEN = "greek-household-token";

describe("quest lifecycle contract", () => {
  it("reveals Ismene's crowning want once she holds the token and offers an escort quest", () => {
    const s = greekStart();
    s.items[TOKEN].holder = "vale";
    s.actors.vale.place = "greek-sanctuary";
    s.actors[ISMENE].place = "greek-sanctuary";
    const give = legalActions(s).find((a) => a.kind === "give" && a.item === TOKEN && a.target === ISMENE);
    const next = play(s, give).state;
    const want = next.actors[ISMENE].want;
    expect(want).toMatchObject({ kind: "item", target: TOKEN, step: { verb: "give", to: OEDIPUS } });
    expect(revealed(next, ISMENE, want)).toBe(true);
    const offer = questFor(next, ISMENE, want);
    expect(offer).toMatchObject({ kind: "person", target: ISMENE, step: { verb: "bring", to: OEDIPUS } });
    expect(askerOf(next, offer)).toBe(ISMENE);
    expect(tableQuest(next, "vale", ISMENE)).toBeTruthy();
    holdQuest(next, "vale", offer, `quest:from:${ISMENE}`);
    pruneTalkQuests(next, wantAPI(next));
    expect(next.actors.vale.want).toMatchObject({ kind: "person", target: ISMENE, step: { verb: "bring", to: OEDIPUS } });
  });

  it("lets a kingmaker deliver an office item and lets the claimant accept it", () => {
    const s = greekStart();
    s.items[TOKEN].holder = ISMENE;
    s.actors[ISMENE].want = crownWant(s, ISMENE);
    s.actors[ISMENE].place = "greek-cadmea-street";
    expect(plan(s, ISMENE).action).toMatchObject({ kind: "wait" });
    s.actors.vale.place = "greek-cadmea-street";
    s.actors[ISMENE].trust.vale = 1;
    const acc = legalActions(s).find((a) => a.kind === "accompany" && a.target === ISMENE && a.destination === "greek-oedipus-court");
    const after = play(s, acc).state;
    expect(after.actors[after.became?.[ISMENE] ?? ISMENE].place).toBe("greek-oedipus-court");

    s.actors[ISMENE].place = "greek-oedipus-court";
    const give = { kind: "give", actor: ISMENE, item: TOKEN, target: OEDIPUS };
    expect(expects(s, give)).toBe(true);
    expect(plan(s, ISMENE).action).toMatchObject({ kind: "give", item: TOKEN, target: OEDIPUS });

    const baker = greekStart();
    baker.items[TOKEN].holder = "greek-baker";
    baker.actors["greek-baker"].trust[OEDIPUS] = 2;
    baker.actors["greek-baker"].want = crownWant(baker, "greek-baker");
    baker.actors["greek-baker"].place = "greek-cadmea-street";
    expect(plan(baker, "greek-baker").action).toMatchObject({ kind: "move", target: "greek-oedipus-court" });
  });

  it("resolves Samael's talk immediately when accompanied to the Keeper, even with banked XP", () => {
    let s = createWorld({ seed: 11 });
    s.actors.vale.place = "pond";
    s.actors["solar-samael"].place = "pond";
    s.actors.keeper.place = "station";
    s.actors["solar-samael"].trust.vale = 3;
    s.actors["solar-samael"].level = rankOf(1);
    s.actors["solar-samael"].xp = 1;
    s.actors.vale.visited.push("solar-bell-court");
    s.packs["solar-temple"].met["solar-samael"] = 0;

    expect(levelReturnHome(s, "solar-samael")).toBe("solar-bell-court");
    const talk = legalActions(s).find((a) => a.kind === "talk" && a.target === "solar-samael");
    s = play(s, talk).state;
    const acc = legalActions(s).find(
      (a) => a.kind === "accompany" && a.target === "solar-samael" && a.destination === "station",
    );
    s = play(s, acc).state;

    expect(s.actors["solar-samael"].talked).toContain("keeper");
    expect(s.actors["solar-samael"].want?.target).not.toBe("keeper");
    const shown = tableQuests(s, "vale", ["keeper", "solar-samael"]).find((t) => t.id === "offer:solar-samael");
    expect(shown?.quest?.step?.verb).not.toBe("bring");
    expect(s.log.some((e) => e.text === "Vale brings Samael to The keeper.")).toBe(true);
  });

  it("words bring quests as bringing rather than talking", () => {
    expect(
      completionWords("vale", { kind: "person", target: "solar-samael", step: { verb: "bring", to: "keeper" } }, "solar-samael"),
    ).toBe("Vale brings Samael to The keeper.");
    expect(
      completionWords("vale", { kind: "person", target: "moth", step: { verb: "bring", at: "station" } }, "moth"),
    ).toBe("Vale brings Pip to Empty station.");
    expect(completionWords("solar-samael", newWant("person", "keeper", 0), "solar-samael")).toBe(
      "Samael and The keeper talk at last.",
    );
  });

  it("keeps revealed, questFor, and askerOf consistent across item, person, place, and connect wants", () => {
    const s = createWorld({ seed: 7 });
    const owner = "moth";
    s.actors[owner].place = "pond";
    s.actors.keeper.place = "station";
    s.items.lamp.holder = owner;
    const cases = [
      { want: { kind: "item", target: "lamp", step: { verb: "give", to: "keeper" } }, held: true, expectVerb: "bring", expectTo: "keeper" },
      { want: { kind: "item", target: "lamp", step: { verb: "bring", at: "station" } }, held: true, expectVerb: "bring", expectAt: "station" },
      { want: { kind: "item", target: "oil", step: { verb: "give", to: "keeper" } }, held: false, expectVerb: "give", expectTo: owner },
      { want: { kind: "person", target: "keeper", step: { verb: "talk" } }, held: false, expectVerb: "bring", expectTo: "keeper" },
      { want: { kind: "place", target: "station" }, held: false, expectVerb: "bring", expectAt: "station" },
    ];
    for (const c of cases) {
      s.actors[owner].want = { ...c.want, since: 0, refusals: 0 };
      expect(revealed(s, owner, s.actors[owner].want)).toBe(true);
      const offer = questFor(s, owner, s.actors[owner].want);
      expect(offer).toBeTruthy();
      expect(offer.step.verb).toBe(c.expectVerb);
      if (c.expectTo) expect(offer.step.to).toBe(c.expectTo);
      if (c.expectAt) expect(offer.step.at).toBe(c.expectAt);
      expect(askerOf(s, offer)).toBe(owner);
    }
    s.actors[owner].want = { kind: "item", target: "lamp", since: 0, refusals: 0 };
    expect(revealed(s, owner, s.actors[owner].want)).toBe(false);
  });
});
