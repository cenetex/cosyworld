import { isNight } from "../level-tiers.mjs";
import { becameOf, entityActive, isFood, itemCopies, itemTypeMatches } from "../pack-registry.mjs";
import { carried, rootHolder } from "./items.mjs";

const at = (place) => ({ event }) => event.locationId === place;
const wait = (place) => (ctx) => ctx.event.verb === "wait" && at(place)(ctx);
const night = (place) => (ctx) => wait(place)(ctx) && isNight(ctx.before);
const arrive = (place) => ({ event, here, from }) =>
  here === place && from !== here && ["move", "accompany"].includes(event.verb);
const talk = (id) => ({ before, event }) =>
  event.verb === "talk" && event.targetId === becameOf(before, id);
const leave = (item, place) => (ctx) =>
  ctx.event.verb === "drop" && itemTypeMatches(item, ctx.event.itemId) && at(place)(ctx);
const give = (item, id) => ({ event }) =>
  event.verb === "give" && event.targetId === id && itemTypeMatches(item, event.itemId) && event.accepted;
const either = (...tests) => (ctx) => tests.some((test) => test(ctx));
const instruction = (text, matches, alternate) => ({ text, matches, alternate });
const otherwise = (ifNeeded, text, matches) => ({ ifNeeded, text, matches });
const gone = (id) => (s) => {
  const who = becameOf(s, id), a = s.actors[who];
  return !a || a.fate || a.exile || !entityActive(s, who);
};
const missing = (item) => (s, traveler) => itemCopies(item).every((id) => {
  if (!s.items[id] || !entityActive(s, id) || s.usedUp.includes(id)) return true;
  const holder = rootHolder(s, id);
  return holder !== traveler && (s.actors[holder] || s.items[id].holder !== holder || !entityActive(s, holder));
});
const hear = (id, text, alternate, place) =>
  instruction(text, talk(id), otherwise(gone(id), alternate, wait(place)));
const deliver = (item, place, text, alternate, there = place) =>
  instruction(text, leave(item, place), otherwise(missing(item), alternate, night(there)));
const story = (owner, ...steps) => ({ owner, text: steps[0].text, steps });

const linen = "greek-shelter-blanket";
const egypt = "greek-egypt-tomb";
const beach = "greek-troy-beach";
const hollow = "greek-polynices-hollow";
const grave = "greek-ajax-grave";
const gate = "greek-gate";
const well = "greek-well";
const oak = "forest-oak";
const cottage = "forest-cottage";
const pherae = "greek-pherae";
const troy = "greek-troy";
const bank = "willows-bank";
const school = "ruby-high-homeroom";
const hearSister = hear("greek-ismene", "Talk to Ismene.",
  "Wait at the Hillside Sanctuary for Ismene’s account.", "greek-sanctuary");
const hearOak = hear("oak", "Talk to Oak.", "Wait beneath the Old Oak Tree.", oak);
const walkEmpty = ({ before, s, traveler, event, from, here }) =>
  ["move", "accompany"].includes(event.verb) && from !== here &&
  !carried(before, traveler).length && !carried(s, traveler).length;

