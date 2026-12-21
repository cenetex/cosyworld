import { deckPoint } from "./realms/ocean.mjs";
import { berth, plankSpan } from "./landscape/gangplank.mjs";
import { placement, projectFoot } from "./shore-route.mjs";
import { atticFrame } from "./realms/looking-glass.mjs";

const oval = (x, y, cx, cy, rx, ry) =>
  ((x - cx) / Math.max(21, rx)) ** 2 + ((y - cy) / Math.max(21, ry)) ** 2 <= 1;

const glass = [4.04, 1.97, .165].map((n, i) => atticFrame.origin[i] + n * atticFrame.scale);
const landmarks = {
  attic: [["pond", ...glass, .877 * atticFrame.scale, 1.826 * atticFrame.scale]],
  pond: [
    ["attic", 4.26, -.872, .35, 1.3, .74, "mirror"],
    ["station", -5.4, 2, -2, 3.4, 2.3, "station"],
  ],
  station: [["behind-station", -10.7, 1.9, -7.6, 2.9, 1.85, "back"]],
};
const paintings = {
  attic: [["pond", .54, .34, .08, .24]],
  pond: [["attic", .72, .37, .05, .28], ["station", .13, .21, .15, .1]],
  station: [["behind-station", .54, .38, .19, .2], ["pond", .86, .43, .08, .17]],
};

function onPlank(x, y, project, plank, shift) {
  const { a, b } = plank;
  const { across } = plankSpan(plank);
  const corner = (p, side) => project({
    x: p[0] + shift[0] + side * across[0], y: p[1] + shift[1], z: p[2] + shift[2] + side * across[2],
  });
  const outline = [corner(a, 1), corner(b, 1), corner(b, -1), corner(a, -1)];
  if (outline.some(p => p.depth <= .45)) return false;
  let inside = false;
  for (const [i, start] of outline.entries()) {
    const end = outline[(i + 1) % 4];
    const dx = end.left - start.left, dy = end.top - start.top;
    const u = x - start.left, v = y - start.top;
    const t = Math.max(0, Math.min(1, (u * dx + v * dy) / (dx * dx + dy * dy || 1)));
    if (Math.hypot(u - t * dx, v - t * dy) <= 14) return true;
    if ((start.top > y) !== (end.top > y) && u < dx * v / dy) inside = !inside;
  }
  return inside;
}

export function pickFrame(state, x, y, landmark = id => id) {
  const { camera, width, height, level, actors, region, site, terrain, style } = state;
  const project = point => projectFoot(point, camera, width, height, level);
  const hit = (p, rx, ry, lift = 0) => p.depth > .45 &&
    oval(x, y, p.left, p.top - lift * p.pixels, rx * p.pixels, ry * p.pixels);
  const cast = [];
  for (const { id, figure, leaving } of actors) {
    const pose = placement.get(figure);
    if (!pose || pose.offscreen || pose.presence < .5 || leaving ||
        figure.matches('[aria-hidden="true"], .entering, [data-shore-leaving]')) continue;
    const foot = project(pose.point);
    if (foot.depth > .45) cast.push({ id, pose, foot });
  }
  for (const { id, pose, foot } of cast.sort((a, b) => a.foot.depth - b.foot.depth)) {
    const { metres, grip, point, yaw } = pose;
    if (grip && !pose.gripOccluded) {
      const [item, dx, dy, dz] = grip;
      if (hit(project({ x: point.x + Math.cos(yaw) * dx - Math.sin(yaw) * dz,
        y: point.y + dy, z: point.z + Math.sin(yaw) * dx + Math.cos(yaw) * dz }), .14, .2)) return item;
    }
    if (hit(foot, metres * .18, metres * .54, metres * .52)) return id;
  }
  for (const [id, [x, y, z], size] of state.floorPicks ?? [])
    if (hit(project({ x, y, z }), size * .6, size * .6, size * .4)) return id;
  for (const { site: neighbor, route, offset } of terrain.neighbors ?? []) {
    if (route.b.id !== site.id || route.link?.form !== "gangway") continue;
    const shift = offset.map((n, i) => n - route.shift[i]);
    if (onPlank(x, y, project, route.link.plank, shift)) return landmark(neighbor.id);
  }
  for (const [id, x, y, z, rx, ry, flag] of landmarks[site.id] ?? [])
    if ((!flag || style[flag]) && hit(project({ x, y, z }), rx, ry)) return landmark(id);

  for (const { site: ship, route, offset } of terrain.neighbors ?? []) {
    if (route.b.id !== site.id || route.link?.form !== "gangway" || berth(ship.id, site.id)?.ship !== ship.id) continue;
    const [ox, oy, oz] = offset;
    if (hit(project(deckPoint(state.deck, { x: ox - 1.9, y: oy + 3.48, z: oz - .51 })), 2.65, 1) ||
        hit(project(deckPoint(state.deck, { x: ox, y: oy + .62, z: oz })), 5, .66)) return landmark(ship.id);
  }
  const ways = [];
  function trail(id, route, leg, reverse) {
    for (let i = 2; i <= 10; i++) {
      const mark = route.mark("vale", leg, reverse ? 1 - i / 10 : i / 10);
      if (mark.length * i / 10 < 1.15) continue;
      const p = project(mark);
      if (hit(p, .6, .23)) ways.push({ id, distance: Math.hypot(x - p.left, y - p.top) });
    }
  }
  if (!region.streamed) region.paths.forEach(({ from, to }, leg) => {
    if (site.id === from || site.id === to) trail(site.id === from ? to : from, region, leg, site.id === to);
  });
  for (const { route, site: neighbor } of terrain.roads)
    if (route.b.id === site.id && route.kind !== "mirror") trail(neighbor.id, route, 0, true);
  return ways.sort((a, b) => a.distance - b.distance)[0]?.id;
}

