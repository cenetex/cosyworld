export const $ = (id) => document.getElementById(id);
export const all = (query) => [...document.querySelectorAll(query)];
const glyphs = {
  open: "M3 18V5h7l2 3h9v3M3 19l2-8h17l-2 8z",
  save: "M4 4h12l4 4v12H4z M8 20v-7h8v7 M8 4v5h7V4",
  export: "M12 3v12 M6 9l6 6 6-6 M4 14v6h16v-6",
  prev: "M6 5v14 M18 5L8 12l10 7z",
  next: "M18 5v14 M6 5l10 7-10 7z",
  play: "M6 4l13 8-13 8z",
  pause: "M6 5h4v14H6z M14 5h4v14h-4z",
  loop: "M17 2l4 4-4 4 M21 6H7a4 4 0 0 0-4 4v2m4 10-4-4 4-4 M3 18h14a4 4 0 0 0 4-4v-2",
  cc: "M2 5h20v14H2z M10 10a3 3 0 1 0 0 4 M18 10a3 3 0 1 0 0 4",
  music:
    "M9 17V6l11-3v12 M9 10l11-3 M9 17a3 2.5 0 1 1-6 0 3 2.5 0 0 1 6 0 M20 15a3 2.5 0 1 1-6 0 3 2.5 0 0 1 6 0",
  full: "M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6",
  add: "M5 12h14m-7-7v14",
  shuffle:
    "M3 5h2c6 0 8 14 14 14h2m-3-3 3 3-3 3 M3 19h2c2 0 4-2 5-4M14 9c1-2 3-4 5-4h2m-3-3 3 3-3 3",
  stars:
    "M10 4Q10 12 2 13Q10 14 10 22Q11 14 18 13Q11 12 10 4Z M18 1Q18 6 14 6Q18 6 18 10Q19 6 22 6Q19 6 18 1Z",
  pen: "M4 20l5-10L19 3l2 2-7 10z M4 20l7-7",
  undo: "M9 5l-6 6 6 6M3 11h11q7 0 7 8",
  left: "M20 12H4m7-7-7 7 7 7",
  right: "M4 12h16m-7-7 7 7-7 7",
};

export function icon(button, key) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute(
    "fill",
    key === "play" || key === "pause" ? "currentColor" : "none",
  );
  svg.setAttribute("stroke-width", "1.7");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  const path = document.createElementNS(svg.namespaceURI, "path");
  path.setAttribute("d", glyphs[key]);
  svg.append(path);
  button.querySelector("svg")?.remove();
  if (!button.getAttribute("aria-label") && button.textContent)
    button.setAttribute("aria-label", button.textContent);
  button.prepend(svg);
}

export function range(input) {
  input.style.setProperty(
    "--p",
    (100 * (Number(input.value) - Number(input.min))) /
      (Number(input.max) - Number(input.min) || 1) +
      "%",
  );
}

export function save(blob, name) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}

export function options(id, values, auto = false) {
  const select = $(id);
  select.replaceChildren();
  if (auto) select.add(new Option("Auto", ""));
  for (const v of values) select.add(new Option(label(v), v));
}

export const label = (value) =>
  ({
    talk: "Medium",
    lookUp: "Look up",
    hold: "Hold lamp",
    lower: "Set down lamp",
    lift: "Lift lamp",
    push: "Push in",
    pull: "Pull back",
    left: "Pan left",
    right: "Pan right",
    pair: "Two shot",
    vista: "Scenery",
    face: "Close-up",
    swallow: "Paper bird",
  })[value] || value[0].toUpperCase() + value.slice(1);

export function tab(id) {
  for (const button of all("[data-page]")) {
    const active = button.dataset.page === id;
    button.setAttribute("aria-pressed", String(active));
    $(button.dataset.page).hidden = !active;
  }
}
let toast;
export function notice(text) {
  const el = $("message");
  el.hidden = false;
  el.textContent = text;
  clearTimeout(toast);
  toast = setTimeout(() => {
    el.hidden = true;
  }, 4400);
}

export async function readImage(file) {
  if (!["image/png", "image/webp", "image/jpeg"].includes(file.type))
    throw Error("Choose PNG, WebP or JPEG.");
  if (file.size > 25 * 1024 * 1024) throw Error("Choose an image under 25 MB.");
  const image = await createImageBitmap(file);
  try {
    const buffer = document.createElement("canvas");
    const k = Math.min(1, 1600 / Math.max(image.width, image.height));
    buffer.width = Math.max(1, Math.round(image.width * k));
    buffer.height = Math.max(1, Math.round(image.height * k));
    buffer.getContext("2d").drawImage(image, 0, 0, buffer.width, buffer.height);
    return buffer;
  } finally {
    image.close();
  }
}
