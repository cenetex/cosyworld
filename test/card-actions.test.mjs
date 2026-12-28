import { readFileSync } from "node:fs";
import { describe, it, expect } from "vitest";
import {
  availableCards,
  cardActions,
  cardChoices,
  cardPlay,
  playLabel,
  TOO_MANY_ITEMS,
  playText,
  restPlays,
} from "../v2/card-game/cards.mjs";
import { narrativeContext, turnOutcome } from "../v2/card-game/narrative.mjs";
import { theName } from "../v2/card-game/combat-beats.mjs";
import { packDefinitions } from "../v2/card-game/pack-registry.mjs";
import { isArcanum } from "../v2/card-game/world/arcana.mjs";
import {
  createWorld,
  decodeSave,
  encodeSave,
  legalActions,
  matchingActions,
  play,
} from "../v2/card-game/world.mjs";

function meeting() {
  const world = createWorld();
  world.actors.moth.place = "station";
  world.items.lamp.holder = "vale";
  world.actors.vale.heldItem = "lamp";
  return world;
}
const kinds = (world, cards) =>
  cardActions(world, cards).actions.map((a) => a.kind);
function primary(world, cards) {
  const offer = cardActions(world, cards).actions[0];
  expect(offer).toBeTruthy();
  expect(legalActions(world)).toContainEqual(offer);
  expect(cardActions(world, [...cards].reverse()).actions).toEqual(
    cardActions(world, cards).actions,
  );
  return offer;
}
describe("named card actions", () => {
  it("offers one explicit follow-up on the refused item, leaving Talk on its owner", () => {
    let world = meeting();
    // Behind the station: the station is a sanctuary, where no one attacks.
    world.actors.vale.place = world.actors.moth.place = "behind-station";
    world.items.bell.holder = "moth";
    const before = encodeSave(world);
    expect(kinds(world, ["moth"])).toEqual([]);
    expect(kinds(world, ["vale", "moth"])).toEqual([]);
    expect(matchingActions(world, ["moth"]).map((a) => a.kind)).toEqual(["talk"]);
    const ask = primary(world, ["cloth", "moth"]);
    expect(ask.kind).toBe("ask");
    expect(encodeSave(world)).toBe(before);
    world = play(world, ask).state;
    expect(world.standoffs).toHaveLength(0);
    expect(kinds(world, ["moth"])).toEqual([]);
    expect(legalActions(world).some((a) => a.kind === "talk" && a.target === "moth")).toBe(true);
    expect(kinds(world, ["bell"])).toEqual(["ask"]);
    const threat = primary(world, ["cloth"]);
    expect(playLabel(threat)).toBe("Threaten Pip for Black cloth");
    expect(cardActions(world, ["moth", "cloth"]).actions).toEqual([threat]);
    expect(cardPlay(world, ["cloth", "moth"]).action).toEqual(threat);
    expect(matchingActions(world, ["cloth", "moth"])).toEqual([threat]);
    const result = play(world, threat);
    expect(result.ok).toBe(true);
    world = result.state;
    expect(world.standoffs[0].item).toBe("cloth");
    expect(kinds(world, ["moth"])).toEqual(["attack"]);
    expect(kinds(world, ["vale"])).toEqual(["guard"]);
    const here = world.actors.vale.place;
    expect(kinds(world, [here])).toEqual(["wait"]);
    expect(playLabel(primary(world, ["vale"]))).toBe("Guard");
  });
  it("keeps a refused flask contestable across turns without pulling in the Station crowd", () => {
    const s = meeting();
    s.actors.keeper.place = "station";
    s.items.oil.holder = "keeper";
    const refused = play(s, primary(s, ["keeper", "oil"])).state;
    expect(refused.standoffs).toEqual([]);
    const next = play(refused, legalActions(refused).find(a => a.kind === "wait")).state;
    const kept = { requester: "vale", holder: "keeper", item: "oil" };
    const restored = decodeSave(encodeSave(next));
    expect(turnOutcome(restored).refusedAsk).toEqual(kept);
    expect(narrativeContext(restored, null, id => id === "moth").outcome.refusedAsk).toEqual(kept);
    expect(narrativeContext(restored, null, id => id === "oil").outcome.refusedAsk).toBeUndefined();
    restored.items.oil.holder = "vale";
    expect(turnOutcome(restored).refusedAsk).toBeUndefined();
    const challenge = primary(next, ["keeper", "oil"]);
    expect(challenge).toMatchObject({ kind: "threaten", target: "keeper", item: "oil" });
    const fighting = decodeSave(encodeSave(play(next, challenge).state));
    expect(Object.keys(fighting.standoffs[0].resolve).sort()).toEqual(["keeper", "vale"]);
    const attack = primary(fighting, ["keeper"]);
    expect(attack.kind).toBe("attack");
    expect(play(fighting, attack).ok).toBe(true);
    expect(kinds(fighting, ["moth"])).not.toContain("attack");
  });
  it("does not escalate a successful Ask, resolved refusal, or protected encounter", () => {
    const world = meeting();
    world.items.bell.holder = "moth";
    const accepted = play(world, primary(world, ["bell"])).state;
    expect(accepted.items.bell.holder).toBe("vale");
    expect(kinds(accepted, ["cloth"])).toEqual(["ask"]);
    const refused = play(world, primary(world, ["cloth"])).state;
    for (const change of [
      (s) => { s.actors.moth.trust.vale = 2; },
      (s) => { s.peaceUntil.moth = s.turn + 1; },
      (s) => { s.log.findLast((e) => e.actorId === "vale" && e.verb === "ask").generated = true; },
      (s) => { s.log.findLast((e) => e.actorId === "vale" && e.verb === "ask").verb = "trade"; },
    ]) {
      const changed = structuredClone(refused);
      change(changed);
      expect(kinds(changed, ["cloth"])).toEqual(["ask"]);
    }
  });
  it("keeps every visible card and pair to at most one play", () => {
    const world = meeting();
    const ids = availableCards(world);
    for (const [i, id] of ids.entries()) {
      for (const cards of [[id], ...ids.slice(i + 1).map((other) => [id, other])]) {
        expect(cardActions(world, cards).actions.length, cards.join("+")).toBeLessThanOrEqual(1);
      }
    }
  });
  it("names the recipient, owner, trade items and invited person", () => {
    const world = meeting();
    expect(playLabel(primary(world, ["lamp", "moth"]))).toBe("Give to Pip");
    expect(playLabel(primary(world, ["cloth"]))).toBe(
      "Ask Pip for Black cloth",
    );
    expect(primary(world, ["cloth", "moth"]).kind).toBe("ask");
    expect(playLabel(primary(world, ["lamp", "cloth"]))).toBe(
      "Trade Lamp for Black cloth",
    );
    expect(playLabel(primary(world, ["moth", "pond"]))).toBe(
      "Invite Pip along",
    );
    expect(playLabel(primary(world, ["lamp", "pond"]))).toBe(
      "Carry to Black pond",
    );
    expect(primary(world, ["vale", "pond"]).kind).toBe("move");
    expect(primary(world, ["lamp", "station"]).kind).toBe("drop");
  });
  it("supports use and uncover in either order", () => {
    const world = meeting();
    world.items.oil.holder = "vale";
    world.items.cloth.holder = "vale";
    expect(kinds(world, ["vale", "lamp"])).toEqual([]);
    // The flask refuels an empty lamp on its own; the pair has no play.
    expect(kinds(world, ["oil", "lamp"])).toEqual([]);
    world.items.cloth.holder = "lamp";
    expect(playLabel(primary(world, ["cloth", "lamp"]))).toBe("Take");
    world.items.lamp.holder = "station";
    world.items.cloth.holder = "vale";
    expect(kinds(world, ["lamp", "station"])).toEqual(["take"]);
    world.items.lamp.lit = true;
    expect(kinds(world, ["lamp", "station"])).toEqual(["take"]);
    expect(kinds(world, ["bell", "station"])).toEqual(["take"]);
  });
  it("shows the wait verb as Wait", () => {
    const world = createWorld();
    const { action, hint } = cardPlay(world, ["vale"]);
    expect(action.kind).toBe("wait");
    expect(playLabel(action)).toBe("Wait");
    expect(hint).toBe("Vale waits one turn.");
  });

  it("names the combat verbs Strike and Guard over the rules kinds", () => {
    const strike = { kind: "attack", actor: "vale", target: "keeper" };
    const brace = { kind: "guard", actor: "moth", target: null };
    const guard = { kind: "intercept", actor: "moth", target: "vale" };
    expect(playLabel(strike)).toBe("Strike");
    expect(playLabel(brace)).toBe("Guard");
    expect(playLabel(guard)).toBe("Guard");
    expect(playText(strike)).toBe("Vale strikes the keeper.");
    expect(playText(brace)).toBe("Pip stands guard.");
    expect(playText(guard)).toBe("Pip guards Vale.");
  });
  it("lists local fixtures and carries spoken clues through Talk", () => {
    const world = createWorld();
    world.actors.vale.place = "clearing";
    const local = cardActions(world, ["clearing"]).actions;
    expect(local.map(playLabel)).toEqual(["Ring the Steam Clock"]);
    expect(local).toEqual([cardPlay(world, ["clearing"]).action]);
    world.actors.vale.place = "greek-gate";
    world.crossings["pond-greek-harbor"].discovered = true;
    expect(cardActions(world, ["greek-guard"]).actions).toEqual([]);
    const story = legalActions(world).filter(
      (a) => a.kind === "talk" && a.target === "greek-guard",
    );
    expect(story[0].kind).toBe("talk");
    // The decree is told on meeting the guard; it is never a button.
    expect(legalActions(world).some((a) => a.kind === "choose")).toBe(false);
    for (const action of story)
      expect(legalActions(world)).toContainEqual(action);
  });
  it("offers no authored choose play, even for a choice with no trigger", () => {
    const pack = packDefinitions.find((p) => p.id === "badger-forest");
    const { choices } = pack;
    pack.choices = [
      ...(choices ?? []),
      {
        id: "test-inspect-cloth",
        at: "clearing",
        subject: "cloth",
        label: "Inspect the cloth",
        text: "Vale inspects the cloth.",
        effects: [],
      },
    ];
    try {
      const world = createWorld();
      world.actors.vale.place = "clearing";
      world.items.cloth.holder = "vale";
      expect(legalActions(world).some((a) => a.kind === "choose")).toBe(false);
      expect(kinds(world, ["cloth"])).not.toContain("choose");
    } finally {
      if (choices === undefined) delete pack.choices;
      else pack.choices = choices;
    }
  });
  it("keeps selections with no play free and provides a pairing hint", () => {
    const world = meeting(),
      before = encodeSave(world);
    for (const cards of [
      [],
      ["missing"],
      ["vale", "lamp", "bell"],
    ]) {
      const result = cardActions(world, cards);
      expect(result.actions).toEqual([]);
      expect(result.hint).toBeTruthy();
    }
    expect(encodeSave(world)).toBe(before);
  });
  it("names no item pairing for a selection with no play", () => {
    const world = meeting();
    world.actors.keeper.place = "station";
    world.items.oil.holder = world.items.cloth.holder = "vale";
    world.items.bell.holder = "station";
    for (const cards of [
      ["lamp", "bell"],
      ["oil", "lamp"],
    ])
      expect(cardActions(world, cards)).toEqual({ actions: [], hint: "" });
    expect(kinds(world, ["moth", "keeper"])).toEqual([]);
    for (const id of ["oil", "cloth", "lamp"]) {
      const { actions, hint } = cardActions(world, [id]);
      expect(actions).toEqual([]);
      expect(hint).toBe(`Vale holds ${theName(id)}.`);
      expect(kinds(world, [id, "station"])).toEqual(["drop"]);
    }
    expect(kinds(world, ["oil", "moth"])).toEqual(["give"]);
  });
  it("hints at Ask only when an Ask for that person is legal", () => {
    const ask = /ask for it/u;
    const world = meeting();
    expect(legalActions(world).some((a) => a.kind === "ask")).toBe(true);
    expect(cardActions(world, ["moth"]).hint).toMatch(ask);
    // Pip carries nothing, so nothing can be asked for.
    world.items.cloth.holder = "station";
    expect(legalActions(world).some((a) => a.kind === "ask")).toBe(false);
    expect(cardActions(world, ["moth"]).hint).not.toMatch(ask);
    // A present resident not yet met has no plays, so no hint names one.
    const unmet = createWorld({ opening: true });
    unmet.actors.moth.place = unmet.actors.vale.place;
    delete unmet.opening.met.moth;
    expect(availableCards(unmet)).toContain("moth");
    expect(cardActions(unmet, ["moth"])).toEqual({ actions: [], hint: "" });
  });
  it("says why Take is missing when the avatar's hands are full", () => {
    const world = createWorld({ opening: false });
    world.items.oil.holder = "station";
    expect(kinds(world, ["oil"])).toEqual(["take"]);
    for (const id of ["lamp", "bell", "hoppycat-red-thread-spool"])
      world.items[id].holder = "vale";
    world.items.cloth.holder = "station";
    for (const cards of [["oil"], ["vale", "oil"], ["oil", "vale"]]) {
      expect(cardPlay(world, cards).action).toBeFalsy();
      expect(cardActions(world, cards).hint).toBe(TOO_MANY_ITEMS);
    }
    world.items.bell.holder = "station";
    expect(cardActions(world, ["oil"]).hint).not.toBe(TOO_MANY_ITEMS);
  });
  it("puts the full-hands reason in the context button, not on cards", () => {
    const read = (file) =>
      readFileSync(new URL(`../v2/card-game/${file}`, import.meta.url), "utf8");
    const app = read("app.mjs"),
      actionPanel = read("action-panel.mjs"),
      handCards = read("hand-cards.mjs");
    const body = (source, name) => {
      const match = new RegExp(`^ *function ${name}\\(`, "m").exec(source);
      const at = match.index;
      const next = source.slice(at + 1).search(/\n *function /);
      return next < 0 ? source.slice(at) : source.slice(at, at + 1 + next);
    };
    // The context button names the item and never plays (#2018, #2023).
    const actions = body(actionPanel, "renderActions");
    expect(actions).toContain('[crowded, "carry"]');
    expect(actions).toContain("blockPlay(blocked, kind);");
    expect(body(actionPanel, "blockPlay")).toContain('"aria-disabled", "true"');
    expect(body(app, "updateCardCooldown")).toContain(
      "selectionBlocked() && !button.dataset.blocked",
    );
    // Cards keep their accessible name and tooltip.
    for (const name of ["card", "updateCardSelection"]) {
      expect(body(handCards, name)).not.toContain("TOO_MANY_ITEMS");
      expect(body(handCards, name)).not.toMatch(/\.title\b/u);
    }
  });
  it("places carried and nested items directly after their holders", () => {
    const world = meeting();
    world.items.oil.holder = "vale";
    world.items.cloth.holder = "lamp";
    world.items["elysium-wayfinder"].holder = "station";
    const cards = availableCards(world).filter((id) => !isArcanum(id));
    expect(cards.slice(0, 5)).toEqual(["vale", "lamp", "cloth", "oil", "moth"]);
    expect(
      cards.slice(cards.indexOf("station"), cards.indexOf("pond")),
    ).toEqual(["station", "elysium-wayfinder", "bell"]);
    expect(cards.slice(-2)).toEqual(["pond", "behind-station"]);
    world.items.lamp.holder = "moth";
    const moved = availableCards(world);
    expect(
      moved.slice(moved.indexOf("moth"), moved.indexOf("moth") + 3),
    ).toEqual(["moth", "lamp", "cloth"]);
  });
});

