import travellers from "./shared-cast.json" with { type: "json" };
import { people } from "./world/catalog.mjs";
import { stageModelAllowed } from "./greek-stage-policy.mjs";

const key = "cosyworld.greek-stage";

export function greekStage(stage, reduced) {
  const button = document.getElementById("greek-stage-toggle");
  let enabled = false,
    renderer,
    loading,
    current = [];
  try {
    enabled = localStorage.getItem(key) === "3d";
  } catch {}
  function sync() {
    button.setAttribute("aria-pressed", String(enabled));
    button.textContent = "Greek cast: " + (enabled ? "3D" : "illustrated");
    const visible = enabled ? current : [];
    if (renderer) renderer.show(visible);
    else if (visible.length && !loading) {
      loading = import("./greek-render.mjs")
        .then(({ createGreekRenderer }) => {
          if (enabled && current.length) {
            renderer = createGreekRenderer(stage, reduced);
            renderer.show(current);
          }
        })
        .catch(() => {
          enabled = false;
          button.setAttribute("aria-pressed", "false");
          button.textContent = "Greek cast: 3D unavailable";
        })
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
    sync();
  };
  sync();
  return (entries, scene) => {
    current = entries
      .filter(({ actor, state }) => {
        const portrait = actor.id.startsWith("greek-")
          ? people[actor.id]?.portrait
          : travellers.avatars.find((item) => item.id === actor.id)?.image;
        return stageModelAllowed(actor, portrait, { ...scene, ...state });
      })
      .slice(0, 4);
    sync();
  };
}
