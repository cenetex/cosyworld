import { afterPaint } from "./after-paint.mjs";

export function createDrawSteps({ hand, scene, later = afterPaint }) {
  let owed = null;
  function next(part) {
    owed = part;
    later(() => owed === part && run());
  }
  function run() {
    const part = owed;
    owed = null;
    if (part === "hand") inSteps();
    else if (part === "scene") scene();
  }
  function inSteps() {
    hand(() => next("scene"));
  }
  return {
    handNext: () => next("hand"),
    inSteps,
    settle() {
      while (owed) run();
    },
    drawn(part) {
      if (part === "hand" || part === owed) owed = null;
    },
    get handOwed() {
      return owed === "hand";
    },
  };
}
