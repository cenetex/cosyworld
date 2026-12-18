import { beforeAll, describe, expect, it } from "vitest";
import { ATHENS_SPARTA, endWar, warOf } from "./helpers/greek-wars.mjs";
import { cardPlay } from "../v2/card-game/cards.mjs";
import {
  entityActive,
  neverBack,
  packDefinition,
  packGiveChoice,
  packTalkChoice,
  packWaitChoice,
  recapLines,
} from "../v2/card-game/pack-registry.mjs";
import {
  decodeSave,
  encodeSave,
  legalActions,
  play,
} from "../v2/card-game/world.mjs";
import {
  greekStart,
  landRoad,
  playGreek,
  playOpenDoor,
  traveler,
} from "./helpers/open-door.mjs";
import { completeIntroduction } from "./helpers/greek-introductions.mjs";
import { handOver, objectStart, playObject } from "./helpers/greek-objects.mjs";
import "./helpers/still-cast.mjs";

const PACK = "greek-drama";
const MARKET = "greek-acharnae";
const STALL = "greek-acharnae-stall";
const BREAD = "greek-bread";
const PUBLIC_SUPPLY = "greek-acharnae-trader-loaf-supply";
const PRIVATE_SUPPLY = "greek-acharnae-private-loaf-supply";
const OUTCOME = "greek-story-aristophanes-acharnians-outcome";
const WINE = "greek-wine-skin";
const DICAEOPOLIS = "greek-story-aristophanes-acharnians-first";
const MEGARIAN = "greek-story-aristophanes-acharnians-second";
const PACK_DEF = packDefinition(PACK);
const episodes = PACK_DEF.works.filter(({ hookChoiceIds }) =>
  hookChoiceIds.some((id) => id.startsWith("greek-story-")),
);
const offerEpisodes = episodes.filter(
  ({ id }) =>
    ![
      "aeschylus-suppliant-women",
      "euripides-andromache",
      "euripides-cyclops",
      "euripides-hippolytus",
      "euripides-rhesus",
    ].includes(id),
);
function onStage(world, who, place) {
  world = structuredClone(world);
  world.actors[who].place = place;
  delete world.actors[who].sleeping;
  return traveler(world).move(place).s;
}

