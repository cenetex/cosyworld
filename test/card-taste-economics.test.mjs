import { expect, it } from "vitest";
import { createWorld } from "../v2/card-game/world.mjs";
import { expects } from "../v2/card-game/world/social.mjs";
import { giftDecision, tradeDecision, valueOf } from "../v2/card-game/motives.mjs";
import { packPeople, packThings } from "../v2/card-game/pack-registry.mjs";

const serpent = "wilderness-brook-serpent";
const opal = "wilderness-opal-fragment";
const amber = "wilderness-amber-fragment";

function fresh() {
  const s = createWorld();
  s.actors[serpent].want = null;
  s.actors[serpent].trust.vale = 0;
  return s;
}

it("trades for a cold fragment and declines to give it away", () => {
  const s = fresh();
  const price = "wilderness-amber-fragment-2";
  s.items[price].holder = serpent;
  for (const [item, cold] of [[amber, false], [opal, true]]) {
    s.items[item].holder = "vale";
    expect(valueOf(s, serpent, item)).toBe(cold ? 4 : 2);
    expect(tradeDecision(s, "vale", item, price).accepted).toBe(cold);
    s.items[item].holder = serpent;
    expect(giftDecision(s, serpent, item, "vale").accepted).toBe(!cold);
  }
});

it("accepts a cold gift over an ordinary one without a matching want", () => {
  const s = fresh();
  const offer = (item) => {
    s.items[item].holder = "vale";
    return expects(s, { kind: "give", actor: "vale", item, target: serpent });
  };
  expect(offer("willows-pipe")).toBe(true);
  expect(offer("greek-figs")).toBe(false);
});

it("adds only one bonus for an idol that is both old and sacred", () => {
  const s = fresh();
  const guardian = "wilderness-moss-guardian";
  const idol = "wilderness-cairn-idol";
  s.actors[guardian].want = null;
  expect(valueOf(s, guardian, idol)).toBe(packThings[idol].treasureValue + 2);
});

it("combines pack and hub rules and stops at an explicit item value", () => {
  const s = fresh();
  const person = packPeople[serpent];
  const thing = packThings[opal];
  const when = [{ holds: "lamp" }];
  try {
    packThings[opal] = {
      ...thing,
      valueRules: [
        { when: [{ holds: "missing" }], set: 99 },
        { when, add: 3 },
        { when: [{ item: "lamp", field: "fuel", max: 0 }], set: 1 },
      ],
    };
    packPeople[serpent] = {
      ...person,
      valueRules: { [opal]: [{ when, add: 2 }], oil: [{ when, add: 2 }] },
    };
    expect(valueOf(s, serpent, opal)).toBe(4);
    s.items.lamp.holder = serpent;
    s.items.lamp.fuel = 2;
    expect(valueOf(s, serpent, opal)).toBe(9);
    expect(valueOf(s, serpent, "oil")).toBe(12);
    s.items.lamp.fuel = 0;
    expect(valueOf(s, serpent, opal)).toBe(1);
  } finally {
    packThings[opal] = thing;
    packPeople[serpent] = person;
  }
});

it("values a meal more only when it can restore the actor's resolve", () => {
  const s = fresh();
  const resolve = { [serpent]: 4, vale: 2 };
  s.standoffs = [{ resolve }];
  expect(valueOf(s, serpent, "greek-figs")).toBe(1);
  resolve[serpent] = 3;
  expect(valueOf(s, serpent, "greek-figs")).toBe(2);
  expect(valueOf(s, serpent, amber)).toBe(2);
});
