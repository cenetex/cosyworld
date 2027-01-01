import "./helpers/no-dwell.mjs";
import { describe, expect, it } from "vitest";
import { createWorld, legalActions, play } from "../v2/card-game/world.mjs";
import { fateNews, knowledgeFacts, knowsFact, validKnowledge } from "../v2/card-game/knowledge.mjs";
import { nameOf } from "../v2/card-game/world/catalog.mjs";
import { talkKnowledge } from "../v2/card-game/world/talk-knowledge.mjs";
import { settleBurialLaw } from "../v2/card-game/world/burial-law.mjs";
import { speechOccasions } from "../v2/card-game/speech-occasions.mjs";
import { settleForms } from "../v2/card-game/world/forms.mjs";
import { rankOf } from "../v2/card-game/level-tiers.mjs";
import { worldLife } from "../v2/card-game/resident-home.mjs";
import { fateAvatarFor } from "./fixtures/fate-stacks.mjs";
import { reload } from "./helpers/play.mjs";

const cursed = "greek-rhapsode", witness = "greek-market-neighbor", third = "greek-theban-guard";
const seer = "greek-tiresias", away = "greek-gate";
const act = (s, kind, fields = {}) => {
  const life = worldLife.on;
  worldLife.on = false;
  try {
    const action = legalActions(s).find((a) => a.kind === kind && Object.entries(fields).every(([k, v]) => a[k] === v));
    expect(action, `${kind} ${JSON.stringify(fields)}`).toBeDefined();
    const result = play(s, action);
    expect(result.ok, `${result.error} ${result.check ?? ""}`).toBe(true);
    return result.state;
  } finally {
    worldLife.on = life;
  }
};
const news = (s, kind, subject = cursed) =>
  Object.values(s.knowledge.facts).find(({ source }) => source.fate?.kind === kind && source.fate.subject === subject);
const lines = (s, id) => knowledgeFacts(s, id, nameOf).join(" ");
const doomed = (turn = 0, who = cursed) => {
  const s = createWorld({ seed: 17, packScopes: { "greek-drama": "full" } });
  s.turn = s.revision = turn;
  const here = s.actors.vale.place, death = s.actors[fateAvatarFor("death")];
  for (const id of [who, witness]) s.actors[id].place = here;
  Object.assign(death, { place: here, fateStack: [{ fate: "death", for: who, by: seer, turn: 0 }] });
  return act(s, "wait");
};
const meet = (s, ...ids) => {
  for (const id of ids) {
    s.actors[id].place = away;
    s.actors[id].want = null;
    for (const other of ids) if (other !== id) s.actors[id].trust[other] = 3;
  }
};
const tell = (s, actor, target) => {
  s.turn = s.revision += 1;
  talkKnowledge(s, { actor, target }, { seq: ++s.eventSeq, turn: s.turn });
};
const dying = (s, who = cursed) => {
  s.actors[who].doom.remaining = 0;
  s.actors[witness].trust[who] = 3;
  return act(s, "wait");
};

