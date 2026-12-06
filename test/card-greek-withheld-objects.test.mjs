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
  it("covers the twelve play-specific objects kept in Greece", () => {
    expect(new Set(scenes.map((scene) => scene.item)).size).toBe(12);
  });
  it.each(scenes)("$item starts away from $at behind a gate", (scene) => {
    const item = pack.items[scene.item],
      keeper = pack.avatars[item.holder];
    if (item.locked)
      return item.locked.consumes.forEach((input) => expect(objectStart(input)).not.toBe(scene.at));
    expect(objectStart(scene.item)).not.toBe(scene.at);
    if (!keeper)
      return item.type
        ? expect(item.requires?.length).toBeGreaterThan(0)
        : expect(item).toMatchObject({ sealed: {} });
    const want = authoredWant(keeper);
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
      if (keeper.values && !keeper.watchItem && authoredWant(keeper))
        for (const id of wantedThings(authoredWant(keeper)))
          if (pack.items[id]) sought.add(id);
    expect(sought.size).toBeGreaterThan(30);
    for (const id of sought) {
      const { holder, seed = "", name } = pack.items[id];
      for (const hint of [pack.places[objectStart(id)], pack.avatars[holder]])
        if (hint) expect(`${name} ${seed}`, id).not.toContain(hint.name);
    }
  });
});

describe("a keeper hands the object over", () => {
  const staff = object("euripides-bacchae"),
    jocasta = story("euripides-phoenician-women-first"),
    cadmus = story("euripides-bacchae-first"),
    rooms = "greek-jocasta-rooms",
    wand = "greek-heralds-wand";
  it("refuses a stranger and trades for the thing the keeper wants", () => {
    let t = hold(at(rooms), wand);
    expect(t.act("ask", { item: staff }).s.items[staff].holder).toBe(jocasta);
    t = t.trade(wand, jocasta, staff);
    t.s.actors.vale.place = "greek-cithaeron-shrine";
    t.s.actors.vale.visited.push("greek-cithaeron-shrine");
    t = t.talk(cadmus).give(staff, cadmus);
    expect(
      t.s.packs[PACK].choices[`${story("euripides-bacchae")}-outcome`],
    ).toBe("first");
  });
  it("gives it for a gift, or trades once the want has passed", () => {
    const gift = hold(at(rooms), wand).give(wand, jocasta);
    expect(gift.act("ask", { item: staff }).s.items[staff].holder).toBe("vale");
    const later = hold(at(rooms), wand);
    later.s.actors[jocasta].want = null;
    later.trade(wand, jocasta, staff);
    expect(later.s.items[staff].holder).toBe("vale");
  });
  it("trusts a traveler who lays what the keeper asked for at the keeper’s place", () => {
    const bow = object("sophocles-philoctetes"),
      andromache = story("euripides-andromache-first"),
      wine = "greek-wine-skin";
    let t = at("greek-thetis").act("ask", { item: bow });
    expect(t.s.items[bow].holder).toBe(andromache);
    t = hold(t, wine).drop(wine);
    expect(t.s.actors[andromache].trust.vale).toBe(1);
    expect(t.act("ask", { item: bow }).s.items[bow].holder).toBe("vale");
  });
  it("returns the token for the baker’s want or for Water, and Ismene takes the token", () => {
    const token = "greek-household-token";
    const bought = hold(at("greek-courtyard"), "greek-water-jar");
    bought.trade("water-jar", "baker", token);
    expect(bought.s.items[token].holder).toBe("vale");
    let t = at("greek-courtyard").act("ask", { item: token });
    expect(t.s.items[token].holder).toBe("greek-baker");
    t = hold(t, "greek-water-jar")
      .drop("water-jar")
      .act("ask", { item: token });
    t = t.move("well", "palace", "sanctuary").give(token, "ismene");
    expect(t.s.items[token].holder).toBe("greek-ismene");
  });
});

describe("a sealed object opens on another play's settlement", () => {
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
