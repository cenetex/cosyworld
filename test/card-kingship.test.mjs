import { describe, expect, it } from "vitest";
import { createWorld, decodeSave, encodeSave, validateWorld } from "../v2/card-game/world.mjs";
import { packDefinition, packPeople, packThings } from "../v2/card-game/pack-registry.mjs";
import { foresight } from "../v2/card-game/world/prophecy.mjs";
import { guestHarmed, officesOf } from "../v2/card-game/world/office.mjs";
import { act } from "./helpers/play.mjs";

const greek = "greek-drama";
const writ = "greek-creon-writ", seal = "greek-muster-seal", wreath = "greek-delphi-wreath";
const prize = "greek-shelter-blanket", token = "greek-household-token", gift = "greek-heralds-wand", shovel = "greek-shovel";
const king = "greek-market-neighbor", rival = "greek-oedipus-guard", creon = "greek-creon";
const palace = "greek-palace";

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
    expect(s.actors[king].curse).toMatchObject({ by: rival, turn: s.turn });
    expect(s.actors[king].curse.landed).toBeUndefined();
    expect(s.actors[rival].curse).toBeUndefined();
    expect(() => validateWorld(s)).not.toThrow();
  });

  it("is seeded and repeatable", () => {
    expect(give(rivals(), king, prize).actors[king].curse).toEqual(give(rivals(), king, prize).actors[king].curse);
  });

  it("does not fire when either side holds no office, or the wants differ", () => {
    let s = rivals(false);
    s.items[seal].holder = rival;
    expect(give(s, king, prize).actors[king].curse).toBeUndefined();
    s = rivals(false);
    s.items[writ].holder = king;
    expect(give(s, king, prize).actors[king].curse).toBeUndefined();
    s = rivals();
    wanting(s, rival, gift);
    expect(give(s, king, prize).actors[king].curse).toBeUndefined();
  });

  it("lands at the king's next met want, not before, and the office goes home", () => {
    let s = give(rivals(), king, prize);
    s.actors[king].curse.fate = "mute";
    s = wait(s);
    expect(s.actors[king].curse.landed).toBeUndefined();
    expect(s.items[writ].holder).toBe(king);
    wanting(s, king, gift);
    s = give(s, king, gift);
    expect(s.actors[king].curse.landed).toBe(s.turn);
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
    expect(next.actors[king].curse).toMatchObject({ by: "vale" });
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
    expect(s.actors.vale.curse).toMatchObject({ by: king, turn: s.turn });
  });

  it("Tiresias foresees a king's death curse", () => {
    const prophet = Object.keys(packPeople).find((id) => packPeople[id].prophesies);
    const s = give(rivals(), king, prize);
    s.actors[king].curse.fate = "death";
    expect(foresight(s, prophet, (id) => id)).toContain(
      `I know ${king} will die at home once they have what they want.`,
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
    expect(s.actors.vale.curse).toMatchObject({ by: king, turn: s.turn });
    expect(s.actors[king].curse).toBeUndefined();
  });

  it("curses a king who strikes someone at the king's office place", () => {
    let s = threatening(palace, false);
    expect(s.actors.vale.curse).toBeUndefined();
    s.items[writ].holder = "vale";
    s = act(s, { kind: "attack", target: king });
    expect(s.actors.vale.curse).toMatchObject({ by: king, turn: s.turn });
  });

  it("curses a king who threatens someone at the king's own home", () => {
    const s = threatening("attic");
    expect(s.actors.vale.curse).toMatchObject({ by: king, turn: s.turn });
  });

  it("holds a deterministic king to the same rule, at home or office", () => {
    const s = world();
    s.items[seal].holder = king;
    guestHarmed(s, king, "vale", "greek-well");
    expect(s.actors[king].curse).toBeUndefined();
    guestHarmed(s, king, "vale", "greek-athens");
    expect(s.actors[king].curse).toMatchObject({ by: "vale", turn: s.turn });
    const t = world();
    guestHarmed(t, creon, "vale", palace);
    expect(t.actors[creon].curse).toMatchObject({ by: "vale" });
    const plain = world();
    guestHarmed(plain, king, "vale", "greek-athens");
    expect(plain.actors[king].curse).toBeUndefined();
  });

  it("does not curse away from the king's places, or a threat by someone with no office", () => {
    expect(threatening("greek-athens").actors.vale.curse).toBeUndefined();
    expect(threatening(palace, false).actors.vale.curse).toBeUndefined();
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
    expect(withheld().actors.vale.curse).toMatchObject({ by: shade });
    expect(withheld({ holder: creon }).actors[creon].curse).toMatchObject({ by: shade });
  });

  it("does not fire without the rite item, away from the office place, or without office", () => {
    expect(withheld({ rite: false }).actors.vale.curse).toBeUndefined();
    expect(withheld({ at: "greek-athens" }).actors.vale.curse).toBeUndefined();
    const s = world();
    s.items[shovel].holder = "vale";
    Object.assign(s.actors[shade], { place: palace, fate: { state: "shade", place: palace, turn: 0 } });
    expect(wait(s).actors.vale.curse).toBeUndefined();
  });
});

describe("K5 office falls", () => {
  it("sends the office home when any fate lands on its holder", () => {
    let s = world();
    s.items[writ].holder = "vale";
    s.items[seal].holder = "vale";
    s.actors.vale.curse = { fate: "mute", by: king, turn: s.turn - 1 };
    s.actors.vale.metTurn = s.turn;
    s = wait(s);
    expect(s.actors.vale.curse.landed).toBe(s.turn);
    expect(s.items[writ].holder).toBe(creon);
    expect(s.items[seal].holder).toBe("greek-pagasae");
  });

  it("leaves the office at its place when its authored holder is the one who falls", () => {
    let s = world();
    s.actors[creon].curse = { fate: "blind", by: king, turn: s.turn - 1 };
    s.actors[creon].metTurn = s.turn;
    s = wait(s);
    expect(s.actors[creon].curse.landed).toBe(s.turn);
    expect(s.items[writ].holder).toBe(palace);
  });

  it("keeps the office while no fate lands", () => {
    let s = world();
    s.items[seal].holder = "vale";
    s.actors.vale.curse = { fate: "mute", by: king, turn: s.turn };
    s = wait(s);
    expect(s.items[seal].holder).toBe("vale");
  });
});

describe("saves", () => {
  it("loads a save from before office items, and keeps an office and a curse", () => {
    const old = world();
    old.packs[greek].revision = packDefinition(greek).revision - 1;
    old.items[seal].holder = "vale";
    old.actors.vale.curse = { fate: "exile", by: king, turn: 0 };
    const loaded = decodeSave(JSON.stringify(old));
    expect(loaded.packs[greek].revision).toBe(packDefinition(greek).revision);
    expect(loaded.items[seal].holder).toBe("vale");
    expect(loaded.actors.vale.curse).toEqual({ fate: "exile", by: king, turn: 0 });
    expect(decodeSave(encodeSave(loaded)).items[seal].holder).toBe("vale");
  });
});
