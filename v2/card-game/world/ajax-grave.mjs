import { controlledByHuman, currentActor, humanAvatar } from "../human-cast.mjs";
import { packThings } from "../pack-registry.mjs";
import { nameOf } from "./catalog.mjs";

export const AJAX = "greek-ajax";
export const AJAX_GRAVE = "greek-ajax-grave";
const offerings = {
  "greek-jurors-pay": {
    by: "fareBy", label: "Lay Obols for Ajax’s crossing",
    deed: "lays the Obols at Ajax’s grave. Charon takes Ajax across and keeps a seat for the mourner.",
  },
  "greek-water-jar": {
    by: "waterBy", label: "Pour Water for Ajax",
    deed: "pours Water at Ajax’s grave. Ajax drinks and finds his voice.",
  },
  "greek-bread": {
    by: "breadBy", label: "Leave Bread for Ajax",
    deed: "leaves Bread at Ajax’s grave. The loaf passes into Ajax’s hands.",
  },
};
const giftFor = (item) => offerings[packThings[item]?.type ?? item];

export function ajaxBuriedAtGrave(s) {
  const fate = s.actors?.[AJAX]?.fate;
  return fate?.state === "grave" && fate.place === AJAX_GRAVE;
}

export const ajaxCrossing = (s) => s.ajaxGrave ?? null;
const newGrave = () => ({ fareBy: null, boarded: false, waterBy: null, breadBy: null });

// A legacy grave keeps its existing encounters until a mourner starts its rite.
export function settleAjaxBurial(s, previous) {
  if (!s.ajaxGrave && ajaxBuriedAtGrave(s) && !ajaxBuriedAtGrave(previous)) s.ajaxGrave = newGrave();
}

export function validAjaxGrave(s) {
  const grave = s.ajaxGrave;
  if (grave === undefined) return true;
  return grave && ajaxBuriedAtGrave(s) && Object.keys(grave).length === 4 &&
    ["fareBy", "waterBy", "breadBy"].every((by) => grave[by] === null || humanAvatar(grave[by])) &&
    typeof grave.boarded === "boolean" && (!grave.boarded || Boolean(grave.fareBy));
}

// Called for the ordinary drop of an active item directly held by this traveler.
export function ajaxGraveOffering(s, actor, item, offer) {
  if (s.actors[actor].place !== AJAX_GRAVE || !ajaxBuriedAtGrave(s) ||
      (actor !== currentActor(s) && !controlledByHuman(s, actor))) return null;
  const gift = giftFor(item);
  if (!gift || s.ajaxGrave?.[gift.by]) return null;
  const action = offer("drop", actor, item, AJAX_GRAVE, `${nameOf(actor)} ${gift.deed}`, [item, AJAX_GRAVE]);
  return { ...action, ritual: "ajax", label: gift.label, key: `${action.key}:ajax` };
}

export function deliverAjaxOffering(s, { actor, item }, scatterOffering, consume) {
  const grave = s.ajaxGrave ??= newGrave();
  const { by } = giftFor(item);
  grave[by] = actor;
  if (by === "fareBy") scatterOffering(s, item, actor);
  else consume(s, item);
}
