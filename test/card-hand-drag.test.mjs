import { expect, it, vi } from "vitest";
import { dragToScroll } from "../v2/card-game/hand-drag.mjs";

function mountHand({ reduced = false, scrollWidth = 1200 } = {}) {
  const listeners = {};
  const frames = [];
  const view = {
    clicks: [],
    addEventListener: (name, fn, capture) => capture && name === "click" && view.clicks.push(fn),
    setTimeout: (fn) => (view.later = fn),
    requestAnimationFrame: (fn) => frames.push(fn),
    cancelAnimationFrame: vi.fn(),
    getSelection: () => ({ removeAllRanges: vi.fn() }),
  };
  const style = new Map();
  const hand = {
    clientWidth: 400, scrollWidth, scrollLeft: 300,
    style: {
      setProperty: (name, value) => style.set(name, value),
      removeProperty: (name) => style.delete(name),
    },
    setPointerCapture: vi.fn(),
    addEventListener: (name, fn) => (listeners[name] = fn),
  };
  dragToScroll(hand, { reducedMotion: { matches: reduced }, view });
  const at = (type, x, t, extra = {}) =>
    listeners[type]({ type, pointerId: 1, pointerType: "mouse", button: 0, buttons: 1, clientX: x, timeStamp: t, ...extra });
  const click = () => {
    const event = { stopPropagation: vi.fn(), preventDefault: vi.fn() };
    view.clicks.forEach((fn) => fn(event));
    return event.stopPropagation.mock.calls.length > 0;
  };
  return { hand, at, click, frames, style, view };
}

it("scrolls the hand with the pointer once a press moves sideways", () => {
  const { hand, at, style } = mountHand({ reduced: true });
  at("pointerdown", 200, 0);
  at("pointermove", 196, 10);
  expect(hand.scrollLeft).toBe(300);
  at("pointermove", 150, 20);
  expect(hand.scrollLeft).toBe(350);
  expect(style.get("scroll-snap-type")).toBe("none");
  expect(hand.setPointerCapture).toHaveBeenCalledWith(1);
  at("pointermove", 260, 30);
  expect(hand.scrollLeft).toBe(240);
  at("pointerup", 260, 400);
  expect(style.has("scroll-snap-type")).toBe(false);
});

it("keeps a short press as a tap and swallows the click after a drag", () => {
  const { at, click, view } = mountHand({ reduced: true });
  at("pointerdown", 200, 0);
  at("pointermove", 203, 10);
  at("pointerup", 203, 20);
  expect(click()).toBe(false);
  at("pointerdown", 200, 30);
  at("pointermove", 120, 40);
  at("pointerup", 120, 500);
  expect(click()).toBe(true);
  expect(click()).toBe(false);
  at("pointerdown", 200, 600);
  at("pointermove", 120, 610);
  at("pointerup", 120, 900);
  view.later();
  expect(click()).toBe(false);
});

it("leaves touch, other buttons and a hand that fits to the browser", () => {
  const { hand, at } = mountHand();
  at("pointerdown", 200, 0, { pointerType: "touch" });
  at("pointermove", 100, 10, { pointerType: "touch" });
  at("pointerdown", 200, 20, { button: 2 });
  at("pointermove", 100, 30);
  expect(hand.scrollLeft).toBe(300);
  const fits = mountHand({ scrollWidth: 400 });
  fits.at("pointerdown", 200, 0);
  fits.at("pointermove", 100, 10);
  expect(fits.hand.scrollLeft).toBe(300);
});

it("lets a quick drag glide on and stop, unless motion is reduced", () => {
  const { hand, at, frames, style } = mountHand();
  at("pointerdown", 300, 0);
  at("pointermove", 280, 10);
  at("pointermove", 220, 40);
  at("pointerup", 220, 50);
  const released = hand.scrollLeft;
  for (let t = 16; frames.length && t < 5000; t += 16) frames.shift()(t);
  expect(hand.scrollLeft).toBeGreaterThan(released);
  expect(style.has("scroll-snap-type")).toBe(false);
  const calm = mountHand({ reduced: true });
  calm.at("pointerdown", 300, 0);
  calm.at("pointermove", 220, 40);
  calm.at("pointerup", 220, 50);
  expect(calm.frames).toHaveLength(0);
});
