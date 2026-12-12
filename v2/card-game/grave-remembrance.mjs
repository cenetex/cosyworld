import ritual from "./polynices.json" with { type: "json" };
import { AJAX, AJAX_GRAVE, ajaxBuriedAtGrave, ajaxCrossing, currentActor, itemCopies, packPlaces, packThings } from "./rules.mjs";
import { daylightBackdrop } from "./daylight.mjs";
import { imageUrl } from "./images.mjs";

// The saved rite outlasts the log. The gifts themselves were spent, so
// their impressions belong to the stone, outside the movable floor items.
export function graveMarks(view, place, painting, closed) {
  if (!view || place !== AJAX_GRAVE || !ajaxBuriedAtGrave(view)) return [];
  const actor = currentActor(view), grave = ajaxCrossing(view);
  if (!grave || view.actors[actor]?.place !== place || closed(place) || closed(AJAX)) return [];
  const file = daylightBackdrop(view, place, packPlaces[place].backdrop);
  if (painting !== `./${file}`) return [];
  return Object.entries(ritual.ajax.offerings).flatMap(([item, { by }]) =>
    grave[by] === actor && itemCopies(item).some(id => !closed(id))
      ? [{ by, art: packThings[item].art }]
      : [],
  );
}

export function renderGraveMarks(figures, view, place, painting, closed) {
  const marks = graveMarks(view, place, painting, closed);
  const old = figures.querySelector(".grave-marks");
  const key = marks.map(({ by }) => by).join(" ");
  if (old?.dataset.marks === key) return;
  old?.remove();
  if (!marks.length) return;
  const layer = document.createElement("span");
  layer.className = "grave-marks";
  layer.dataset.marks = key;
  layer.setAttribute("aria-hidden", "true");
  for (const { by, art } of marks) {
    const mark = document.createElement("img");
    mark.dataset.impression = by;
    mark.alt = "";
    mark.src = imageUrl(art, "card");
    layer.append(mark);
  }
  figures.prepend(layer);
}
