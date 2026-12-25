// Play standoff beats on the stage: telegraph, cut, strike, resolve pips,
// floating outcome words and the loss screen (defeat-view.mjs). Presentation
// only; the rules already committed every result before the first beat.
import { nameOf } from "./rules.mjs";
import { scaresEnabled } from "./transitions.mjs";
import { imageUrl } from "./images.mjs";
import { waitForScene } from "./dialogue.mjs";
import { flashStage } from "./weather-view.mjs";
import { playLoss } from "./defeat-view.mjs";
import { combatSound, combatSoundSeed } from "./combat-sfx.mjs";
import { recedeBackdrop } from "./combat-backdrop.mjs";
import { drawRecruit, markOf, missingFighters, placesBehind } from "./combat-recruits.mjs";
import {
  clearPipCombatFrame,
  preloadPipCombat,
  renderPipCombatFrame,
} from "./pip-paperdoll.mjs";
import {
  clearCombatPortrait,
  combatPortrait,
  createCombatPortraits,
  showCombatPortrait,
} from "./combat-portraits.mjs";
import {
  BEAT_MS,
  MAX_RESOLVE,
  createBeatRunner,
  defeatSummary,
  inSentence,
  lossTimes,
  outcomeWord,
  resultText,
  telegraphText,
} from "./combat-beats.mjs";

const SPEED_KEY = "cosyworld.combat-speed";
const PIP_STRIKE_BLEND_MS = 56;

export function combatSpeed() {
  try {
    return localStorage.getItem(SPEED_KEY) === "2" ? 2 : 1;
  } catch {
    return 1;
  }
}
export function installCombatSpeed(button) {
  if (!button) return;
  const show = () => {
    const speed = combatSpeed();
    button.textContent = `Fight speed: ${speed}×`;
    button.setAttribute("aria-pressed", String(speed === 2));
  };
  button.onclick = () => {
    try {
      localStorage.setItem(SPEED_KEY, combatSpeed() === 2 ? "1" : "2");
    } catch {}
    show();
  };
  show();
}

// Fighters in a standoff here keep their resolve under them between plays.
export function renderStandingResolve(cast, world, locationId) {
  const standing = new Map();
  const guarding = new Set();
  for (const c of world.standoffs || [])
    if (c.location === locationId)
      for (const id of Object.keys(c.resolve || {})) {
        standing.set(id, c.resolve?.[id] ?? MAX_RESOLVE);
        if (c.guarding?.[id]) guarding.add(id);
      }
  for (const figure of cast.children) {
    if (guarding.has(figure.dataset.avatar)) {
      const source = figure.querySelector(".portrait-body > img")?.dataset
        .source;
      showCombatPortrait(
        figure,
        combatPortrait(
          figure.dataset.avatar,
          "guard",
          source,
          figure.dataset.facing,
        ),
        "guard",
      );
      renderPipCombatFrame(figure, "brace", 2);
    } else {
      if (figure.dataset.combatArt) clearCombatPortrait(figure);
      clearPipCombatFrame(figure);
    }
    const value = standing.get(figure.dataset.avatar);
    const bar = figure.querySelector(":scope > .combat-pips");
    if (value === undefined) bar?.remove();
    else {
      const pips = bar || figure.appendChild(resolveBar());
      pips.toggleAttribute("data-guarding", guarding.has(figure.dataset.avatar));
      setResolve(pips, figure.dataset.avatar, value);
    }
  }
  cast.closest("[data-shore]")?.dispatchEvent(new Event("standoff"));
}

// One slim resolve bar under a fighter, cut into MAX_RESOLVE parts: a fill
// that cools as it drains over a lagging ghost. Standing standoffs and
// playing beats share it.
function resolveBar() {
  const bar = document.createElement("span");
  bar.className = "combat-pips";
  bar.setAttribute("role", "img");
  for (const part of ["ghost", "fill"]) {
    const layer = document.createElement("span");
    layer.className = `combat-pips-${part}`;
    bar.append(layer);
  }
  return bar;
}
const resolveTransform = (value) => `scaleX(${Math.max(0, value) / MAX_RESOLVE})`;
function setResolve(bar, id, value) {
  bar.dataset.resolve = String(value);
  bar.setAttribute(
    "aria-label",
    `${nameOf(id)}: ${value} of ${MAX_RESOLVE} resolve`,
  );
  for (const layer of bar.children) layer.style.transform = resolveTransform(value);
}

