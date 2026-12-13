import travellers from "./shared-cast.json" with { type: "json" };
import { people } from "./rules.mjs";
import { stageModelAllowed } from "./greek-stage-policy.mjs";

const key = "cosyworld.greek-stage";
const originals = new Map(travellers.avatars.map((a) => [a.id, a.image]));
originals.set("moth", "assets/moth.png");
function portraitFor(actor) {
  if (actor.id === "keeper")
    return actor.facing === "right"
      ? "assets/keeper-right.png"
      : "assets/keeper.png";
  if (actor.id.startsWith("greek-") || actor.id.startsWith("elysium-"))
    return people[actor.id]?.portrait;
  return originals.get(actor.id);
}

export function storyPortrait(actor) {
  if (!actor.id.startsWith("greek-")) return false;
  if (["greek-tiresias", "greek-guard", "greek-polynices-shade"].includes(actor.id)) return false;
  return actor.cutout !== "./" + portraitFor(actor);
}

export function greekStage(stage, reduced, setInk) {
  const button = document.getElementById("greek-stage-toggle");
  let enabled = true,
    renderer,
    loading,
    place,
    current = [];
  try {
    enabled = new URLSearchParams(location.search).get("shore") === "3d" ||
      localStorage.getItem(key) !== "illustrated";
  } catch {}
  function unavailable() {
    if (!enabled) return;
    enabled = false;
    button.setAttribute("aria-pressed", "false");
    button.textContent = "Stage: 3D unavailable";
    setInk(false);
  }
  function sync() {
    button.setAttribute("aria-pressed", String(enabled));
    button.textContent = "Stage: " + (enabled ? "Painted + Ink" : "illustrated");
    const visible = enabled ? current : [];
    if (renderer) {
      try {
        renderer.show(visible, enabled ? place : null);
      } catch {
        unavailable();
      }
    } else if ((visible.length || (enabled && place)) && !loading) {
      loading = import("./greek-render.mjs")
        .then(({ createGreekRenderer }) => {
          if (enabled && (current.length || place)) {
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
  button.onclick = () => {
    enabled = !enabled;
    try {
      localStorage.setItem(key, enabled ? "3d" : "illustrated");
    } catch {}
    setInk(enabled);
  };
  setInk(enabled);
  sync();
  return (entries, scene) => {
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
