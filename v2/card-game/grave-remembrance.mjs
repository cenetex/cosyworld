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

// Fit the three impressions to the stone face before the phone crop.
const positions = { fareBy: "76% 13%", waterBy: "63% 54%", breadBy: "50% 94%" };

export function renderGraveMarks(figures, view, place, painting, closed) {
  const layers = graveMarks(view, place, painting, closed).map(({ by, art }) =>
    `url("${imageUrl(art, "card")}") ${positions[by]} / 37.5% auto no-repeat`,
  );
  if (layers.length) {
    figures.style.setProperty("--grave-marks", layers.join(", "));
    figures.setAttribute("data-remembrance", "");
  } else if (figures.hasAttribute("data-remembrance")) {
    figures.style.removeProperty("--grave-marks");
    figures.removeAttribute("data-remembrance");
  }
}