describe("Sleep after a Wait (#2028)", () => {
  const waited = () => {
    const world = createWorld();
    const wait = legalActions(world).find((a) => a.kind === "wait");
    return play(world, wait, world.revision).state;
  };
  const labels = (world, again, cards = ["vale"]) =>
    restPlays(world, cardActions(world, cards).actions, again, cards).map(
      playLabel,
    );
  it("offers Sleep only for the same cards chosen again", () => {
    const world = waited();
    expect(legalActions(world).some((a) => a.sleep)).toBe(true);
    expect(labels(world, true)).toEqual(["Sleep"]);
    expect(labels(world, false)).toEqual(["Wait"]);
    expect(labels(createWorld(), true)).toEqual(["Wait"]);
  });
  it("gives Wake and Sleep on their own selections", () => {
    const world = waited();
    const place = world.actors.vale.place;
    world.actors.vale.sleeping = { since: world.turn, place, present: [] };
    expect(labels(world, false)).toEqual(["Wake"]);
    expect(labels(world, true)).toEqual(["Wake"]);
    expect(labels(world, false, ["vale", place])).toEqual(["Sleep on"]);
    expect(playLabel(cardPlay(world, [place, "vale"]).action)).toBe("Sleep on");
  });
});

describe("Wait gives way; a wait at sea is Sail (#2027)", () => {
  const shown = (world, cards, again = false) =>
    restPlays(world, cardActions(world, cards).actions, again, cards);
  it("separates the Steam Clock from resting in the clearing", () => {
    const world = createWorld();
    world.actors.vale.place = "clearing";
    const clock = ["clearing"],
      rest = ["vale", "clearing"];
    expect(shown(world, clock).map(playLabel)).toEqual([
      "Ring the Steam Clock",
    ]);
    expect(shown(world, rest).map(playLabel)).toEqual(["Wait"]);
    const waited = play(world, shown(world, rest)[0]).state;
    expect(shown(waited, clock, true).map(playLabel)).toEqual([
      "Ring the Steam Clock",
    ]);
    expect(shown(waited, rest, true).map(playLabel)).toEqual(["Sleep"]);
    waited.actors.vale.sleeping = {
      since: waited.turn,
      place: "clearing",
      present: [],
    };
    expect(shown(waited, clock).map(playLabel)).toEqual([
      "Ring the Steam Clock",
    ]);
    expect(shown(waited, rest).map(playLabel)).toEqual(["Sleep on"]);
  });
  it("keeps the Wait aboard a ship at sea a Wait and carries the voyage on", () => {
    let world = createWorld();
    world.crossings["pond-greek-harbor"].discovered = true;
    world.actors.vale.place = "greek-harbor";
    const step = (pick) =>
      (world = play(world, legalActions(world).find(pick)).state);
    expect(playLabel(shown(world, ["greek-ship"])[0], world)).toBe("Board");
    step((a) => a.kind === "move" && a.target === "greek-ship");
    // Docked, a wait goes nowhere yet, so it stays Wait for every selection.
    for (const cards of [["vale"], ["greek-ship"], ["vale", "greek-ship"]]) {
      expect(shown(world, cards).map(playLabel)).toEqual(["Wait"]);
      expect(playText(shown(world, cards)[0])).toBe("Vale waits one turn.");
    }
    step((a) => a.target === "pond" && a.kind !== "wait");
    expect(world.transports["greek-ship"].phase).toBe("sea");
    const [sail] = shown(world, ["greek-ship"]);
    expect(playLabel(sail, world)).toBe("Sail on");
    expect(playText(sail, world)).toBe("Vale sails on.");
    expect(playLabel(sail)).toBe("Wait");
    expect(playText(sail)).toBe("Vale waits one turn.");
    expect(sail.kind).toBe("wait");
    // The ship's card, alone or with Vale's, plays the same Wait.
    for (const cards of [["greek-ship"], ["vale", "greek-ship"]]) {
      const [play] = shown(world, cards);
      expect([playLabel(play), playText(play), play.kind]).toEqual([
        "Wait",
        "Vale waits one turn.",
        "wait",
      ]);
      expect(playLabel(cardPlay(world, cards).action)).toBe("Wait");
    }
    // Vale alone waits, the same rules wait, and Sleep stays off aboard.
    const [wait] = shown(world, ["vale"]);
    expect([playLabel(wait), playText(wait), wait.kind]).toEqual([
      "Wait",
      "Vale waits one turn.",
      "wait",
    ]);
    expect(wait.key).toBe(sail.key);
    expect(playLabel(cardPlay(world, ["vale"]).action)).toBe("Wait");
    expect(shown(world, ["vale"], true).map(playLabel)).toEqual(["Wait"]);
    const arrived = play(world, sail).state;
    expect(playLabel(shown(arrived, ["pond"])[0], arrived)).toBe("Go ashore");
    expect(arrived.transports["greek-ship"]).toMatchObject({
      phase: "arrived",
      dock: "pond",
    });
  });
});
