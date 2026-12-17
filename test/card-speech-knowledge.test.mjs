import { becameOf } from "../v2/card-game/pack-registry.mjs";
import { describe, expect, it } from "vitest";
import { createWorld, legalActions, nameOf, play } from "../v2/card-game/world.mjs";
import { enableMotives } from "../v2/card-game/motives.mjs";
import { narrativeContext } from "../v2/card-game/narrative.mjs";
import { availableCards } from "../v2/card-game/cards.mjs";
import { createElysiumPortrait } from "../v2/card-game/elysium-portrait.mjs";
import { isLockedBox } from "../v2/card-game/locked-box.mjs";
import { revealedBeat } from "../v2/card-game/presentation.mjs";
import {
  coveredText,
  coveredTextReader,
  forgetCovered,
  forgetUnfound,
  inventsItem,
  markWaking,
} from "../v2/card-game/speech-knowledge.mjs";
import { funeralJourney } from "./helpers/greek-funeral.mjs";
import { ajaxCamp } from "./helpers/greek-ajax.mjs";
import { findPerson } from "./helpers/find-person.mjs";

const fresh = () => enableMotives(createWorld({ opening: true }));
const visible = ({ concealed, ...context }) => JSON.stringify(context);

describe("speech knows only uncovered cards (#1575)", () => {
  it("refreshes the text reader for the next revealed-card batch", () => {
    const s = fresh(), shown = new Set(["vale"]);
    const covered = (id) => !shown.has(id);
    const before = coveredTextReader(s, covered);
    expect(before("Vale took the Lamp.")).toBe("Vale took something.");
    shown.add("lamp");
    expect(coveredTextReader(s, covered)("Vale took the Lamp.")).toBe("Vale took the Lamp.");
    expect(before("Vale took the Lamp.")).toBe("Vale took something.");
  });
  it("keeps a covered lamp out of Vale's opening request", () => {
    const s = fresh();
    const full = narrativeContext(s);
    expect(JSON.stringify(full)).toMatch(/lamp/i);
    const limited = forgetCovered(s, full, (id) => id === "lamp");
    expect(visible(limited)).not.toMatch(/lamp/i);
    expect(limited.speakers).toEqual(["vale"]);
    expect(limited.entities.map(({ id }) => id)).toContain(limited.location);
    expect(limited.outcome.avatars[0].holding).toEqual([]);
    // Vale still knows the covered thing in his hand gives light.
    const vale = limited.entities.find(({ id }) => id === "vale");
    expect(vale.facts).toContain(
      "Holding: something shining I can't make out.",
    );
    expect(limited.events[0]).toMatch(/holding something shining I can't/);
  });

  it("blurs a covered place by its full name and leaves its common last word (#2740)", () => {
    const s = fresh(), covered = (id) => id === "attic";
    const full = nameOf("attic");
    const short = full.split(" ").at(-1);
    const read = coveredTextReader(s, covered);
    expect(read(`It stands in ${full}; dust lies in the ${short}.`)).toBe(
      `It stands in a place; dust lies in the ${short}.`,
    );
    const limited = forgetCovered(s, narrativeContext(s), covered);
    expect(limited.events.join(" ")).not.toContain(full);
  });

  it("leaves the request untouched once the lamp is uncovered", () => {
    const s = fresh();
    const full = narrativeContext(s);
    expect(forgetCovered(s, full, () => false)).toBe(full);
  });

  it("keeps unrevealed names out of a quest, earlier talk and private memories", () => {
    const s = fresh();
    const text = "I can take the Route board into the Between-hours carriage.";
    const full = narrativeContext(s);
    const vale = full.entities.find(({ id }) => id === "vale");
    vale.facts.push(text);
    vale.inner_life = {
      persona: text,
      thoughts: [{ text }],
      dreams: [{ text }],
    };
    full.conversation = [{ actorId: "vale", text, witnesses: ["vale"] }];
    full.disclosures = [{ speaker: "vale", listener: "moth", text: "I have news." }];
    const limited = forgetCovered(s, full, (id) =>
      ["train", "routes", "moth"].includes(id),
    );
    expect(visible(limited)).not.toMatch(/Route board|Between-hours carriage/);
    expect(limited.disclosures).toEqual([]);
    expect(visible(forgetCovered(s, full, () => false))).toContain(text);
  });

  it("shows a fresh area's native clue only as the named traveler's authorized reply", () => {
    const speaker = "greek-ajax-teucer";
    const camp = findPerson(ajaxCamp(), speaker);
    const hiddenPerson = "greek-ajax-tecmessa";
    const talk = legalActions(camp).find((action) => action.kind === "talk" && action.target === speaker);
    const result = play(camp, talk);
    expect(result.ok).toBe(true);
    const world = result.state;
    const seen = new Set([...camp.actors.vale.visited, ...availableCards(camp)]);
    const covered = (id) => !seen.has(id) || isLockedBox(world, id);
    const { concealed, disclosures, ...limited } = narrativeContext(world, talk, covered);
    const factId = "greek-ajax-shield-teucer";
    const talked = world.log.findLast((line) => line.verb === "talk");
    expect(talked.exchanged.find((e) => e.from === speaker && e.to === "vale").cards)
      .toContainEqual(expect.objectContaining({ kind: "topic", factId, fresh: true }));
    expect(world.knowledge.known.vale[factId]).toMatchObject({ teller: speaker, eventSeq: talked.seq });
    expect(world.log.some((line) => line.disclosedFactId === factId)).toBe(false);
    const clue = { kind: "dialogue", generated: true, seq: talked.seq + 1, actorId: speaker, targetId: "vale",
      disclosedFactId: factId, text: world.knowledge.facts[factId].text };
    expect(covered(hiddenPerson)).toBe(true);
    expect(concealed).toContain(hiddenPerson);
    expect((disclosures || []).filter((d) => d.listener === "vale")).toEqual([]);
    expect(clue.text).toContain("Tecmessa");
    expect(coveredTextReader(world, covered)(clue.text, clue)).toContain("Tecmessa");

    expect(JSON.stringify(limited)).not.toContain("Tecmessa");

    const text = "Tecmessa cares for Eurysaces while Mara waits.";
    const line = { ...clue, text };
    const portrait = createElysiumPortrait(null, () => {});
    const reader = (view = world) => portrait.reader(coveredTextReader(view, covered));
    expect(revealedBeat({ line: clue, silent: false, actions: [] }, reader()).line.silent).toBe(false);
    const presented = revealedBeat({ line, silent: false, actions: [{ text }] }, reader());
    expect(presented.line.text).toBe("Tecmessa cares for Eurysaces while someone waits.");
    expect(presented.line.silent).toBe(true);
    expect(presented.silent).toBe(false);
    expect(presented.actions[0].text).not.toContain("Tecmessa");
    expect(reader({ ...world, playerActorId: "mara" })(text, line)).not.toContain("Tecmessa");
    expect(reader()(text, { ...line, disclosedFactId: null })).not.toContain("Tecmessa");
    expect(covered(hiddenPerson)).toBe(true);
  });

  it("marks the first line waking and lists Vale and his place while covered (#1600)", () => {
    const s = fresh();
    const covered = new Set(["vale", "attic", "lamp"]);
    const isCovered = (id) => covered.has(id);
    const sent = markWaking(
      s,
      forgetCovered(s, narrativeContext(s), isCovered),
      isCovered,
    );
    expect(sent.waking).toBe(true);
    expect(sent.covered).toEqual(["vale", "attic"]);
    expect(sent.scenery).toBe(false);
    covered.clear();
    const known = markWaking(s, narrativeContext(s), isCovered);
    expect(known.waking).toBe(true);
    expect(known).not.toHaveProperty("covered");
    // Later turns keep the full scene frame.
    const later = { ...narrativeContext(s), turn: 1 };
    expect(markWaking(s, later, () => true)).toBe(later);
  });
});

describe("speech names only what its speaker has found (#1850)", () => {
  const host = "greek-shipmaster";
  const seeking = () => {
    const s = createWorld();
    s.turn = 5;
    s.actors.vale.talked = [];
    s.actors.vale.want = {
      kind: "person",
      target: host,
      since: 0,
      refusals: 0,
    };
    return s;
  };
  const vale = (context) => context.entities.find(({ id }) => id === "vale");

  it("keeps an unrevealed quest target's name out of the prompt", () => {
    const s = seeking();
    s.memories.vale.innerLife = { persona: `I hope to meet ${nameOf(host)}.`, thoughts: [], dreams: [] };
    const context = narrativeContext(s);
    expect(JSON.stringify(context)).not.toContain(nameOf(host));
    expect(vale(context).desire.avatars).toEqual([]);
    s.actors.vale.talked.push(host);
    expect(JSON.stringify(narrativeContext(s))).toContain(nameOf(host));
    // In the browser, a card its player never uncovered stays unnamed too.
    const shown = forgetUnfound(s, narrativeContext(s), (id) => id === host);
    expect(JSON.stringify(shown)).not.toContain(nameOf(host));
  });

  it("uses the same reveal check for the journal and keeps unrelated words", () => {
    const text = "PIP carries the bell past Helen to The Bell Theatre.";
    const shown = new Set([
      "greek-helen-troy",
      "hoppycat-settled-light-theatre",
    ]);
    const masked = coveredText(seeking(), text, (id) => !shown.has(id));
    expect(masked).toBe(
      "Someone carries something past Helen to The Bell Theatre.",
    );
  });

  it("does not retell the speaker's own earlier deed", () => {
    const s = seeking();
    const text = "Vale threatens The Keeper over the Bell.";
    s.knowledge.facts["event:9"] = {
      id: "event:9",
      text,
      source: {
        kind: "event",
        eventSeq: 9,
        turn: 1,
        actorId: "vale",
        locationId: "station",
        witnesses: ["vale"],
        topic: null,
      },
    };
    s.knowledge.known.vale = {
      "event:9": {
        kind: "witnessed",
        teller: null,
        eventSeq: 9,
        learnedTurn: 1,
      },
    };
    expect(JSON.stringify(narrativeContext(s))).not.toContain(text);
  });

  it("puts the request Vale learned on a card without scripting the conversation", () => {
    const world = createWorld();
    world.actors.moth.place = world.actors.vale.place;
    world.actors.moth.want = { kind: "item", target: "greek-oil-flask", since: 0, refusals: 0 };
    const talk = legalActions(world).find((a) => a.kind === "talk" && a.target === "moth");
    const result = play(world, talk);
    expect(result.ok).toBe(true);
    const context = narrativeContext(result.state, talk);
    expect(context.cardExchange).toContainEqual(expect.objectContaining({ from: "moth", id: "greek-oil-flask", kind: "want" }));
    expect(vale(context).facts.join(" ")).not.toContain("Pip wants the Olive Oil.");
  });

  it("keeps Vale’s hands and commitments accurate after putting the supplies down", () => {
    let world = funeralJourney().beforeAnoint;
    const ismene = becameOf(world, "greek-ismene");
    world.actors[ismene].place = world.actors.vale.place;
    world.actors[ismene].dwellUntil = world.turn + 24;
    const act = (kind, fields) => {
      const action = legalActions(world).find((a) => a.kind === kind &&
        Object.entries(fields).every(([key, value]) => a[key] === value));
      const result = play(world, action);
      expect(result.ok).toBe(true);
      world = result.state;
      return action;
    };
    for (const item of ["greek-shovel", "greek-oil-flask", "cloth"]) act("drop", { item });
    const talk = act("talk", { target: ismene });
    const context = narrativeContext(world, talk);
    const oldRequests = Object.keys(world.knowledge.known.vale)
      .map((id) => world.knowledge.facts[id])
      .filter((fact) => fact.source.kind === "quest" && fact.text.includes("Black cloth"));
    expect(oldRequests).toHaveLength(2);
    const facts = vale(context).facts;
    expect(facts.join(" ")).not.toContain("I'm helping Polynices");
    expect(facts).toContain("Holding: empty hands.");
    for (const fact of oldRequests) expect(facts.join(" ")).not.toContain(fact.text);
    expect(facts.join(" ")).not.toContain("The Gate Guard reads");
    expect(vale(context).perception.arrival).toBeNull();
    // The reserved news and the shared history of Vale's gift both concern
    // Ismene's reply; neither belongs in Vale's opening.
    const reply = context.entities.find((entity) => entity.id === ismene).facts.join(" ");
    expect(context.disclosures[0].speaker).toBe(ismene);
    expect(reply).toContain(context.disclosures[0].text);
    expect(reply).toContain("Vale gives the Household Token to Ismene");
  });

  it("drops a persona naming an item the speaker has never been near", () => {
    const s = seeking();
    s.memories.vale.innerLife = {
      persona: "I keep the Olive Bough close; the bough's right here.",
      thoughts: [],
      dreams: [],
    };
    expect(inventsItem(s, "vale", "My compass is ready.")).toBe(true);
    expect(inventsItem(s, "vale", "I hold the Lamp.")).toBe(false);
    expect(vale(narrativeContext(s)).inner_life.persona).toBeNull();
  });
});

describe("plain nouns shared with the Rust grounding check", () => {
  it("live in one lowercase JSON list the server also reads", async () => {
    const { default: nouns } = await import("../v2/card-game/generic-nouns.json", {
      with: { type: "json" },
    });
    expect(nouns).toContain("water");
    expect(nouns.every((n) => n === n.toLowerCase())).toBe(true);
  });
});

describe("unfound-name phrases shared with the Rust authored check", () => {
  it("are the blurs the speech knowledge speaks, in one JSON list", async () => {
    const { default: blurs } = await import("../v2/card-game/unfound-blurs.json", {
      with: { type: "json" },
    });
    const k = await import("../v2/card-game/speech-knowledge.mjs");
    expect(blurs).toHaveLength(4);
    expect(blurs.slice(0, 3)).toEqual([k.UNKNOWN_LIGHT, k.UNKNOWN_THING, k.UNKNOWN_PERSON]);
    expect(blurs[3]).toBe(k.UNKNOWN_PLACE);
  });
});
