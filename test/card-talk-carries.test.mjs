import { tarotFocusOn } from "../v2/card-game/world/tarot-stories.mjs";
import "./helpers/still-cast.mjs";
import { describe, expect, it } from "vitest";
import {
  addLog, createWorld, decodeSave, encodeSave,
  legalActions,
  play,
  residentOffer,
  validateWorld,
} from "../v2/card-game/world.mjs";
import { earnTalk } from "../v2/card-game/conversation.mjs";
import { narrativeContext } from "../v2/card-game/narrative.mjs";
import { actionCaption } from "../v2/card-game/beats.mjs";
import { priorRefusal, talkCard } from "../v2/card-game/rules.mjs";
import { questFor, toldWant } from "../v2/card-game/talk-quest.mjs";
import { revealed, wantFact } from "../v2/card-game/want-talk.mjs";
import { CONTENT_TURNS, newWant } from "../v2/card-game/want.mjs";
import { DAY_TURNS } from "../v2/card-game/resident-home.mjs";
import { entityActive, packPeople } from "../v2/card-game/pack-registry.mjs";
import { nameOf } from "../v2/card-game/world/catalog.mjs";
import { act as actOn } from "./helpers/play.mjs";

const act = (s, kind, fields = {}) =>
  actOn(
    s,
    (a) =>
      a.kind === kind &&
      !a.sleep &&
      !a.guards &&
      Object.entries(fields).every(([k, v]) => a[k] === v),
  );
const view = (s, id) =>
  narrativeContext(s).entities.find((e) => e.id === id).facts.filter(Boolean);
const played = (s) =>
  s.log.findLast((e) => e.kind === "action" && e.actorId === "vale");
const caption = (s) =>
  actionCaption(played(s), { viewer: "vale", here: s.actors.vale.place }).text;

function beside(id, seed) {
  const s = createWorld({ seed });
  const pack = packPeople[id]?.packId;
  if (pack && s.packs[pack].met) s.packs[pack].met[id] = 0;
  s.actors.vale.place = s.actors[id].place;
  return s;
}
function bellTable() {
  const s = createWorld();
  s.actors.moth.place = "station";
  s.items.bell.holder = "vale";
  s.items.lamp.holder = "vale";
  s.actors.moth.want = newWant("item", "lamp", 0);
  return s;
}

describe("a Talk tells the want the resident ends the round with", () => {
  it("offers a want drawn in the same round as the Talk", () => {
    let offered = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const s = beside("moth", seed);
      s.turn = s.revision = CONTENT_TURNS;
      Object.assign(s.actors.moth, { want: null, content: true, metTurn: 1 });
      const n = act(s, "talk", { target: "moth" });
      const want = n.actors.moth.want;
      expect(want, `seed ${seed}`).toBeTruthy();
      if (
        n.actors.moth.place !== n.actors.vale.place ||
        !revealed(n, "moth", want, "vale") ||
        !questFor(n, "moth", want)
      )
        continue;
      offered++;
      expect(toldWant(n, "vale", "moth")).toBe(true);
      expect(residentOffer(n, "vale", "moth")?.source).toBe("moth");
      expect(view(n, "moth")).not.toContain(wantFact(n, "moth", nameOf, "vale"));
    }
    expect(offered).toBeGreaterThan(0);
  });

  it("keeps each resident’s request on the card without scripting their voice", () => {
    const start = createWorld({ seed: 3 });
    const cast = Object.keys(start.actors).filter(
      (id) =>
        id !== "vale" &&
        entityActive(start, id) &&
        start.actors[id].want &&
        !id.startsWith("hoppycat-"),
    );
    const said = { hub: 0, pack: 0, staged: 0 };
    for (const id of cast) {
      const s = beside(id, 3);
      const talk = legalActions(s).find(
        (a) => a.kind === "talk" && a.target === id,
      );
      if (!talk) continue;
      const n = play(s, talk, s.revision).state;
      const fact = wantFact(n, id, nameOf, "vale");
      if (!fact) continue;
      if (!toldWant(n, "vale", id)) {
        expect(view(n, id), id).not.toContain(fact);
        continue;
      }
      expect(view(n, id), id).not.toContain(fact);
      said[packPeople[id] ? "pack" : "hub"]++;
      if (packPeople[id]?.wants) said.staged++;
    }
    expect(said.hub).toBeGreaterThan(0);
    expect(said.pack).toBeGreaterThan(0);
    expect(said.staged).toBeGreaterThan(0);
  });
});

