import travellers from "./shared-cast.json" with { type: "json" };
import { corpseAt, people } from "./rules.mjs";
import { sleepingPortrait } from "./sleep-portraits.mjs";
import { solarForm } from "./solar-forms.mjs";
import { stageModelAllowed } from "./greek-stage-policy.mjs";

const originals = new Map(travellers.avatars.map((a) => [a.id, a.image]));
originals.set("moth", "assets/moth.png");
export function stageRole(actor, world, place) {
  const { id, cutout } = actor;
  const solar = solarForm(world, id);
  const role =
    solar && [".webp", "-sleep.webp"].some((s) => cutout === "./" + solar.art + s)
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
  if (id === "greek-colonus-keeper" && /oedipus-(blind|exile)/.test(source)) return result;
  if (source?.includes("-scarf.") || (id === "greek-antigone" && source?.includes("greek-story-")))
    return result;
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
  if (!actor.id.startsWith("greek-")) return false;
  if (["greek-tiresias", "greek-guard", "greek-polynices-shade"].includes(actor.id)) return false;
  return actor.cutout !== "./" + portraitFor(actor);
}

export function greekStage(stage, reduced, inkUnavailable) {
  try {
    localStorage.removeItem("cosyworld.greek-stage");
  } catch {}
  let renderer,
    loading,
    place,
    failed = false,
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
            renderer = createGreekRenderer(stage, reduced);
            renderer.show(current, place);
          }
        })
        .catch(unavailable)
        .finally(() => {
          loading = null;
        });
    }
  }
  return (entries, scene) => {
    if (failed) return;
    place = scene.obscured || scene.reviewing ? null : scene.landscape;
    current = entries
      .filter(({ actor, state }) => {
        return stageModelAllowed(actor, portraitFor(actor), {
          ...scene,
          ...state,
        });
      })
      .slice(0, 4);
    sync();
  };
}
