import { corpseAt, people } from "./rules.mjs";
import { solarForm } from "./solar-forms.mjs";

export function inkRegion(id, pack) {
  if (id?.startsWith("greek-")) return "greek";
  if (id?.startsWith("elysium-")) return "void";
  if (
    ["pond", "attic", "station", "behind-station"].includes(id) ||
    pack === "shared-homes"
  )
    return "pond";
  return pack ? "world" : null;
}

const forms = [
  ["greek-colonus-keeper", "-exile", /oedipus-(blind|exile)/],
  ["greek-antigone", "-epic", /greek-story-|antigone-epic|-epic[.-]/],
  ["greek-ajax", "-mad", /ajax-mad/],
  ["greek-tiresias", "-exile", /tiresias-exile/],
];
const fated = {
  "greek-colonus-keeper": (a) => a.curses?.blind || a.curses?.exile || Object.hasOwn(a, "exile"),
  "greek-ajax": (a) => a.curses?.mad,
  "greek-tiresias": (a) => a.curses?.exile || Object.hasOwn(a, "exile"),
};
const moods = [".webp", "-sleep.webp", "-happy.webp", "-sad.webp"];
export function stageRole(actor, world, place) {
  const { id, cutout = "" } = actor;
  const solar = solarForm(world, id);
  const state = world?.actors?.[id];
  const form = forms.find(([who, , art]) => who === id &&
    (Boolean(state && fated[who]?.(state)) || art.test(cutout)));
  const role = form ? id + form[1]
    : solar && moods.some((s) => cutout === "./" + solar.art + s)
      ? "solar-" + solar.art.split("/").at(-1)
      : id;
  const result = { ...actor, role };
  if (id === "badger" && cutout === "./" + people.badger.variants.asleep.portrait)
    return { ...result, rest: "Sleep" };
  if (actor.pose !== "sleep") return result;
  result.rest = actor.body || corpseAt(world, id, place) ? "Repose" : "Sleep";
  return result;
}

export function storyPortrait(actor) {
  return actor.pose === "sleep" && !actor.rest;
}

export function liveCue(perf, id, selected, gaze) {
  const mood = perf?.mood;
  if (perf?.typing && perf.speaker === id) return { expression: "speak", typing: true, mood };
  if (perf?.speaker === id && perf.phase === "hold") return { expression: "focus", typing: false, mood };
  if (perf?.listener === id && (perf.typing || perf.phase === "hold"))
    return { expression: "react", typing: false, mood };
  if (perf?.phase === "approach" && (selected || id === perf.speaker || id === perf.listener))
    return { expression: "anticipate", typing: false, mood };
  return { expression: selected ? "focus" : gaze ? "listen" : null, typing: false };
}
