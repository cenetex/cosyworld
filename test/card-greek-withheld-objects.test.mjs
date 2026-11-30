import { describe, expect, it } from "vitest";
import { boxesAt } from "../v2/card-game/world/boxes.mjs";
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
const scenes = pack.choices.flatMap((c) =>
  (c.on === "give" ? c.requires : [])
    .filter((r) => r.kind === "holding" && playObject(r.item))
    .map(({ item }) => ({ answer: c, at: c.at, item })),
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
  return t;
};

describe("a play's object is kept somewhere else", () => {
  it("covers every play that asks for an object", () => {
    expect(new Set(scenes.map((scene) => scene.item)).size).toBe(28);
  });
  it.each(scenes)("$item starts away from $at behind a gate", (scene) => {
    const item = pack.items[scene.item],
      keeper = pack.avatars[item.holder];
    expect(objectStart(scene.item)).not.toBe(scene.at);
    if (!keeper) return expect(item).toMatchObject({ sealed: {} });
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
    expect(sought.size).toBeGreaterThan(50);
    for (const id of sought) {
      const { holder, seed = "", name } = pack.items[id];
      for (const hint of [pack.places[objectStart(id)], pack.avatars[holder]])
        if (hint) expect(`${name} ${seed}`, id).not.toContain(hint.name);
    }
  });
});

describe("a keeper hands the object over", () => {
  const tally = object("aeschylus-seven-thebes"),
    amphitryon = story("euripides-heracles-first"),
    scout = story("aeschylus-seven-thebes-first"),
    wool = "greek-wool-fillets";
  it("refuses a stranger and trades for the thing the keeper wants", () => {
    let t = at("greek-cithaeron-shrine").take(wool);
    t = t.move(
      "seven-gates",
      "cadmea-street",
      "oedipus-court",
      "heracles-altar",
    );
    expect(t.act("ask", { item: tally }).s.items[tally].holder).toBe(
      amphitryon,
    );
    t = t.trade(wool, amphitryon, tally);
    t = t.move("oedipus-court", "cadmea-street", "seven-gates").talk(scout);
    t = t.give(tally, scout);
    expect(
      t.s.packs[PACK].choices[`${story("aeschylus-seven-thebes")}-outcome`],
    ).toBe("first");
  });
  it("gives it for a gift, or trades once the want has passed", () => {
    const gift = hold(at("greek-heracles-altar"), wool).give(wool, amphitryon);
    expect(gift.act("ask", { item: tally }).s.items[tally].holder).toBe("vale");
    const later = hold(at("greek-heracles-altar"), wool);
    later.s.actors[amphitryon].want = null;
    later.trade(wool, amphitryon, tally);
    expect(later.s.items[tally].holder).toBe("vale");
  });
  it("trusts a traveler who lays what the keeper asked for at the keeper’s place", () => {
    const summons = object("sophocles-oedipus-tyrannus"),
      embers = "greek-ember-pot";
    let t = at("greek-seven-gates").act("ask", { item: summons });
    expect(t.s.items[summons].holder).toBe(scout);
    t = hold(t, embers).drop(embers);
    expect(t.s.actors[scout].trust.vale).toBe(1);
    expect(t.act("ask", { item: summons }).s.items[summons].holder).toBe(
      "vale",
    );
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
  it("lies shut at the Argive altar until the Danaids are answered", () => {
    const bough = object("euripides-heracles"),
      danaids = story("aeschylus-suppliant-women");
    let t = at("greek-argos-sanctuary");
    expect(entityActive(t.s, bough)).toBe(false);
    expect(boxesAt(t.s, t.s.actors.vale.place).map((b) => b.id)).toContain(
      bough,
    );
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
