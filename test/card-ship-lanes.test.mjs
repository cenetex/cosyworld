import { describe, it, expect } from "vitest";
import {
  createWorld,
  encodeSave,
  decodeSave,
  play,
  laneTalkFacts,
} from "../v2/card-game/world.mjs";
import { dispatchShared } from "../v2/card-game/shared-world.mjs";
import { applyGeneratedText, narrativeContext } from "../v2/card-game/narrative.mjs";
import { createQuestTable, previewRequest } from "../v2/card-game/quest-hand.mjs";
import { resolveLegalAction } from "../v2/card-game/rules.mjs";
import { pickedQuestAction } from "../v2/card-game/quest-action.mjs";
import { sharedContext } from "../v2/card-game/shared-narrator.mjs";
import {
  knowsLane,
  learnLane,
  summonTransport,
} from "../v2/card-game/pack-transport.mjs";
import { packDefinitions } from "../v2/card-game/pack-registry.mjs";
import { knowsFact } from "../v2/card-game/knowledge.mjs";
import { openDoorStart, openSeas } from "./helpers/open-door.mjs";
import { stowProvisions } from "./helpers/provisions.mjs";
import { reload } from "./helpers/play.mjs";

const players = ["vale", "mara"];
function setup(
  dock,
  packScopes = { "greek-drama": "full" },
  ship = "greek-ship",
) {
  const s = dispatchShared({
    op: "create",
    save: encodeSave(createWorld({ packScopes })),
  }).world;
  for (const id of players) s.actors[id].place = dock;
  summonTransport(s, ship, dock);
  s.crossings["pond-greek-harbor"].discovered = true;
  return s;
}
const ask = (world, actor, op = "view", extra = {}) =>
  dispatchShared({
    world,
    actor,
    op,
    claimed: players,
    present: players,
    ...extra,
  });
function act(world, actor, kind, target) {
  // A standoff locks the room; the walkthrough talks its way out first.
  const fight = world.standoffs.find(
    (c) => c.location === world.actors[actor].place,
  );
  const party =
    fight &&
    players.find((id) => [fight.challenger, fight.defender].includes(id));
  if (party && kind !== "talk")
    world = act(
      world,
      party,
      "talk",
      fight.challenger === party ? fight.defender : fight.challenger,
    );
  const action = ask(world, actor).actions.find(
    (a) => a.kind === kind && (target === undefined || a.target === target),
  );
  expect(action, `${actor} ${kind} ${target ?? ""}`).toBeDefined();
  const result = ask(world, actor, "play", { action });
  expect(result.ok, result.error).toBe(true);
  return reload(result.world);
}
// Lay a carried thing down where the actor stands.
function drop(world, actor, item) {
  const action = ask(world, actor).actions.find(
    (a) => a.kind === "drop" && a.item === item,
  );
  expect(action, `${actor} drop ${item}`).toBeDefined();
  const result = ask(world, actor, "play", { action });
  expect(result.ok, result.error).toBe(true);
  return reload(result.world);
}
const courses = (s, actor) =>
  ask(s, actor)
    .actions.filter((a) => a.kind === "course")
    .map((a) => a.target)
    .sort();

