import { expect, it } from "vitest";
import { TAP_GUARD_MS, createTapGuard } from "../v2/card-game/card-travel.mjs";

const soon = TAP_GUARD_MS - 1;

it("refuses the second half of a double tap on the bar", () => {
  const guard = createTapGuard();
  expect(guard.refuses(1000, false)).toBe(false);
  expect(guard.refuses(1000 + soon, true)).toBe(true);
  expect(guard.refuses(1000 + TAP_GUARD_MS, true)).toBe(false);
  expect(guard.refuses(1000 + TAP_GUARD_MS + soon, true)).toBe(true);
});

it("keeps a tap on the bar that follows a tap on a card", () => {
  const guard = createTapGuard();
  guard.refuses(1000, false);
  guard.clear();
  expect(guard.refuses(1000 + soon, true)).toBe(false);
  expect(guard.refuses(1000 + soon + 1, true)).toBe(true);
});

it("lets quick taps read on through the words", () => {
  const guard = createTapGuard();
  expect(guard.refuses(1000, false)).toBe(false);
  expect(guard.refuses(1050, false)).toBe(false);
});