export const tarotStories = [
  story("moth",
    instruction("Leave the Lamp for Pip. Walk on empty-handed.", (ctx) =>
      walkEmpty(ctx) && ["moth", ctx.before.actors.moth?.place].includes(ctx.before.items.lamp?.holder),
      otherwise((s, id) => missing("lamp")(s, id) || gone("moth")(s),
        "Walk on empty-handed for Pip.", walkEmpty))),
  story("ruby-high-lyra",
    instruction("Leave the Flashcards in Homeroom for Lyra.", leave("ruby-high-flashcards", school),
      otherwise(missing("ruby-high-flashcards"), "Wait in the Library for Lyra’s questions.", wait("ruby-high-library"))),
    instruction("Wait in Homeroom for the last card.", wait(school))),
  story("ruby-high-indra",
    instruction("Wait at Proteus’s Tomb in Egypt or on Homecoming Beach to hear Helen’s story.",
      either(wait(egypt), wait(beach))),
    hear("ruby-high-indra", "Talk to Indra about Helen.", "Wait in the Library with Indra’s books.", "ruby-high-library")),
  story("greek-baker",
    deliver("greek-oil-flask", "greek-courtyard", "Leave Olive Oil in the Theban Courtyard for Dione’s lamp.",
      "Wait at the Olive Press by night for Dione.", "greek-olive-press")),
  story("greek-guard",
    instruction("Give the Gate Guard Wine or Creon’s Writ.",
      either(give("greek-wine-skin", "greek-guard"), give("greek-creon-writ", "greek-guard")),
      otherwise((s, id) => gone("greek-guard")(s) ||
        (missing("greek-wine-skin")(s, id) && missing("greek-creon-writ")(s, id)),
      "Wait at the palace for the guard’s orders.", wait("greek-palace"))),
    instruction("Wait at the Theban City Gate for the change of watch.", wait(gate))),
  story("greek-tiresias",
    instruction("Bury Polynices or keep watch at his Hollow.",
      either(wait(hollow), ({ before, s }) => !buried(before) && buried(s))),
    hear("greek-tiresias", "Talk to Tiresias about the Hollow.",
      "Wait at the Hillside Sanctuary with news of the Hollow.", "greek-sanctuary")),
  story("greek-ajax-tecmessa",
    instruction("Bury Ajax or leave Linen at Ajax’s Grave for Tecmessa.",
      either(leave(linen, grave), ({ event }) => event.verb === "bury" && event.targetId === "greek-ajax"),
      otherwise(missing(linen), "Keep vigil at Ajax’s tent by night.", night("greek-ajax-household"))),
    instruction("Wait at Ajax’s Grave for Tecmessa.", wait(grave))),
  story("ratiradio-raven",
    hear("ratiradio-raven", "Talk to Raven about the whistle.",
      "Wait Behind the Station to hear the whistle.", "behind-station"),
    instruction("Wait at the Empty station for the answer.", wait("station"))),
  story("greek-ismene", hearSister,
    instruction("Walk with Ismene to Polynices’ Hollow or wait there for her.",
      either(wait(hollow), ({ event, before, here }) => here === hollow && event.verb === "accompany" &&
        event.targetId === becameOf(before, "greek-ismene")))),
  story("keeper",
    instruction("Wait at the Empty station after dark.", night("station")),
    instruction("Walk alone to Black pond at night.", (ctx) =>
      arrive("pond")(ctx) && ctx.event.verb === "move" && isNight(ctx.before))),
  story("solar-flit",
    instruction("Leave Linen at Proteus’s Tomb or an Olive Bough on Homecoming Beach.",
      either(leave(linen, egypt), leave("greek-olive-branch", beach)),
      otherwise((s, id) => missing(linen)(s, id) && missing("greek-olive-branch")(s, id),
        "Wait at Proteus’s Tomb or on Homecoming Beach at night for Helen.", either(night(egypt), night(beach))))),
  story("skull",
    hear("rati", "Talk to RATi about the walkers.", "Wait at Cosy Cottage for news of the walkers.", cottage),
    hearOak,
    instruction("Wait on Moonlit Trail by night so Skull can sleep.", night("forest-trail"))),
  story("whiskerwind",
    instruction("Walk away from Black pond to follow the reflection.",
      ({ event, from, here }) => from === "pond" && here !== from && ["move", "accompany"].includes(event.verb)),
    instruction("Walk back to Black pond.", arrive("pond"))),
  story("greek-story-euripides-alcestis-first",
    deliver(linen, pherae, "Leave Linen at Pherae for Alcestis.", "Keep vigil at Pherae by night."),
    instruction("Wait at Pherae until the singing stops.", wait(pherae))),
  story("greek-temple-attendant",
    instruction("Leave food or drink at the Delphic Temple for the stragglers.",
      ({ event }) => event.locationId === "greek-delphi" && event.verb === "drop" &&
        event.itemId && isFood(event.itemId)),
    instruction("Wait at the Delphic Temple for both travelers.", wait("greek-delphi"))),
  story("greek-story-aristophanes-knights-first",
    instruction("Give Demos the Honey Cake or leave it at his house.",
      either(leave("greek-honey-cake", "greek-demos-house"), give("greek-honey-cake", "greek-story-aristophanes-knights-first")),
      otherwise(missing("greek-honey-cake"), "Watch the pantry at the House of Demos by night.", night("greek-demos-house")))),
  story("greek-story-euripides-trojan-women-first",
    deliver(linen, troy, "Leave Linen on the Boarding Shore Below Troy for Andromache.",
      "Stand watch on the Boarding Shore Below Troy by night."),
    instruction("Wait on the Boarding Shore Below Troy to hear who opened the gate.", wait(troy))),
  story("elysium-claude",
    instruction("Wait in Void 002 for the stranger to tell their story.", wait("elysium-void-002")),
    instruction("Walk back to Black pond with the stranger’s story.", arrive("pond"))),
  story("willows-vodnik",
    deliver("willows-pipe", bank, "Leave the Swede’s Pipe at the Crumbling Bank.",
      "Wait in the Willow Thicket at night for the knocking.", "willows-thicket"),
    instruction("Wait at the Crumbling Bank after dark.", night(bank))),
  story("rati",
    hear("whiskerwind", "Talk to Whiskerwind about supper with RATi.",
      "Wait in the Rain-Soft Garden for RATi’s guest.", "forest-garden"),
    instruction("Wait at Cosy Cottage beside the empty cup.", wait(cottage))),
  story("greek-elder", hearSister,
    hear("greek-guard", "Talk to the Gate Guard about who came through.",
      "Wait at the Theban City Gate for the guard’s account.", gate),
    instruction("Wait by the Theban Market Well to hear both accounts.", wait(well))),
  story("oak",
    instruction("Talk to the Listener at Black pond.", (ctx) => at("pond")(ctx) && talk("listener")(ctx),
      otherwise((s) => gone("listener")(s) || s.actors.listener.place !== "pond",
        "Wait beside Black pond at night to read for the Listener.", night("pond"))),
    hearOak),
];

