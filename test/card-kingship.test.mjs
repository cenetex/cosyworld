import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createWorld, decodeSave, encodeSave, validateWorld } from "../v2/card-game/world.mjs";
import { packDefinition, packPeople, packThings } from "../v2/card-game/pack-registry.mjs";
import { foresight } from "../v2/card-game/world/prophecy.mjs";
import { guestHarmed, officesFall, officesOf, rivalData } from "../v2/card-game/world/office.mjs";
import { curseOf, deliver, fateAvatarFor, setFate } from "./fixtures/fate-stacks.mjs";
import { act } from "./helpers/play.mjs";

const greek = "greek-drama";
const writ = "greek-creon-writ", seal = "greek-muster-seal", wreath = "greek-delphi-wreath";
const prize = "greek-shelter-blanket", token = "greek-household-token", gift = "greek-heralds-wand", shovel = "greek-shovel";
const king = "greek-market-neighbor", rival = "greek-oedipus-guard", creon = "greek-creon";
const palace = "greek-palace";

beforeEach(() => {
  rivalData.override = [];
});
afterEach(() => {
  rivalData.override = null;
});

const world = () => {
  const s = createWorld({ seed: 13 });
  s.crossings["pond-greek-harbor"].discovered = true;
  return s;
};
const wanting = (s, id, target) => {
  s.actors[id].want = { kind: "item", target, since: s.turn, refusals: 0 };
};
const wait = (s) => act(s, (a) => a.kind === "wait" && !a.sleep && !a.guards);
const give = (s, target, item) => {
  s.items[item].holder = "vale";
  s.actors.vale.place = s.actors[target].place;
  return act(s, { kind: "give", target, item });
};
const rivals = (offices = true) => {
  const s = world();
  if (offices) {
    s.items[writ].holder = king;
    s.items[seal].holder = rival;
  }
  wanting(s, king, prize);
  wanting(s, rival, prize);
  return s;
};

describe("office items", () => {
  it("tie an item to a place, and the holder is that place's king", () => {
    expect(packThings[writ].office).toBe(palace);
    expect(packThings[seal].office).toBe("greek-pagasae");
    expect(packThings[wreath].office).toBe("greek-ion-court");
    expect(packThings[token].office).toBe("greek-oedipus-court");
    const s = world();
    expect(officesOf(s, creon)).toEqual([writ]);
    s.items[seal].holder = "vale";
    expect(officesOf(s, "vale")).toEqual([seal]);
    s.items[token].holder = "vale";
    expect(officesOf(s, "vale")).toEqual([token, seal]);
  });
});

describe("K1 rival want", () => {
  it("curses a king whose want is met while another king wants the same thing", () => {
    const s = give(rivals(), king, prize);
    expect(s.actors[king].metTurn).toBe(s.turn);
    expect(curseOf(s, king)).toMatchObject({ by: rival, turn: s.turn });
    expect(s.actors[king].curses).toBeUndefined();
    expect(curseOf(s, rival)).toBeUndefined();
    expect(() => validateWorld(s)).not.toThrow();
  });

  it("is seeded and repeatable", () => {
    expect(curseOf(give(rivals(), king, prize), king)).toEqual(curseOf(give(rivals(), king, prize), king));
  });

  it("does not fire when either side holds no office, or the wants differ", () => {
    let s = rivals(false);
    s.items[seal].holder = rival;
    expect(curseOf(give(s, king, prize), king)).toBeUndefined();
    s = rivals(false);
    s.items[writ].holder = king;
    expect(curseOf(give(s, king, prize), king)).toBeUndefined();
    s = rivals();
    wanting(s, rival, gift);
    expect(curseOf(give(s, king, prize), king)).toBeUndefined();
  });

  it("takes hold only when its card is handed over, and the office goes home", () => {
    let s = give(rivals(), king, prize);
    setFate(s, king, "mute");
    s = wait(s);
    expect(s.actors[king].curses).toBeUndefined();
    expect(s.items[writ].holder).toBe(king);
    deliver(s, king);
    officesFall(s);
    expect(s.actors[king].curses.mute.turn).toBe(s.turn);
    expect(s.items[writ].holder).toBe(creon);
    expect(() => validateWorld(s)).not.toThrow();
  });

  it("a human-controlled king can be the rival", () => {
    const s = world();
    s.items[writ].holder = king;
    s.items[seal].holder = "vale";
    wanting(s, king, prize);
    s.actors.vale.want = { kind: "item", target: prize, since: s.turn, refusals: 0 };
    const next = give(s, king, prize);
    expect(curseOf(next, king)).toMatchObject({ by: "vale" });
  });

  it("curses a human-controlled king whose want is met", () => {
    let s = world();
    s.items[seal].holder = "vale";
    s.items[writ].holder = king;
    s.actors.vale.place = "greek-well";
    s.actors.vale.want = { kind: "place", target: palace, since: s.turn, refusals: 0 };
    s.actors[king].want = { kind: "place", target: palace, since: s.turn, refusals: 0 };
    s = act(s, { kind: "move", target: palace });
    expect(s.actors.vale.metTurn).toBe(s.turn);
    expect(curseOf(s, "vale")).toMatchObject({ by: king, turn: s.turn });
  });

  it("Tiresias foresees a king's death curse", () => {
    const prophet = Object.keys(packPeople).find((id) => packPeople[id].prophesies);
    const s = give(rivals(), king, prize);
    setFate(s, king, "death");
    expect(foresight(s, prophet, (id) => id)).toContain(
      `I know ${king} will go home to die at the next dawn, or sooner if they get what they want.`,
    );
  });
});

