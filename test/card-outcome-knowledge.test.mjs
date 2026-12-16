import { expect, it } from "vitest";
import { createWorld, legalActions } from "../v2/card-game/world.mjs";
import { idleRankerFor, rankAction } from "../v2/card-game/world/ranker.mjs";
import { witnessKnowledge } from "../v2/card-game/knowledge.mjs";
import { talkKnowledge } from "../v2/card-game/world/talk-knowledge.mjs";
import { reload } from "./helpers/play.mjs";

const here = "greek-courtyard", teller = "greek-ismene", actor = "keeper";
const candidates = ["moth", "greek-baker", "greek-elder"];
function company() {
  const s = createWorld({ seed: 7, packScopes: { "greek-drama": "full" } });
  for (const id of [...candidates, actor, teller]) {
    s.actors[id].place = here;
    if (id.startsWith("greek-")) s.packs["greek-drama"].met[id] = 0;
  }
  return s;
}
function news(s, helper, witnesses, fulfilled = true) {
  const e = { seq: ++s.eventSeq, turn: s.turn, kind: "action", verb: "give", actorId: helper,
    locationId: here, text: "The bread changed hands.", witnesses };
  return witnessKnowledge(s, e, undefined, [], fulfilled ? ['["hold","greek-ismene","greek-bread"]'] : []);
}
function pick(s, allowed = candidates) {
  const talks = legalActions(s, actor).filter(a => a.kind === "talk" && allowed.includes(a.target));
  expect(talks).toHaveLength(allowed.length);
  return rankAction(s, actor, talks, idleRankerFor(s, actor)).target;
}

it("settles a spoken report without generated dialogue and prefers firsthand knowledge over a trusted report", () => {
  const s = company(), baseline = pick(s);
  const [reported, witnessed] = candidates.filter(id => id !== baseline);
  const fact = news(s, reported, [teller]);
  news(s, baseline, [teller], false);
  expect(pick(s)).toBe(baseline);
  expect(s.knowledge.known[actor]?.[fact.id]).toBeUndefined();
  const speech = { seq: ++s.eventSeq, turn: s.turn };
  const before = s.log.slice();
  talkKnowledge(s, { actor: teller, target: actor }, speech);
  expect(s.log).toEqual(before);
  expect(s.knowledge.pending).toEqual([]);
  expect(s.knowledge.known[actor][fact.id]).toMatchObject({ kind: "heard", teller, eventSeq: speech.seq });
  expect(fact.source.witnesses).not.toContain(actor);
  expect(pick(s)).toBe(baseline);
  s.actors[actor].trust[teller] = 1;
  expect(pick(s)).toBe(reported);
  news(s, witnessed, [actor]);
  expect(pick(s)).toBe(witnessed);
  expect(pick(s, [baseline, reported])).toBe(reported);
  expect(pick(reload(s))).toBe(witnessed);
  s.turn += 6;
  expect(pick(s)).toBe(pick(companyAt(s.turn)));
});

function companyAt(turn) {
  const s = company();
  s.turn = turn;
  return s;
}
