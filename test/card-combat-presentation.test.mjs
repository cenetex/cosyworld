import { atticOpening, selectLamp } from "./fixtures/card-attic-opening.mjs";
import { fightersIn, missingFighters, placesBehind } from "../v2/card-game/combat-recruits.mjs";
import { describe, it, expect } from "vitest";
import { nameOf } from "../v2/card-game/world.mjs";
import { act } from "./helpers/play.mjs";
import { enableMotives } from "../v2/card-game/motives.mjs";
import { narrativeContext } from "../v2/card-game/narrative.mjs";
import { movementCaption } from "../v2/card-game/scene.mjs";
import {
  BEAT_MS,
  combatBeats,
  createBeatRunner,
  defeatSummary,
  isCombatLine,
  LOSS_MS,
  lossStep,
  lossTimes,
  REDUCED_FADE_MS,
  outcomeWord,
  resultText,
  sequencePlan,
  telegraphText,
  theName,
} from "../v2/card-game/combat-beats.mjs";

// Vale and Pip share the pond; Pip has the upper hand in an open standoff.
const atPond = (resolve = { vale: 1, moth: 4 }) => {
  let s = enableMotives(atticOpening());
  s = selectLamp(s);
  s.actors.moth.place = "pond";
  s = act(s, { kind: "move", target: "pond" });
  s.standoffs = [
    {
      challenger: "moth",
      defender: "vale",
      location: "pond",
      item: "lamp",
      opened: s.turn,
      answered: true,
      resolve,
      guarding: { vale: false, moth: false },
      struck: { vale: true, moth: true },
      steppedBack: { vale: false, moth: false },
      hitBy: { moth: "vale" },
    },
  ];
  return s;
};

describe("combat beats from today's rule lines", () => {
  it("reads a lost standoff as guard, hit, defeat and a relocation", () => {
    const before = atPond();
    const after = act(before, "guard");
    const beats = combatBeats(before, after, { viewer: "vale" });
    expect(beats.map((b) => b.kind)).toEqual(["guard", "attack", "defeat"]);
    const [, hit, defeat] = beats;
    expect(hit).toMatchObject({
      actorId: "moth",
      targetId: "vale",
      damage: 1,
      resolveBefore: 1,
      resolveAfter: 0,
      outcome: "yield",
    });
    expect(defeat).toMatchObject({
      loserId: "vale",
      winnerId: "moth",
      fromLocationId: "pond",
      locationId: after.actors.vale.place,
      moved: true,
      droppedItemIds: ["lamp"],
      sentHome: false,
      viewerLost: true,
    });
    const summary = defeatSummary(defeat);
    expect(summary.title).toBe("Pip drove you off.");
    // Who drove the player off and what was lost are its cards; the words
    // are beat captions, ending where the rules put the player.
    expect(summary.cards).toEqual(["moth", "lamp"]);
    // No icons and no standoff counter: the words alone.
    expect(summary.changes).toEqual([
      { kind: "drop", text: "You dropped the Lamp." },
      {
        kind: "retreat",
        text: `You wake at ${nameOf(after.actors.vale.place)}.`,
      },
    ]);
    // Every beat is a committed log line the viewer saw.
    for (const beat of beats)
      expect(
        isCombatLine(
          after.log.find((e) => e.seq === beat.seq),
          "vale",
        ),
      ).toBe(true);
  });

  it("drains resolve in order when both sides strike in one play", () => {
    const before = atPond({ vale: 4, moth: 4 });
    const after = act(before, { kind: "attack", target: "moth" });
    const beats = combatBeats(before, after, { viewer: "vale" });
    const hits = beats.filter((b) => b.kind === "attack");
    expect(hits.map((b) => [b.targetId, b.resolveBefore])).toEqual([
      ["moth", 4],
      ["vale", 4],
    ]);
    expect(hits[0].resolveAfter).toBe(4 - hits[0].damage);
    expect(outcomeWord(hits[1])).toBe(`−${hits[1].damage} resolve`);
  });

  it("opens a standoff with full resolve and an eyed item", () => {
    let s = enableMotives(atticOpening());
    s = selectLamp(s);
    s.actors.moth.place = "pond";
    s.items.cloth.holder = "moth";
    s = act(s, { kind: "move", target: "pond" });
    const after = act(s, { kind: "threaten", target: "moth" });
    const [threat] = combatBeats(s, after, { viewer: "vale" });
    expect(threat).toMatchObject({ kind: "threaten", actorId: "vale" });
    expect(threat.resolve).toEqual({ vale: 4, moth: 4 });
    expect(telegraphText(threat)).toMatch(/^Vale (eyes the|squares up)/u);
  });

  it("lowercases a name's article inside a caption", () => {
    const beat = { kind: "attack", actorId: "keeper", targetId: "vale" };
    expect(telegraphText(beat)).toBe("The keeper strikes Vale");
    expect(
      telegraphText({ ...beat, actorId: "vale", targetId: "keeper" }),
    ).toBe("Vale strikes the keeper");
  });

  it("names a thing with one article", () => {
    expect(theName("greek-ash-urn")).toBe(
      `the ${nameOf("greek-ash-urn").replace(/^the /i, "")}`,
    );
    expect(theName("keeper")).toBe("the keeper");
    expect(theName("lamp")).toBe(`the ${nameOf("lamp")}`);
  });

  it("ignores plays with no standoff", () => {
    const s = enableMotives(atticOpening());
    expect(combatBeats(s, selectLamp(s), { viewer: "vale" })).toEqual([]);
  });
});