const ICONS = {
  threaten:
    '<path d="M32 6 58 54H6z"/><path d="M32 24v14M32 44v4" stroke-linecap="round"/>',
  guard: '<path d="M32 6 54 14v16c0 14-10 24-22 28C20 54 10 44 10 30V14z"/>',
  intercept:
    '<path d="M32 6 54 14v16c0 14-10 24-22 28C20 54 10 44 10 30V14z"/><path d="M22 32h20M34 24l8 8-8 8"/>',
  attack:
    '<path d="M12 52 44 20M44 20l6-10 4 4-10 6M20 44l-6 6M52 52 20 20M20 20l-6-10-4 4 10 6M44 44l6 6"/>',
};

function svgIcon(kind) {
  const holder = document.createElement("span");
  holder.className = "combat-telegraph";
  holder.dataset.verb = kind;
  holder.setAttribute("aria-hidden", "true");
  holder.innerHTML = `<svg viewBox="0 0 64 64">${ICONS[kind] || ICONS.attack}</svg>`;
  return holder;
}

export function createCombatView({
  stage,
  caption,
  announce,
  reducedMotion,
  revealLine,
  veil,
  cardFace,
  cardColours,
  sightText = (text) => text,
  fighterArt = () => null,
  // Plays a fight sound by name and seed (sfx.mjs).
  sound = () => {},
}) {
  let animations = [],
    added = [],
    speed = 1,
    rate = 1,
    cut = null,
    portraitRun = 0,
    pipStrikeTimer;
  const reduced = () => reducedMotion.matches;
  // Phones draw the battle on their own marks (combat.css).
  const phone = () => globalThis.matchMedia?.("(max-width: 700px)").matches;
  // Painted stage residents keep their sprite; their beats use the caption.
  const fighter = (id) =>
    id ? stage.querySelector(`#cast [data-avatar="${CSS.escape(id)}"]`) : null;
  const standing = (id) =>
    fighter(id) ?? stage.querySelector(`.stage-figure[data-resident="${CSS.escape(id)}"]`);
  const bodyOf = (el) => el?.querySelector(".portrait-body") || el;
  const portraits = createCombatPortraits(fighter);
  const track = (animation) => {
    animation.playbackRate = rate;
    animations.push(animation);
    return animation;
  };
  const animate = (el, frames, options) =>
    el?.animate ? track(el.animate(frames, options)) : null;
  const add = (parent, el) => {
    if (!parent) return el;
    parent.append(el);
    added.push(el);
    return el;
  };
  // The caption keeps one width (combat.css) and fades its words out and in from
  // beat to beat, so the box never jumps or re-centres.
  let ghost = null;
  const setCaption = (captionText) => {
    const text = sightText(captionText);
    if (caption.textContent === text) return;
    ghost?.remove();
    if (text && !caption.hidden && !reduced()) {
      const old = (ghost = caption.cloneNode(true));
      old.removeAttribute("id");
      old.removeAttribute("role");
      old.removeAttribute("aria-live");
      old.setAttribute("aria-hidden", "true");
      caption.after(old);
      const gone = () => old.remove();
      animate(old, [{ opacity: 1 }, { opacity: 0 }], {
        duration: 70,
        fill: "forwards",
      })?.finished.then(gone, gone);
      const ink = getComputedStyle(caption).color;
      animate(caption, [{ color: "transparent" }, { color: ink }], {
        delay: 70, duration: 90, fill: "backwards",
      });
    }
    caption.textContent = text;
    caption.hidden = !text;
  };
  const showResolve = (id, value, from = value) => {
    const el = fighter(id);
    if (!el) return;
    const bar =
      el.querySelector(":scope > .combat-pips") || add(el, resolveBar());
    setResolve(bar, id, value);
    const fill = bar.querySelector(".combat-pips-fill"),
      ghost = bar.querySelector(".combat-pips-ghost");
    if (from === value || reduced()) return;
    const frames = [
      { transform: resolveTransform(from) },
      { transform: resolveTransform(value) },
    ];
    animate(fill, frames, {
      duration: BEAT_MS.drain,
      easing: "ease-out",
    });
    animate(ghost, frames, {
      duration: BEAT_MS.drain + 250,
      delay: 300,
      easing: "ease-in-out",
      fill: "backwards",
    });
  };
  const floatWord = (id, text, tone) => {
    const el = fighter(id);
    if (!el) return;
    // A new word replaces the fighter's last one ("Yields", then "Beaten").
    for (const old of el.querySelectorAll(":scope > .combat-word"))
      old.remove();
    const word = add(el, document.createElement("span"));
    word.className = "combat-word";
    word.dataset.tone = tone;
    word.textContent = text;
    word.setAttribute("aria-hidden", "true");
    const from = word.getBoundingClientRect(), edge = stage.getBoundingClientRect();
    const spill = Math.max(edge.left + 8 - from.left, 0) + Math.min(edge.right - 8 - from.right, 0);
    if (spill) word.style.marginLeft = `${spill * word.offsetWidth / from.width}px`;
    const rise = animate(
      word,
      reduced()
        ? [{ opacity: 0 }, { opacity: 1, offset: 0.15 }, { opacity: 1, offset: 0.9 }, { opacity: 0 }]
        : [
            { opacity: 0, translate: "-50% 6px" },
            { opacity: 1, translate: "-50% -8px", offset: 0.2 },
            { opacity: 1, translate: "-50% -22px", offset: 0.75 },
            { opacity: 0, translate: "-50% -32px" },
          ],
      { duration: BEAT_MS.word + 200, easing: "ease-out", fill: "forwards" },
    );
    if (rise) rise.playbackRate = speed;
  };
  // Painted effect stills (#1920) over a fighter: a hit burst sized by the
  // recorded damage, brace shields and lunge trails. Each fades in and out;
  // with motion and "Flashes and scares" on it also scales. Reduced motion
  // shows the single still.
  const effect = (id, name, duration = BEAT_MS.recoil) => {
    const el = fighter(id);
    if (!el) return null;
    const still = add(el, document.createElement("img"));
    still.className = "combat-effect";
    still.dataset.effect = name;
    still.alt = "";
    still.src = imageUrl(`./assets/combat/effects/${name}.png`);
    const pop = !reduced() && scaresEnabled();
    animate(
      still,
      [
        { opacity: 0, scale: pop ? 0.7 : 1 },
        { opacity: 1, scale: 1, offset: 0.25 },
        { opacity: 1, offset: 0.7 },
        { opacity: 0, scale: pop ? 1.08 : 1 },
      ],
      { duration, easing: "ease-out", fill: "forwards" },
    );
    return still;
  };
  const pose = (id, value) => {
    portraits.pose(id, value === "intercept" ? "guard" : value);
  };
  // Each exchange's fighters step into the front slots, facing each other;
  // the other combatants take the slots behind and dim. The slots are the
  // scene's own, so phone framing holds.
  let slots = null;
  const STAGE_VARS = ["--stage-x", "--stage-floor", "--stage-size"];
  const slotOf = (el) => ({
    el,
    vars: STAGE_VARS.map((v) => el.style.getPropertyValue(v)),
    depth: el.dataset.depth,
  });
  const DEPTHS = ["foreground", "middle", "back"];
  const stageExchange = (beat, combatants) => {
    const watching = [...stage.querySelectorAll("#cast > .portrait:not(.departed)")]
      .map((el) => el.dataset.avatar);
    const els = [...new Set([...combatants, ...watching])].map(fighter).filter(Boolean);
    if (els.length < 2) return;
    slots ??= els
      .map(slotOf)
      .sort(
        (a, b) =>
          DEPTHS.indexOf(a.depth) - DEPTHS.indexOf(b.depth) ||
          parseFloat(b.vars[2]) - parseFloat(a.vars[2]),
      );
    const front = beat.front.map(fighter).filter((el) => els.includes(el));
    const x = (el) => parseFloat(el.style.getPropertyValue("--stage-x"));
    const ahead = slots
      .slice(0, front.length)
      .sort((a, b) => parseFloat(a.vars[0]) - parseFloat(b.vars[0]));
    if (front.length > 1 && x(front[0]) > x(front.at(-1))) ahead.reverse();
    // A guard stands between the striker and the one it covers.
    if (front.length === 3) front.splice(1, 2, front[2], front[1]);
    const rest = els
      .filter((el) => !front.includes(el))
      .sort((a, b) => x(a) - x(b));
    [...front, ...rest].forEach((el, i) => {
      const slot = i < front.length ? ahead[i] : slots[i];
      const shift = el.style.getPropertyValue("--stage-x") !== slot.vars[0];
      STAGE_VARS.forEach((v, n) => el.style.setProperty(v, slot.vars[n]));
      el.dataset.depth = i < front.length ? "foreground" : slot.depth;
      el.dataset.battleRow = i < front.length ? "front" : "back";
      if (shift && reduced())
        animate(el, [{ opacity: 0 }, { opacity: 1 }], { duration: 200 });
    });
    // Phones redraw the exchange on their own marks (combat.css): the front
    // pair at the two sides, a guard between them, and everyone else spread
    // behind the middle, so no two fighters share a spot. A lone bracer
    // keeps its side of the line-up.
    const byX = (list) => [...list].sort((a, b) => x(a) - x(b));
    const spread = (list, from, step) =>
      byX(list).forEach((el, i, row) =>
        el.style.setProperty(
          "--battle-x",
          `${from + (i - (row.length - 1) / 2) * step}%`,
        ),
      );
    if (front.length > 1) {
      spread(front, 50, 48 / (front.length - 1));
      spread(rest, 50, 14);
    } else spread(els, 50, 48 / (els.length - 1));
    stage.querySelector("#cast").dataset.battle = "true";
    // Facing reads the marks the figures are drawn at.
    const mark = phone() ? "--battle-x" : "--stage-x";
    const at = (el) => parseFloat(el.style.getPropertyValue(mark));
    const aim = fighter(beat.coveredId || beat.targetId) ??
      (beat.kind === "guard" && rest.length === 1 ? rest[0] : null);
    for (const el of front) {
      const other = el === fighter(beat.actorId) ? aim : fighter(beat.actorId);
      if (other)
        portraits.face(
          el.dataset.avatar,
          other.dataset.avatar,
          at(other) > at(el) ? "right" : "left",
        );
    }
    // Those waiting turn toward the fight: the middle of the exchange, or
    // the one it aims at when they stand right at that middle.
    if (!front.length) return;
    const middle = front.reduce((sum, el) => sum + at(el), 0) / front.length;
    for (const el of rest) {
      const toward =
        Math.abs(middle - at(el)) > 1 ? middle : at(aim || front[0]);
      portraits.face(
        el.dataset.avatar,
        front[0].dataset.avatar,
        toward > at(el) ? "right" : "left",
      );
    }
  };
  // The redrawn scene keeps the last exchange in front (scene.mjs).
  const releaseExchange = () => {
    for (const el of stage.querySelectorAll("[data-battle-row]")) {
      delete el.dataset.battleRow;
      el.style.removeProperty("--battle-x");
    }
    slots = null;
    delete stage.querySelector("#cast")?.dataset.battle;
  };

  const keepBelowCaption = (icon) => {
    let pushed = 0;
    const follow = () => {
      if (!icon?.isConnected) return;
      const box = icon.getBoundingClientRect();
      const drawn = box.width / icon.offsetWidth || 1;
      const next = Math.max(0, (caption.getBoundingClientRect().bottom + 6 - box.top) / drawn + pushed);
      if (Math.abs(next - pushed) > 0.5) icon.style.marginTop = `${pushed = next}px`;
      requestAnimationFrame(follow);
    };
    follow();
  };

  const pushIn = () => {
    if (cut) return;
    stage.dataset.combat = "true";
    const dim = add(stage, document.createElement("div"));
    dim.className = "combat-dim";
    const scene = [
      stage.querySelector("#shore-canvas:not([hidden])") ??
        stage.querySelector("#backdrop:not([hidden])"),
      stage.querySelector("#stage-figures"),
      stage.querySelector("#cast"),
      stage.querySelector("#floor-items"),
    ].filter(Boolean);
    recedeBackdrop(stage, "beats", true);
    // Phones already step from the close-up into a wider two-shot, so a
    // push-in would fight that move and crowd the fighters off the edges.
    // The fighters push in further than the painting, which falls back.
    const zoom = !phone() && !stage.hasAttribute("data-shore-company");
    const depth = (el) => (el.id === "cast" ? 1.08 : 1.03);
    cut = { dim, scene, zoom, depth };
    if (reduced()) {
      dim.style.opacity = "1";
      return;
    }
    if (zoom)
      for (const el of scene)
        animate(el, [{ scale: 1 }, { scale: depth(el) }], {
          duration: 260,
          easing: "ease-out",
          fill: "forwards",
        });
    animate(dim, [{ opacity: 0 }, { opacity: 1 }], {
      duration: 260,
      fill: "forwards",
    });
  };
  // Under the loss screen's black the painting returns at once.
  const fainted = () => Boolean(veil?.classList.contains("fainting"));
  const releaseCut = async () => {
    if (!cut) return;
    const { dim, scene, zoom, depth } = cut;
    cut = null;
    recedeBackdrop(stage, "beats", false, { instant: fainted() });
    if (!reduced()) {
      const back = [...(zoom ? scene : []), dim]
        .map((el) =>
          animate(
            el,
            el === dim
              ? [{ opacity: 1 }, { opacity: 0 }]
              : [{ scale: depth(el) }, { scale: 1 }],
            { duration: 220, easing: "ease-in-out" },
          ),
        )
        .filter(Boolean);
      await Promise.allSettled(back.map((a) => a.finished));
    }
  };
  const strike = (beat) => {
    const attacker = fighter(beat.actorId),
      target = fighter(beat.targetId);
    pose(beat.actorId, "attack");
    target?.classList.add("combat-targeted");
    if (!attacker || !target) return;
    if (reduced()) {
      attacker.classList.add("combat-outline");
      return;
    }
    const a = attacker.getBoundingClientRect(),
      b = target.getBoundingClientRect();
    const toward = Math.sign(b.x + b.width / 2 - (a.x + a.width / 2)) || 1;
    const gap = Math.abs(b.x + b.width / 2 - (a.x + a.width / 2));
    const rigged = attacker.dataset.shoreModel && target.dataset.shoreModel;
    const reach = rigged
      ? Math.max(0, gap - Math.min(a.height, b.height) * 0.32)
      : Math.min(90, gap * 0.35);
    const total = BEAT_MS.lunge + BEAT_MS.hold + BEAT_MS.back;
    // A short reach or a fighter without strike art jabs; others swipe.
    const source = attacker.querySelector(".portrait-body > img")?.dataset
      .source;
    const armed = combatPortrait(
      beat.actorId,
      "attack",
      source,
      attacker.dataset.facing,
    );
    if (!rigged) effect(
      beat.actorId,
      `${armed && reach >= 40 ? "swipe" : "jab"}-${toward > 0 ? "right" : "left"}`,
      total,
    );
    animate(
      bodyOf(attacker),
      [
        { translate: "0 0" },
        {
          translate: `${toward * reach}px -4px`,
          offset: BEAT_MS.lunge / total,
          easing: "cubic-bezier(.5,0,.75,0)",
        },
        {
          translate: `${toward * reach}px -4px`,
          offset: (BEAT_MS.lunge + BEAT_MS.hold) / total,
        },
        { translate: "0 0" },
      ],
      { duration: total, easing: rigged ? "linear" : "ease-out" },
    );
  };
  const impact = (beat) => {
    const target = fighter(beat.targetId);
    if (!target) return;
    pose(beat.targetId, beat.outcome === "guarded" ? "guard" : "hit");
    effect(beat.targetId, `hit-${Math.min(3, Math.max(1, beat.damage || 1))}`);
    if (beat.outcome === "guarded") effect(beat.targetId, "brace-absorb");
    const body = bodyOf(target);
    if (reduced()) {
      target.classList.add("combat-outline");
      return;
    }
    // Centres, as strike() measures them: the target recoils away from its
    // attacker even when their frames differ in width.
    const centre = (box) => box.x + box.width / 2;
    const attacker = fighter(beat.actorId)?.getBoundingClientRect();
    const t = target.getBoundingClientRect();
    const away = attacker ? Math.sign(centre(t) - centre(attacker)) || 1 : 1;
    // Hit-stop: the target holds still for a moment, then recoils and
    // shakes with a decaying amplitude, and the scene shakes by the recorded
    // damage. One brightness flash, never red.
    animate(
      body,
      [
        { translate: "0 0" },
        { translate: "0 0", offset: 0.2 },
        { translate: `${away * 12}px 0`, offset: 0.4 },
        { translate: `${away * -6}px 0`, offset: 0.58 },
        { translate: `${away * 3}px 0`, offset: 0.76 },
        { translate: "0 0" },
      ],
      { duration: BEAT_MS.hitStop + 380, easing: "ease-out" },
    );
    const shake = [0, 2, 4, 7][Math.min(3, beat.damage || 0)];
    for (const layer of shake ? cut?.scene || [] : [])
      animate(
        layer,
        [
          { translate: "0 0" },
          { translate: `${away * shake}px ${shake / 2}px`, offset: 0.25 },
          { translate: `${away * -shake * 0.6}px 0`, offset: 0.5 },
          { translate: `${away * shake * 0.3}px 0`, offset: 0.75 },
          { translate: "0 0" },
        ],
        { duration: 260, delay: BEAT_MS.hitStop, easing: "ease-out" },
      );
    // Flashes follow the "Flashes and scares" setting. The stage shader
    // brightens the whole scene, more for a harder hit; without it the
    // target's body brightens.
    const flash = 0.25 + 0.12 * Math.min(3, beat.damage || 0);
    if (
      scaresEnabled() &&
      !flashStage(stage, flash, 180 / rate, BEAT_MS.hitStop / rate)
    )
      animate(
        body,
        [
          { filter: "brightness(1)" },
          { filter: "brightness(1.9)", offset: 0.3 },
          { filter: "brightness(1)" },
        ],
        { duration: 180, delay: BEAT_MS.hitStop },
      );
  };
  const finishAnimations = () => {
    for (const animation of animations) {
      try {
        animation.finish();
      } catch {}
    }
  };
  const pip = (id, role, key, duration) => renderPipCombatFrame(fighter(id), role, key, duration);
  const apply = (beat, phase, { skipped = false, scale = 1 } = {}) => {
    rate = 1 / scale;
    const blend = !skipped && !reduced() ? scale : 0;
    // A tapped-through beat lands silently.
    if (!skipped) sound(combatSound(beat, phase), combatSoundSeed(beat, phase));
    if (phase === "telegraph") {
      pushIn();
      const actor = fighter(beat.actorId);
      if (!stage.hasAttribute("data-shore-company"))
        keepBelowCaption(add(actor, svgIcon(beat.kind)));
      stageExchange(beat, Object.keys(beat.resolve || {}));
      for (const el of stage.querySelectorAll("#cast > [data-battle-row]"))
        for (const move of el.getAnimations())
          if (move.transitionProperty) move.playbackRate = rate;
      if (beat.kind === "attack")
        fighter(beat.coveredId || beat.targetId)?.classList.add("combat-aim");
      pose(beat.actorId, beat.kind === "attack" ? "threaten" : beat.kind);
      if (beat.kind === "attack")
        pip(beat.actorId, reduced() || skipped ? null : "strike", 1);
      else if (beat.kind === "guard" || beat.kind === "intercept")
        pip(beat.actorId, "brace", reduced() || skipped ? 2 : 1);
      else pip(beat.actorId, null);
      setCaption(`${telegraphText(beat)}…`);
      return;
    }
    if (phase === "strike") {
      if (skipped) pose(beat.actorId, "attack");
      else strike(beat);
      if (blend && beat.actorId === "moth") {
        pipStrikeTimer = setTimeout(
          () => pip(beat.actorId, "strike", 2, PIP_STRIKE_BLEND_MS * blend),
          (BEAT_MS.recoil - PIP_STRIKE_BLEND_MS) * scale,
        );
      }
      return;
    }
    if (phase === "impact") {
      clearTimeout(pipStrikeTimer);
      pip(beat.actorId, "strike", 2, 0);
      impact(beat);
      const guarded = beat.outcome === "guarded";
      pip(
        beat.targetId,
        guarded ? "brace" : "hit",
        guarded || reduced() || skipped ? 2 : 1,
      );
      // Text before effect: the rules line lands as the hit lands.
      setCaption(resultText(beat));
      revealLine(beat.seq);
      showResolve(beat.targetId, beat.resolveAfter, beat.resolveBefore);
      floatWord(beat.targetId, outcomeWord(beat), beat.outcome);
      return;
    }
    if (phase === "resolve") {
      for (const el of stage.querySelectorAll(".combat-telegraph")) el.remove();
      if (beat.kind === "attack") {
        if (beat.outcome !== "guarded") pip(beat.targetId, "hit", 2, 96 * blend);
        fighter(beat.coveredId || beat.targetId)?.classList.remove(
          "combat-aim",
        );
        return;
      }
      setCaption(resultText(beat));
      revealLine(beat.seq);
      pose(beat.actorId, beat.kind);
      if (beat.kind === "guard" || beat.kind === "intercept")
        pip(beat.actorId, "brace", 2, 106 * blend);
      if (beat.kind === "guard")
        effect(beat.actorId, "brace-raise", BEAT_MS.word);
      for (const id of Object.keys(beat.resolve || {}))
        showResolve(id, beat.resolve[id]);
      floatWord(beat.actorId, outcomeWord(beat), beat.kind);
      return;
    }
    if (phase === "beaten") {
      pose(beat.loserId, "beaten");
      pip(beat.loserId, "hit", 2, 0);
      fighter(beat.loserId)?.classList.add("combat-beaten");
      revealLine(beat.seq);
      floatWord(beat.loserId, beat.sentHome ? "Sent home" : "Beaten", "beaten");
      setCaption(
        beat.viewerLost
          ? defeatSummary(beat).title
          : `${nameOf(beat.loserId)} yields to ${inSentence(beat.winnerId)}.`,
      );
    }
  };
  const looking = () => document.querySelector("dialog[open], .world-menu:popover-open");
  const watched = () => new Promise((resolve) => {
    if (!looking()) return resolve();
    const run = portraitRun, timer = setInterval(() => {
      if (looking() && run === portraitRun) return;
      clearInterval(timer);
      resolve();
    }, 100);
  });
  const runner = createBeatRunner({
    ready: watched,
    approach(beat, scale) {
      if (reduced() || !stage.hasAttribute("data-shore-company")) return;
      const detail = { beat, scale };
      stage.dispatchEvent(new CustomEvent("shore-approach", { detail }));
      return detail.duration;
    },
    apply(beat, phase, info) {
      apply(beat, phase, info);
      if (stage.dataset.shore) {
        const blend = info.skipped || reduced() ? 0 : info.scale;
        const detail = { beat, phase, blend, timing: BEAT_MS };
        stage.dispatchEvent(new CustomEvent("standoff", { detail }));
      }
    },
    delay: (ms, done) => {
      const timer = setTimeout(done, ms);
      return { cancel: () => clearTimeout(timer) };
    },
  });
  const finishBeat = () => {
    finishAnimations();
    runner.finishBeat();
  };
  // Being driven off is losing consciousness: the scene fades slowly to
  // black (faster at 2x; reduced motion dips in 300 ms) before the loss
  // screen. It stays dark until the travel veil takes over (app.mjs removes
  // `fainting`).
  const faint = async () => {
    const { faint, wake } = lossTimes({ speed, reduced: reduced() });
    veil.style.setProperty("--faint-ms", `${faint}ms`);
    veil.style.setProperty("--wake-ms", `${wake}ms`);
    veil.classList.add("fainting");
    await Promise.allSettled(veil.getAnimations().map((a) => a.finished));
  };
  let loss = null;
  return {
    get active() {
      return Boolean(cut) || added.length > 0;
    },
    async play(beats) {
      const mine = ++portraitRun;
      let recruited = [];
      const marks = [...stage.querySelectorAll("#cast > .portrait:not(.departed)")].map(markOf);
      if (marks.length && !stage.hasAttribute("data-shore-company")) {
        const recruits = missingFighters(beats, standing, fighterArt);
        recruited = placesBehind(marks, recruits.length).map((mark, i) =>
          add(stage.querySelector("#cast"), drawRecruit(recruits[i], mark)));
      }
      for (const { actorId, targetId, coveredId } of beats) {
        portraits.face(actorId, coveredId || targetId);
        portraits.face(targetId, actorId);
      }
      if (stage.dataset.shore) stage.dispatchEvent(new CustomEvent("shore-stage", { detail: { beats } }));
      const preparation = [
        portraits.prepare(beats),
        ...recruited.map((figure) => figure.querySelector("img").decode().catch(() => {})),
      ];
      if (
        beats.some(({ actorId, targetId }) => actorId === "moth" || targetId === "moth")
      )
        preparation.push(preloadPipCombat());
      if (!stage.hasAttribute("data-shore-company")) await waitForScene(preparation, 1500);
      if (mine !== portraitRun) return false;
      speed = combatSpeed();
      stage.style.setProperty("--combat-speed", String(speed));
      const onKey = (event) => {
        if (
          (event.key === " " || event.key === "Enter") &&
          !looking()
        ) {
          event.preventDefault();
          finishBeat();
        }
      };
      stage.addEventListener("pointerdown", finishBeat);
      document.addEventListener("keydown", onKey);
      try {
        return await runner.run(beats, { speed });
      } finally {
        stage.removeEventListener("pointerdown", finishBeat);
        document.removeEventListener("keydown", onKey);
      }
    },
    finishBeat,
    // The loss screen on the black. Resolves once its words have left.
    async defeat(beat, summary = defeatSummary(beat)) {
      const { title, changes } = summary;
      announce.textContent = sightText([title, ...changes.map((c) => c.text)].join(" "));
      const mine = portraitRun;
      await watched();
      if (mine !== portraitRun) return;
      await faint();
      // A cleanup during the fade (a cancelled scene) shows no loss screen.
      if (mine !== portraitRun) return;
      loss = playLoss({
        veil,
        beat,
        summary: {
          ...summary,
          title: sightText(title),
          changes: changes.map((change) => ({ ...change, text: sightText(change.text) })),
        },
        cardFace,
        cardColours,
        speed,
        reduced: reduced(),
      });
      await loss.done;
      loss = null;
    },
    async release() {
      rate = speed;
      ghost?.remove();
      ghost = null;
      setCaption("");
      await releaseCut();
    },
    cleanup() {
      portraitRun++;
      runner.cancel();
      clearTimeout(pipStrikeTimer);
      portraits.restore();
      clearPipCombatFrame(fighter("moth"));
      loss?.cancel();
      for (const animation of animations) animation.cancel();
      animations = [];
      for (const el of added) el.remove();
      added = [];
      releaseExchange();
      cut = null;
      recedeBackdrop(stage, "beats", false, { instant: fainted() });
      delete stage.dataset.combat;
      if (stage.dataset.shore) stage.dispatchEvent(new Event("standoff"));
      for (const el of stage.querySelectorAll(
        ".combat-aim, .combat-outline, .combat-targeted, .combat-beaten",
      ))
        el.classList.remove(
          "combat-aim",
          "combat-outline",
          "combat-targeted",
          "combat-beaten",
        );
      ghost?.remove();
      ghost = null;
      setCaption("");
    },
  };
}