function pickStage(stage, frame, x, y, landmark) {
  for (const selector of ['[data-item][data-covered="false"]', '.stage-figure[data-resident], #cast .portrait:not([data-shore-model])']) {
    for (const el of stage.querySelectorAll(selector)) {
      if (el.closest('[aria-hidden="true"].portrait, [data-removing], [data-shore-leaving], [data-shore-extra]') ||
          el.checkVisibility?.({ opacityProperty: true, visibilityProperty: true }) === false) continue;
      const r = el.getBoundingClientRect();
      if (r.width && r.height && oval(x, y, r.left + r.width / 2, r.top + r.height / 2, r.width * .44, r.height * .5))
        return el.dataset.item ?? el.dataset.resident ?? el.dataset.avatar;
    }
  }
  if (stage.dataset.shore) {
    if (!frame || frame.id !== stage.dataset.shore) return;
    const r = stage.getBoundingClientRect();
    return pickFrame(frame, (x - r.left) * frame.width / r.width, (y - r.top) * frame.height / r.height, landmark);
  }
  const art = stage.querySelector("#backdrop"), r = art.getBoundingClientRect();
  for (const [id, u, v, w, h] of paintings[art.dataset.place] ?? [])
    if (oval(x, y, r.left + u * r.width, r.top + v * r.height, w * r.width, h * r.height)) return landmark(id);
}

export function bindStageCards(stage, frame, enabled, preview, { handCard, choose } = {}) {
  const pair = id => stage.ownerDocument.body?.dataset.handExpanded === "true" && handCard?.(id)?.dataset.pair;
  let down, hover;
  function target(e) {
    if (stage.matches('[data-combat], [data-sleep], [data-blind], [data-shore-walking], [data-shore-preparing], [data-place-covered="true"], [data-shore-meeting]') ||
        stage.ownerDocument.querySelector("dialog[open], .title-intro, #travel.travelling, body[data-hand-away], body[data-card-spread]") ||
        stage.style.getPropertyValue("--trail-darkness") === "1" || e.target.closest("button, a, input")) return;
    let landmark = false;
    const id = pickStage(stage, frame(), e.clientX, e.clientY, key => {
      landmark = true;
      return key;
    });
    if (id && enabled(id, landmark)) return id;
  }
  stage.addEventListener("pointermove", e => {
    if (e.pointerType !== "mouse" || e.buttons || hover) return;
    hover = requestAnimationFrame(() => {
      hover = 0;
      stage.style.cursor = target(e) ? "pointer" : "";
    });
  });
  stage.addEventListener("pointerdown", e => {
    const id = e.isPrimary && e.button === 0 && target(e);
    down = id && { id, pair: pair(id), x: e.clientX, y: e.clientY, revision: stage.dataset.presentedRevision };
  });
  stage.addEventListener("pointercancel", () => { down = null; });
  stage.addEventListener("click", e => {
    const start = down;
    down = null;
    if (!start || e.defaultPrevented || start.revision !== stage.dataset.presentedRevision ||
        Math.hypot(start.x - e.clientX, start.y - e.clientY) > 12 || target(e) !== start.id) return;
    e.stopPropagation();
    if (start.pair !== pair(start.id)) return;
    if (start.pair) choose(start.id);
    else preview(start.id);
  });
}
