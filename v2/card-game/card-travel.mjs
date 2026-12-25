export const TRAVEL_MS = 420;
export const TRAVEL_EASE = "cubic-bezier(.45,0,.2,1)";
export const TRAVEL_LAYER = 9;
export const TAP_GUARD_MS = 250;
export function createTapGuard() {
  let last = -Infinity, acted = false;
  return {
    refuses(at, action) {
      if ((action || acted) && at - last < TAP_GUARD_MS) return true;
      last = at;
      acted = action;
      return false;
    },
    clear() {
      last = -Infinity;
    },
  };
}
export const DISSOLVE_MS = 440;
export const DISSOLVE_STAGGER_MS = 40;
export const DISSOLVE_EASE = "cubic-bezier(.4,0,.6,1)";
export const DISSOLVE = [
  { translate: "0 -6px", scale: "1.02", offset: 0.25 },
  { translate: "0 22px", scale: "0.86" },
];
export const CLOSE_AFTER_MS = 220;
export const CLOSE_MS = 300;
export const ENTER_AFTER_MS = 340;

export function heldFrom(entry, cards, chosen = [], actor = null) {
  const offer = cards.find((card) => card.entry === entry);
  if (offer)
    return { id: offer.id, offer: true, handed: chosen.includes(offer.id) };
  const id = chosen.findLast(
    (id) => id !== actor && cards.some((card) => card.id === id),
  );
  return id ? { id, offer: false, handed: false } : null;
}

export const handedOver = (holders, id, holder) =>
  Boolean(holder) && holders.has(id) && holders.get(id) !== holder;

// Only a newly recorded gift involving this player can mark a recipient.
// The item may have moved again while a shared update was in flight.
export function receivedGift(world, since, actor) {
  if (since == null || world.eventSeq <= since) return null;
  const gift = world.log.findLast((event) =>
    event.seq > since && event.kind === "action" && !event.generated &&
    event.verb === "give" && event.accepted === true &&
    (event.actorId === actor || event.targetId === actor) &&
    world.items[event.itemId]?.holder === event.targetId,
  );
  return gift ?? null;
}

export function travelFrames(from, to) {
  const dx = from.left - to.left,
    dy = from.top - to.top,
    lift = Math.min(18, Math.hypot(dx, dy) * 0.08);
  return Array.from({ length: 9 }, (_, i) => {
    const t = i / 8, arc = 4 * t * (1 - t);
    return {
      offset: t,
      translate: t === 1 ? "0 0" : `${dx * (1 - t)}px ${dy * (1 - t) - lift * arc}px`,
      scale: String(1 + arc * 0.04),
      zIndex: TRAVEL_LAYER,
    };
  });
}

export function tuckFrames(from, to, base) {
  const at = (box) => `${box.left - base.left}px ${box.top - base.top}px`;
  return { start: at(from), end: { translate: at(to), scale: "0.9" } };
}

export const closeTiming = (leaving, swapping = false) =>
  leaving && !swapping
    ? { delay: CLOSE_AFTER_MS, duration: CLOSE_MS, enter: ENTER_AFTER_MS }
    : { delay: 0, duration: undefined, enter: 0 };

// A handover keeps its native animation while its frame and holder survive a redraw.
export function createHandMotions() {
  const active = new Map();
  let arrival = null;
  const current = ({ element, holder, parent }) =>
    element.isConnected && !element.hidden && element.parentElement === parent &&
    element.dataset.holder === holder;
  const flying = (entry) => entry.flight && current(entry) &&
    ["running", "paused"].includes(entry.motion.playState);
  const remove = (key, entry) => {
    active.delete(key);
    if (!["finished", "idle"].includes(entry.motion.playState)) entry.motion.cancel();
  };
  return {
    showRecipient(world, gift, frame, { reduced, reset }) {
      if (arrival && (
        reset || gift || !arrival.frame.isConnected || arrival.frame.hidden ||
        world.items[arrival.gift.itemId]?.holder !== arrival.gift.targetId
      )) {
        arrival.motion.cancel();
        arrival = null;
      }
      if (!frame || frame.hidden || reset) return;
      // A steady rim also works when the item is tucked under its holder.
      const rim = { outline: "3px solid #f2c46d", outlineOffset: "-3px" };
      const duration = TRAVEL_MS + 300;
      const frames = reduced ? [rim, rim] : [
        rim, { ...rim, offset: TRAVEL_MS / duration }, { ...rim, outlineColor: "transparent" },
      ];
      const motion = frame.animate(frames, { id: "custody-arrival", duration });
      arrival = { frame, gift, motion };
      const release = () => { if (arrival?.motion === motion) arrival = null; };
      motion.finished.then(release, release);
    },
    values: () => [...active.values(), ...(arrival ? [arrival] : [])].map(({ motion }) => motion),
    redraw(keepFlights) {
      for (const [key, entry] of active)
        if (!keepFlights || !flying(entry)) remove(key, entry);
    },
    reconcile() {
      for (const [key, entry] of active)
        if (!current(entry)) remove(key, entry);
    },
    move(key, element, frames, duration = 220, delay = 0, easing = "ease-out", flight = false) {
      const previous = active.get(key);
      if (previous?.element === element && flying(previous)) return previous.motion;
      if (previous) remove(key, previous);
      const motion = element.animate(frames, {
        duration, delay, easing, fill: delay ? "backwards" : "none",
      });
      const entry = { motion, element, holder: element.dataset.holder, parent: element.parentElement, flight };
      active.set(key, entry);
      const release = () => {
        if (active.get(key) === entry) active.delete(key);
      };
      motion.finished.then(release, release);
      return motion;
    },
  };
}
