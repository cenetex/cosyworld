import { describe, expect, it } from "vitest";
import { createWorld, legalActions } from "../v2/card-game/world.mjs";
import { availableCards } from "../v2/card-game/cards.mjs";
import { isLockedBox } from "../v2/card-game/locked-box.mjs";
import { entityActive, packDefinition } from "../v2/card-game/pack-registry.mjs";
import { lockText } from "./helpers/lock-text.mjs";

// Rules 133 package 3: every locked box of the Greek pack shows its want. No
// pack writes the words: what a lock waits on is read from its conditions and
// worded by the one wording of a want (world/want-words.mjs).
const pack = packDefinition("greek-drama");
const full = () =>
  createWorld({
    opening: false,
    seed: 17,
    packScopes: { "greek-drama": "full" },
  });
const flags = (s) => s.packs["greek-drama"].flags;
const choices = (s) => s.packs["greek-drama"].choices;
const at = (s, place) => {
  s.actors.vale.place = place;
  s.actors.vale.visited.push(place);
  return s;
};
const canMove = (s, to) =>
  legalActions(s).some((a) => a.kind === "move" && a.target === to && !a.item);

// The guard draws his own way. Cilissa appears when the court files its order.
const NOT_BOXES = new Set(["greek-gate>greek-battlefield", "greek-cilissa"]);

describe("the Greek pack's locked boxes", () => {
  const gatedRoutes = pack.routes.filter(
    (r) => r.requires?.length || r.travelerRequires?.length,
  );
  const gatedPeople = Object.entries(pack.avatars).filter(
    ([, a]) => a.requires?.length,
  );

  it("seals the gated ways and residents that show locked cards", () => {
    for (const r of gatedRoutes) {
      const key = `${r.from}>${r.to}`;
      if (NOT_BOXES.has(key)) expect(r.sealed, key).toBeUndefined();
      else expect(r.sealed, key).toBeTruthy();
    }
    for (const [id, a] of gatedPeople) {
      if (NOT_BOXES.has(id)) expect(a.sealed, id).toBeUndefined();
      else expect(a.sealed, id).toBeTruthy();
    }
  });

  it("shows Cilissa at the tomb once Athena files the witness order", () => {
    const s = at(full(), "greek-argos-tomb");
    const cilissa = "greek-cilissa";
    choices(s)["greek-atreid-account"] = "aeschylus";
    expect(availableCards(s)).not.toContain(cilissa);
    expect(isLockedBox(s, cilissa)).toBe(false);

    flags(s)["greek-areopagus-household-evidence-filed"] = true;
    expect(availableCards(s)).toContain(cilissa);
    expect(isLockedBox(s, cilissa)).toBe(false);
  });

  it("writes no sentence for any lock", () => {
    for (const r of gatedRoutes)
      expect(r.sealed?.reason, `${r.from}>${r.to}`).toBeUndefined();
    for (const [id, a] of gatedPeople)
      expect(a.sealed?.reason, id).toBeUndefined();
  });

  it("seals each resident at the place where it stands", () => {
    const shieldHome = new Map(
      Object.values(pack.factions || {})
        .filter((f) => f.guard && f.shieldHome)
        .map((f) => [f.guard, f.shieldHome]),
    );
    for (const [id, a] of gatedPeople)
      if (a.sealed) expect(a.sealed.at, id).toBe(shieldHome.get(id) ?? a.place);
  });

  it("gives each sealed way a quest that a tap can take", () => {
    for (const r of gatedRoutes)
      if (r.sealed) expect(r.sealed.quest, `${r.from}>${r.to}`).toBeTruthy();
  });

  it("keeps Helen's Trojan berth off the Harbor table before and after commitment", () => {
    const s = at(full(), "greek-harbor");
    const card = "greek-troy-beach";
    expect(availableCards(s)).not.toContain(card);
    expect(isLockedBox(s, card)).toBe(false);
    expect(canMove(s, card)).toBe(false);
    choices(s)["greek-helen-account"] = "troy";
    expect(isLockedBox(s, card)).toBe(false);
    expect(availableCards(s)).not.toContain(card);
    expect(canMove(s, card)).toBe(false);
  });

  it("draws the Atreid seals at the Crossroads and Jury Yard", () => {
    const s = full();
    flags(s)["greek-atreid-roads-heard"] = true;
    const wants = [
      ["greek-argolid-road", "greek-argos-tomb"],
      ["greek-argive-jury", "greek-mycenae-palace"],
      ["greek-argive-jury", "greek-argive-farm"],
    ].map(([place, card]) => {
      at(s, place);
      expect(availableCards(s)).toContain(card);
      expect(isLockedBox(s, card), card).toBe(true);
      return lockText(s, card);
    });
    for (const want of wants) expect(want).toMatch(/(Ismene|Creon|Dione)/u);
    expect(new Set(wants).size).toBe(3);
  });

  it("shows the Open Door's remaining item locks", () => {
    const s = at(full(), "greek-athens");
    expect(flags(s)["greek-burial-performed"]).toBeFalsy();
    const ids = [
      "greek-aethra",
      "greek-adrastus",
    ];
    for (const id of ids) {
      const read = JSON.stringify(pack.avatars[id].requires);
      expect(read, id).toMatch(/"kind":"item_(near|at)"/u);
      expect(read, id).not.toMatch(/"kind":"(flag|choice)"/u);
      const w = {
        ...s,
        actors: {
          ...s.actors,
          vale: { ...s.actors.vale, place: pack.avatars[id].place },
        },
      };
      expect(isLockedBox(w, id), id).toBe(true);
      expect(lockText(w, id), id).toMatch(/^(Bring .+ to|Lay .+ in) .+/u);
    }
    // Marathon starts with a conversation. The blanket gates the rest of the tale.
    expect(pack.avatars["greek-marathon-keeper"].requires).toBeUndefined();
  });

  it("shows Thaleia ready to talk before any Acharnae agreement", () => {
    const s = at(full(), "greek-piraeus");
    const thaleia = "greek-quay-host";
    expect(choices(s)).toEqual({});
    expect(availableCards(s)).toContain(thaleia);
    expect(isLockedBox(s, thaleia)).toBe(false);
    expect(entityActive(s, thaleia)).toBe(true);
  });
});