describe("a refusal says why", () => {
  it("keeps an untold want out of the reason", () => {
    const n = act(bellTable(), "give", { item: "bell", target: "moth" });
    expect(played(n)).toMatchObject({
      accepted: false,
      reason: "wants-something-else",
    });
    expect(played(n).wantId).toBeUndefined();
    expect(caption(n)).toMatch(/Pip refused\.$/u);
    expect(view(n, "moth")[0]).toContain("(refusal: wants-something-else)");
  });

  it("keeps a known want in the refusal data without repeating it in prose", () => {
    const told = act(bellTable(), "talk", { target: "moth" });
    expect(toldWant(told, "vale", "moth")).toBe(true);
    const n = act(told, "give", { item: "bell", target: "moth" });
    expect(played(n).wantId).toBe("lamp");
    expect(caption(n)).toMatch(/Pip refused\.$/u);
    expect(view(n, "moth")[0]).not.toContain("Pip wants the Lamp.");
    expect(() => validateWorld(n)).not.toThrow();
    played(n).reason = "needs-it";
    expect(() => validateWorld(n)).toThrow();
  });

  it("words each reason on the beat", () => {
    const refused = (fields) =>
      actionCaption(
        {
          seq: 1,
          kind: "action",
          actorId: "vale",
          targetId: "keeper",
          accepted: false,
          fromLocationId: "station",
          locationId: "station",
          ...fields,
        },
        { viewer: "vale", here: "station" },
      ).text;
    expect(refused({ verb: "ask", itemId: "bell", reason: "grudge" })).toBe(
      "Vale asked the keeper for the Bell, but was refused. The keeper holds a grudge.",
    );
    expect(
      refused({
        verb: "accompany",
        destinationId: "pond",
        reason: "wants-something-else",
        wantId: "moth",
      }),
    ).toBe("The keeper wouldn't go with Vale.");
    expect(
      refused({
        verb: "trade",
        itemId: "cloth",
        receiveId: "oil",
        reason: "wants-something-else",
        wantId: "pond",
      }),
    ).toBe(
      "Vale offered the Black cloth for the Oil flask, but the keeper refused.",
    );
    expect(refused({ verb: "ask", itemId: "bell", reason: "needs-it" })).toBe(
      "Vale asked the keeper for the Bell, but was refused. The keeper needs it.",
    );
    expect(refused({ verb: "ask", itemId: "cloth", reason: "low-trust" })).toBe(
      "Vale asked the keeper for the Black cloth, but was refused. The keeper doesn't trust Vale enough yet.",
    );
    expect(refused({ verb: "give", itemId: "cloth" })).toBe(
      "Vale offered the Black cloth to the keeper, but the keeper refused.",
    );
  });

  it("blocks repeating an unchanged refused action until trust or state changes", () => {
    const start = bellTable();
    start.items.cloth.holder = "moth";
    const ask = legalActions(start).find(
      (a) => a.kind === "ask" && a.target === "moth" && a.item === "cloth",
    );
    expect(priorRefusal(start, "vale", ask)).toBe("");
    const refused = play(start, ask).state;
    expect(played(refused)).toMatchObject({
      accepted: false,
      reason: "low-trust",
    });
    expect(caption(refused)).toBe(
      "Vale asked Pip for the Black cloth, but was refused. Pip doesn't trust Vale enough yet.",
    );
    expect(priorRefusal(refused, "vale", ask)).toBe(
      "Pip doesn't trust Vale enough yet.",
    );
    const trusted = structuredClone(refused);
    trusted.actors.moth.trust.vale = 2;
    expect(priorRefusal(trusted, "vale", ask)).toBe("");
    const offered = act(bellTable(), "give", { item: "bell", target: "moth" });
    const giveBell = legalActions(offered).find(
      (a) => a.kind === "give" && a.target === "moth" && a.item === "bell",
    );
    expect(priorRefusal(offered, "vale", giveBell)).toBe(
      "Pip wants something else.",
    );
    const learned = act(offered, "talk", { target: "moth" });
    expect(priorRefusal(learned, "vale", giveBell)).toBe("Pip wants the Lamp.");
  });

  it("blocks repeating an unchanged talk until something changes", () => {
    const start = bellTable();
    const talk = legalActions(start).find(
      (a) => a.kind === "talk" && a.target === "moth",
    );
    expect(priorRefusal(start, "vale", talk)).toBe("");
    const spoken = play(start, talk).state;
    expect(priorRefusal(spoken, "vale", talk)).toBe(
      "Vale has already spoken to Pip.",
    );
    const nextDay = structuredClone(spoken);
    nextDay.turn += DAY_TURNS;
    expect(priorRefusal(nextDay, "vale", talk)).toBe("");
    const met = act(spoken, "give", { item: "lamp", target: "moth" });
    const talkAfter = legalActions(met).find(
      (a) => a.kind === "talk" && a.target === "moth",
    );
    expect(priorRefusal(met, "vale", talkAfter)).toBe("");
    const greek = beside("greek-academy-socrates", 3);
    const talkSocrates = legalActions(greek).find(
      (a) => a.kind === "talk" && a.target === "greek-academy-socrates",
    );
    const spokenSocrates = play(greek, talkSocrates, greek.revision).state;
    expect(talkCard(spokenSocrates, "vale", "greek-academy-socrates").state).toBe("none");
    expect(
      legalActions(spokenSocrates).some(
        (a) => a.kind === "talk" && a.target === "greek-academy-socrates",
      ),
    ).toBe(false);
    expect(
      priorRefusal(spokenSocrates, "vale", talkSocrates),
    ).toBe(
      "Vale has already spoken to Socrates.",
    );
    const escort = bellTable();
    escort.actors.moth.want = newWant("place", "clearing", 0);
    const spokenEscort = act(escort, "talk", { target: "moth" });
    const acceptEscort = legalActions(spokenEscort).find(
      (a) => a.kind === "accept",
    );
    const holdingBring = acceptEscort
      ? play(spokenEscort, acceptEscort, spokenEscort.revision).state
      : spokenEscort;
    const tarot = tarotFocusOn(holdingBring, "vale", "moth");
    expect(talkCard(holdingBring, "vale", "moth").state).toBe(tarot ? "open" : "none");
  });
});

