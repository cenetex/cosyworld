import { selectLamp } from "./fixtures/card-attic-opening.mjs";
import { describe, expect, it } from "vitest";
import {
  createWorld,
  play,
  legalActions,
  encodeSave,
  decodeSave,
  exits,
  rootHolder,
} from "../v2/card-game/world.mjs";
import { enableMotives } from "../v2/card-game/motives.mjs";
import { availableCards, cardPlay } from "../v2/card-game/cards.mjs";
import { actionCaption } from "../v2/card-game/beats.mjs";
import { isSceneText } from "../v2/card-game/scene.mjs";
import {
  narrativeContext,
  turnOutcome,
  applyGeneratedText,
} from "../v2/card-game/narrative.mjs";
import { knownActors } from "../v2/card-game/want.mjs";
import { endStandoff } from "./helpers/standoff.mjs";
import { act as playAct, reload } from "./helpers/play.mjs";

function pond() {
  const s = enableMotives(createWorld());
  s.actors.vale.place = "pond";
  s.actors.moth.place = "attic";
  s.actors.keeper.place = "station";
  s.items.bell.holder = "vale";
  s.items.lamp.holder = "vale";
  return selectLamp(s);
}
const act = (s, kind, item, target) =>
  playAct(
    endStandoff(s),
    (a) =>
      a.kind === kind &&
      (!item || a.item === item) &&
      (!target || a.target === target),
  );
const ring = (s) => act(s, "ring", null, "clearing");
const reach = (s) => act(s, "move", null, "clearing");

describe("the bell crossing to the Steam Clock", () => {
  it("crosses with carried items while holding the Bell", () => {
    const start = pond();
    expect(knownActors(start)).not.toContain("badger");
    expect(exits(start, "pond", "vale")).toContain("clearing");
    expect(exits(start, "pond")).not.toContain("clearing");
    expect(availableCards(start)).toContain("clearing");
    const next = reach(start);
    expect(next.crossings["pond-clearing"]).toEqual({ discovered: true });
    expect(rootHolder(next, "bell")).toBe("vale");
    expect(rootHolder(next, "lamp")).toBe("vale");
    expect(next.actors.badger.awake).toBe(false);
    expect(availableCards(next)).toContain("badger");
    expect(exits(next, "clearing", "vale")).toEqual(["pond"]);
    expect(exits(next, "clearing")).toEqual([]);
    expect(
      turnOutcome(next).avatars.find((a) => a.id === "vale").travel,
    ).toEqual({ from: "pond", to: "clearing", companions: [] });
  });

  it("keeps Badger asleep on arrival, then remembers waking him across return trips", () => {
    let s = reach(pond());
    expect(narrativeContext(s).speakers).not.toContain("badger");
    expect(
      narrativeContext(s)
        .entities.find((e) => e.id === "badger")
        .facts.join(" "),
    ).toContain("Asleep");
    s = act(s, "talk", null, "badger");
    expect(s.actors.badger.awake).toBe(true);
    expect(s.actors.badger.wakeCause).toBe("voice");
    expect(narrativeContext(s).speakers).toContain("badger");
    s = reach(reload(act(s, "move", null, "pond")));
    expect(s.actors.badger.awake).toBe(true);
    // Badger keeps to the clearing, so he never sets out on a want.
    expect(s.actors.badger.place).toBe("clearing");
    expect(narrativeContext(s).outcome.avatars.map((a) => a.id)).toEqual([
      "vale",
      "badger",
    ]);
  });

  it("allows a return after leaving the bell behind and reacts to local ringing", () => {
    let s = reach(pond());
    s = ring(s);
    expect(s.actors.badger).toMatchObject({
      awake: true,
      wakeCause: "sound",
      irritation: 2,
    });
    s = act(s, "wait");
    expect(s.actors.badger.irritation).toBe(1);
    s = act(s, "drop", "bell");
    s = act(s, "move", null, "pond");
    expect(s.actors.vale.place).toBe("pond");
    expect(s.items.bell.holder).toBe("clearing");
  });

  it("keeps Badger grumpy after quiet and sharpens his voice with recorded irritation", () => {
    let s = reach(pond());
    s = act(s, "talk", null, "badger");
    const facts = (world) =>
      narrativeContext(world)
        .entities.find((e) => e.id === "badger")
        .facts.join(" ");
    s = act(s, "wait");
    expect(s.actors.badger.irritation).toBe(0);
    expect(facts(s)).toContain("Still grumpy");
    expect(facts(s)).toContain("answer grudgingly");
    s = ring(s);
    expect(s.actors.badger.irritation).toBeGreaterThan(1);
    expect(facts(s)).toContain("Furious at the noise");
    expect(facts(reload(s))).toContain(
      "blunt demand for quiet",
    );
  });

  it("adds the clearing to an older shore save while keeping existing belongings and memories", () => {
    // A schema 6 shore save from before the clearing existed.
    const old = pond();
    delete old.crossings["pond-clearing"];
    delete old.crossings["clearing-pond"];
    delete old.packs["badger-forest"];
    delete old.actors.badger;
    delete old.peaceUntil.badger;
    delete old.memories.badger;
    delete old.memories.clearing;
    delete old.motives.grievances.badger;
    for (const actor of Object.values(old.actors)) delete actor.trust.badger;
    const restored = decodeSave(JSON.stringify(old));
    expect(restored.items).toEqual(old.items);
    expect(restored.log).toEqual(old.log);
    expect(restored.actors.vale.place).toBe("pond");
    expect(restored.actors.badger.awake).toBe(false);
    expect(reach(restored).actors.vale.place).toBe("clearing");
    restored.crossings["pond-clearing"].discovered = 1;
    expect(() => decodeSave(JSON.stringify(restored))).toThrow();
  });
});
