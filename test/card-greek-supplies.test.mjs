import { describe, expect, it } from "vitest";
import { endWar, warOf } from "./helpers/greek-wars.mjs";
import { cardPlay } from "../v2/card-game/cards.mjs";
import { dispatchShared } from "../v2/card-game/shared-world.mjs";
import { knowsLane } from "../v2/card-game/pack-transport.mjs";
import {
  itemCopies,
  packDefinition,
  packGiveChoice,
  packThings,
  packWaitChoice,
} from "../v2/card-game/pack-registry.mjs";
import {
  decodeSave,
  encodeSave,
  legalActions,
} from "../v2/card-game/world.mjs";
import { homeOf } from "../v2/card-game/resident-home.mjs";
import { handOver, playObject } from "./helpers/greek-objects.mjs";
import { greekStart, traveler } from "./helpers/open-door.mjs";
import { openGreekGate } from "./helpers/greek-gate.mjs";
import "./helpers/still-cast.mjs";
import { waitLiving } from "./helpers/b-thebes.mjs";

const PACK = "greek-drama";
const BREAD = "greek-bread";
const MARKET = "greek-acharnae";
const STALL = "greek-acharnae-stall";
const PUBLIC_LOAF = "greek-acharnae-trader-loaf";
const PRIVATE_LOAF = "greek-acharnae-private-loaf";
const PUBLIC_SUPPLY = `${PUBLIC_LOAF}-supply`;
const PRIVATE_SUPPLY = `${PRIVATE_LOAF}-supply`;
const ACHARNAE = "greek-story-aristophanes-acharnians";
const KNIGHTS = "greek-story-aristophanes-knights";
const KITCHEN_LOAF = `${KNIGHTS}-kitchen-hands-bread`;
const KITCHEN_SUPPLY = `${KITCHEN_LOAF}-supply`;
const HOUSE = "greek-demos-house";
const GATE = "greek-gate";
const GUARD = "greek-guard";
const HARBOR = "greek-harbor";
const MYRTO = "greek-shipmaster";
const FIGS = "greek-figs";
const WINE = "greek-wine-skin";
const PROVISIONS = "greek-provisions";
const WATER = "greek-water-jar";
const AULIS_WATER = "greek-aulis-waiting-tent-water";
const COURTYARD = "greek-courtyard";
const DIONE = "greek-baker";
const PHERAE = "greek-pherae";
const ALCESTIS = "greek-story-euripides-alcestis";
const PHERAE_SERVANT = `${ALCESTIS}-first`;
const PHERAE_MEAL = "greek-pherae-share-bread";

function at(t, place) {
  const vale = t.s.actors.vale;
  vale.place = place;
  if (!vale.visited.includes(place)) vale.visited.push(place);
  return t;
}

const settle = (t, stem, branch) => {
  const answer = packDefinition("greek-drama").choices.find(
    ({ id }) => id === `${stem}-${branch}-answer`,
  );
  const { item } = answer.requires.find(({ kind }) => kind === "holding");
  t.talk(`${stem}-first`);
  for (const { factions } of answer.requires.filter(({ kind }) => kind === "at_peace"))
    t.s = endWar(t.s, warOf(factions));
  if (playObject(item)) t.take(item);
  else t.s = handOver(t.s, item);
  return t.give(item, `${stem}-${branch}`);
};

const available = (t, choiceId) => {
  const sign = packWaitChoice(t.s, "vale");
  return sign?.choiceId === choiceId ? sign : undefined;
};

const stock = (t, choiceId) => {
  expect(available(t, choiceId)).toBeDefined();
  t.act("wait");
  expect(t.s.packs[PACK].receipts[choiceId]).toBe(t.s.turn);
  return t.take(BREAD);
};

const revision40 = (state) => {
  const old = structuredClone(state);
  old.packs[PACK].revision = 40;
  return old;
};

