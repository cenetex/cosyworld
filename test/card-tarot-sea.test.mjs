import { expect, it } from "vitest";
import sea from "../v2/card-game/sea-story.json" with { type: "json" };
import { seaFocus, seaStep } from "../v2/card-game/world/sea-story.mjs";
import { greekStart } from "./helpers/open-door.mjs";
import { act, lifeIn, reload } from "./helpers/play.mjs";
import { earnTalk } from "../v2/card-game/conversation.mjs";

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

function householdInvitation(n) {
  const { place, first } = sea.households[n];
  const item = n === 13 ? sea.water : sea.linen;
  let s = act(scene(place, item), n === 13 ? { kind: "give", item, target: first } : { kind: "drop", item });
  s = act(s, talk(first));
  return reload(act(s, { kind: "accept", holder: first }));
}

it.each([13, 16])("keeps the offering that opened %i for a later household witness", n => {
  const { first, second } = sea.households[n];
  const s = householdInvitation(n);
  expect(s.actors.vale.arcana.spread[0]).toMatchObject({ card: `arcanum-${n}`, story: 0 });
  const again = reload(s);
  earnTalk(again, first, "vale");
  expect(act(again, talk(first)).actors.vale.arcana.spread[0].story).toBe(0);
  expect(act(s, wait).actors.vale.arcana.spread[0].story).toBe(0);
  const answered = reload(act(s, talk(second)));
  expect(answered.actors.vale.arcana.spread[0]).toMatchObject({ story: 10, done: true, face: "reward" });
  earnTalk(answered, second, "vale");
  expect(act(answered, talk(second)).actors.vale.arcana.questCount).toBe(answered.actors.vale.arcana.questCount);
});

it("requires Vale's witnessed, voluntary handoff before Death's invitation", () => {
  const { second } = sea.households[13];
  const s = householdInvitation(13);
  const answered = act(s, talk(second));
  const event = answered.log.find(e => e.seq > s.eventSeq && e.verb === "talk" && e.actorId === "vale");
  const handoff = s.log.find(e => e.verb === "give" && e.itemId === sea.water);
  expect(handoff.accepted).toBe(true);
  for (const patch of [{ actorId: "mara" }, { accepted: false }, { handover: {} }, { generated: true },
    { witnesses: [] }, { items: [] }, { seq: s.eventSeq }]) {
    const before = { ...s, log: s.log.map(e => e === handoff ? { ...e, ...patch } : e) };
    expect(seaStep(before, answered, "vale", 13, 0, event)).toBe(0);
  }
  expect(seaStep(s, answered, "vale", 13, 0, { ...event, witnesses: [second] })).toBe(0);
});

it("cannot revisit a withdrawn blanket for the Tower", () => {
  const s = act(householdInvitation(16), { kind: "take", item: sea.linen });
  expect(s.items[sea.linen].holder).toBe("vale");
  const answered = act(reload(s), talk(sea.households[16].second));
  expect(answered.actors.vale.arcana.spread[0].story).toBe(0);
});
