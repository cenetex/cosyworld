import { afterPaint } from "./after-paint.mjs";

export function createDrawSteps({ hand, scene, all, walks, walking, sign, later = afterPaint }) {
  let owed = null, shown;
  function next(part) {
    owed = part;
    later(() => owed === part && run());
  }
  function run() {
    const part = owed;
    owed = null;
    if (part === "hand") hand(() => sign() !== shown && next("scene"));
    else if (part === "scene") scene();
  }
  function inSteps() {
    hand(() => next("scene"));
  }
  return {
    setOff() {
      if (!walks()) return all();
      scene();
      if (!walking()) return all();
      shown = sign();
      next("hand");
    },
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