describe("Greek supplies", () => {
  it("shares the one Bread at Pherae on repeated visits without settling Alcestis’s household", () => {
    const t = traveler(openGreekGate(greekStart()))
      .move("well")
      .take(WATER)
      .move(COURTYARD)
      .give(WATER, DIONE)
      .take(BREAD)
      .move(PHERAE);
    const pack = () => t.s.packs[PACK];
    const cloth = `${ALCESTIS}-object`;
    const originalCloth = structuredClone(t.s.items[cloth]);
    const serveBread = () => {
      const { action } = cardPlay(t.s, [BREAD, PHERAE_SERVANT]);
      expect(action).toMatchObject({
        kind: "give",
        item: BREAD,
        target: PHERAE_SERVANT,
      });
      expect(packGiveChoice(t.s, action)?.choiceId).toBe(PHERAE_MEAL);
      t.give(BREAD, PHERAE_SERVANT);
      expect(pack().receipts[PHERAE_MEAL]).toBe(t.s.turn);
      expect(pack().receipts[`${ALCESTIS}-hear`]).toBeUndefined();
      expect(pack().choices[`${ALCESTIS}-outcome`]).toBeUndefined();
      expect(t.s.usedUp).toContain(BREAD);
      expect(t.s.gone ?? []).not.toContain(BREAD);
      expect(t.s.items[BREAD].holder).toBe(COURTYARD);
      expect(t.s.items[cloth]).toEqual(originalCloth);
    };

    expect(itemCopies(BREAD)).toEqual([BREAD]);
    t.act("wait");
    expect(pack().receipts[PHERAE_MEAL]).toBeUndefined();
    serveBread();
    const firstMeal = pack().receipts[PHERAE_MEAL];

    settle(t.move(MARKET), ACHARNAE, "second").move(STALL);
    stock(t, PUBLIC_SUPPLY).move(PHERAE);
    serveBread();
    expect(pack().receipts[PHERAE_MEAL]).toBeGreaterThan(firstMeal);
    expect(decodeSave(encodeSave(t.s))).toEqual(t.s);
  }, 60_000);

  it("offers no supply button in a shared battle room; one Wait sets the loaf out once", () => {
    const t = settle(at(traveler(greekStart()), MARKET), ACHARNAE, "first");
    const { world } = dispatchShared({
      op: "create",
      save: encodeSave(t.s),
      seed: 21,
    });
    const present = ["vale", "mara", "ash"];
    for (const actor of ["mara", "ash"]) {
      world.actors[actor].place = MARKET;
      world.actors[actor].visited.push(MARKET);
    }
    const request = (world, op, actor, action) =>
      dispatchShared({ world, op, actor, present, claimed: present, action });
    const threat = request(world, "view", "mara").actions.find(
      (a) => a.kind === "threaten" && a.target === "vale",
    );
    expect(threat).toBeDefined();
    const battle = request(world, "play", "mara", threat);
    expect(battle.ok).toBe(true);
    expect(battle.world.standoffs).toHaveLength(1);

    for (const actor of ["vale", "ash"])
      for (const room of [world, battle.world])
        expect(
          request(room, "view", actor).actions.filter(
            (a) => a.choiceId || a.kind === "choose",
          ),
        ).toEqual([]);
    const wait = (room, actor) =>
      request(room, "play", actor, request(room, "view", actor).actions.find(
        (a) => a.kind === "wait" && !a.sleep && !a.guards,
      ));
    const first = wait(battle.world, "ash");
    expect(first.ok).toBe(true);
    const turn = first.world.packs[PACK].receipts[PRIVATE_SUPPLY];
    expect(turn).toBe(first.world.turn);
    expect(first.world.items[BREAD].holder).toBe(MARKET);
    const again = wait(first.world, "vale");
    expect(again.ok).toBe(true);
    expect(again.world.packs[PACK].receipts[PRIVATE_SUPPLY]).toBe(turn);
  });

  it("lets the guard take any Wine for his want and carry it to Myrto", () => {
    const t = at(traveler(greekStart()), GATE);
    const truce = "greek-truce-wine";
    expect(packThings[truce].type).toBe(WINE);
    expect(t.s.actors[GUARD].want).toMatchObject({ kind: "item", target: WINE });
    t.s.items[truce].holder = "vale";
    t.give(truce, GUARD);
    expect(t.s.log.findLast(({ verb }) => verb === "give")).toMatchObject({
      itemId: truce,
      targetId: GUARD,
      accepted: true,
    });
    expect(homeOf(GUARD, t.s)).toBe(HARBOR);
    expect(t.s.actors[GUARD].want).toMatchObject({
      target: WINE,
      step: { verb: "eat", at: HARBOR, with: MYRTO },
    });
  });

  it("packs Bread into Myrto’s provisions before a second supplier can restock it", () => {
    const world = greekStart();
    world.actors["greek-theban-guard"].place = "greek-cadmea-street";
    world.actors["greek-theban-guard"].guarding = undefined;
    world.actors["greek-market-neighbor"].want = null;
    const t = settle(at(traveler(world), MARKET), ACHARNAE, "first");
    stock(settle(at(t, HOUSE), KNIGHTS, "second"), KITCHEN_SUPPLY);
    t.move(
      "assembly",
      "athens",
      "road-athens-eleusis",
      "eleusis",
      "attic-farm",
      MARKET,
    );
    expect(t.s.items[BREAD].holder).toBe("vale");
    expect(available(t, PRIVATE_SUPPLY)).toBeUndefined();
    const onGround = t.fork().drop(BREAD);
    expect(onGround.s.items[BREAD].holder).toBe(MARKET);
    expect(available(onGround, PRIVATE_SUPPLY)).toBeUndefined();

    at(t, HARBOR);
    t.s.items[FIGS].holder = MYRTO;
    t.s.usedUp = t.s.usedUp.filter((id) => id !== WINE);
    t.s.items[WINE].holder = MYRTO;
    expect(t.s.usedUp).toContain(PROVISIONS);
    t.drop(BREAD);

    const craft = t.s.log.findLast(({ verb }) => verb === "craft");
    expect(craft).toMatchObject({
      actorId: MYRTO,
      itemId: PROVISIONS,
      consumedIds: [BREAD, FIGS, WINE],
    });
    expect(t.s.log.find(({ seq }) => seq === craft.sourceSeq)).toMatchObject({
      verb: "drop",
      itemId: BREAD,
    });
    expect(t.s.usedUp).not.toContain(PROVISIONS);
    expect(t.s.usedUp).toContain(BREAD);
    expect(t.s.items[BREAD].holder).toBe(COURTYARD);

    t.s = decodeSave(encodeSave(t.s));
    expect(t.s.packs[PACK].receipts[KITCHEN_SUPPLY]).toBeGreaterThan(0);
    at(t, MARKET);
    expect(available(t, PRIVATE_SUPPLY)).toBeDefined();
    t.act("wait");
    expect(t.s.packs[PACK].receipts[PRIVATE_SUPPLY]).toBe(t.s.turn);
    expect(t.s.items[BREAD].holder).toBe(MARKET);
    t.take(BREAD);
    expect(cardPlay(t.s, [BREAD]).action).toMatchObject({
      kind: "eat",
      item: BREAD,
    });
    t.act("eat", { item: BREAD, target: null });
    expect(t.s.usedUp).toContain(BREAD);
    expect(t.s.items[BREAD].holder).toBe(COURTYARD);
    expect(available(t, PRIVATE_SUPPLY)).toBeUndefined();
  });

  it("keeps a valid old loaf in the traveler’s selected hand when Bread was used up", () => {
    const t = settle(at(traveler(greekStart()), MARKET), ACHARNAE, "first");
    settle(at(t, HOUSE), KNIGHTS, "second");
    const old = revision40(t.s);
    expect(old.usedUp).toContain(BREAD);
    old.items[KITCHEN_LOAF] = { holder: GUARD, history: [] };
    const held = {
      holder: "vale",
      history: [`Turn ${old.turn}: Dicaeopolis handed Vale the loaf.`],
    };
    old.items[PRIVATE_LOAF] = held;
    old.actors.vale.heldItem = PRIVATE_LOAF;

    t.s = decodeSave(JSON.stringify(old));
    expect(t.s.packs[PACK].revision).toBeGreaterThan(40);
    expect(t.s.usedUp).not.toContain(BREAD);
    expect(t.s.items[BREAD]).toEqual(held);
    expect(t.s.items[KITCHEN_LOAF]).toBeUndefined();
    expect(t.s.items[PRIVATE_LOAF]).toBeUndefined();
    expect(t.s.actors.vale.heldItem).toBe(BREAD);
    expect(available(t, PRIVATE_SUPPLY)).toBeUndefined();
    expect(decodeSave(encodeSave(t.s)).items[BREAD]).toEqual(held);
  });

  it("keeps live Bread custody and leaves an old loaf on a shelf as a local supply", () => {
    const t = settle(at(traveler(greekStart()), MARKET), ACHARNAE, "second");
    const old = revision40(t.move(STALL).s);
    old.items[PUBLIC_LOAF] = { holder: STALL, history: [] };

    const shelf = traveler(decodeSave(JSON.stringify(old)));
    expect(shelf.s.usedUp).toContain(BREAD);
    expect(shelf.s.items[BREAD].holder).toBe(COURTYARD);
    expect(shelf.s.items[PUBLIC_LOAF]).toBeUndefined();
    expect(available(shelf, PUBLIC_SUPPLY)).toBeDefined();

    old.items[PUBLIC_LOAF].holder = "vale";
    old.actors.vale.heldItem = PUBLIC_LOAF;
    old.usedUp = old.usedUp.filter((id) => id !== BREAD);
    old.items[BREAD] = {
      holder: GUARD,
      history: [`Turn ${old.turn}: The guard took the baker’s Bread.`],
    };
    const live = traveler(decodeSave(JSON.stringify(old)));
    expect(live.s.items[BREAD]).toEqual(old.items[BREAD]);
    expect(live.s.items[PUBLIC_LOAF]).toBeUndefined();
    expect(live.s.actors.vale.heldItem).not.toBe(BREAD);
    expect(available(live, PUBLIC_SUPPLY)).toBeUndefined();
  });

  it("keeps a revision 40 recipe’s account when its loaf retires", () => {
    const t = settle(at(traveler(greekStart()), HOUSE), KNIGHTS, "second");
    at(t, HARBOR);
    t.s.usedUp = t.s.usedUp.filter((id) => id !== BREAD);
    t.s.items[BREAD].holder = "vale";
    t.s.items[FIGS].holder = MYRTO;
    t.s.usedUp = t.s.usedUp.filter((id) => id !== WINE);
    t.s.items[WINE].holder = MYRTO;
    t.drop(BREAD);
    const old = revision40(t.s);
    old.items[KITCHEN_LOAF] = { holder: HOUSE, history: [] };
    old.usedUp.push(KITCHEN_LOAF);
    const craft = old.log.findLast(({ verb }) => verb === "craft");
    const drop = old.log.find(({ seq }) => seq === craft.sourceSeq);
    drop.itemId = KITCHEN_LOAF;
    craft.consumedIds[0] = KITCHEN_LOAF;

    const world = decodeSave(JSON.stringify(old));
    const account = world.log.find(({ seq }) => seq === craft.seq);
    expect(account).toMatchObject({ text: craft.text, itemId: PROVISIONS });
    expect(account.verb).toBeUndefined();
    expect(account.consumedIds).toBeUndefined();
    expect(world.items[KITCHEN_LOAF]).toBeUndefined();
    expect(world.items[PROVISIONS]).toEqual(old.items[PROVISIONS]);
  });

  it("returns the offered Water to Dione and bakes with that exact portion", () => {
    expect(new Set(itemCopies(WATER))).toEqual(
      new Set([WATER, AULIS_WATER, "greek-lemnos-neoptolemus-water", "greek-areopagus-witness-water", "greek-lustral-water", "greek-scythian-crag-water", "greek-tauris-water", "greek-troy-water"]),
    );
    const aulis = "greek-aulis", pagasae = "greek-pagasae";
    const t = traveler(openGreekGate(greekStart())).move(pagasae);
    expect(knowsLane(t.s, "vale", pagasae, aulis)).toBe(false);
    for (let i = 0; i < 3 && !knowsLane(t.s, "vale", pagasae, aulis); i++) {
      t.s = waitLiving(t.s, "greek-pagasae-pilot");
      t.talk("pagasae-pilot");
    }
    expect(knowsLane(t.s, "vale", pagasae, aulis)).toBe(true);
    t.move("scylla", aulis);
    expect(legalActions(t.s).some((a) => a.kind === "move" && a.target === GATE)).toBe(false);
    settle(t, "greek-story-euripides-iphigenia-at-aulis", "first").take(AULIS_WATER);
    t.move("scylla", pagasae, COURTYARD, "well").take(WATER).move(COURTYARD);
    expect(packThings[AULIS_WATER].type).toBe(WATER);
    expect(t.s.items[WATER].holder).toBe("vale");
    expect(t.s.items[AULIS_WATER].holder).toBe("vale");

    const wellWater = structuredClone(t.s.items[WATER]);
    const { action } = cardPlay(t.s, [AULIS_WATER, DIONE]);
    expect(action).toMatchObject({
      kind: "give",
      item: AULIS_WATER,
      target: DIONE,
    });
    expect(packGiveChoice(t.s, action)?.choiceId).toBe(
      "greek-return-water-jar",
    );
    t.give(AULIS_WATER, DIONE);

    const world = decodeSave(encodeSave(t.s));
    expect(world.packs[PACK].flags["greek-water-returned"]).toBe(true);
    expect(world.packs[PACK].receipts["greek-return-water-jar"]).toBe(
      world.turn,
    );
    expect(world.log.findLast(({ verb }) => verb === "craft")).toMatchObject({
      itemId: BREAD,
      consumedIds: [AULIS_WATER, "greek-wheat"],
    });
    expect(world.items[AULIS_WATER].holder).toBe("greek-aulis");
    expect(world.items[WATER]).toEqual(wellWater);
  });
});