it("does not reopen a spent Talk when unrelated events fill the log", () => {
  const target = "greek-academy-socrates";
  const initial = beside(target, 3);
  const talk = s => legalActions(s).find(a => a.kind === "talk" && a.target === target);
  const state = play(initial, talk(initial)).state;
  expect(talk(state)).toBeUndefined();
  for (let i = 0; i < 100; i++)
    addLog(state, "World", "Wait", { kind: "action", verb: "wait", actorId: "moth" });
  expect(state.log.some(e => e.verb === "talk" && e.targetId === target)).toBe(false);
  const loaded = decodeSave(encodeSave(state));
  expect(talkCard(loaded, "vale", target).state).toBe("none");
  expect(talk(loaded)).toBeUndefined();
  const legacy = structuredClone(loaded);
  for (const row of legacy.conversations) delete row.last;
  expect(talk(decodeSave(encodeSave(legacy)))).toBeUndefined();
  const moved = structuredClone(loaded);
  const fromLocationId = moved.actors[target].place;
  moved.actors.vale.place = moved.actors[target].place = "station";
  addLog(moved, "World", "Move", { kind: "action", verb: "move", actorId: target, fromLocationId });
  expect(talkCard(moved, "vale", target).state).toBe("open");
  earnTalk(loaded, target, "vale");
  expect(talk(loaded)).toBeDefined();
});