const choices = new Map(PACK_DEF.choices.map((choice) => [choice.id, choice]));
const supplies = PACK_DEF.choices.filter(
  ({ on, effects }) => on === "wait" && effects.some(({ kind }) => kind === "drop_item"),
);
const localResponses = {
  "greek-story-euripides-alcestis-first-answer": "greek-pherae-tend-vigil-lamp",
  "greek-story-aeschylus-persians-second-answer":
    "greek-susa-read-missing-names",
  "greek-story-aeschylus-agamemnon-second-answer":
    "greek-argos-sit-with-cassandra",
  "greek-story-aeschylus-seven-thebes-first-answer":
    "greek-seven-gates-set-watch",
  "greek-story-sophocles-oedipus-tyrannus-first-answer":
    "greek-oedipus-keep-summons-private",
  "greek-story-euripides-andromache-first-answer":
    "greek-thetis-stand-with-andromache",
  "greek-story-euripides-heracles-first-answer":
    "greek-heracles-keep-altar-watch",
  "greek-story-euripides-heracles-second-answer":
    "greek-heracles-keep-children-inside",
  "greek-story-euripides-ion-first-answer": "greek-delphi-hear-ion",
  "greek-story-euripides-orestes-first-answer": "greek-argos-admit-appeal",
  "greek-story-euripides-orestes-second-answer": "greek-argos-hear-family-plea",
  "greek-story-euripides-hecuba-second-answer":
    "greek-thrace-protect-hearing-witness",
  "greek-story-euripides-phoenician-women-second-answer":
    "greek-jocasta-lodge-refugees",
  "greek-story-aristophanes-frogs-first-answer": "greek-frogs-count-the-fare",
  "greek-story-aristophanes-frogs-second-answer": "greek-frogs-lead-the-chorus",
  "greek-story-aristophanes-thesmophoria-second-answer":
    "greek-story-aristophanes-thesmophoria-dispatch-summons",
};
const recordedAftermath = {
  "greek-story-aeschylus-agamemnon-first-answer": { former: "greek-argos-palace-wine" },
  "greek-story-euripides-phoenician-women-first-answer": { former: "greek-jocasta-rooms-wine" },
  "greek-story-euripides-bacchae-first-answer": { former: "greek-bacchae-libation-cup" },
  "greek-story-sophocles-philoctetes-second-answer": { former: "greek-lemnos-neoptolemus-water" },
  "greek-story-euripides-medea-second-answer": { former: "greek-corinth-departure-basket" },
  "greek-story-euripides-iphigenia-at-aulis-second-answer": { former: "greek-aulis-olives" },
  "greek-story-sophocles-women-of-trachis-second-answer": { former: "greek-trachis-guard-ration" },
  "greek-story-sophocles-philoctetes-first-answer": { former: "greek-lemnos-crew-food" },
  "greek-story-sophocles-oedipus-tyrannus-second-answer": { former: "greek-oedipus-court-cheese" },
  "greek-story-euripides-trojan-women-second-answer": { former: "greek-troy-water" },
  "greek-story-euripides-tauris-second-answer": { former: "greek-tauris-water" },
  "greek-story-euripides-medea-first-answer": { former: "greek-corinth-olives" },
  "greek-story-euripides-iphigenia-at-aulis-first-answer": { former: "greek-aulis-waiting-tent-water" },
  "greek-story-euripides-ion-second-answer": { former: "greek-ion-court-honey" },
  "greek-story-euripides-hecuba-first-answer": { former: "greek-thrace-libation-cup" },
  "greek-story-euripides-bacchae-second-answer": { former: "greek-cithaeron-cheese" },
  "greek-story-aeschylus-prometheus-bound-second-answer": { former: "greek-scythian-crag-water" },
  "greek-story-aeschylus-persians-first-answer": { former: "greek-susa-council-barley" },
  "greek-story-euripides-heracles-second-answer": {
    former: "greek-theban-messenger-pledge",
    text: "The messenger accepts Megara’s pledge and grants the children time to remain inside.",
  },
  "greek-story-euripides-ion-first-answer": {
    former: "greek-delphi-witness-tablet",
    disposition: "place_item",
    text: "Creusa recognizes the tokens she left with her infant before Ion and the Pythia at the temple bench.",
  },
  "greek-story-euripides-orestes-first-answer": {
    former: "greek-argos-herald-vote-tablet",
    text: "The herald delays the vote until the Argive jurors hear Electra’s appeal.",
  },
  "greek-story-aeschylus-eumenides-first-answer": {
    former: "greek-areopagus-acquittal-counterseal",
    disposition: "retire_item",
    text: "Athena cast her stone for Orestes and the Areopagus declared him acquitted.",
  },
  "greek-story-euripides-trojan-women-first-answer": {
    former: "greek-trojan-kin-roll-copy",
    disposition: "retire_item",
    text: "Andromache wrapped her son in linen with her own hands before the ships took her.",
  },
  "greek-story-euripides-tauris-first-answer": {
    former: "greek-tauris-release-tablet",
    disposition: "place_item",
    text: "Iphigenia recognized her brother and removed him from the altar line.",
  },
  "greek-story-aristophanes-knights-first-answer": {
    former: "greek-story-aristophanes-knights-private-supper-tally",
    disposition: "retire_item",
  },
  "greek-story-aristophanes-clouds-first-answer": {
    former: "greek-story-aristophanes-clouds-counter-plea",
    disposition: "retire_item",
  },
  "greek-story-aristophanes-peace-second-answer": {
    former: "greek-story-aristophanes-peace-passage-token",
    disposition: "retire_item",
  },
  "greek-story-aristophanes-birds-first-answer": {
    former: "greek-story-aristophanes-birds-smoke-gate-pass",
  },
  "greek-story-aristophanes-lysistrata-first-answer": {
    former: "greek-story-aristophanes-lysistrata-empty-wagon-tally",
    disposition: "place_item",
  },
  "greek-story-aristophanes-thesmophoria-first-answer": {
    former: "greek-story-aristophanes-thesmophoria-speakers-roll",
    disposition: "place_item",
  },
  "greek-story-aristophanes-frogs-second-answer": {
    former: "greek-story-aristophanes-frogs-fare-complaint",
    disposition: "retire_item",
  },
  "greek-story-aristophanes-assemblywomen-second-answer": {
    former: "greek-story-aristophanes-assemblywomen-barley-reserve",
  },
  "greek-story-aristophanes-wealth-first-answer": {
    former: "greek-story-aristophanes-wealth-sowing-seed",
    disposition: "retire_item",
  },
  "greek-story-aristophanes-wealth-second-answer": {
    former: "greek-story-aristophanes-wealth-grain-surety",
    disposition: "retire_item",
  },
};
const localFollowups = [
  {
    place: "greek-tauris",
    scene: "greek-story-euripides-tauris",
    resident: "greek-story-euripides-tauris-first",
    response: "greek-tauris-entrust-letter",
    item: "greek-shelter-blanket",
    entrustsProp: false,
  },
];
const receipts = (world) => world.packs[PACK].receipts;
const playProp = (hear, held) => {
  const own = `${hear.id.slice(0, -"-hear".length)}-object`;
  return PACK_DEF.items[own]?.type === held ? own : held;
};
const canGo = (world, target) =>
  legalActions(world).some(
    (action) => action.kind === "move" && action.target === target,
  );
