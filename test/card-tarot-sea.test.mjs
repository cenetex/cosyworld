import { expect, it } from "vitest";
import sea from "../v2/card-game/sea-story.json" with { type: "json" };
import { seaFocus, seaStep } from "../v2/card-game/world/sea-story.mjs";
import { greekStart } from "./helpers/open-door.mjs";
import { act, lifeIn, reload } from "./helpers/play.mjs";

lifeIn(false);
function scene(place, item) {
  const s = greekStart({ full: true });
  s.actors.vale.place = place;
  if (!s.actors.vale.visited.includes(place)) s.actors.vale.visited.push(place);
  s.items[item].holder = "vale";
  s.usedUp = s.usedUp.filter(id => id !== item);
  return s;
}

function play(s, n, step, action, expected) {
  const next = act(s, action);
  const event = next.log.find(e => e.seq > s.eventSeq && e.actorId === "vale" && e.kind === "action");
  expect(seaStep(s, next, "vale", n, step, event)).toBe(expected);
  return reload(next);
}
const talk = target => ({ kind: "talk", target });
const wait = a => a.kind === "wait" && !a.sleep;

it.each([13, 16])("a withdrawn shroud cannot complete %i", n => {
  const house = sea.households[n];
  let s = scene(house.place, sea.linen);
  s = play(s, n, 0, { kind: "drop", item: sea.linen }, 1);
  s = play(s, n, 1, { kind: "take", item: sea.linen }, 1);
  play(s, n, 1, wait, 1);
});

it.each([[13, "first"], [13, "second"], [16, "first"], [16, "second"]])(
  "the other witness can answer after %i's %s household receives Linen",
  (n, choice) => {
    const house = sea.households[n];
    let s = scene(house.place, sea.linen);
    s = play(s, n, 0, talk(house.first), 0);
    s = play(s, n, 0, { kind: "give", target: house[choice], item: sea.linen }, 1);
    expect(s.packs[sea.pack].choices[house.outcome]).toBe(choice);
    const other = choice === "first" ? house.second : house.first;
    expect(seaFocus(s, "vale", n, 1)).toContain(other);
    if (s.actors[other].place !== s.actors.vale.place)
      s = play(s, n, 1, { kind: "move", target: s.actors[other].place }, 1);
    play(s, n, 1, talk(other), 10);
  },
);

it("accepts a shared table in Delphi and rejects an empty one", () => {
  const s = scene(sea.temple, sea.water);
  s.actors[sea.attendant].trust.vale = 1;
  play(s, 14, 0, { kind: "eat", item: sea.water, target: sea.attendant }, 10);
  let empty = play(s, 14, 0, { kind: "drop", item: sea.water }, 1);
  empty = play(empty, 14, 1, { kind: "take", item: sea.water }, 1);
  play(empty, 14, 1, wait, 1);
});

it("accepts returning the water to the baker even when it goes back to the well", () => {
  const s = scene(sea.courtyard, sea.water);
  play(s, 3, 0, { kind: "give", item: sea.water, target: sea.baker }, 10);
});

it("Flit's own request counts when Vale brings the two speakers together", () => {
  const s = scene("solar-cloud-landing", sea.water);
  const flit = s.actors[sea.shelter];
  const destination = s.actors[flit.want.target].place;
  expect(flit.want.target).toBe("solar-jophiel");
  s.packs["solar-temple"].met[sea.shelter] = s.turn;
  s.packs["solar-temple"].met[flit.want.target] = s.turn;
  flit.trust.vale = 3;
  play(s, 10, 0, { kind: "move", target: destination }, 0);
  play(s, 10, 0, { kind: "accompany", target: sea.shelter, destination }, 10);
});
