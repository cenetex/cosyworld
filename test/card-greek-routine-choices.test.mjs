import { expect, it } from "vitest";
import { cardPlay } from "../v2/card-game/cards.mjs";
import {
  entityActive,
  packDefinition,
  packTalkChoice,
  recapLines,
} from "../v2/card-game/pack-registry.mjs";
import {
  decodeSave,
  encodeSave,
  legalActions,
} from "../v2/card-game/world.mjs";
import { completeIntroduction } from "./helpers/greek-introductions.mjs";
import { greekStart, traveler } from "./helpers/open-door.mjs";
import "./helpers/still-cast.mjs";

const PACK = "greek-drama";
const scenes = [
  {
    work: "aeschylus-prometheus-bound",
    place: "greek-scythian-crag",
    aftermaths: [null, null],
    formerlySpent: "first",
  },
  {
    work: "aeschylus-persians",
    place: "greek-susa",
    aftermaths: [null, null],
    formerlySpent: "first",
  },
  {
    work: "aeschylus-seven-thebes",
    place: "greek-seven-gates",
    aftermaths: [null, null],
    formerlySpent: "second",
  },
  {
    work: "sophocles-oedipus-tyrannus",
    place: "greek-oedipus-court",
    aftermaths: [null, null],
    formerlySpent: "second",
  },
];

it.each(scenes)(
  "keeps both $work decisions and their recaps without a carried prop",
  ({ work, place, aftermaths, formerlySpent }) => {
    const stem = `greek-story-${work}`;
    const prop = `${stem}-object`;
    const hear = packDefinition(PACK).choices.find((c) => c.id === `${stem}-hear`);
    const recap = (world) => recapLines(world, packDefinition(PACK), hear);
    const subjectOf = (branch) =>
      packDefinition(PACK).choices.find((c) => c.id === `${stem}-${branch}-answer`).subject;
    const answers = (world) =>
      ["first", "second"]
        .map((branch) =>
          packTalkChoice(world, { actor: "vale", target: subjectOf(branch) }),
        )
        .map((choice) => choice?.choiceId)
        .filter((id) => id?.endsWith("-answer"));
    const world = greekStart();
    world.actors.vale.place = place;
    world.actors.vale.visited.push(place);
    expect(answers(world)).toEqual([]);
    expect(world.items[prop]).toBeUndefined();
    expect(recap(world)).toEqual([]);

    const first = subjectOf("first");
    if (packDefinition(PACK).avatars[first].home !== place) world.actors[first].place = place;
    const heard = completeIntroduction(traveler(world).talk(first), stem);
    expect(answers(heard.s)).toEqual([
      `${stem}-first-answer`,
      `${stem}-second-answer`,
    ]);
    const away = heard.fork();
    away.s.actors.vale.place = "greek-harbor";
    expect(answers(away.s)).toEqual([]);

    for (const [index, branch] of ["first", "second"].entries()) {
      const choiceId = `${stem}-${branch}-answer`;
      const subject = subjectOf(branch);
      expect(cardPlay(heard.s, [subject]).action?.kind).not.toBe("talk");
      const action = legalActions(heard.s).find((a) => a.kind === "talk" && a.target === subject);
      expect(action).toMatchObject({ kind: "talk", target: subject });
      expect(action.label).toBeUndefined();
      const settled = heard.fork().act("talk", { target: subject });
      expect(settled.hands()).toEqual(heard.hands());
      const committed = settled.s.packs[PACK];
      expect(committed.choices[`${stem}-outcome`]).toBe(branch);
      expect(committed.receipts[choiceId]).toBe(settled.s.turn);
      expect(answers(settled.s)).toEqual([]);
      expect(packTalkChoice(settled.s, action)?.choiceId).not.toBe(choiceId);
      const claims = recap(settled.s);
      expect(claims.map(([id]) => id)).toEqual([choiceId]);
      for (const [other, id] of aftermaths.entries())
        if (id) expect(entityActive(settled.s, id)).toBe(index === other);
      if (aftermaths[index])
        expect(legalActions(settled.s)).toContainEqual(
          expect.objectContaining({ kind: "take", item: aftermaths[index] }),
        );

      // Revision 42 logged the same result as a gift and kept or spent its prop.
      const old = structuredClone(settled.s);
      old.packs[PACK].revision = 42;
      if (old.packs[PACK].receipts[`${stem}-offer`]) {
        old.packs[PACK].receipts[`${stem}-hear`] = old.packs[PACK].receipts[`${stem}-offer`];
        delete old.packs[PACK].receipts[`${stem}-offer`];
        delete old.packs[PACK].receipts[`${stem}-introduction`];
        delete old.packs[PACK].flags[`${stem}-request-heard`];
      }
      old.items[prop] = { holder: place, history: [] };
      const gift = old.log.find((entry) => entry.verb === "talk" &&
        entry.targetId === subject && entry.turn === committed.receipts[choiceId]);
      Object.assign(gift, { verb: "give", itemId: prop, accepted: true });
      old.conversations = old.conversations.flatMap((row) => {
        if (row.seq === gift.seq) return [];
        delete row.last;
        if (row.company === gift.seq) row.company = row.seq;
        return [row];
      });
      if (branch === formerlySpent) {
        old.usedUp = [...old.usedUp, prop].sort();
        old.gone = [...(old.gone || []), prop].sort();
        gift.gone = [prop];
      }
      const loaded = decodeSave(JSON.stringify(old));
      expect(loaded.packs[PACK].revision).toBe(packDefinition(PACK).revision);
      expect(loaded.packs[PACK].choices).toEqual(committed.choices);
      expect(loaded.packs[PACK].receipts).toEqual(old.packs[PACK].receipts);
      expect(loaded.items[prop]).toBeUndefined();
      const history = loaded.log.find((entry) => entry.seq === gift.seq);
      expect(history).toMatchObject({
        kind: "narration",
        text: gift.text,
        turn: gift.turn,
        targetId: subject,
      });
      expect(history).not.toHaveProperty("itemId");
      expect(recap(loaded)).toEqual(claims);
      expect(decodeSave(encodeSave(loaded))).toEqual(loaded);
    }
  },
);
