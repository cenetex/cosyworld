import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { packDefinition } from "../v2/card-game/pack-registry.mjs";
import { lastPlayerTalk } from "../v2/card-game/conversation.mjs";
import { decodeSave, encodeSave, legalActions, play } from "../v2/card-game/world.mjs";
import { greekStart, traveler } from "./helpers/open-door.mjs";
import { endStandoff } from "./helpers/standoff.mjs";
import "./helpers/still-cast.mjs";

const pack = packDefinition("greek-drama");
const live = pack.choices.filter((c) => !c.archived);
const picks = (c) => c.effects.filter((e) => e.kind === "choose").map((e) => e.key);
const values = (c, key) =>
  c.requires.filter((r) => r.kind === "choice" && r.key === key).map((r) => r.value);
const apart = (a, b) =>
  a.requires.some(
    (r) => r.kind === "choice" && values(b, r.key).some((v) => v !== r.value),
  );

describe("Greek story choices are plain plays", () => {
  it("has no authored button words and no choice without a verb", () => {
    expect(pack.choices.filter((c) => c.label !== undefined).map((c) => c.id)).toEqual([]);
    expect(live.filter((c) => c.on === undefined).map((c) => c.id)).toEqual([]);
    expect(pack.choices.filter((c) => c.archived && c.on === undefined)).toHaveLength(18);
    const supplies = pack.choices.filter((c) => c.id.endsWith("-supply"));
    const dir = new URL("../v2/content/greek-drama/situations/", import.meta.url);
    const authored = readdirSync(dir).filter((file) => file.endsWith(".json")).flatMap((file) =>
      Object.keys(JSON.parse(readFileSync(new URL(file, dir), "utf8")).supplies ?? {}),
    );
    expect(supplies.map((choice) => choice.id).sort()).toEqual(authored.sort());
    for (const c of supplies)
      expect(c).toMatchObject({ on: "wait", subject: c.at, effects: [{ kind: "drop_item" }] });
  });

  it("never lets one Talk with a resident settle two answers of the same decision", () => {
    const talks = live.filter((c) => c.on === "talk" && picks(c).length);
    for (const a of talks)
      for (const b of talks)
        if (a !== b && a.subject === b.subject && picks(a).some((key) => picks(b).includes(key)))
          expect(apart(a, b), `${a.id} and ${b.id} share ${a.subject}`).toBe(true);
  });

  it("lets a resident's other Talks come before the Talk that settles a story", () => {
    const flat = (c) => c.requires.filter((r) => r.kind !== "any");
    const clash = (r, q) =>
      r.key === q.key &&
      ((r.kind === "choice_unset" && q.kind === "choice") ||
        (r.kind === q.kind && ["choice", "flag"].includes(r.kind) && r.value !== q.value));
    const apartByState = (a, b) =>
      flat(a).some((r) => flat(b).some((q) => clash(r, q) || clash(q, r))) ||
      flat(b).some((q) => q.kind === "receipt" && q.choiceId === a.id);
    const settling = live.filter((c) => c.on === "talk" && picks(c).length &&
      /-answer$/u.test(c.id));
    expect(settling.length).toBeGreaterThanOrEqual(24);
    for (const d of settling)
      for (const o of live.slice(live.indexOf(d) + 1))
        if (o.on === "talk" && o.subject === d.subject && o.at === d.at &&
            o.effects.length && !picks(o).length)
          expect(apartByState(d, o), `${d.id} hides ${o.id}`).toBe(true);
  });

  it("offers no story button on a long seeded walk", () => {
    let world = greekStart({ full: true }),
      rng = 1;
    const kinds = new Set();
    for (let i = 0; i < 300; i++) {
      world = endStandoff(world);
      const actions = legalActions(world);
      for (const a of actions) {
        expect(a.kind, `step ${i}`).not.toBe("choose");
        expect(a.choiceId, `step ${i} ${a.key}`).toBeUndefined();
        if (a.kind === "give" && pack.avatars[a.target])
          expect(a.label, `step ${i} ${a.key}`).toBeUndefined();
      }
      const options = actions.filter(
        (a) => !["threaten", "attack", "drop"].includes(a.kind) && !a.sleep,
      );
      rng = (Math.imul(rng, 1664525) + 1013904223) >>> 0;
      const action = options[rng % options.length];
      const result = play(world, action, world.revision);
      expect(result.ok, `step ${i} ${action.key} ${result.error}`).toBe(true);
      world = result.state;
      kinds.add(action.kind);
    }
    expect([...kinds]).toEqual(expect.arrayContaining(["talk", "move", "wait"]));
    expect(Object.keys(world.packs["greek-drama"].receipts).length).toBeGreaterThan(0);
  }, 180_000);

  it("loads an old story button play whose choice is now talked to someone else", () => {
    const stem = "greek-story-euripides-hippolytus";
    const choiceId = `${stem}-first-answer`;
    const t = traveler(greekStart()).move("harbor", "troezen").talk(`${stem}-first`);
    t.act("talk", { target: `${stem}-first` });
    const old = decodeSave(encodeSave(t.s));
    const turn = old.packs["greek-drama"].receipts[choiceId];
    expect(turn).toBe(old.turn);
    const entry = old.log.findLast((e) => e.verb === "talk" && e.turn === turn);
    expect(lastPlayerTalk(old, "vale", `${stem}-first`)).toEqual({
      actorId: "vale", turn, seq: entry.seq, locationId: "greek-troezen",
    });
    Object.assign(entry, {
      verb: "choose",
      packId: "greek-drama",
      choiceId,
      targetId: `${stem}-second`,
      locationId: "greek-troezen",
    });
    old.conversations = old.conversations.map((row) =>
      row.company === entry.seq ? { ...row, company: row.seq } : row,
    );
    expect(() => decodeSave(JSON.stringify(old)))
      .toThrow(expect.objectContaining({ check: "conversations" }));
    for (const row of old.conversations) delete row.last;
    const loaded = decodeSave(JSON.stringify(old));
    expect(loaded.log.find((e) => e.seq === entry.seq)).toMatchObject({
      verb: "choose",
      choiceId,
      targetId: `${stem}-first`,
    });
    expect(loaded.packs["greek-drama"].choices[`${stem}-outcome`]).toBe("first");
    expect(decodeSave(encodeSave(loaded))).toEqual(loaded);
  });
});