describe("combat beats from structured rule fields", () => {
  const log = (entries) => ({
    actors: { vale: { place: "home" }, moth: { place: "pond" } },
    items: { lamp: { holder: "pond" } },
    standoffs: [],
    log: entries.map((e, i) => ({ seq: 11 + i, turn: 5, ...e })),
  });
  const before = {
    actors: { vale: { place: "pond" }, moth: { place: "pond" } },
    items: { lamp: { holder: "vale" } },
    standoffs: [],
    log: [{ seq: 10, turn: 4 }],
  };
  it("prefers the rules' numbers and the sent-home move", () => {
    const after = log([
      {
        verb: "attack",
        actorId: "moth",
        targetId: "vale",
        locationId: "pond",
        fromLocationId: "pond",
        text: "Pip attacks Vale.",
        damage: 3,
        resolveBefore: 2,
        resolveAfter: 0,
        outcome: "sent-home",
        lossCount: 3,
      },
      {
        verb: "sent-home",
        actorId: "vale",
        fromLocationId: "pond",
        locationId: "home",
        droppedItemIds: ["lamp", "oil"],
        text: "Vale is sent home.",
      },
    ]);
    const beats = combatBeats(before, after, { viewer: "vale" });
    expect(beats[0]).toMatchObject({
      damage: 3,
      resolveBefore: 2,
      resolveAfter: 0,
      outcome: "sent-home",
      lossCount: 3,
      structured: true,
    });
    expect(outcomeWord(beats[0])).toBe("Sent home");
    expect(beats[1]).toMatchObject({
      kind: "defeat",
      seq: 12,
      locationId: "home",
      droppedItemIds: ["lamp", "oil"],
      sentHome: true,
    });
    const summary = defeatSummary(beats[1]);
    const texts = summary.changes.map((change) => change.text);
    expect(texts).toContain("Sent home.");
    expect(texts.at(-1)).toMatch(/^You wake at /u);
    expect(summary.cards).toEqual(["moth", "lamp", "oil"]);
    expect(isCombatLine(after.log[1], "vale")).toBe(true);
  });
  const blow = (extra) => ({
    verb: "attack", actorId: "moth", targetId: "keeper", locationId: "pond", fromLocationId: "pond",
    text: "Pip attacks The keeper. The keeper loses 1 resolve.", damage: 1, resolveBefore: 4, resolveAfter: 3, outcome: "hit", ...extra,
  });
  it("shows only the blows the viewer saw", () => {
    const beats = combatBeats(before, log([blow({ witnesses: ["vale"] }), blow({ witnesses: ["moth", "keeper"] })]), { viewer: "vale" });
    expect(beats.map((b) => b.seq)).toEqual([11]);
  });
  it("counts a fighter who joined in this same play", () => {
    const [hit] = combatBeats(before, log([blow()]), { viewer: "vale" });
    expect(hit.resolve).toEqual({ moth: 4, keeper: 3 });
  });
  it("writes a name inside a sentence in lower case only after its start", () => {
    const [hit] = combatBeats(before, log([blow()]), { viewer: "vale" });
    expect(resultText(hit)).toBe("Pip attacks the keeper. The keeper loses 1 resolve.");
  });
  it("does not say a fallen player was driven off when they never left", () => {
    const after = log([blow({ targetId: "vale", resolveBefore: 1, resolveAfter: 0, outcome: "yield" })]);
    after.actors.vale.place = "pond";
    const beats = combatBeats(before, after, { viewer: "vale" });
    expect(defeatSummary(beats.at(-1)).title).toBe("Pip beat you.");
  });
  it("reads a guarded hit and a retreat move", () => {
    const after = log([
      {
        verb: "attack",
        actorId: "moth",
        targetId: "vale",
        locationId: "pond",
        text: "Pip attacks Vale.",
        damage: 1,
        resolveBefore: 3,
        resolveAfter: 2,
        outcome: "guarded",
      },
    ]);
    const [hit] = combatBeats(before, after, { viewer: "vale" });
    expect(outcomeWord(hit)).toBe("Guarded −1");
  });
});

