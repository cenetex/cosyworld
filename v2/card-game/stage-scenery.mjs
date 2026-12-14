import { showShade } from "./player-fate-art.mjs";
import { isNight } from "./daylight.mjs";
import {
  hasBrokenImage,
  isBrokenImage,
  retryBrokenImage,
  sameImageSource,
} from "./image-retry.mjs";
import { imageUrl } from "./images.mjs";
import { embeddedProp } from "./embedded-props.mjs";
import { heldItem, packOf, places, variantOf } from "./rules.mjs";
import { lampLitHere, portrait, stageOf } from "./scene.mjs";
import { fadeInRevealed, revealedCover } from "./stage-reveal.mjs";

export function createStageScenery({
  stage: view, backdrop, figures, floor, reducedMotion, startingPip,
  coveredCards, stageReveals, elysiumPortrait, getWorld, node,
  cardIsCovered, cardIsClosed, drawnPortrait, displayName, knownName, cardArt,
}) {
  // The stage frames each painting with its measured shape, so a resident
  // anchored to it stands on the same spot at every screen size.
  backdrop.addEventListener("load", (event) => {
    const { naturalWidth: width, naturalHeight: height } = event.target;
    if (width && height)
      view.style.setProperty("--art-ratio", String(width / height));
  });
  function renderStage(locationId) {
    const world = getWorld();
    const pack = packOf(locationId);
    const stage = stageOf(world, locationId);
    // A place painted in its own light or dark (state backdrops) dims only in
    // the darkest phase of the saved clock, so its paintings aren't darkened twice.
    const lamp =
      (!places[locationId]?.backdrops || isNight(world)) && stage.lamp
        ? stage.lamp
        : null;
    document.body.dataset.world = pack?.id || "shore";
    document.body.dataset.place = locationId;
    document.body.dataset.dim = String(Boolean(lamp));
    document.body.dataset.lamplit = String(lampLitHere(world, locationId));
    // A world's name waits, like the place's, for its card to be uncovered.
    const worldName = coveredCards.has(locationId)
      ? null
      : pack?.name || "The reflected shore";
    const brandName = document.querySelector(".brand span");
    brandName.textContent = worldName && locationId === "greek-harbor" ? knownName(locationId).replace(/^The /, "") : worldName || "…";
    brandName.toggleAttribute("data-covered", !worldName);
    const site = startingPip || document.querySelector(".brand [data-logo]");
    const brand = site ? "Lonely Forest" : "CosyWorld"; // the toolbar's name
    document.title = worldName && !startingPip ? `${brand} · ${worldName}` : brand;
    const fraction = (value, fallback) => String((value ?? fallback) / 100);
    view.style.setProperty("--focus-x", fraction(stage.focus?.x, 50));
    view.style.setProperty("--focus-y", fraction(stage.focus?.y, 50));
    const sprite = stage.sprite;
    for (const [name, value] of [
      ["--figure-left", sprite && sprite.left - sprite.width / 2],
      ["--figure-right", sprite && sprite.left + sprite.width / 2],
      ["--figure-top", sprite?.top],
      ["--figure-width", sprite?.width],
    ])
      if (sprite) view.style.setProperty(name, fraction(value, 0));
      else view.style.removeProperty(name);
  }
  function renderResident(world, locationId, home) {
    const stage = stageOf(world, locationId);
    const resident = home || stage.resident;
    const sprite = home
      ? { left: stage.mark < 50 ? 72 : 26, top: 70, width: 25 }
      : stage.sprite;
    figures.toggleAttribute("data-ink-home", !!home);
    let figure = figures.querySelector(".stage-figure");
    let figureHeld = figures.querySelector(".portrait-held-item");
    if (!resident || cardIsCovered(resident)) {
      figure?.remove();
      figureHeld?.remove();
      return;
    }
    if (figure?.dataset.resident !== resident) {
      figure?.remove();
      figure = node("img", undefined, "stage-figure");
      figure.dataset.resident = resident;
      figure.decoding = "async";
      figure.fetchPriority = "high";
      figures.append(figure);
    }
    figure.style.setProperty("--sprite-left", `${sprite.left}%`);
    figure.style.setProperty("--sprite-top", `${sprite.top}%`);
    figure.style.setProperty("--sprite-width", `${sprite.width}%`);
    const mood = variantOf(world, resident);
    const drawn = drawnPortrait(resident);
    const cutout = portrait(resident, null, world);
    const source = imageUrl(drawn || cutout);
    figure.dataset.source = cutout;
    if (isBrokenImage(figure)) retryBrokenImage(figure, source);
    else if (!sameImageSource(figure.getAttribute("src"), source))
      figure.src = source;
    showShade(figure, world, resident);
    figure.dataset.state = mood?.name || "present";
    figure.alt = coveredCards.has(resident)
      ? "Someone"
      : elysiumPortrait.text(mood?.alt) || displayName(resident);
    const residentItem = heldItem(world, resident);
    const shownItem = residentItem && !cardIsCovered(residentItem) && !embeddedProp(world, resident, residentItem, portrait(resident, null, world))
      ? residentItem
      : null;
    if (!shownItem) {
      figureHeld?.remove();
    } else {
      if (!figureHeld) {
        figureHeld = node("span", undefined, "portrait-held-item");
        figureHeld.setAttribute("aria-hidden", "true");
        figures.append(figureHeld);
      }
      figureHeld.style.setProperty("--sprite-left", `${sprite.left}%`);
      figureHeld.style.setProperty("--sprite-top", `${sprite.top}%`);
      figureHeld.style.setProperty("--sprite-width", `${sprite.width}%`);
      paintHeldPreview(world, figureHeld, shownItem);
    }
    const preview = shownItem && figureHeld.dataset.covered === "false" ? figureHeld : null;
    return {
      image: figure, figure: figures,
      actor: {
        id: resident, cutout, anchored: true, presence: "present",
        pose: world.actors[resident]?.sleeping ? "sleep" : "listen",
        facing: sprite.left < 50 ? "right" : "left",
      },
      state: {
        drawn: Boolean(drawn), shade: Boolean(figure.dataset.shade),
        prop: preview?.dataset.item, lit: preview?.dataset.lit === "true", held: residentItem,
      },
    };
  }
  function paintHeldPreview(world, preview, itemId) {
    const item = world.items[itemId];
    const covering = Object.keys(world.items).find(
      (id) => world.items[id].holder === itemId,
    );
    const cover = revealedCover(covering, cardIsClosed), key = JSON.stringify([itemId, cover, cardArt(itemId), cover && cardArt(cover)]);
    if (preview.dataset.key !== key || hasBrokenImage(preview)) {
      const images = [itemId, cover].filter(Boolean).map((id, index) => {
        const image = node("img", undefined, index ? "object-cover" : "");
        image.decoding = "async";
        image.src = imageUrl(cardArt(id), "card");
        image.alt = "";
        image.draggable = false;
        return image;
      });
      preview.replaceChildren(...images);
      preview.dataset.key = key;
    }
    preview.dataset.item = itemId;
    preview.dataset.variant = itemId === "kite" ? cardArt(itemId) : "";
    preview.dataset.lit = String(item.lit ?? "");
    preview.dataset.covered = String(Boolean(covering));
  }
  function tradePreview(itemId) {
    if (cardIsCovered(itemId)) return;
    const preview = node("span", undefined, "portrait-held-item");
    preview.setAttribute("aria-hidden", "true");
    preview.dataset.tradeProp = "";
    paintHeldPreview(getWorld(), preview, itemId);
    if (preview.dataset.covered === "false") return preview;
  }
  function renderHeldItem(figure, actor, itemId, wide) {
    let preview = figure.querySelector(".portrait-held-item:not([data-trade-prop])");
    const world = getWorld();
    const source = figure.querySelector(".portrait-body > img")?.dataset.source;
    figure.setAttribute(
      "aria-label",
      itemId
        ? `${knownName(actor.id, "Someone")} holds ${knownName(itemId, "a covered card")}`
        : knownName(actor.id, "Someone"),
    );
    const embedded = itemId && embeddedProp(world, actor.id, itemId, source);
    if (!itemId || (embedded && !wide)) {
      preview?.remove();
      return;
    }
    if (!preview) {
      preview = node("span", undefined, "portrait-held-item");
      preview.setAttribute("aria-hidden", "true");
      figure.querySelector(".portrait-body").append(preview);
    }
    preview.toggleAttribute("data-shore-only", !!embedded);
    paintHeldPreview(world, preview, itemId);
  }
  // Floor cutouts are scenery. The hand cards own their plays.
  function renderFloorItems(items) {
    const existing = new Map(
      [...floor.children].map((el) => [el.dataset.item, el]),
    );
    floor.dataset.count = String(items.length);
    floor.replaceChildren(
      ...items.map(({ id, cover, lit, spots }) => {
        let prop = existing.get(id);
        if (!prop) {
          prop = node("span", undefined, "floor-item");
          prop.dataset.item = id;
          if (stageReveals.delete(id))
            fadeInRevealed(prop, { reduced: reducedMotion.matches });
        }
        const exposed = revealedCover(cover, cardIsClosed), key = JSON.stringify([id, exposed, cardArt(id), exposed && cardArt(exposed)]);
        if (prop.dataset.key !== key || hasBrokenImage(prop)) {
          prop.dataset.key = key;
          prop.replaceChildren(
            ...[id, exposed].filter(Boolean).map((art, index) => {
              const image = node("img", undefined, index ? "object-cover" : "");
              image.decoding = "async";
              image.src = imageUrl(cardArt(art), "card");
              image.alt = "";
              image.draggable = false;
              return image;
            }),
          );
        }
        for (const [layout, spot] of Object.entries(spots)) {
          prop.dataset[layout] = String(Boolean(spot));
          if (!spot) continue;
          prop.style.setProperty(`--${layout}-x`, `${spot.x}%`);
          prop.style.setProperty(`--${layout}-lift`, String(spot.lift));
        }
        prop.dataset.variant = id === "kite" ? cardArt(id) : "";
        prop.dataset.lit = lit === undefined ? "" : String(lit);
        prop.dataset.covered = String(Boolean(cover));
        return prop;
      }),
    );
  }
  return { renderStage, renderResident, renderHeldItem, renderFloorItems, tradePreview };
}
