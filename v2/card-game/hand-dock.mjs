import { dragToScroll } from "./hand-drag.mjs";
import { grabCards } from "./hand-grab.mjs";

// A style set only when it changes, so an unchanged hand needs no new layout.
export function setStyle(style, name, value) {
  if (value === null) {
    if (style.getPropertyValue(name)) style.removeProperty(name);
  } else if (style.getPropertyValue(name) !== value)
    style.setProperty(name, value);
}
export const sideQuest = (frame) => Boolean(frame?.dataset.want && frame.dataset.want !== "arcanum");
const narrowFrame = (frame) => Boolean(
  sideQuest(frame) ||
  frame?.querySelector(":scope > .card.fate-card"),
);

const followers = new WeakMap();
export function followQuests(hand) {
  for (const quest of hand.querySelectorAll(".want-frame:not([hidden], [data-want=arcanum])")) {
    const owner = hand.querySelector(`[data-card="${quest.dataset.holder}"]`)?.closest(".card-frame");
    const motion = owner?.getAnimations().find(a => a.effect.getKeyframes().some(k => k.translate));
    const old = followers.get(quest);
    if (motion === old?.source) continue;
    old?.copy.cancel();
    followers.delete(quest);
    if (!motion) continue;
    const copy = quest.animate(motion.effect.getKeyframes(), motion.effect.getTiming());
    if (motion.startTime != null) copy.startTime = motion.startTime;
    followers.set(quest, { source: motion, copy });
    const clear = () => {
      if (followers.get(quest)?.copy !== copy) return;
      copy.cancel();
      followers.delete(quest);
    };
    motion.finished.then(clear, clear);
  }
}