describe("beat timing", () => {
  it("keeps a whole fight inside the budget and halves it at 2×", () => {
    const beats = [
      { kind: "guard" },
      { kind: "attack" },
      { kind: "attack" },
      { kind: "defeat" },
    ];
    const once = sequencePlan(beats);
    expect(once.total).toBeLessThanOrEqual(BEAT_MS.budget + 1e-6);
    const twice = sequencePlan(beats, { speed: 2 });
    expect(twice.total).toBeCloseTo(once.total / 2);
    const attack = once.plans[1];
    expect(attack.steps.map((s) => s.phase)).toEqual([
      "telegraph",
      "strike",
      "impact",
      "resolve",
    ]);
  });

  const paced = (options = {}) => {
    const applied = [], waits = [];
    const runner = createBeatRunner({
      apply: (beat, phase, { skipped }) => applied.push(`${beat.kind}:${phase}:${skipped}`),
      delay: (ms, done) => {
        waits.push({ ms, done });
        return { cancel() {} };
      },
      ...options,
    });
    return { applied, waits, runner, turn: () => new Promise((r) => setTimeout(r, 0)) };
  };

  it("a tap lands the blow and holds its result until the next tap", async () => {
    const { applied, waits, runner, turn } = paced();
    const run = runner.run([{ kind: "attack" }, { kind: "defeat" }]);
    await turn();
    expect(applied).toEqual(["attack:telegraph:false"]);
    runner.finishBeat();
    await turn();
    expect(applied).toEqual([
      "attack:telegraph:false",
      "attack:strike:true",
      "attack:impact:false",
    ]);
    runner.finishBeat();
    await turn();
    expect(applied.slice(3)).toEqual(["attack:resolve:true", "defeat:beaten:false"]);
    waits.at(-1).done();
    await turn();
    expect(waits.at(-1).ms).toBeGreaterThan(0);
    runner.finishBeat();
    expect(await run).toBe(true);
  });

  it("a tap on the walk in lands the same blow", async () => {
    const { applied, runner, turn } = paced({ approach: () => 900 });
    void runner.run([{ kind: "attack" }]);
    await turn();
    expect(applied).toEqual([]);
    runner.finishBeat();
    await turn();
    expect(applied.at(-1)).toBe("attack:impact:false");
  });

  it("makes each later blow of a chain shorter and keeps its result longest", () => {
    const chain = sequencePlan(Array.from({ length: 6 }, () => ({ kind: "attack" })));
    const lengths = chain.plans.map((p) => p.duration);
    for (let i = 1; i < lengths.length; i++)
      expect(lengths[i]).toBeLessThanOrEqual(lengths[i - 1] + 1e-6);
    expect(lengths.at(-1)).toBeLessThan(lengths[0] / 1.8);
    expect(chain.total).toBeLessThanOrEqual(BEAT_MS.budget + 1e-6);
    expect(chain.breath).toBeGreaterThan(0);
    const last = chain.plans.at(-1), impact = last.steps.find((s) => s.phase === "impact").at;
    expect(last.duration - impact + chain.breath).toBeGreaterThan(400);
  });

  it("gives the blow that fells someone its full result", () => {
    const chain = sequencePlan([{ kind: "attack" }, { kind: "attack" }, { kind: "attack" }, { kind: "attack", outcome: "yield" }]);
    const result = ({ duration, steps }) => duration - steps.find((s) => s.phase === "impact").at;
    expect(result(chain.plans[3])).toBeCloseTo(result(chain.plans[0]));
    expect(result(chain.plans[3])).toBeGreaterThan(result(chain.plans[2]));
  });

  it("goes straight to the black when the viewer has fallen", () => {
    expect(sequencePlan([{ kind: "defeat", viewerLost: true }]).breath).toBe(0);
    expect(sequencePlan([{ kind: "defeat" }]).breath).toBeGreaterThan(0);
  });

  it("waits before each beat while the player looks elsewhere", async () => {
    let back;
    const { applied, runner, turn } = paced({ ready: () => new Promise((r) => { back = r; }) });
    void runner.run([{ kind: "attack" }]);
    await turn();
    expect(applied).toEqual([]);
    back();
    await turn();
    expect(applied).toEqual(["attack:telegraph:false"]);
  });

  it("cancel stops the remaining beats", async () => {
    const applied = [];
    const runner = createBeatRunner({
      apply: (beat, phase) => applied.push(phase),
      delay: () => ({ cancel() {} }),
    });
    const run = runner.run([{ kind: "attack" }]);
    await Promise.resolve();
    runner.cancel();
    expect(await run).toBe(false);
    expect(applied).toEqual(["telegraph"]);
  });
});

