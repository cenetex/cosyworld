import { expect, it } from "vitest";
import { greekJournal } from "../v2/card-game/greek-journal.mjs";
import { seatActors } from "../v2/card-game/human-cast.mjs";
import { dispatchShared } from "../v2/card-game/shared-world.mjs";
import { encodeSave, legalActions, play } from "../v2/card-game/world.mjs";
import { committed, witnessed } from "./fixtures/card-branch-ways.mjs";
import { greekStart, traveler } from "./helpers/open-door.mjs";
import { ajaxChoice, ajaxMove } from "./helpers/greek-ajax.mjs";
import "./helpers/still-cast.mjs";

const known = () => true;
const crag = "greek-scythian-crag";
const prometheus = "greek-story-aeschylus-prometheus-bound";

function visit(world, actor, place) {
  world.actors[actor].place = place;
  if (!world.actors[actor].visited.includes(place)) world.actors[actor].visited.push(place);
  return world;
}

it("keeps the world result separate from each traveler's own evidence", () => {
  const t = traveler(visit(greekStart(), "vale", crag));
  expect(greekJournal(t.s, "vale", known)).toEqual([]);
  t.talk(`${prometheus}-first`);
  expect(greekJournal(t.s, "vale", known)).toEqual([
    expect.objectContaining({
      title: "Prometheus Bound",
      personal: "You heard an account.",
      settled: false,
      next: "Talk to Io or Talk to Oceanid",
    }),
  ]);
  t.act("talk", { target: `${prometheus}-second` });
  expect(t.s.packs["greek-drama"].receipts[`${prometheus}-second-answer`]).toBe(t.s.turn);
  expect(greekJournal(t.s, "vale", known)[0]).toMatchObject({ personal: "You took part.", settled: true });
  expect(greekJournal(t.s, "mara", known)).toEqual([]);

  const shared = dispatchShared({ op: "create", save: encodeSave(t.s) });
  expect(shared.ok, shared.error).toBe(true);
  const late = visit(shared.world, "mara", crag);
  seatActors(late, ["vale", "mara"], ["vale", "mara"]);
  late.playerActorId = "mara";
  expect(greekJournal(late, "mara", known)).toEqual([]);
  const talk = legalActions(late, "mara").find((action) => action.kind === "talk" && action.target === `${prometheus}-first`);
  const result = play(late, talk, late.revision, "mara");
  expect(result.ok).toBe(true);
  const told = result.state.log.findLast((entry) => entry.verb === "talk" && entry.actorId === "mara").text;
  expect(told).not.toMatch(/points to|Settlement/u);
  const before = encodeSave(result.state);
  expect(greekJournal(result.state, "mara", known)[0]).toMatchObject({ personal: "You heard an account.", settled: true });
  expect(encodeSave(result.state)).toBe(before);
});

it("names Helen in the journal only after personal evidence, without listing undiscovered shores", () => {
  const fresh = visit(greekStart(), "vale", "greek-argos-sanctuary");
  expect(greekJournal(fresh, "vale", known).some(({ title }) => title === "Helen")).toBe(false);
  const t = traveler(fresh).act("wait").talk("greek-story-aeschylus-suppliant-women-second");
  const rows = greekJournal(t.s, "vale", (id) => id !== "greek-egypt-tomb" && id !== "greek-troy-beach");
  expect(rows.find(({ title }) => title === "Helen")).toMatchObject({ title: "Helen", settled: false });
  expect(JSON.stringify(rows)).not.toMatch(/Proteus|Homecoming Beach/);
});

it("offers a letter handoff only at a personally known destination and character", () => {
  const yard = "greek-argive-jury", tauris = "greek-tauris";
  const electra = "greek-electra-aeschylus", iphigenia = "greek-story-euripides-tauris-first";
  const letter = "greek-shelter-blanket";
  const start = visit(greekStart(), "vale", yard);
  start.actors[electra].place = yard;
  const t = traveler(start).talk(electra);
  visit(t.s, "vale", tauris);
  t.talk(iphigenia).s.items[letter].holder = "vale";
  t.give(letter, iphigenia).talk(iphigenia);
  const story = (isKnown) => greekJournal(t.s, "vale", isKnown).find(({ title }) => title === "Iphigenia in Tauris");
  expect(story(known).next).toMatch(/Electra.*Jury Yard/);
  expect(story((id) => id !== yard).next).not.toContain("Jury Yard");
  expect(story((id) => id !== electra).next).not.toContain("Electra");
});


it("shows Ajax as a remembered figure only after hearing his story", () => {
  const harbor = ajaxMove(greekStart(), "greek-harbor");
  const ajax = (world, actor) =>
    greekJournal(world, actor, known).find(({ title }) => title === "Ajax");
  expect(ajax(harbor, "vale")).toBeUndefined();

  const invited = ajaxChoice(harbor, "invitation");
  expect(ajax(invited, "vale")?.illustration).toEqual({
    art: "assets/greek-drama/ajax-mad.webp",
    alt: "Ajax as remembered by the Trojan camp",
  });
  expect(ajax(invited, "mara")).toBeUndefined();
});
