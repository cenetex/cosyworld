import { describe, expect, it } from "vitest";
import {
  entityActive,
  packDefinition,
} from "../v2/card-game/pack-registry.mjs";
import { legalActions } from "../v2/card-game/world.mjs";
import { objectStart, playObject } from "./helpers/greek-objects.mjs";
import { greekStart, traveler } from "./helpers/open-door.mjs";
import "./helpers/still-cast.mjs";

const PACK = "greek-drama";
const pack = packDefinition(PACK);
const story = (stem) => `greek-story-${stem}`;
const object = (stem) => `${story(stem)}-object`;
const ownProp = (choice, item) => {
  const own = choice.id.replace(/-(?:first|second)-answer$/u, "-object");
  return pack.items[own]?.type === item ? own : item;
};
const scenes = pack.choices.flatMap((c) =>
  (c.on === "give" ? c.requires : [])
    .filter((r) => r.kind === "holding")
    .map(({ item }) => ({ answer: c, at: c.at, item: ownProp(c, item) }))
    .filter(({ item }) => playObject(item)),
);
const authoredWant = (keeper) => keeper.want ?? keeper.wants?.[0]?.want;
const wantedThings = (want) => want.step?.items ?? [want.target];

function at(place) {
  const world = greekStart();
  world.actors.vale.place = place;
  world.actors.vale.visited.push(place);
  return traveler(world);
}
const hold = (t, item) => {
  t.s.items[item].holder = "vale";
  t.s.usedUp = (t.s.usedUp || []).filter((id) => id !== item);
  return t;
};

describe("a play's object is kept somewhere else", () => {
  it("covers every play that asks for an object", () => {
    expect(new Set(scenes.map((scene) => scene.item)).size).toBe(25);
  });
  it.each(scenes)("$item starts away from $at behind a gate", (scene) => {
    const item = pack.items[scene.item],
      keeper = pack.avatars[item.holder];
    expect(objectStart(scene.item)).not.toBe(scene.at);
    if (!keeper)
      return item.type
        ? expect(item.requires?.length).toBeGreaterThan(0)
        : expect(item).toMatchObject({ sealed: {} });
    const want = authoredWant(keeper);
    expect(keeper.travels).not.toBe(true);
    expect(item.requires).toEqual(keeper.appearsWhen);
    expect(keeper.values[scene.item]).toBeGreaterThan(3);
    expect(keeper.values[scene.item]).toBeLessThanOrEqual(6);
    if (want.kind === "place") expect(want.target).toBe(keeper.place);
    for (const thing of wantedThings(want)) {
      expect(objectStart(thing)).not.toBe(keeper.place);
      expect(objectStart(thing)).not.toBe(scene.at);
    }
  });
  it("never says in a name or a seed who keeps a thing or where it lies", () => {
    const sought = new Set(scenes.map((scene) => scene.item));
    for (const keeper of Object.values(pack.avatars))
      if (keeper.values && authoredWant(keeper))
        for (const id of wantedThings(authoredWant(keeper)))
          if (pack.items[id]) sought.add(id);
    expect(sought.size).toBeGreaterThan(40);
    for (const id of sought) {
      const { holder, seed = "", name } = pack.items[id];
      for (const hint of [pack.places[objectStart(id)], pack.avatars[holder]])
        if (hint) expect(`${name} ${seed}`, id).not.toContain(hint.name);
    }
  });
});

describe("a keeper hands the object over", () => {
  const bough = object("euripides-orestes"),
    theseus = story("euripides-hippolytus-second"),
    electra = story("euripides-orestes-first"),
    wreath = "greek-delphi-wreath";
  it("refuses a stranger and trades for the thing the keeper wants", () => {
    let t = hold(at("greek-corinth"), wreath);
    t = t.move("troezen");
    expect(t.act("ask", { item: bough }).s.items[bough].holder).toBe(theseus);
    t = t.trade(wreath, theseus, bough);
    t = t.move("corinth", "argos-sanctuary", "argive-jury").talk(electra);
    t = t.give(bough, electra);
    expect(
      t.s.packs[PACK].choices[`${story("euripides-orestes")}-outcome`],
    ).toBe("first");
  });
  it("gives it for a gift, or trades once the want has passed", () => {
    const gift = hold(at("greek-troezen"), wreath).give(wreath, theseus);
    expect(gift.act("ask", { item: bough }).s.items[bough].holder).toBe("vale");
    const later = hold(at("greek-troezen"), wreath);
    later.s.actors[theseus].want = null;
    later.trade(wreath, theseus, bough);
    expect(later.s.items[bough].holder).toBe("vale");
  });
  it("trusts a traveler who lays what the keeper asked for at the keeper’s place", () => {
    const bow = object("sophocles-philoctetes"),
      andromache = story("euripides-andromache-first"),
      wine = "greek-unmixed-wine";
    let t = at("greek-thetis").act("ask", { item: bow });
    expect(t.s.items[bow].holder).toBe(andromache);
    t = hold(t, wine).drop(wine);
    expect(t.s.actors[andromache].trust.vale).toBe(1);
    expect(t.act("ask", { item: bow }).s.items[bow].holder).toBe("vale");
  });
  it("returns the token for the baker’s want or for Water, and the token opens Ismene’s hands", () => {
    const token = "greek-household-token",
      bough = object("euripides-phoenician-women");
    const bought = hold(at("greek-courtyard"), "greek-water-jar");
    bought.trade("water-jar", "baker", token);
    expect(bought.s.items[token].holder).toBe("vale");
    let t = at("greek-courtyard").act("ask", { item: token });
    expect(t.s.items[token].holder).toBe("greek-baker");
    t = hold(t, "greek-water-jar")
      .drop("water-jar")
      .act("ask", { item: token });
    t = t.move("well", "palace", "sanctuary").act("ask", { item: bough });
    expect(t.s.items[bough].holder).toBe("greek-ismene");
    t = t.give(token, "ismene").act("ask", { item: bough });
    expect(t.s.items[bough].holder).toBe("vale");
  });
});

describe("a sealed object opens on another play's settlement", () => {
  it("lies hidden at the Argive altar until the Danaids are answered", () => {
    const bough = object("euripides-heracles"),
      danaids = story("aeschylus-suppliant-women");
    let t = at("greek-argos-sanctuary");
    expect(entityActive(t.s, bough)).toBe(false);
    expect(legalActions(t.s).some((a) => a.item === bough)).toBe(false);
    t = hold(t.talk(`${danaids}-first`), `${danaids}-object`);
    t = t.give(`${danaids}-object`, `${danaids}-second`).take(bough);
    expect(t.s.items[bough].holder).toBe("vale");
  });
  it.each(
    scenes.filter(
      ({ item, at: place }) =>
        pack.items[item].sealed && !pack.places[place].requires,
    ),
  )("$item is fetched by really settling what seals it", ({ item, answer }) => {
    const t = at(answer.at).talk(`${item.slice(0, -"-object".length)}-first`);
    expect(entityActive(t.s, item)).toBe(false);
    t.take(item);
    expect(entityActive(t.s, item)).toBe(true);
    t.give(item, answer.subject);
    expect(t.s.packs[PACK].receipts[answer.id]).toBe(t.s.turn);
  });
});
