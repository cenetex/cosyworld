// Work in the image's own coordinates, before any mirroring. The second
// silhouette is shifted away from the light, leaving a thin illuminated edge.
export function lightOnFigure(art, box, pool, flipped) {
  const x = art.left + art.width * pool.x / 100 - box.left;
  const y = art.top + art.height * pool.y / 100 - box.top;
  const u = flipped ? box.width - x : x;
  const dx = box.width / 2 - u;
  const dy = box.height * 0.32 - y;
  const edge = Math.min(2, box.height * 0.003) / Math.max(20, Math.hypot(dx, dy));
  return {
    "--lit-at": `${Math.round(u)}px ${Math.round(y)}px`,
    "--edge-x": `${(dx * edge).toFixed(1)}px`,
    "--edge-y": `${(dy * edge).toFixed(1)}px`,
    "--lit-scale": flipped ? "-1" : "1",
    "--shadow-offset": `${Math.round(Math.tanh((x - box.width / 2) / 160) * -12)}%`,
  };
}

// Reuse the portable light's layout pass. Batch the reads before style writes.
export function lightCast(stage, pool) {
  const art = pool && stage.querySelector(".stage-figures")?.getBoundingClientRect();
  const updates = [];
  for (const figure of stage.querySelectorAll("#cast > .portrait")) {
    const image = figure.querySelector(figure.dataset.pipFrame
      ? ".pip-keyframe:last-of-type" : ".portrait-body > img");
    const lit = art && image?.naturalWidth && !image.dataset.shade &&
      !figure.hasAttribute("data-pip-blending") && figure.dataset.pose !== "sleep" &&
      figure.getAttribute("aria-hidden") !== "true";
    const props = lit && {
      ...lightOnFigure(art, image.getBoundingClientRect(), pool, image.dataset.flip === "true"),
      "--lit-mask": `url(${JSON.stringify(image.currentSrc)})`,
    };
    updates.push([figure, props]);
  }
  for (const [figure, props] of updates) {
    figure.toggleAttribute("data-lit-edge", Boolean(props));
    if (!props) {
      if (figure.style.getPropertyValue("--lit-mask")) {
        figure.style.removeProperty("--lit-mask");
        figure.style.removeProperty("--shadow-offset");
      }
      continue;
    }
    for (const [name, value] of Object.entries(props))
      if (figure.style.getPropertyValue(name) !== value) figure.style.setProperty(name, value);
  }
}
// A broken column of reflected light, wider and less frequent near the bank.
// Only the center moves with the flame. The ripple pattern stays in the water.
export function waterGlints() {
  let marks = "";
  for (let i = 0; i < 86; i++) {
    const t = i / 86;
    const x = 50 + Math.sin(i * 13) * (5 + t * 17) + 7 * Math.cos(i * 3);
    const y = 5 + 290 * t;
    const w = 2 + (4 + 12 * t) * Math.cos(i * 19) ** 2;
    marks += `<ellipse cx="${Math.round(x)}" cy="${Math.round(y)}" rx="${Math.round(w)}" ry="${0.4 + (i % 5) / 5}" opacity="${0.2 + (i % 6) / 7}"/>`;
  }
  const pattern = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 300" preserveAspectRatio="none" fill="#ffca72">${marks}</svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(pattern)}")`;
}
