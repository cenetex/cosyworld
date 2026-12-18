import { describe, expect, it } from "vitest";
import { createWorld, decodeSave, encodeSave, legalActions, play, validateWorld } from "../v2/card-game/world.mjs";
import { homeOf } from "../v2/card-game/resident-home.mjs";
import { itemPlace } from "../v2/card-game/world/items.mjs";
import { GRAVE_LEVELS, graveLevel, spiritWant } from "../v2/card-game/world/spirit-offerings.mjs";
import { oblivionRoom } from "../v2/card-game/world/aether.mjs";
import { playerQuestCards, questHeading } from "../v2/card-game/quest-card.mjs";

const FAR_BANK = "greek-aether-bank";

// Vale buried at home and across the river; Mara alive at his grave.
function buriedVale() {
  const s = createWorld({ opening: false, seed: 17, packScopes: { "greek-drama": "full" } });
  s.sharedVersion = 1;
  s.controlledActors = s.presentActors = s.heldActors = ["vale", "mara"];
  const home = homeOf("vale", s);
  s.actors.vale.fate = { state: "grave", place: home, home, turn: 0, rites: ["anoint", "shroud", "bury"], buriedAt: 1 };
  s.actors.vale.place = FAR_BANK;
  s.actors.mara.place = home;
  s.turn = s.revision = 10;
  return { s, home };
}
const as = (s, who, find) => {
  s.controlledActors = [who, ...s.controlledActors.filter((id) => id !== who)];
  const action = legalActions(s, who).find(find);
  if (!action) return null;
  const result = play(s, action, s.revision, who);
  expect(result.ok, result.error).toBe(true);
  return result.state;
};
// Mara brings what the grave wants and leaves it there.
function offer(s, home) {
  const want = spiritWant(s, "vale");
  for (const id of Object.keys(s.items)) if (s.items[id].holder === "mara") s.items[id].holder = home;
  s.items[want].holder = "mara";
  s.usedUp = (s.usedUp ?? []).filter((id) => id !== want);
  s = as(s, "mara", (a) => a.kind === "drop" && a.item === want);
  expect(s).toBeTruthy();
  return { s, want };
}
const quest = (s) => playerQuestCards(s, "vale")[0];

describe("the grave's quests", () => {
  it("levels the grave with each gift, sends the gift back into the world and keeps the want from the living", () => {
    let { s, home } = buriedVale();
    expect(graveLevel(s, "vale")).toBe(3);
    expect(questHeading(quest(s))).toBe("Grave · Level III");
    expect(quest(s).instruction).toContain("Only the living can bring it");
    // Nothing on Mara's own cards names what Vale's grave wants.
    expect(playerQuestCards(s, "mara").some((q) => q.ritual === "grave")).toBe(false);
    let want;
    ({ s, want } = offer(s, home));
    expect(graveLevel(s, "vale")).toBe(4);
    expect(itemPlace(s, want)).not.toBe(home);
    expect(s.log.some((e) => e.text.includes("The grave takes it (level 4)"))).toBe(true);
  });

  it("opens a portal to oblivion in the Aether at level 21, and after it only waiting is left", () => {
    let { s, home } = buriedVale();
    for (let i = 0; graveLevel(s, "vale") < GRAVE_LEVELS; i++) {
      expect(i).toBeLessThan(30);
      ({ s } = offer(s, home));
      s = as(s, "vale", (a) => a.kind === "wait");
    }
    expect(questHeading(quest(s))).toBe("Grave · Level XXI");
    expect(quest(s).instruction).toContain("portal to oblivion");
    const room = oblivionRoom(s, "vale");
    expect(room).toBeTruthy();
    for (let i = 0; i < 8 && s.actors.vale.place !== room; i++) {
      const next = as(s, "vale", (a) => a.label === "Step through the portal to oblivion") ??
        as(s, "vale", (a) => a.label === "Enter Aether") ??
        as(s, "vale", (a) => /^Explore/.test(a.label ?? ""));
      expect(next).toBeTruthy();
      s = next;
    }
    if (!s.actors.vale.fate.oblivion) s = as(s, "vale", (a) => a.label === "Step through the portal to oblivion");
    expect(s.actors.vale.fate).toMatchObject({ state: "grave", oblivion: expect.any(Number) });
    expect(legalActions(s, "vale").map((a) => a.kind)).toEqual(["wait"]);
    expect(quest(s).instruction).toBe("You have passed into oblivion.");
    expect(() => validateWorld(s)).not.toThrow();
    expect(decodeSave(encodeSave(s)).actors.vale.fate.oblivion).toBe(s.actors.vale.fate.oblivion);
  });
});
