// Display only a witnessed, committed change. Catch-up, review and a first
// render have no previous hand on screen from which to start the motion.
export function visibleGift(world, previous, place, viewer, closed) {
  if (
    !previous ||
    previous.place !== place ||
    previous.viewer !== viewer ||
    previous.seed !== world.run.seed ||
    previous.turn + 1 !== world.turn
  )
    return;
  return world.log.findLast(
    (e) =>
      e.seq > previous.seq &&
      e.turn === world.turn &&
      e.locationId === place &&
      e.kind === "action" &&
      !e.generated &&
      e.verb === "give" &&
      e.accepted === true &&
      e.witnesses?.includes(viewer) &&
      e.actorId !== e.targetId &&
      world.items[e.itemId]?.holder === e.targetId &&
      ![e.actorId, e.targetId, e.itemId].some(closed),
  );
}

function participant(cast, id) {
  return [...cast.children].find(
    (figure) =>
      figure.dataset.avatar === id &&
      figure.getAttribute("aria-hidden") === "false" &&
      !figure.classList.contains("entering") &&
      !figure.dataset.combatArt &&
      ["listen", "speak"].includes(figure.dataset.pose),
  );
}

function grip(figure, item) {
  const prop = figure?.querySelector(".portrait-held-item");
  if (
    !prop ||
    prop.dataset.item !== item ||
    prop.dataset.covered !== "false" ||
    getComputedStyle(prop).visibility !== "visible"
  )
    return;
  const box = prop.getBoundingClientRect();
  if (box.width && box.height)
    return {
      prop,
      x: box.left + box.width / 2,
      y: box.top + box.height / 2,
      size: box.width,
    };
}

const duration = 660;
const smooth = "cubic-bezier(.4,0,.35,1)";

// The body's origin stays at the feet. The first lean offers the object,
// the second absorbs its weight. Add to the speaker's existing pose.
function lean(figure, angle, peak, length = duration) {
  return figure
    .querySelector(".portrait-body")
    .animate(
      [
        { rotate: "0deg", easing: smooth },
        { rotate: angle + "deg", offset: peak, easing: smooth },
        { rotate: -angle * 0.14 + "deg", offset: peak + (1 - peak) * 0.76, easing: "ease-out" },
        { rotate: "0deg" },
      ],
      { duration: length, composite: "add" },
    );
}

// Move the real held prop so light follows it, even as the cast repositions.
// Its own translation (Pip's moving hand) stays beneath the additive arc.
function pass(from, to, giver, receiver) {
  const dx = from.x - to.x,
    dy = from.y - to.y;
  const sign = Math.sign(-dx) || 1;
  const reach = Math.min(11, Math.abs(dx) * 0.085) * sign;
  const lift = Math.min(44, Math.hypot(dx, dy) * 0.14);
  const frame = (x, y, offset) => ({ translate: x + "px " + y + "px", offset });
  const motion = to.prop.animate(
    [
      frame(dx, dy, 0),
      frame(dx + reach, dy - lift * 0.24, 0.14),
      frame(dx * 0.5, dy * 0.5 - lift, 0.45),
      frame(0, 0, 0.79),
      frame(0, 0, 1),
    ],
    { duration, easing: smooth, composite: "add", id: "stage-give" },
  );
  return [
    motion,
    to.prop.firstElementChild.animate(
      [{ scale: String(from.size / to.size) }, { scale: "1", offset: 0.79 }, { scale: "1" }],
      { duration, easing: smooth },
    ),
    lean(giver, sign * 1.7, 0.21),
    lean(receiver, -sign * 1.35, 0.64),
  ];
}

export function createStageGestures(cast, reducedMotion, closed) {
  let last,
    moving,
    animations = [];
  function stop() {
    for (const animation of animations) animation.cancel();
    animations = [];
    moving = undefined;
  }
  reducedMotion.addEventListener("change", () => {
    stop();
    last = null;
  });
  return (world, scene, viewer, blocked, resolvedBeat) => {
    const place = scene.locationId;
    const previous = last;
    const allowed = !blocked && !document.hidden && !reducedMotion.matches && !closed(place);
    const line = !resolvedBeat && scene.activeSpeaker ? scene.line?.seq : null;
    last = allowed
      ? { place, viewer, turn: world.turn, seq: world.eventSeq, seed: world.run.seed, line }
      : null;
    if (
      !last ||
      !previous ||
      previous.place !== place ||
      previous.viewer !== viewer ||
      previous.seed !== last.seed
    )
      return stop();
    if (previous.turn !== world.turn) stop();
    const gift = visibleGift(world, previous, place, viewer, closed);
    const from = gift && grip(participant(cast, gift.actorId), gift.itemId);
    return () => {
      if (moving && (!moving.prop.isConnected || moving.prop.dataset.item !== moving.item)) stop();
      if (from) {
        const giver = participant(cast, gift.actorId);
        const receiver = participant(cast, gift.targetId);
        const to = grip(receiver, gift.itemId);
        if (!giver || !to) return;
        moving = { prop: to.prop, item: gift.itemId };
        animations = pass(from, to, giver, receiver);
        return;
      }
      if (line == null || line === previous.line || animations.some((a) => a.playState === "running"))
        return;
      const speaker = participant(cast, scene.activeSpeaker);
      if (!speaker) return;
      const listener = participant(cast, speaker.dataset.gaze);
      const direction = speaker.dataset.facing === "right" ? 1 : -1;
      animations = [lean(speaker, direction * 0.85, 0.36, 520)];
      if (listener) animations.push(lean(listener, -direction * 0.55, 0.7, 740));
    };
  };
}
