import { expect, it } from "vitest";
import {
  advance,
  choice,
  ending,
  moment,
  retry,
  touch,
} from "../v2/card-game/black-pond/ink/glass-story.mjs";

it("holds the question and allows another try without dropping the Lamp", () => {
  expect(advance(0, 20, null)).toBe(choice);
  expect(advance(choice, 4, null)).toBe(choice);
  expect(moment(ending + 2, "high").grounded).toBe(false);
  expect(advance(retry - 0.1, 0.2, "high")).toBe(choice);
});
it("hands the lit Lamp to the ground on the real clip cue", () => {
  expect(moment(touch - 0.001, "low").grounded).toBe(false);
  expect(moment(touch + 0.001, "low").grounded).toBe(true);
  expect(moment(touch, "low").camera).toBe("hand");
  expect(advance(ending - 0.1, 1, "low")).toBe(ending);
  expect(moment(ending, "low")).toMatchObject({
    camera: "vista",
    progress: 1,
    place: "pond",
  });
});
