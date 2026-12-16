import { expect, it } from "vitest";
import { collectTalkExchange, trustCardBudget } from "../v2/card-game/world/card-exchange.mjs";
import { createWorld } from "../v2/card-game/world.mjs";
import { learnTold } from "../v2/card-game/quest-learn.mjs";
import { knowsLane, summonTransport } from "../v2/card-game/pack-transport.mjs";
import { levelOf, newWant } from "../v2/card-game/want.mjs";
import { dialogueCast } from "../v2/card-game/scene-cast.mjs";
import { isSceneText } from "../v2/card-game/scene.mjs";
import { playedEntry, speechOccasions } from "../v2/card-game/speech-occasions.mjs";
import { act, reload } from "./helpers/play.mjs";

const greek = () => createWorld({ packScopes: { "greek-drama": "full" } });
const rumour = (subject, hops = 0) => ({ kind: "item", subject, at: "pond", holder: null, teller: hops ? "moth" : null, hops, day: 0 });

it("scales exchange budgets by trust, grievance boundary, topics and firsthand news", () => {
  const s = greek(), enemy = "greek-story-euripides-phoenician-women-first", speaker = "greek-patroclus";
  expect(trustCardBudget(s, enemy, "greek-adrastus")).toBe(0);
  expect(collectTalkExchange(s, enemy, "greek-adrastus")).toEqual({ from: enemy, to: "greek-adrastus", cards: [] });
  for (const [t, b] of [[0, 1], [1, 2], [2, 3], [3, 3]]) { s.actors.keeper.trust.vale = t; expect(trustCardBudget(s, "keeper", "vale")).toBe(b); }
  s.motives.grievances.keeper.push({ kind: "threat", other: "vale", turn: s.turn, weight: 1, item: "oil" });
  expect([trustCardBudget(s, "keeper", "vale"), trustCardBudget(s, "vale", "keeper")]).toEqual([0, 2]);
  expect(collectTalkExchange(s, "keeper", "vale")).toEqual({
    from: "keeper", to: "vale", cards: [{ kind: "boundary", id: "oil", owner: "keeper", fresh: false }],
  });
  const topic = { id: "news", subject: "moth", text: "A private line." }, told = { kind: "topic", owner: speaker, id: "moth", factId: "news", fresh: true };
  s.actors[speaker].trust.vale = 0;
  expect(collectTalkExchange(s, speaker, "vale", { topics: [topic, topic] }).cards).toEqual([told]);
  s.actors[speaker].trust.vale = 2;
  expect(collectTalkExchange(s, speaker, "vale", { topics: [topic, topic] }).cards).toEqual([
    told, { kind: "want", owner: speaker, targetKind: "item", id: "greek-bread", factId: "quest:greek-patroclus:greek-bread", fresh: true },
  ]);
  const w = createWorld(), actor = w.actors.keeper;
  actor.want = null; actor.trust.vale = 1;
  actor.rumours = [rumour("oil", 1), { ...rumour("bell"), fails: 1 }, rumour("lamp")];
  expect(collectTalkExchange(w, "keeper", "vale").cards.map(c => c.id)).toEqual(["bell", "lamp"]);
  expect(w.actors.vale.rumours).toEqual(["bell", "lamp"].map(id => ({ ...rumour(id, 1), teller: "keeper" })));
  actor.trust.vale = 0;
  expect(collectTalkExchange(w, "keeper", "vale").cards.map(c => c.id)).toEqual(["oil"]);
});

it("commits bidirectional exchanges, lanes and strict generated-only scene text", () => {
  const s = createWorld({ seed: 5 }), { keeper, vale, moth, wittgenstein } = s.actors;
  keeper.place = vale.place = "station"; moth.place = "pond"; wittgenstein.place = "attic";
  keeper.trust.vale = 2;
  vale.upgrades = ["arcanum-0"];
  vale.arcana = { proved: ["arcanum-0"], did: [], level: 1, cards: { "arcanum-0": 1 } };
  vale.want = newWant("place", "pond", 0); keeper.want = newWant("item", "cloth", 0); moth.want = newWant("person", "wittgenstein", 0);
  keeper.rumours = [rumour("bell")];
  learnTold(s, "moth", "keeper");
  expect(collectTalkExchange(s, "keeper", "vale", { rumours: [] }).cards.map(c => c.owner)).toEqual(["keeper"]);
  expect(s.knowledge.known.vale?.["quest:moth:wittgenstein"]).toBeUndefined();
  const speak = () => reload(act(s, { kind: "talk", target: "keeper" })), after = speak(), entry = playedEntry(after);
  const relay = "quest:moth:wittgenstein";
  expect(entry.exchanged).toEqual([
    { from: "vale", to: "keeper", cards: [{ kind: "want", id: "pond", owner: "vale", targetKind: "place", factId: "quest:vale:pond", fresh: true }] },
    { from: "keeper", to: "vale", cards: [
      { kind: "want", id: "cloth", owner: "keeper", targetKind: "item", factId: "quest:keeper:cloth", fresh: true },
      { kind: "want", id: "wittgenstein", owner: "moth", targetKind: "person", factId: relay, fresh: true },
      { kind: "rumour", id: "bell", at: "pond", fresh: true },
    ] },
  ]);
  expect(playedEntry(speak()).exchanged).toEqual(entry.exchanged);
  for (const id of [relay, "quest:keeper:cloth"]) expect(after.knowledge.known.vale[id]).toMatchObject({ teller: "keeper", eventSeq: entry.seq });
  expect(after.knowledge.facts[relay].text).toContain("wants to see");
  expect(after.actors.vale.rumours).toContainEqual({ ...rumour("bell", 1), teller: "keeper" });
  expect(after.log.filter(e => e.kind === "dialogue" && !e.generated)).toEqual([]);
  expect(levelOf(after, "vale")).toBe(levelOf(after, "keeper"));
  expect(speechOccasions(after, dialogueCast(after))).toMatchObject({ occasion: "talk", speakers: ["vale", "keeper"] });

  const g = greek(), pilot = "greek-pagasae-pilot", from = "greek-pagasae", to = "greek-lemnos";
  g.actors.vale.place = from; g.actors[pilot].trust.vale = 1;
  summonTransport(g, "greek-scylla", from);
  g.crossings["pond-greek-harbor"].discovered = true;
  const sailed = reload(act(g, { kind: "talk", target: pilot }));
  expect(knowsLane(sailed, "vale", from, to)).toBe(true);
  expect(playedEntry(sailed).exchanged.find(e => e.from === pilot).cards).toContainEqual({ kind: "lane", id: to, at: from, factId: `lane:${from}>${to}`, fresh: true });
  expect(sailed.log.some(e => e.kind === "dialogue" && !e.generated)).toBe(false);

  const line = { kind: "dialogue", actorId: "keeper", disclosedFactId: "news", witnesses: ["vale"] };
  for (const generated of [undefined, false, 1, "true", true]) expect(isSceneText({ ...line, generated }, true, "vale")).toBe(generated === true);
});
