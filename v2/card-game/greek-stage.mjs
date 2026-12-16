import travellers from "./shared-cast.json" with { type: "json" };
import { corpseAt, people } from "./rules.mjs";
import { sleepingPortrait } from "./sleep-portraits.mjs";
import { solarForm } from "./solar-forms.mjs";
import { stageModelAllowed } from "./greek-stage-policy.mjs";
import { playable } from "./shore-route.mjs";

const originals = new Map(travellers.avatars.map((a) => [a.id, a.image]));
originals.set("moth", "assets/moth.png");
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
  const source = sleepingPortrait(world, id, true);
  if (solar ? cutout !== "./" + solar.art + "-sleep.webp" : source && cutout !== "./" + source) return result;
  const guard = id === "greek-guard" && cutout === "./assets/greek-drama/guard-royal-spear.webp";
  if (!source && cutout !== "./" + portraitFor(result) && !guard) return result;
  result.rest = corpseAt(world, id, place) ? "Repose" : "Sleep";
  return result;
}

function portraitFor(actor) {
  if (actor.id === "badger") return people.badger.variants.awake.portrait;
  if (actor.id.startsWith("solar-")) return "assets/solar-temple/midsummer/" + actor.role.slice(6) + ".webp";
  if (actor.id === "keeper")
    return actor.facing === "right" ? "assets/keeper-right.png" : "assets/keeper.png";
  return originals.get(actor.id) ?? people[actor.id]?.portrait;
}

export function storyPortrait(actor) {
  if (actor.pose === "sleep") return !actor.rest;
  if (actor.id.startsWith("fate-")) return actor.cutout !== "./" + portraitFor(actor);
  return false;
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

export function greekStage(stage, reduced, inkUnavailable) {
  try {
    localStorage.removeItem("cosyworld.greek-stage");
  } catch {}
  let renderer,
    loading,
    place,
    failed = false,
    live = null,
    current = [];
  function unavailable() {
    failed = true;
    try {
      renderer?.show([], null);
    } catch {}
    inkUnavailable();
  }
  function sync() {
    if (renderer) {
      try {
        renderer.show(current, place);
      } catch {
        unavailable();
      }
    } else if ((current.length || place) && !loading) {
      loading = import("./greek-render.mjs")
        .then(({ createGreekRenderer }) => {
          if (current.length || place) {
            renderer = createGreekRenderer(stage, reduced, () => live);
            renderer.show(current, place);
          }
        })
        .catch(unavailable)
        .finally(() => {
          loading = null;
        });
    }
  }
  const show = (entries, scene) => {
    if (failed) return;
    place = scene.obscured || scene.reviewing ? null : scene.landscape;
    current = entries
      .filter(({ actor, state }) => {
        const pose = !storyPortrait(actor) && (playable(actor.id) || /^(greek|solar)-/.test(actor.id));
        return stageModelAllowed(actor, pose ? actor.cutout?.slice(2) : portraitFor(actor), {
          ...scene,
          ...state,
        });
      })
      .slice(0, 4);
    sync();
  };
  show.setPerformance = (perf) => {
    live = perf ?? null;
    if (!failed) sync();
  };
  return show;
}
