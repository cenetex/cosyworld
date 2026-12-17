import { consumable } from "../pack-registry.mjs";
import { carried, rootHolder } from "./items.mjs";
import { atWar } from "./factions.mjs";

const pack = "greek-drama";
const knights = "greek-story-aristophanes-knights";
const market = "greek-story-aristophanes-acharnians";
const basket = knights + "-object";
const house = "greek-demos-house", assembly = "greek-assembly";
const publicPlaces = [assembly, "greek-athens", "greek-acharnae", "greek-acharnae-stall", "greek-well"];
const edible = id => consumable(id) === "food";
const outcome = s => s.packs[pack]?.choices?.[knights + "-outcome"];

export function demosAllowed(s) {
  return Boolean(s.packs[pack]);
}

export function demosFocus(s, traveler) {
  const state = s.packs[pack];
  const actor = s.actors[traveler];
  const held = item => rootHolder(s, item) === traveler;
  if (outcome(s) === "first") return [house, ...carried(s, traveler).filter(edible)];
  if (outcome(s) === "second") {
    const holder = rootHolder(s, basket);
    if (holder !== traveler)
      return holder === actor.place || s.actors[holder]?.place === actor.place ? [basket, holder] : [basket];
    return [basket];
  }
  if (held(basket)) return state?.flags?.[knights + "-heard"]
    ? [basket, knights + "-first", knights + "-second"] : [basket, house];
  if (state?.choices?.[market + "-outcome"]) return [basket, "greek-acharnae"];
  if (!state?.flags?.[market + "-heard"] && !actor.visited?.includes("greek-acharnae"))
    return [basket, house];
  if (atWar(s, pack, ["greek-athenians", "greek-spartans"]))
    return ["greek-olive-branch", "greek-acropolis"];
  return state?.flags?.[market + "-heard"]
    ? ["greek-wine-skin", market + "-first", market + "-second"]
    : ["greek-wine-skin", "greek-acharnae"];
}

function feedsHousehold(s, event) {
  if (event.locationId !== house || !edible(event.itemId)) return false;
  if (event.verb === "drop") return s.items[event.itemId]?.holder === house;
  return event.verb === "eat" &&
    ((event.accepted === true && Boolean(event.targetId)) || event.sharedWithIds?.length > 0);
}

function publicEvidence(s, event) {
  return event.itemId === basket && publicPlaces.includes(event.locationId) &&
    event.verb === "drop" && s.items[basket]?.holder === event.locationId;
}

export function demosStep(before, s, traveler, step, fresh) {
  const branch = outcome(s);
  if (!branch) return step;
  const fulfilled = branch === "first" ? feedsHousehold : publicEvidence;
  return outcome(before) === branch && fresh.some(e =>
    e.kind === "action" && e.actorId === traveler && !e.generated && !e.sleep &&
    e.accepted !== false && !e.handover && !e.reason && fulfilled(s, e)) ? 10 : 1;
}
