import { expect, it } from "vitest";
import { decodeSave, encodeSave } from "../v2/card-game/world.mjs";
import { earnTalk } from "../v2/card-game/conversation.mjs";
import { packDefinition, recapLines } from "../v2/card-game/pack-registry.mjs";
import { completeIntroduction } from "./helpers/greek-introductions.mjs";
import { greekStart, traveler } from "./helpers/open-door.mjs";
import "./helpers/still-cast.mjs";

const PACK = "greek-drama";
const recap = (episode) =>
  packDefinition(PACK).choices.find((c) => c.id === `${episode}-hear`);
const migrations = [
  [41, "greek-troezen", "hippolytus", "greek-troezen-witness-tablet", "first"],
  [42, "greek-ion-court", "ion", "greek-delphi-witness-tablet", "first"],
  [
    42,
    "greek-heracles-altar",
    "heracles",
    "greek-theban-messenger-pledge",
    "second",
  ],
].flatMap(([revision, place, work, formerBook, answer]) =>
  [false, true].map((alsoReadRecord) => ({
    revision,
    place,
    work,
    formerBook,
    answer,
    alsoReadRecord,
  })),
);

it.each(migrations)(
  "forgets the $work portable claim with its retired book and keeps the outcome, with an older reader: $alsoReadRecord",
  ({ revision, place, work, formerBook, answer, alsoReadRecord }) => {
    const episode = `greek-story-euripides-${work}`;
    const response = `${episode}-${answer}-answer`;
    const from = `claim:${PACK}:${formerBook}:account`;
    const settlement = `claim:${PACK}:${episode}-record:${response}`;
    const t = traveler(greekStart());
    t.s.actors.vale.place = place;
    t.s.actors.vale.visited.push(place);
    t.talk(`${episode}-first`);
    if (work === "heracles") completeIntroduction(t, episode);
    if (work === "ion") {
      t.s.usedUp = t.s.usedUp.filter((id) => id !== `${episode}-object`);
      t.take(`${episode}-object`).give(`${episode}-object`, `${episode}-${answer}`);
    }
    else t.act("talk", { target: `${episode}-${answer}` });
    const line = recapLines(t.s, packDefinition(PACK), recap(episode))[0][1];

    const old = structuredClone(t.s);
    old.packs[PACK].revision = revision;
    old.items[formerBook] = { holder: "vale", history: [] };
    const source = {
      kind: "claim",
      eventSeq: old.eventSeq - 1,
      turn: old.turn,
      actorId: "vale",
      locationId: place,
      witnesses: ["vale"],
      claim: "account",
      author: `${episode}-${answer}`,
      about: null,
    };
    const learned = { kind: "read", turn: old.turn, eventSeq: old.eventSeq - 1 };
    old.knowledge.facts[from] = { id: from, text: line, source: { ...source, book: formerBook } };
    (old.knowledge.known.vale ??= {})[from] = { ...learned, book: formerBook };
    if (alsoReadRecord) {
      old.knowledge.facts[settlement] = {
        id: settlement, text: line,
        source: { ...source, book: `${episode}-record`, claim: response, author: `${episode}-first` },
      };
      old.knowledge.known.vale[settlement] = { ...learned, book: `${episode}-record` };
    }

    const loaded = decodeSave(JSON.stringify(old));
    expect(loaded.items[formerBook]).toBeUndefined();
    expect(loaded.knowledge.facts[from]).toBeUndefined();
    expect(loaded.knowledge.facts[settlement]).toBeUndefined();
    expect(loaded.knowledge.known.vale[from]).toBeUndefined();
    expect(loaded.packs[PACK].receipts[response]).toBe(
      old.packs[PACK].receipts[response],
    );
    expect(decodeSave(encodeSave(loaded)).packs[PACK].choices[`${episode}-outcome`]).toBe(answer);
    const told = traveler(loaded);
    for (let i = 0; i < 3; i++) {
      told.meetAt(`${episode}-first`, place);
      earnTalk(told.s, `${episode}-first`, "vale");
      told.talk(`${episode}-first`);
    }
    expect(told.s.log.filter((e) => e.verb === "talk").map((e) => e.text)).toContainEqual(line);
  },
);
