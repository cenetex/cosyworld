import { projectPaintedSpot } from "./preferred-locations.mjs";

export function createPreferredLocationsView(stage, art, cast) {
  let spots = new Map();
  let frame = 0;
  let originalFocus = "0.5";
  let authoredFocus = false;
  let paintedResident = null;
  const dialogue = document.querySelector(".dialogue");
  function draw() {
    frame = 0;
    const stageBox = stage.getBoundingClientRect();
    const closeUp = stageBox.width < 701 && spots.size <= 3;
    // A phone crops the painting tightly around its resident. Keep visitors at the sides.
    const homePortrait = paintedResident && stageBox.width < 701 && stageBox.height > stageBox.width;
    let artBox = art.getBoundingClientRect();
    if (!authoredFocus && spots.size && stageBox.width < 701 && artBox.width > stageBox.width) {
      const middle =
        [...spots.values()].reduce((sum, spot) => sum + spot[0], 0) /
        spots.size /
        100;
      const focus =
        (stageBox.width / 2 - artBox.width * middle) /
        (stageBox.width - artBox.width);
      stage.style.setProperty(
        "--focus-x",
        String(Math.max(0, Math.min(1, focus))),
      );
      artBox = art.getBoundingClientRect();
    } else {
      stage.style.setProperty("--focus-x", originalFocus);
      artBox = art.getBoundingClientRect();
    }
    const castBox = cast.getBoundingClientRect();
    const floor = stageBox.bottom - 12;
    const obstructions = [document.querySelector(".play-dock"), dialogue]
      .filter(Boolean).map((el) => el.getBoundingClientRect());
    const placed = [];
    for (const figure of cast.children) {
      const spot = spots.get(figure.dataset.avatar);
      if (!spot) {
        figure.style.removeProperty("left");
        figure.style.removeProperty("bottom");
        figure.style.removeProperty("max-height");
        figure.style.removeProperty("min-height");
        continue;
      }
      const maxHeight = Math.max(
        1,
        Math.min(
          homePortrait ? stageBox.width * 1.08 : Infinity,
          (stageBox.width * 1.5) /
            (stageBox.width < 701
              ? closeUp
                ? 1
                : Math.min(spots.size, 3)
              : Math.max(1, spots.size)),
          floor - stageBox.top,
        ),
      );
      figure.style.maxHeight = `${maxHeight}px`;
      figure.style.minHeight = `${Math.min(maxHeight, stageBox.height * 0.4, 140)}px`;
      const { width, height } = figure.getBoundingClientRect();
      const point = projectPaintedSpot(spot, artBox, castBox, stageBox, floor);
      point.bottom = Math.min(
        point.bottom,
        castBox.bottom - stageBox.top - height,
      );
      const half = width / 2;
      const min = stageBox.left - castBox.left + half;
      const max = stageBox.right - castBox.left - half;
      placed.push({ figure, point, min, max, width, height });
    }
    placed.sort((a, b) => a.point.left - b.point.left);
    const gap =
      stageBox.width < 701 && placed.length > 1
        ? stageBox.width / (placed.length + 1)
        : 0;
    for (let i = 0; i < placed.length; i++) {
      const { figure, point, min, max } = placed[i];
      const prior = i ? placed[i - 1].left + gap : min;
      placed[i].left = Math.max(
        min,
        Math.min(max, Math.max(point.left, prior)),
      );
    }
    for (let i = placed.length - 2; i >= 0; i--) {
      placed[i].left = Math.max(
        placed[i].min,
        Math.min(placed[i].left, placed[i + 1].left - gap),
      );
    }
    for (const { figure, point, left, width, height } of placed) {
      const center = castBox.left + left;
      for (const obstruction of obstructions)
        if (center + width / 2 > obstruction.left && center - width / 2 < obstruction.right)
          point.bottom = Math.max(
            point.bottom,
            castBox.bottom - obstruction.top + 12 - height * (closeUp ? 0.25 : 0.7),
          );
      point.bottom = Math.min(
        point.bottom,
        castBox.bottom - stageBox.top - height,
      );
      figure.style.left = `${left}px`;
      figure.style.bottom = `${point.bottom}px`;
    }
  }
  function schedule() {
    if (!frame) frame = requestAnimationFrame(draw);
  }
  const observer = new ResizeObserver(schedule);
  const watched = new Set();
  observer.observe(stage);
  observer.observe(art);
  observer.observe(cast);
  observer.observe(document.querySelector(".play-dock"));
  if (dialogue) observer.observe(dialogue);
  return (actors, focus = null, resident = null) => {
    paintedResident = resident;
    // Re-clamp portraits as their animated height changes.
    for (const figure of watched) {
      if (figure.parentElement === cast) continue;
      observer.unobserve(figure);
      watched.delete(figure);
    }
    for (const figure of cast.children) {
      if (watched.has(figure)) continue;
      watched.add(figure);
      observer.observe(figure);
    }
    authoredFocus = Boolean(focus);
    originalFocus = focus ? String((focus.x ?? 50) / 100) : stage.style.getPropertyValue("--focus-x") || "0.5";
    spots = new Map(
      actors
        .filter((actor) => actor.paintedSpot)
        .map((actor) => [actor.id, actor.paintedSpot]),
    );
    schedule();
  };
}