describe("dooms, deaths and burials are news", () => {
  it("tells those present and the prophet of a doom, and nobody else", () => {
    const s = reload(doomed()), fact = news(s, "doomed");
    expect(fact.text).toBe("The Death Curse fell on the Bard.");
    for (const id of ["vale", witness, cursed, seer]) expect(knowsFact(s, id, fact.id)).toBe(true);
    expect(knowsFact(s, third, fact.id)).toBe(false);
    expect(lines(s, seer)).toMatch(/^I foresaw this/);
    expect(lines(s, witness)).toMatch(/I witnessed this/);
  });

  it("carries a doom to a third person, who can pass it on", () => {
    const s = doomed(), { id } = news(s, "doomed");
    meet(s, witness, third);
    tell(s, witness, third);
    expect(s.knowledge.known[third][id]).toMatchObject({ kind: "heard", teller: witness });
    meet(s, third, "greek-ismene");
    tell(s, third, "greek-ismene");
    expect(s.knowledge.known["greek-ismene"][id]).toMatchObject({ kind: "heard", teller: third });
    expect(s.knowledge.pending).toEqual([]);
    reload(s);
  });

  it("lets a player who was elsewhere hear it in a Talk", () => {
    let s = doomed();
    const { id } = news(s, "doomed");
    delete s.knowledge.known.vale[id];
    meet(s, witness, "vale");
    s.packs["greek-drama"].met[witness] = 0;
    s = act(s, "talk", { target: witness });
    expect(s.knowledge.known.vale[id]).toMatchObject({ kind: "heard", teller: witness });
    expect(speechOccasions(s, { audience: ["vale", witness], present: ["vale", witness], ids: ["vale", witness],
      speakers: [witness], localItems: [], location: away }).occasion).toBe("talk");
  });

  it("does not pass on a doom that was cut", () => {
    const s = doomed(), fact = news(s, "doomed");
    delete s.actors[cursed].doom;
    meet(s, witness, third);
    tell(s, witness, third);
    expect(fateNews(s, fact)).toBe(false);
    expect(knowsFact(s, third, fact.id)).toBe(false);
  });

  it("tells the mourner and the shade how they died", () => {
    let s = doomed();
    meet(s, witness);
    s = reload(dying(s));
    const fact = news(s, "died");
    expect(fact.text).toBe("The Bard died of the Death Curse laid by Tiresias.");
    expect(fact.source.fate.cause).toBe(news(s, "doomed").id);
    expect(s.actors[cursed].fate.mourner).toBe(witness);
    expect(s.knowledge.known[witness][fact.id]).toMatchObject({ kind: "heard", teller: cursed });
    expect(lines(s, cursed)).toContain(fact.text);
    expect(fateNews(s, news(s, "doomed"))).toBe(false);
    expect(s.log.some((e) => e.turn === s.turn && e.text === fact.text)).toBe(true);
  });

  it("names who buried them, and why they died", () => {
    const baker = "greek-baker";
    let s = dying(doomed(28, baker), baker);
    const place = s.actors[baker].fate.home, death = news(s, "died", baker).id;
    s.actors.vale.place = s.actors[baker].place = place;
    for (const item of ["greek-oil-flask", "greek-shelter-blanket", "greek-shovel"]) s.items[item].holder = place;
    for (let i = 0; i < 3; i++) s = act(s, "bury", { target: baker });
    s = reload(s);
    const fact = news(s, "buried", baker);
    expect(fact.text).toBe(`Vale buried ${nameOf(baker)}.`);
    expect(fact.source.fate.cause).toBe(death);
    expect(lines(s, baker)).toContain(fact.text);
    expect(Object.values(s.knowledge.facts).filter((f) => f.source.fate?.kind === "buried")).toHaveLength(1);
  });

  it("keeps an accepted curse with the one who took it", () => {
    let s = createWorld({ opening: false, seed: 17, packScopes: { "greek-drama": "full" } });
    const door = "greek-eleusis-lower-precinct";
    s.items["greek-household-token"].holder = "greek-colonus-keeper";
    settleForms(s, () => {});
    s.actors[seer].level = rankOf(6);
    for (const id of ["vale", seer]) {
      s.actors[id].place = door;
      s.actors[id].visited = [...new Set([...s.actors[id].visited, door])];
    }
    s.actors[seer].trust.vale = 3;
    s.packs["greek-drama"].met[seer] = s.turn;
    s = act(s, "accept", { curse: "greek-doom-card" });
    expect(s.actors.vale.doom).toBeDefined();
    s = reload(act(s, "wait"));
    expect(news(s, "doomed", "vale")).toBeUndefined();
  });

  it("does not let news of a burial convict anyone a guard never saw", () => {
    const s = createWorld({ seed: 5 }), seat = "greek-palace";
    Object.assign(s.actors["greek-polynices-shade"], { fate: { state: "grave", place: "greek-polynices-hollow", turn: 0, buriedAt: 0 } });
    s.burialLaw = { cases: [{ dead: "greek-polynices-shade", place: "greek-polynices-hollow", realm: "greek-creons-thebes", by: ["vale"] }] };
    s.actors.vale.place = s.actors["greek-creon"].place = seat;
    s.knowledge = { version: 1, pending: [], facts: { "fate:1": { id: "fate:1", text: "Vale buried Polynices.", source: {
      kind: "fate", eventSeq: 1, turn: 0, actorId: "vale", locationId: "greek-polynices-hollow", witnesses: ["greek-creon"],
      topic: null, fate: { kind: "buried", subject: "greek-polynices-shade", seer: null, cause: null } } } },
    known: { "greek-creon": { "fate:1": { kind: "witnessed", teller: null, eventSeq: 1, learnedTurn: 0 } } } };
    const log = () => { throw new Error("judged"); };
    expect(() => settleBurialLaw(s, s, log)).not.toThrow();
    expect(s.burialLaw.cases[0].judged).toBeUndefined();
  });

  it("refuses a forged record", () => {
    const s = doomed(), fact = news(s, "doomed"), ids = Object.keys(s.actors), places = [s.actors.vale.place, fact.source.locationId];
    const valid = () => validKnowledge({ ...s, knowledge: { ...s.knowledge, facts: { [fact.id]: fact }, known: {}, pending: [] } }, ids, places);
    expect(valid()).toBe(true);
    fact.source.fate.cause = fact.id;
    expect(valid()).toBe(false);
    fact.source.fate = { kind: "risen", subject: cursed, seer: null, cause: null };
    expect(valid()).toBe(false);
  });
});
