const SLOP = 6;
const SAMPLE_MS = 90;
const MIN_FLING = 0.25;
const FRICTION = 0.94;

export function dragToScroll(hand, { reducedMotion, view = globalThis, yieldTo = () => false } = {}) {
  let press = null,
    glide = 0,
    swallowClick = false;
  const snapBack = () => hand.style.removeProperty("scroll-snap-type");
  const stopGlide = () => {
    if (!glide) return;
    view.cancelAnimationFrame(glide);
    glide = 0;
    snapBack();
  };
  const fling = (speed) => {
    let last = null;
    const step = (now) => {
      const dt = last === null ? 16 : Math.min(48, now - last);
      last = now;
      const before = hand.scrollLeft;
      hand.scrollLeft = before + speed * dt;
      speed *= FRICTION ** (dt / 16);
      if (Math.abs(speed) < 0.02 || hand.scrollLeft === before) {
        glide = 0;
        snapBack();
        return;
      }
      glide = view.requestAnimationFrame(step);
    };
    glide = view.requestAnimationFrame(step);
  };
  const speedOf = (samples) => {
    const [t1, x1] = samples.at(-1);
    const first = samples.find(([t]) => t1 - t <= SAMPLE_MS) ?? samples[0];
    const dt = t1 - first[0];
    return dt > 0 ? (x1 - first[1]) / dt : 0;
  };
  hand.addEventListener("pointerdown", (e) => {
    stopGlide();
    press =
      e.pointerType !== "touch" && e.button === 0 && hand.scrollWidth > hand.clientWidth + 1
        ? { id: e.pointerId, x: e.clientX, y: e.clientY ?? 0, left: hand.scrollLeft, moving: false, samples: [[e.timeStamp, e.clientX]] }
        : null;
  });
  hand.addEventListener("pointermove", (e) => {
    if (!press || e.pointerId !== press.id) return;
    if (!(e.buttons & 1) || yieldTo(e.pointerId)) {
      press = null;
      return;
    }
    const dx = e.clientX - press.x;
    if (!press.moving) {
      const dy = (e.clientY ?? 0) - press.y;
      if (Math.abs(dy) >= SLOP && Math.abs(dy) >= Math.abs(dx)) {
        press = null;
        return;
      }
      if (Math.abs(dx) < SLOP) return;
      press.moving = true;
      hand.style.setProperty("scroll-snap-type", "none");
      hand.setPointerCapture?.(e.pointerId);
      view.getSelection?.()?.removeAllRanges();
    }
    hand.scrollLeft = press.left - dx;
    press.samples.push([e.timeStamp, e.clientX]);
    if (press.samples.length > 12) press.samples.shift();
  });
  const release = (e) => {
    if (!press || e.pointerId !== press.id) return;
    const { moving, samples } = press;
    press = null;
    if (!moving) return;
    swallowClick = true;
    view.setTimeout(() => (swallowClick = false), 0);
    const speed = speedOf(samples);
    if (e.type === "pointercancel" || reducedMotion?.matches || Math.abs(speed) < MIN_FLING) snapBack();
    else fling(-speed);
  };
  hand.addEventListener("pointerup", release);
  hand.addEventListener("pointercancel", release);
  hand.addEventListener("wheel", stopGlide, { passive: true });
  view.addEventListener?.(
    "click",
    (e) => {
      if (!swallowClick) return;
      swallowClick = false;
      e.stopPropagation();
      e.preventDefault();
    },
    true,
  );
}