export function createHandDock({
  hand,
  dock,
  actions,
  wideLayout,
  reducedMotion,
  hasSelection,
  restoreHandFocus,
  root = document.documentElement,
}) {
  function revealHandCard(id, { instant = false, nextFrame = null } = {}) {
    const frame = hand
      .querySelector(`[data-card="${id}"], [data-quest-id="${id}"]`)
      ?.closest(".card-frame");
    if (!frame || frame.hidden) return;
    const margin = Math.max(16, parseFloat(getComputedStyle(hand).getPropertyValue("--hand-fade")) || 0);
    const owner = frame.dataset.questId && frame.dataset.holder;
    const neighbor = (owner
      ? hand.querySelector(`[data-card="${owner}"]`)?.closest(".card-frame")
      : hand.querySelector(`.want-frame[data-holder="${id}"]:not([hidden])`)) ?? nextFrame;
    let left = frame.offsetLeft - hand.offsetLeft;
    let right = frame.offsetLeft - hand.offsetLeft + frame.offsetWidth;
    if (neighbor && !neighbor.hidden) {
      const start = neighbor.offsetLeft - hand.offsetLeft;
      const end = Math.max(right, neighbor.offsetLeft - hand.offsetLeft + neighbor.offsetWidth);
      if (end - Math.min(left, start) <= hand.clientWidth - margin * 2) {
        left = Math.min(left, start);
        right = end;
      } else if (!owner && start < left) {
        left = Math.max(start, left - 72, right - hand.clientWidth + margin * 2);
      } else if (!owner && start > left) {
        right = Math.max(right, Math.min(start + 72, left + hand.clientWidth - margin * 2));
      }
    }
    const target = Math.min(left - margin, Math.max(hand.scrollLeft, right - hand.clientWidth + margin));
    hand.scrollTo({
      left: target,
      behavior: instant || reducedMotion.matches ? "instant" : "smooth",
    });
  }
  // The fan: each shown card leans by its distance from the row's middle.
  function fanHand() {
    const shown = [...hand.children].filter((frame) => !frame.hidden);
    const holders = Map.groupBy(shown.filter(sideQuest), f => f.dataset.holder);
    for (const fan of holders.values()) {
      fan.forEach((frame, i) => {
        if (fan.length > 1) {
          frame.dataset.fanCount = String(fan.length);
          setStyle(frame.style, "--fan-count", String(fan.length));
          setStyle(frame.style, "--fan-position", String(i - (fan.length - 1) / 2));
        } else delete frame.dataset.fanCount;
      });
    }
    const narrow = shown.map(narrowFrame);
    const overlap = i => narrow[i] || narrow[i - 1] ? "0px" : null;
    shown.forEach((frame, i) => {
      const owner = frame.querySelector(":scope > .card[data-card]")?.dataset.card;
      if (owner && holders.has(owner)) {
        if (!frame.dataset.questOwner) frame.dataset.questOwner = "true";
      } else if (frame.dataset.questOwner) delete frame.dataset.questOwner;
      setStyle(frame.style, "--fan-at", String(i - (shown.length - 1) / 2));
      setStyle(frame.style, "--frame-overlap", overlap(i));
      const levelEdge = shown[i + 1]?.querySelector(":scope > .quest-fold:not([hidden], :empty)");
      setStyle(frame.style, "--next-level-edge", levelEdge ? "10px" : null);
      setStyle(frame.style, "--next-frame-overlap", overlap(i + 1));
    });
    return { shown, narrow };
  }
  // Keep names readable and let oversized hands scroll.
  function fitRestingHand({ shown, narrow }) {
    const rootStyle = root.style;
    if (!wideLayout.matches || !shown.length) {
      setStyle(rootStyle, "--resting-hand-fit", null);
      setStyle(rootStyle, "--resting-fan-overlap", null);
      return;
    }
    const handStyle = getComputedStyle(hand),
      padding =
        parseFloat(handStyle.paddingLeft) + parseFloat(handStyle.paddingRight),
      cards = shown.reduce((sum, frame) => {
        if (!sideQuest(frame)) return sum + frame.offsetWidth;
        const style = getComputedStyle(frame);
        return sum + frame.offsetWidth + (parseFloat(style.marginLeft) || 0) + (parseFloat(style.marginRight) || 0);
      }, 0),
      gaps = narrow.slice(1).filter((small, i) => !small && !narrow[i]).length,
      overlap = Math.max(...shown.map(frame => frame.offsetHeight)) * 0.14,
      room = Math.max(innerWidth - 540, shown[0].offsetWidth * 2),
      natural = cards - gaps * overlap + padding + 14,
      width = Math.min(natural, room),
      limit = Math.max(0, Math.min(...shown.filter((_, i) => !narrow[i]).map(frame => frame.offsetWidth)) - 96);
    setStyle(rootStyle, "--resting-hand-fit", `${Math.ceil(width)}px`);
    setStyle(
      rootStyle,
      "--resting-fan-overlap",
      natural > room && gaps ? `${Math.min(limit, overlap + (natural - room) / gaps)}px` : null,
    );
  }
  let cachedStart = 0;
  function syncHandFade() {
    const overflow = hand.scrollWidth > hand.clientWidth + 2;
    const fade = [
      overflow && hand.scrollLeft > Math.max(0, cachedStart) + 1 && "start",
      overflow &&
        hand.scrollLeft + hand.clientWidth < hand.scrollWidth - 2 &&
        "end",
    ].filter(Boolean);
    if (!fade.length) delete hand.dataset.fade;
    else if (hand.dataset.fade !== fade.join(" "))
      hand.dataset.fade = fade.join(" ");
  }
  function updateHandEdges() {
    const row = fanHand();
    fitRestingHand(row);
    // Only the open quest needs a measurement. Ignore the gradient below the name.
    const quest = row.shown.find(f => f.dataset.raised === "true" && sideQuest(f));
    if (quest) {
      const name = hand.querySelector(`[data-card="${quest.dataset.holder}"] > .name`);
      const bottom = name && name.offsetHeight - parseFloat(getComputedStyle(name).paddingBottom);
      setStyle(quest.style, "--quest-top", bottom ? `${Math.round(bottom) + 5}px` : null);
    }
    const first = row.shown[0];
    // Scroll snapping rests the first card at its padded start, not at zero.
    cachedStart = first
      ? first.offsetLeft -
        hand.offsetLeft -
        (parseFloat(getComputedStyle(hand).scrollPaddingLeft) || 0)
      : 0;
    syncHandFade();
  }
  hand.addEventListener("scroll", syncHandFade, { passive: true });
  let lastFocused;
  hand.addEventListener("focusin", ({ target }) => {
    if (target.matches(".card")) lastFocused = target;
  });
  function revealFocusedCard() {
    let focused = document.activeElement;
    if (actions.contains(focused)) {
      const picked = '.card-frame:not([hidden]) > .card[data-picked="true"]';
      const selected = '.card-frame:not([hidden]) > .card[data-selected="true"]';
      focused = hand.querySelector(picked) ??
        (hand.contains(lastFocused) && lastFocused.matches(selected) ? lastFocused : hand.querySelector(selected));
    }
    if (hand.contains(focused) && focused.matches(".card"))
      revealHandCard(focused.dataset.card ?? focused.dataset.questId, { instant: true });
  }
  let handResizeFrame = 0;
  new ResizeObserver(() => {
    if (handResizeFrame) return;
    // Fitting the fan changes this hand's width; let its measurement finish.
    handResizeFrame = requestAnimationFrame(() => {
      handResizeFrame = 0;
      updateHandEdges();
      revealFocusedCard();
    });
  }).observe(hand);
  new ResizeObserver(([entry]) => {
    root.style.setProperty(
      "--dock-height",
      `${entry.target.getBoundingClientRect().height}px`,
    );
  }).observe(dock);
  hand.addEventListener(
    "wheel",
    (e) => {
      // Pinch zoom passes through; line and page wheels scroll by their unit.
      if (hand.scrollWidth <= hand.clientWidth + 1 || e.ctrlKey) return;
      e.preventDefault();
      const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      hand.scrollLeft +=
        delta *
        (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? hand.clientWidth : 1);
    },
    { passive: false },
  );
  function playFromHand(card) {
    if (card.dataset.selected !== "true") card.click();
    const ready = actions.querySelectorAll("button[data-action]:enabled:not([hidden], [data-blocked])");
    if (ready.length !== 1) return false;
    ready[0].click();
    return true;
  }
  const chosen = (card) =>
    hand.querySelector(`.card[data-card="${CSS.escape(card.dataset.card)}"][data-selected="true"]`);
  function pinFromHand(card) {
    if (card.dataset.selected !== "true") card.click();
    const beat = actions.closest("#action-beat");
    return chosen(card) && beat && !beat.hidden ? beat.querySelector(".action-beat-cards") ?? beat : null;
  }
  const grab = grabCards(hand, {
    reducedMotion,
    onPlay: playFromHand,
    onPin: pinFromHand,
    onUnpin: (card) => chosen(card)?.click(),
    ceiling: () => {
      const beat = actions.closest("#action-beat");
      return beat && !beat.hidden ? beat.getBoundingClientRect().top : null;
    },
  });
  dragToScroll(hand, { reducedMotion, yieldTo: grab.owns });
  const firstAction = () => actions.querySelector("button:enabled:not([hidden])");
  hand.addEventListener("keydown", (e) => {
    if (
      e.key === "Tab" &&
      !e.shiftKey &&
      (e.target.dataset.card || e.target.dataset.questId) &&
      hasSelection()
    ) {
      const action = firstAction();
      if (action) {
        action.focus();
        if (document.activeElement === action) e.preventDefault();
        return;
      }
    }
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    const cards = [
        ...hand.querySelectorAll(".card-frame:not([hidden]) .card:enabled:not([hidden])"),
      ],
      at = cards.indexOf(document.activeElement),
      next = cards[at + (e.key === "ArrowRight" ? 1 : -1)];
    if (at < 0 || !next) return;
    e.preventDefault();
    next.focus({ preventScroll: true });
    revealHandCard(next.dataset.card ?? next.dataset.questId);
  });
  actions.addEventListener("keydown", (e) => {
    if (
      e.key === "Tab" &&
      e.shiftKey &&
      e.target === firstAction()
    ) {
      restoreHandFocus();
      if (hand.contains(document.activeElement)) {
        e.preventDefault();
        revealFocusedCard();
      }
    }
  });
  return { revealHandCard, fanHand, updateHandEdges, syncHandFade };
}