const canSupply = (world, id) => {
  const { on, subject: target } = choices.get(id);
  const next = on === "wait"
    ? packWaitChoice(world, "vale")
    : packTalkChoice(world, { actor: "vale", target });
  return next?.choiceId === id;
};

const withWine = (t) => {
  t.s = handOver(endWar(t.s, ATHENS_SPARTA), WINE);
  return t;
};

function fixtureAt(place, world = greekStart()) {
  world.actors.vale.place = place;
  if (!world.actors.vale.visited.includes(place))
    world.actors.vale.visited.push(place);
  return world;
}

function cragAfterEatingFigs() {
  const travelerWithFigs = traveler(greekStart())
    .move("well", "palace", "sanctuary")
    .take("figs");
  travelerWithFigs.act("eat", { item: "greek-figs", target: null });
  return fixtureAt("greek-scythian-crag", travelerWithFigs.s);
}

function reachArgivePalace() {
  const t = traveler(greekStart()).move("harbor", "piraeus", "argolid-road", "argos-tomb", "argos-palace");
  expect(entityActive(t.s, "greek-argos-palace")).toBe(true);
  return t.s;
}

describe("the world of the Greek plays", () => {
  let market;
  beforeAll(() => {
    market = landRoad(traveler(greekStart()))
      .move("battlefield")
      .drop("shovel")
      .drop("oil-flask")
      .move("cithaeron", "eleusis", "attic-farm", MARKET).s;
    expect(market.actors.vale.place).toBe(MARKET);
  });

  it("adds 35 branching episodes to the 44-work repertoire", () => {
    expect(PACK_DEF.works).toHaveLength(44);
    expect(episodes).toHaveLength(35);
  });

  it("keeps an irreversible episode gift under the traveler's control", () => {
    const world = withWine(traveler(market).talk(DICAEOPOLIS)).s;
    const gift = { kind: "give", target: MEGARIAN, item: WINE };
    expect(packGiveChoice(world, { ...gift, actor: "vale" })?.choiceId).toBe(
      "greek-story-aristophanes-acharnians-second-answer",
    );
    const resident = "greek-rhapsode";
    world.actors[resident].place = MARKET;
    world.items[WINE].holder = resident;
    expect(packGiveChoice(world, { ...gift, actor: resident })).toBeNull();
    expect(world.packs[PACK].choices[OUTCOME]).toBeUndefined();
  });

  it("preserves a revision 38 gift and enables its new branch-specific aftermath", () => {
    const work = PACK_DEF.works.find(({ id }) => id === "aristophanes-wasps");
    const [place] = work.placeIds;
    const [hear, answer] = work.hookChoiceIds.map((id) => choices.get(id));
    const object = playProp(
      hear,
      answer.requires.find((c) => c.kind === "holding").item,
    );
    const outcome = answer.effects.find((e) => e.kind === "choose");
    const resolved = traveler(fixtureAt(place))
      .talk(hear.subject)
      .take(object)
      .give(object, answer.subject).s;
    const props = Object.entries(PACK_DEF.items).filter(([, definition]) =>
      definition.requires?.some(
        (c) => c.kind === "choice" && c.key === outcome.key,
      ),
    );
    resolved.packs[PACK].revision = 38;
    const committedTurn = receipts(resolved)[answer.id];
    for (const [id] of props) delete resolved.items[id];
    const loaded = decodeSave(JSON.stringify(resolved));
    expect(loaded.packs[PACK].revision).toBe(PACK_DEF.revision);
    expect(receipts(loaded)[answer.id]).toBe(committedTurn);
    expect(loaded.packs[PACK].choices[outcome.key]).toBe(outcome.value);
    expect(
      props.filter(([id]) => entityActive(loaded, id)).length,
    ).toBeGreaterThan(0);
    expect(loaded.items[object]?.holder).toBe(resolved.items[object]?.holder);
  });

  it.each(offerEpisodes)("plays and recaps both outcomes of $id", (work) => {
    const [place] = work.placeIds;
    const [hear, ...outcomes] = work.hookChoiceIds.map((id) => choices.get(id));
    const [first, second] = outcomes.map(({ subject }) => subject);
    const held = outcomes[0].requires.find(
      ({ kind }) => kind === "holding",
    )?.item;
    const item = held && playProp(hear, held);

    expect(work.status).toBe("branching-episode");
    expect(hear).toMatchObject({ on: "talk", at: place, subject: first });
    expect(outcomes).toHaveLength(2);
    expect(first).not.toBe(second);
    expect(hear.recap.answers).toEqual(outcomes.map(({ id }) => id));

    const start =
      place === MARKET
        ? market
        : place === "greek-argos-palace"
          ? reachArgivePalace()
          : place === "greek-scythian-crag"
            ? cragAfterEatingFigs()
            : fixtureAt(place);
    expect(start.packs[PACK].scope).toBe("opening");
    expect(entityActive(start, place)).toBe(true);
    if (PACK_DEF.avatars[first].home !== place) {
      start.actors[first].place = place;
      if (first === "greek-electra-aeschylus" && place === "greek-argive-jury")
        Object.assign(start.actors[first], { level: 30, xp: 435 });
    }
    if (PACK_DEF.avatars[second].home !== place) start.actors[second].place = place;
    expect(start.actors[first].place).toBe(place);
    expect(start.actors[second].place).toBe(place);
    const made = item && playObject(item) && PACK_DEF.items[item].locked;
    if (made) expect(start.usedUp).toContain(item);
    else if (item) expect(objectStart(item)).not.toBe(place);
    else
      for (const outcome of outcomes)
        expect(canSupply(start, outcome.id)).toBe(false);
    expect(recapLines(start, PACK_DEF, hear)).toEqual([]);

    let heard = playGreek(start, "talk", { target: first });
    const opening = hear.archived ? hear.id.replace(/-hear$/u, "-offer") : hear.id;
    expect(receipts(heard)[opening]).toBe(heard.turn);
    const helped = completeIntroduction(traveler(heard), hear.id.slice(0, -"-hear".length));
    if (hear.at === "greek-assembly") helped.take(BREAD).act("eat", { item: BREAD, target: null });
    heard = helped.s;
    expect(entityActive(heard, second)).toBe(true);
    for (const { factions } of outcomes[0].requires.filter(({ kind }) => kind === "at_peace"))
      heard = endWar(heard, warOf(factions));
    const prepared = !item
      ? heard
      : playObject(item) && !made
        ? playGreek(heard, "take", { item })
        : handOver(structuredClone(heard), item);
    for (const outcome of outcomes) {
      const other = outcomes.find(({ id }) => id !== outcome.id);
      if (!item) expect(cardPlay(prepared, [outcome.subject]).action?.kind).not.toBe("talk");
      const action = item
        ? cardPlay(prepared, [item, outcome.subject]).action
        : legalActions(prepared).find((a) => a.kind === "talk" && a.target === outcome.subject);
      expect(action).toMatchObject({
        kind: item ? "give" : "talk",
        ...(item && { item }),
        target: outcome.subject,
      });
      expect(action.label).toBeUndefined();
      if (!item) expect(canSupply(prepared, outcome.id)).toBe(true);
      const result = play(prepared, action, prepared.revision);
      expect(result.ok, result.error).toBe(true);
      const closed = result.state;
      const committed = outcome.effects.find(({ kind }) => kind === "choose");
      expect(receipts(closed)[outcome.id]).toBe(closed.turn);
      expect(receipts(closed)[other.id]).toBeUndefined();
      expect(closed.packs[PACK].choices[committed.key]).toBe(committed.value);

      const aftermath = Object.entries(PACK_DEF.items).filter(
        ([id, definition]) =>
          id !== item &&
          definition.requires?.some(
            (condition) =>
              condition.kind === "choice" && condition.key === committed.key,
          ),
      );
      const appeared = aftermath.filter(
        ([id]) => !entityActive(start, id) && entityActive(closed, id),
      );
      const branchSupplies = supplies.filter(({ requires }) =>
        requires.some(
          (condition) =>
            condition.kind === "choice" && condition.key === committed.key,
        ),
      );
      const offered = branchSupplies.filter((supply) => {
        const branch = supply.requires.find(({ key }) => key === committed.key);
        if (branch.value !== committed.value) {
          expect(canSupply(closed, supply.id), supply.id).toBe(false);
          return false;
        }
        const atSupply =
          supply.at === place ? closed : traveler(closed).move(supply.at).s;
        return canSupply(atSupply, supply.id);
      });
      const consolidated = recordedAftermath[outcome.id];
      const response = choices.get(localResponses[outcome.id]);
      if (consolidated)
        expect(closed.items[consolidated.former]).toBeUndefined();
      else if (!response)
        expect(
          appeared.length + offered.length,
          `${outcome.id} opens an item or supply`,
        ).toBeGreaterThan(0);
      for (const [id, definition] of aftermath) {
        const branch = definition.requires.find(
          (c) => c.kind === "choice" && c.key === committed.key,
        );
        if (branch.value !== committed.value)
          expect(entityActive(closed, id), id).toBe(false);
      }

      const itemEffect = outcome.effects.find((effect) => effect.item === held);
      if (consolidated?.disposition)
        expect(itemEffect.kind).toBe(consolidated.disposition);
      if (!item) {
        expect(
          closed.items[`${hear.id.slice(0, -"-hear".length)}-object`],
        ).toBeUndefined();
        expect(canSupply(closed, other.id)).toBe(false);
      } else if (
        itemEffect.kind === "retire_item" &&
        (!playObject(item) ||
          (PACK_DEF.items[item]?.home && !made) ||
          PACK_DEF.items[item]?.type)
      ) {
        expect(itemEffect.forGood).toBeUndefined();
        expect(closed.gone ?? []).not.toContain(item);
        expect(closed.items[item].holder).not.toBe("vale");
      } else if (itemEffect.kind === "retire_item") {
        expect(itemEffect.forGood).toBe(true);
        expect(closed.gone).toContain(item);
        expect(neverBack(closed, item)).toBe(true);
        expect(
          legalActions(closed).some(
            (a) => a.kind === "take" && a.item === item,
          ),
        ).toBe(false);
      } else {
        expect(itemEffect.kind).toBe("place_item");
        expect(closed.items[item].holder).toBe(
          itemEffect.holder ?? itemEffect.place,
        );
      }

      const told = recapLines(closed, PACK_DEF, hear);
      expect(told.map(([id]) => id)).toEqual([outcome.id]);
      const [[, line]] = told;
      const written = hear.recap.lines?.[outcome.id];
      if (consolidated?.text) expect(line).toBe(consolidated.text);
      if (written) expect(line).toBe(written);
      else expect(outcome.text.startsWith(line)).toBe(true);
      const loaded = decodeSave(encodeSave(closed));
      expect(loaded.packs[PACK].choices[committed.key]).toBe(committed.value);
      expect(receipts(loaded)[other.id]).toBeUndefined();
      expect(recapLines(loaded, PACK_DEF, hear)).toEqual(told);
      const resident = { actor: "vale", target: first };
      let near = onStage(loaded, first, place);
      let reply = packTalkChoice(near, resident);
      if (reply?.choiceId) {
        near = onStage(playGreek(near, "talk", { target: first }), first, place);
        reply = packTalkChoice(near, resident);
      }
      expect(reply.replyText.startsWith(line)).toBe(true);
      if (work.id === "aristophanes-frogs") {
        expect(response.subject).toBe(other.subject);
        expect(loaded.items["greek-jurors-pay"].holder).toBe("greek-assembly");
        expect(entityActive(loaded, "greek-jurors-pay")).toBe(true);
      }
      if (response) {
        const speaker = { actor: "vale", target: response.subject };
        const next = (world) => packTalkChoice(world, speaker)?.choiceId;
        const meet = (world) => onStage(world, response.subject, response.at);
        expect(next(meet(closed))).toBe(response.id);
        const met = meet(loaded);
        expect(next(met)).toBe(response.id);
        const replied = playGreek(met, "talk", { target: response.subject });
        expect(receipts(replied)[response.id]).toBe(replied.turn);
        expect(next(replied)).not.toBe(response.id);
        expect(replied.actors[response.subject].trust.vale).toBeGreaterThan(0);
        if (hear.recap.lines?.[response.id])
          expect(recapLines(replied, PACK_DEF, hear).map(([id]) => id)).toEqual(
            [outcome.id, response.id],
          );
      }
    }
  }, 90_000);

  it.each(localFollowups)(
    "lets a listener ask the resident to act at $place",
    ({ place, scene, resident, response, item, entrustsProp }) => {
      const first = `${scene}-first`;
      const second = `${scene}-second`;
      const hear = choices.get(`${scene}-hear`);
      const speaker = { actor: "vale", target: resident };
      const nextReply = (t) => packTalkChoice(t.s, speaker)?.choiceId;
      const start = traveler(fixtureAt(place)).talk(first);
      start.s = handOver(start.s, item);
      const alternate = start.fork().give(item, second);
      expect(nextReply(alternate)).not.toBe(response);

      const resolved = start.give(item, first);
      expect(nextReply(resolved)).toBe(response);
      if (entrustsProp) {
        const held = resolved.fork().take(item);
        expect(nextReply(held)).not.toBe(response);
      }

      resolved.talk(resident);
      expect(receipts(resolved.s)[response]).toBe(resolved.s.turn);
      expect(nextReply(resolved)).not.toBe(response);
      if (entrustsProp) expect(resolved.s.items[item].holder).toBe("vale");
      else expect(resolved.s.actors[resident].trust.vale).toBe(2);
      const told = recapLines(resolved.s, PACK_DEF, hear);
      expect(told.map(([id]) => id)).toEqual([
        `${scene}-first-answer`,
        response,
      ]);
      resolved.talk(first);
      expect(
        resolved.s.log.findLast(
          (e) => e.verb === "talk" && e.actorId === "vale",
        ).text,
      ).toBe(told.map(([, line]) => line).join(" "));
      const saved = decodeSave(encodeSave(resolved.s));
      expect(recapLines(saved, PACK_DEF, hear)).toEqual(told);
    },
  );

  it("opens the Megarian's stall and its Bread supply with the market agreement", () => {
    expect(canGo(market, STALL)).toBe(false);
    expect(canSupply(market, PUBLIC_SUPPLY)).toBe(false);
    expect(canSupply(market, PRIVATE_SUPPLY)).toBe(false);
    const publicMarket = withWine(traveler(market).talk(DICAEOPOLIS)).give(
      WINE,
      MEGARIAN,
    );
    expect(canGo(publicMarket.s, STALL)).toBe(true);
    expect(canSupply(publicMarket.s, PRIVATE_SUPPLY)).toBe(false);
    publicMarket.move(STALL);
    const { action } = cardPlay(publicMarket.s, [STALL]);
    expect(action).toMatchObject({ kind: "wait", actor: "vale" });
    expect(action.label).toBeUndefined();
    expect(canSupply(publicMarket.s, PUBLIC_SUPPLY)).toBe(true);
    const supplied = play(publicMarket.s, action, publicMarket.s.revision);
    expect(supplied.ok, supplied.error).toBe(true);
    publicMarket.s = supplied.state;
    expect(receipts(publicMarket.s)[PUBLIC_SUPPLY]).toBe(publicMarket.s.turn);
    expect(publicMarket.s.items[BREAD].holder).toBe(STALL);
    publicMarket.take(BREAD).move(MARKET);
    expect(publicMarket.s.items[BREAD].holder).toBe("vale");

    withWine(publicMarket).give(WINE, DICAEOPOLIS);
    expect(publicMarket.s.packs[PACK].choices[OUTCOME]).toBe("second");
    expect(
      receipts(publicMarket.s)[
        "greek-story-aristophanes-acharnians-first-answer"
      ],
    ).toBeUndefined();
  });

  it("opens the stall with the peace and lets the household supply Bread after a private sale", () => {
    const privateMarket = withWine(traveler(market).talk(DICAEOPOLIS)).give(
      WINE,
      DICAEOPOLIS,
    );
    expect(canGo(privateMarket.s, STALL)).toBe(true);
    expect(canSupply(privateMarket.s, PUBLIC_SUPPLY)).toBe(false);
    expect(canSupply(privateMarket.s, PRIVATE_SUPPLY)).toBe(true);
    privateMarket.act("wait");
    expect(receipts(privateMarket.s)[PRIVATE_SUPPLY]).toBe(
      privateMarket.s.turn,
    );
    expect(privateMarket.s.items[BREAD].holder).toBe(MARKET);
    privateMarket.take(BREAD);
    expect(privateMarket.s.items[BREAD].holder).toBe("vale");
  });
});