describe("knowing a lane is personal", () => {
  it("a shore traveller knows the Black Pond lanes and a Greek resident its home sea", () => {
    const s = setup("pond");
    expect(knowsLane(s, "vale", "pond", "greek-harbor")).toBe(true);
    expect(knowsLane(s, "vale", "greek-harbor", "pond")).toBe(true);
    expect(knowsLane(s, "mara", "greek-harbor", "greek-piraeus")).toBe(false);
    expect(
      knowsLane(s, "greek-antigone", "greek-harbor", "greek-piraeus"),
    ).toBe(true);
    expect(
      knowsLane(s, "greek-shipmaster", "greek-harbor", "greek-piraeus"),
    ).toBe(true);
    expect(
      knowsLane(s, "greek-pagasae-pilot", "greek-pagasae", "greek-lemnos"),
    ).toBe(true);
  });

  it("everyone who sails a lane learns it, both ways", () => {
    let s = dispatchShared({
      op: "create",
      save: encodeSave(openSeas()),
    }).world;
    for (const id of players) s.actors[id].place = "greek-piraeus";
    // Roaming residents, such as the Bard, may be aboard; set them ashore.
    for (const a of Object.values(s.actors))
      if (a.place === "greek-ship") a.place = s.transports["greek-ship"].dock;
    s.transports["greek-ship"].riders = [];
    summonTransport(s, "greek-ship", "greek-piraeus");
    // Vale has sailed home from Piraeus before; Mara knows only the jetty
    // lane, which is enough to board.
    learnLane(s, "vale", "greek-piraeus", "greek-harbor");
    learnLane(s, "mara", "greek-piraeus", "hoppycat-signal-jetty");
    s = reload(s);
    s = act(s, "vale", "move", "greek-ship");
    s = act(s, "mara", "move", "greek-ship");
    expect(courses(s, "vale")).toContain("greek-harbor");
    expect(knowsLane(s, "mara", "greek-piraeus", "greek-harbor")).toBe(false);
    s = act(s, "vale", "course", "greek-harbor");
    s = act(s, "mara", "wait");
    expect(knowsLane(s, "mara", "greek-piraeus", "greek-harbor")).toBe(true);
    expect(knowsLane(s, "mara", "greek-harbor", "greek-piraeus")).toBe(true);
  });

  it("learns the Scylla lane to Lemnos by Talk and sails both ways without provisions", () => {
    const pagasae = "greek-pagasae";
    const lemnos = "greek-lemnos";
    const scylla = "greek-scylla";
    const pilot = "greek-pagasae-pilot";
    let s = setup(pagasae, {}, scylla);
    stowProvisions(s, "greek-harbor");
    const charybdisDock = s.transports["greek-ship"].dock;
    const talk = ask(s, "vale").actions.find(
      (a) => a.kind === "talk" && a.target === pilot,
    );
    expect(talk).toBeDefined();
    const played = ask(s, "vale", "play", { action: talk });
    expect(played.ok, played.error).toBe(true);
    const laneCards = (events) => events.flatMap((e) => e.exchanged ?? [])
      .filter((e) => e.from === pilot && e.to === "vale").flatMap((e) => e.cards).filter((c) => c.kind === "lane");
    expect(laneCards(played.events)).toEqual([
      { kind: "lane", id: lemnos, at: pagasae, factId: `lane:${pagasae}>${lemnos}`, fresh: true },
    ]);
    expect(played.events.some((e) => e.disclosedFactId)).toBe(false);
    s = reload(played.world);
    expect(s.knowledge.known.vale[`lane:${pagasae}>${lemnos}`]).toMatchObject({ teller: pilot });
    expect(knowsLane(s, "vale", pagasae, lemnos)).toBe(true);
    expect(knowsLane(s, "vale", lemnos, pagasae)).toBe(true);
    expect(knowsFact(s, "mara", `lane:${pagasae}>${lemnos}`)).toBe(false);
    const chart = act(s, "vale", "talk", pilot);
    expect(knowsLane(chart, "vale", pagasae, "greek-sicily")).toBe(true);
    const egyptChart = act(chart, "vale", "talk", pilot);
    expect(knowsLane(egyptChart, "vale", pagasae, "greek-egypt-tomb")).toBe(true);
    const outOfDirections = act(egyptChart, "vale", "talk", pilot);
    expect(laneCards(outOfDirections.log).map((card) => card.factId)).toEqual([
      `lane:${pagasae}>${lemnos}`,
      `lane:${pagasae}>greek-sicily`,
      `lane:${pagasae}>greek-egypt-tomb`,
    ]);
    expect(knowsLane(outOfDirections, "vale", pagasae, "greek-aulis")).toBe(false);
    expect(knowsLane(outOfDirections, "vale", "greek-harbor", "greek-piraeus")).toBe(false);
    learnLane(s, "mara", pagasae, "greek-sicily");
    expect(knowsLane(s, "mara", pagasae, lemnos)).toBe(false);
    expect(ask(s, "vale").exits).not.toContain("greek-ship");
    s = act(s, "vale", "move", scylla);
    s = act(s, "mara", "move", scylla);
    expect(courses(s, "vale")).toContain(lemnos);
    expect(courses(s, "mara")).toEqual(["greek-sicily"]);
    s = act(s, "vale", "course", lemnos);
    s = act(s, "mara", "wait");
    s = act(s, "vale", "move", lemnos);
    expect(s.actors.vale.place).toBe(lemnos);
    expect(knowsLane(s, "mara", lemnos, pagasae)).toBe(true);
    s = act(s, "mara", "course", pagasae);
    s = act(s, "mara", "wait");
    s = act(s, "mara", "move", pagasae);
    expect(s.actors.mara.place).toBe(pagasae);
    expect(s.transports["greek-ship"].dock).toBe(charybdisDock);
    expect(s.items["greek-provisions"].holder).toBe("greek-harbor");
  });

  it("the Travel Provisions aboard open the Wine-Dark Harbor to Piraeus lane for everyone on deck", () => {
    const fresh = (dock, local = createWorld()) => {
      const s = dispatchShared({
        op: "create",
        save: encodeSave(local),
      }).world;
      for (const id of players) s.actors[id].place = dock;
      s.actors["greek-shipmaster"].want = null;
      summonTransport(s, "greek-ship", dock);
      s.crossings["pond-greek-harbor"].discovered = true;
      return reload(s);
    };
    // A default save, without the Open Door.
    let s = act(fresh("pond"), "vale", "move", "greek-ship");
    expect(s.packs["greek-drama"].scope).toBe("opening");
    expect(courses(s, "vale")).toEqual(["greek-harbor"]);
    s = act(fresh("greek-harbor"), "vale", "move", "greek-ship");
    expect(courses(s, "vale")).toEqual(["pond"]);
    // Piraeus is Thebes's sea exit: before Dione's invitation the
    // provisions aboard already sail there (rules 94).
    s = fresh("greek-harbor");
    stowProvisions(s, "greek-ship");
    s = act(reload(s), "vale", "move", "greek-ship");
    expect(courses(s, "vale")).toEqual(["greek-piraeus", "pond"]);
    // After it, Mara carries the provisions aboard. Carried, they open
    // nothing (rules 102); laid on deck they open the lane for both, though
    // Mara has not heard it.
    s = fresh("greek-harbor", openDoorStart());
    stowProvisions(s, "mara");
    s = act(reload(s), "vale", "move", "greek-ship");
    expect(courses(s, "vale")).toEqual(["pond"]);
    s = act(s, "mara", "move", "greek-ship");
    expect(courses(s, "vale")).toEqual(["pond"]);
    expect(courses(s, "mara")).toEqual(["pond"]);
    s = drop(s, "mara", "greek-provisions");
    expect(s.items["greek-provisions"].holder).toBe("greek-ship");
    expect(courses(s, "vale")).toEqual(["greek-piraeus", "pond"]);
    expect(courses(s, "mara")).toEqual(["greek-piraeus", "pond"]);
    expect(knowsLane(s, "mara", "greek-harbor", "greek-piraeus")).toBe(false);
    s = act(s, "vale", "course", "greek-piraeus");
    s = act(s, "mara", "wait");
    s = act(s, "vale", "move", "greek-piraeus");
    expect(s.actors.vale.place).toBe("greek-piraeus");
    expect(knowsLane(s, "vale", "greek-harbor", "greek-piraeus")).toBe(true);
    // The Long Walls inland are open: no burial or truce is needed.
    expect(ask(s, "vale").exits).toContain("greek-road-athens-piraeus");
    // The voyage leaves the provisions whole on deck (rules 102); they do not
    // open the jetty, which waits for a thing of its own.
    expect(s.items["greek-provisions"].holder).toBe("greek-ship");
    expect(courses(s, "mara")).toEqual(["greek-harbor"]);
    // The lane home stays open with the provisions left on the quay; only
    // the onward lane closes.
    stowProvisions(s, "greek-piraeus");
    s = reload(s);
    expect(courses(s, "mara")).toEqual(["greek-harbor"]);
  });

  it("reveals Myrto’s own card on the first tap without spending a second card on directions", () => {
    const myrto = "greek-shipmaster", table = createQuestTable(text => text);
    const s = setup("greek-harbor");
    s.actors[myrto].place = "greek-harbor";
    s.actors[myrto].trust.vale = 0;
    const { quest } = previewRequest(table(s, "vale", [myrto])[0], "vale");
    const { actions } = ask(s, "vale");
    const picked = pickedQuestAction(quest, actions).action;
    const action = resolveLegalAction(s, picked, "vale");
    expect(action.requestOwner).toBe(myrto);
    const wrongOwner = resolveLegalAction(s, { ...picked, requestOwner: "mara" }, "vale");
    expect(wrongOwner.requestOwner).toBeUndefined();
    expect(resolveLegalAction(s, { ...picked, key: "missing" }, "vale")).toBeUndefined();
    const result = ask(s, "vale", "play", { action });
    expect(result.ok, result.error).toBe(true);
    const after = reload(result.world);
    expect(table(after, "vale", [myrto])[0].quest).toMatchObject({
      target: "greek-ship", step: { verb: "lay", items: ["greek-provisions"] },
    });
    expect(knowsLane(after, "vale", "greek-harbor", "greek-piraeus")).toBe(false);
    const talk = after.log.findLast(e => e.actorId === "vale" && e.verb === "talk");
    expect(talk.exchanged.find(e => e.from === myrto).cards).toMatchObject([{ kind: "want" }]);
    expect(actions.find(a => a.key === action.key).requestOwner).toBeUndefined();
    const chart = table(after, "vale", [myrto]).find(entry => entry.id === `offer:${myrto}:talk`);
    expect(chart).toMatchObject({ owner: myrto, quest: null });
    const reveal = pickedQuestAction(previewRequest(chart, "vale").quest, ask(after, "vale").actions).action;
    const heard = ask(after, "vale", "play", { action: reveal });
    expect(heard.ok, heard.error).toBe(true);
    const last = reload(heard.world);
    const factId = "lane:greek-harbor>greek-piraeus";
    const reply = last.log.findLast(e => e.actorId === "vale" && e.verb === "talk");
    expect(reply.exchanged.find(e => e.from === myrto).cards).toEqual([
      { kind: "lane", at: "greek-harbor", id: "greek-piraeus", factId, fresh: true },
    ]);
    expect(last.knowledge.facts[factId].text).toMatch(/Piraeus Quays.*Travel Provisions/u);
    expect(last.knowledge.known.vale[factId].teller).toBe(myrto);
    expect(knowsLane(last, "vale", "greek-harbor", "greek-piraeus")).toBe(true);
    expect(knowsLane(last, "mara", "greek-harbor", "greek-piraeus")).toBe(false);
    expect(table(last, "vale", [myrto]).map(entry => entry.id)).toEqual([`offer:${myrto}`]);
    expect(ask(last, "vale").actions.some(a => a.kind === "talk" && a.target === myrto)).toBe(false);
    stowProvisions(last, "greek-harbor");
    expect(courses(act(last, "vale", "move", "greek-ship"), "vale")).not.toContain("greek-piraeus");
  });

  it("reveals Myrto’s request on the next Talk even if the lane went unsaid", () => {
    const myrto = "greek-shipmaster", table = createQuestTable(text => text);
    let s = setup("greek-harbor");
    s.actors[myrto].place = "greek-harbor";
    s.actors[myrto].trust.vale = 0;
    const action = ask(s, "vale").actions.find(a => a.kind === "talk" && a.target === myrto);
    const first = ask(s, "vale", "play", { action });
    expect(first.ok, first.error).toBe(true);
    s = reload(first.world);
    expect(table(s, "vale", [myrto])).toMatchObject([{ owner: myrto, quest: null }]);
    s = act(s, "vale", "talk", myrto);
    expect(table(s, "vale", [myrto])).toMatchObject([{
      owner: myrto,
      quest: { target: "greek-ship", step: { verb: "lay", items: ["greek-provisions"] } },
    }, { id: `offer:${myrto}:talk`, owner: myrto, quest: null }]);
    expect(knowsLane(s, "vale", "greek-harbor", "greek-piraeus")).toBe(false);
    const talk = s.log.findLast(e => e.actorId === "vale" && e.verb === "talk");
    expect(talk.exchanged.find(e => e.from === myrto).cards).toMatchObject([{ kind: "want" }]);
    s = act(s, "vale", "talk", myrto);
    expect(knowsLane(s, "vale", "greek-harbor", "greek-piraeus")).toBe(true);
  });

  it("charts a sea lane after Myrto's reply reveals the route", () => {
    let s = setup("greek-harbor");
    s.actors["greek-shipmaster"].place = "greek-harbor";
    s = reload(s);
    const talk = ask(s, "vale").actions.find(
      (a) => a.kind === "talk" && a.target === "greek-shipmaster",
    );
    expect(talk).toBeDefined();
    const result = play(ask(s, "vale").world, talk, s.revision, "vale");
    expect(result.ok, result.error).toBe(true);
    let world = result.state;
    const context = narrativeContext(world, talk);
    const disclosure = context.disclosures?.[0];
    expect(disclosure).toMatchObject({
      speaker: "greek-shipmaster",
      listener: "vale",
    });
    expect(disclosure.factId).toMatch(/^lane:greek-harbor>/);
    // A gated lane is told with the thing that opens it.
    expect(disclosure.text).toMatch(/Piraeus Quays.*Travel Provisions/u);
    // Talk context names the lanes Myrto knows from here.
    const myrto = context.entities.find((e) => e.id === "greek-shipmaster");
    expect(myrto.facts.some((f) => /^I know ships sail from/.test(f))).toBe(
      true,
    );
    expect(myrto.facts).toContainEqual(expect.stringMatching(/inland road toward Thebes on foot.*Pagasae to Lemnos/u));
    const [from, to] = disclosure.factId.slice(5).split(">");
    expect(knowsLane(world, "vale", from, to)).toBe(false);
    expect(knowsFact(world, "vale", disclosure.factId)).toBe(false);
    const { factId, speaker, listener, eventSeq } = disclosure;
    world = applyGeneratedText(world, context, {
      model: "fixture",
      revision: context.revision,
      entries: [{
        id: speaker,
        text: "You'll need Travel Provisions aboard to sail from this harbor to Piraeus Quays.",
        disclosed: { factId, speaker, listener, eventSeq },
      }],
    });
    expect(knowsLane(world, "vale", from, to)).toBe(true);
    expect(knowsFact(world, "vale", disclosure.factId)).toBe(true);
    expect(reload(world).routeKnowledge.vale).toContainEqual([
      `sea:${from}`,
      `sea:${to}`,
    ]);
    // A save told older words loads with the lane's current words.
    world.knowledge.facts[disclosure.factId].text = "Ships leave at dawn.";
    const saved = decodeSave(JSON.stringify(world)).knowledge.facts;
    expect(saved[disclosure.factId].text).toBe(disclosure.text);
  });

  it("Talk context at a port lists the lanes the speaker knows from it", () => {
    const s = setup("greek-harbor");
    expect(laneTalkFacts(s, "vale")).toEqual([
      expect.stringMatching(/Harbor to Black pond/u),
    ]);
    s.actors.vale.place = "station";
    expect(laneTalkFacts(s, "vale")).toEqual([]);
  });

  it("keeps Myrto's inland directions at the harbor and behind the Ajax opening", () => {
    const s = setup("greek-harbor");
    const myrto = "greek-shipmaster";
    const advice = expect.stringMatching(/inland road toward Thebes on foot/u);
    s.actors[myrto].place = "greek-harbor";
    s.packs["greek-drama"].flags["greek-ajax-open"] = false;
    expect(laneTalkFacts(s, myrto)).not.toContainEqual(advice);
    s.packs["greek-drama"].flags["greek-ajax-open"] = true;
    expect(laneTalkFacts(s, myrto)).toContainEqual(advice);
    s.actors[myrto].place = "pond";
    expect(laneTalkFacts(s, myrto)).not.toContainEqual(advice);
  });

  it("a saved lane must be a real lane", () => {
    const s = setup("pond");
    s.routeKnowledge.vale = [["sea:pond", "sea:greek-piraeus"]];
    expect(() => reload(s)).toThrow();
  });
});

it("gives no dock of any ship more than three lanes", () => {
  const crowded = packDefinitions.flatMap((pack) =>
    Object.entries(pack.transports || {}).flatMap(([id, ship]) =>
      ship.docks
        .map((dock) => {
          const near = new Set(
            ship.lanes.flatMap((l) => (l.from === dock ? [l.to] : l.to === dock ? [l.from] : [])),
          );
          return [`${id}@${dock}`, near.size];
        })
        .filter(([, n]) => n > 3),
    ),
  );
  expect(crowded).toEqual([]);
});