describe("battle beats", () => {
  it("reads a Guard and the redirected hit, and alignment from the latest plays", () => {
    const before = {
      actors: { vale: { place: "station" } },
      standoffs: [
        {
          location: "station",
          resolve: { vale: 4, moth: 4, keeper: 4 },
          covering: { vale: "moth" },
        },
      ],
      log: [],
    };
    const at = { fromLocationId: "station", locationId: "station" };
    const after = {
      log: [
        {
          seq: 1,
          verb: "intercept",
          actorId: "keeper",
          targetId: "moth",
          ...at,
        },
        {
          ...{ seq: 2, verb: "attack", actorId: "vale", targetId: "keeper" },
          ...{
            coveredId: "moth",
            damage: 1,
            resolveBefore: 4,
            resolveAfter: 3,
          },
          ...{ outcome: "hit", ...at },
        },
      ],
    };
    const [guard, hit] = combatBeats(before, after, { viewer: "vale" });
    expect(telegraphText(guard)).toBe("The keeper guards Pip");
    expect(outcomeWord(guard)).toBe("Guarding");
    // Vale had been guarding Pip, so striking at Pip is turning on Pip; the
    // keeper steps between and takes the hit.
    expect(hit).toMatchObject({
      front: ["vale", "keeper", "moth"],
      turnsOn: true,
      resolve: { vale: 4, moth: 4, keeper: 3 },
    });
    expect(telegraphText(hit)).toBe("Vale turns on Pip");
  });
});

describe("coming to after a defeat", () => {
  it("names the arrival and gives the line to one voice", () => {
    const after = act(atPond(), "guard");
    const here = after.actors.vale.place;
    expect(movementCaption(after)).toMatch(/^You come to at /u);
    const context = narrativeContext(after);
    expect(context.location).toBe(here);
    expect(context.speakers).toHaveLength(1);
    const [speaker] = context.speakers;
    const present = Object.keys(after.actors).filter(
      (id) => id !== "vale" && after.actors[id].place === here,
    );
    if (!present.length) expect(speaker).toBe("vale");
    const facts = context.entities.find((e) => e.id === speaker).facts;
    expect(facts[0]).toBe(
      `Vale was beaten by Pip and came to at ${nameOf(here)}.`,
    );
  });
});

describe("the loss screen", () => {
  it("writes, is read and leaves without waiting on a button", () => {
    const run = (events, step = "writing") =>
      events.map((event) => (step = lossStep(step, event)));
    // Left alone it moves on once written and read.
    expect(run(["written", "read", "left"])).toEqual([
      "read",
      "leaving",
      "done",
    ]);
    // A tap shows the words whole; the next moves on.
    expect(run(["tap", "tap", "left"])).toEqual(["read", "leaving", "done"]);
    // The read's clock never skips the writing, and nothing ends early.
    expect(run(["read", "left", "written", "left"]).at(-1)).toBe("read");
    for (const step of ["writing", "read", "leaving"])
      expect(lossStep(step, "cancel")).toBe("done");
  });
  it("halves at 2x and shortens its fades for reduced motion", () => {
    expect(lossTimes()).toEqual(LOSS_MS);
    expect(lossTimes({ speed: 2 }).faint).toBe(LOSS_MS.faint / 2);
    const reduced = lossTimes({ reduced: true });
    for (const step of ["faint", "wake", "out"])
      expect(reduced[step]).toBe(REDUCED_FADE_MS);
    expect(reduced.read).toBe(LOSS_MS.read);
  });
});

describe("fighters the painted stage left out", () => {
  const beats = [
    { actorId: "one", targetId: "two", coveredId: "three" },
    { actorId: "two", targetId: "one", coveredId: null },
  ];
  it("lists each fighter once", () => {
    expect(fightersIn(beats)).toEqual(["one", "two", "three"]);
  });
  it("draws only those who are missing and have art to show", () => {
    const art = (id) => (id === "three" ? null : `${id}.webp`);
    expect(missingFighters(beats, (id) => id === "one", art)).toEqual([{ id: "two", source: "two.webp" }]);
  });
  it("stands them smaller, between those already on the stage", () => {
    const marks = [{ x: 20, floor: 0, size: 100 }, { x: 80, floor: 5, size: 90 }, { x: 50, floor: 2, size: 80 }];
    const behind = placesBehind(marks, 2);
    expect(behind.map(({ x }) => x)).toEqual([35, 65]);
    for (const { floor, size } of behind) {
      expect(floor).toBeGreaterThan(5);
      expect(size).toBeLessThan(80);
    }
  });
});