const buried = (s) => s.packs["greek-drama"]?.flags?.["greek-burial-performed"];

export function tarotInstruction(s, traveler, number, step = 0) {
  const current = tarotStories[number]?.steps[step];
  if (current?.alternate?.ifNeeded(s, traveler)) return current.alternate.text;
  if (current === hearSister && becameOf(s, "greek-ismene") === "greek-tiresias") return "Talk to Tiresias.";
  return current?.text ?? "";
}

export function tarotStep(before, s, traveler, number, step, fresh) {
  const steps = tarotStories[number]?.steps;
  if (!steps?.[step]) return step;
  const from = before.actors[traveler].place, here = s.actors[traveler].place;
  for (const event of fresh) {
    if (event.kind !== "action" || event.actorId !== traveler || event.generated || event.sleep ||
      event.accepted === false || event.handover || event.reason) continue;
    const ctx = { before, s, traveler, event, from, here };
    const { matches, alternate } = steps[step];
    if (matches(ctx) || (alternate?.matches(ctx) && alternate.ifNeeded(before, traveler)))
      return step + 1 === steps.length ? 10 : step + 1;
  }
  return step;
}

const endings = [
  "A small light follows you a little way, then turns back.",
  "The last card shows the very table where you sit.",
  "A page turns in the other book.",
  "The humming stops. A warm loaf waits by the lamp.",
  "The last pair of boots falls silent.",
  "A bell rings outside the walls.",
  "For the length of a breath, nobody has to wait alone.",
  "A whistle answers the first. Then the sound of brakes.",
  "The city knows who went by daylight.",
  "A match strikes twice at the station.",
  "The tide turns. A different shore comes into view.",
  "The growl fades into a purr.",
  "The rope in the reflection swings beneath a bell.",
  "The singing stops. At last the servant can leave the room.",
  "One cup waits for the other.",
  "The pantry door shuts on the steward’s empty hands.",
  "A last spark lifts from the ships.",
  "A silver face looks back from the water.",
  "Three notes. From behind the door, four.",
  "The cup beside the knitting is warm.",
  "The horn sounds twice. Both accounts begin with your name.",
  "A fifth voice speaks from the oak. It is yours. “Come closer. I’ll read for you.”",
];

export const tarotEnding = (number) => endings[number];