describe("K2 guest harmed", () => {
  const threatening = (place, office = true) => {
    const s = world();
    if (office) s.items[writ].holder = "vale";
    s.actors.vale.place = place;
    s.actors[king].place = place;
    return act(s, { kind: "threaten", target: king });
  };

  it("curses a king who threatens someone at the king's office place", () => {
    const s = threatening(palace);
    expect(curseOf(s, "vale")).toMatchObject({ by: king, turn: s.turn });
    expect(curseOf(s, king)).toBeUndefined();
  });

  it("curses a king who strikes someone at the king's office place", () => {
    let s = threatening(palace, false);
    expect(curseOf(s, "vale")).toBeUndefined();
    s.items[writ].holder = "vale";
    s = act(s, { kind: "attack", target: king });
    expect(curseOf(s, "vale")).toMatchObject({ by: king, turn: s.turn });
  });

  it("curses a king who threatens someone at the king's own home", () => {
    const s = threatening("attic");
    expect(curseOf(s, "vale")).toMatchObject({ by: king, turn: s.turn });
  });

  it("holds a deterministic king to the same rule, at home or office", () => {
    const s = world();
    s.items[seal].holder = king;
    guestHarmed(s, king, "vale", "greek-well");
    expect(curseOf(s, king)).toBeUndefined();
    guestHarmed(s, king, "vale", "greek-athens");
    expect(curseOf(s, king)).toMatchObject({ by: "vale", turn: s.turn });
    const t = world();
    guestHarmed(t, creon, "vale", palace);
    expect(curseOf(t, creon)).toMatchObject({ by: "vale" });
    const plain = world();
    guestHarmed(plain, king, "vale", "greek-athens");
    expect(curseOf(plain, king)).toBeUndefined();
  });

  it("does not curse away from the king's places, or a threat by someone with no office", () => {
    expect(curseOf(threatening("greek-athens"), "vale")).toBeUndefined();
    expect(curseOf(threatening(palace, false), "vale")).toBeUndefined();
  });
});

describe("K3 burial withheld", () => {
  const shade = "greek-rhapsode";
  const withheld = ({ holder = "vale", at = palace, rite = true } = {}) => {
    const s = world();
    s.items[writ].holder = holder;
    if (rite) s.items[shovel].holder = holder;
    Object.assign(s.actors[shade], { place: at, fate: { state: "shade", place: at, turn: 0 } });
    return wait(s);
  };

  it("curses a king who carries what a shade at his office place needs for burial", () => {
    expect(curseOf(withheld(), "vale")).toMatchObject({ by: shade });
    expect(curseOf(withheld({ holder: creon }), creon)).toMatchObject({ by: shade });
  });

  it("does not fire without the rite item, away from the office place, or without office", () => {
    expect(curseOf(withheld({ rite: false }), "vale")).toBeUndefined();
    expect(curseOf(withheld({ at: "greek-athens" }), "vale")).toBeUndefined();
    const s = world();
    s.items[shovel].holder = "vale";
    Object.assign(s.actors[shade], { place: palace, fate: { state: "shade", place: palace, turn: 0 } });
    expect(curseOf(wait(s), "vale")).toBeUndefined();
  });
});

const lay = (s, id, fate) => s.actors[fateAvatarFor(fate)].fateStack.push({ fate, for: id, by: king, turn: s.turn });

describe("K5 office falls", () => {
  it("sends the office home when any fate lands on its holder", () => {
    const s = world();
    s.items[writ].holder = "vale";
    s.items[seal].holder = "vale";
    lay(s, "vale", "mute");
    deliver(s, "vale");
    officesFall(s);
    expect(s.actors.vale.curses.mute.turn).toBe(s.turn);
    expect(s.items[writ].holder).toBe(creon);
    expect(s.items[seal].holder).toBe("greek-pagasae");
  });

  it("leaves the office at its place when its authored holder is the one who falls", () => {
    const s = world();
    lay(s, creon, "blind");
    deliver(s, creon);
    officesFall(s);
    expect(s.items[writ].holder).toBe(palace);
  });

  it("keeps the office while no fate lands", () => {
    let s = world();
    s.items[seal].holder = "vale";
    lay(s, "vale", "mute");
    s = wait(s);
    expect(s.items[seal].holder).toBe("vale");
  });
});

describe("saves", () => {
  it("loads a save from before office items, and keeps an office and turns a laid curse into a Fate's card", () => {
    const old = world();
    old.packs[greek].revision = packDefinition(greek).revision - 1;
    old.items[seal].holder = "vale";
    old.actors.vale.curse = { fate: "exile", by: king, turn: 0 };
    const loaded = decodeSave(JSON.stringify(old));
    expect(loaded.packs[greek].revision).toBe(packDefinition(greek).revision);
    expect(loaded.items[seal].holder).toBe("vale");
    expect(loaded.actors.vale.curse).toBeUndefined();
    expect(curseOf(loaded, "vale")).toEqual({ fate: "exile", for: "vale", by: king, turn: 0 });
    expect(decodeSave(encodeSave(loaded)).items[seal].holder).toBe("vale");
  });
});
