import { currentActor, fateTraits } from "./rules.mjs";
import { portrait } from "./scene.mjs";

const maiden = "greek-ismene", seer = "greek-tiresias";
const token = "greek-household-token";

export function witnessedChange(before, after, covered) {
  if (before.became?.[maiden] || after.became?.[maiden] !== seer ||
      after.turn <= before.turn || covered(maiden)) return null;
  const viewer = currentActor(before), was = before.actors[viewer], now = after.actors[viewer];
  if (viewer !== currentActor(after) || was.sleeping || now.sleeping ||
      [before, after].some(s => fateTraits(s, viewer).senses?.includes("blind")) ||
      was.place !== before.actors[maiden].place || now.place !== after.actors[seer].place ||
      before.actors[maiden].sleeping || after.actors[seer].sleeping) return null;
  const gift = !covered(token) && after.log.some(e =>
    e.seq > before.eventSeq && e.turn === after.turn && e.locationId === now.place &&
    e.verb === "give" && e.itemId === token && e.accepted && e.actorId === seer &&
    e.targetId === "greek-colonus-keeper" && e.witnesses?.includes(viewer));
  const escort = after.turn === before.turn + 1 && after.log.some(e =>
    e.seq > before.eventSeq && e.turn === after.turn && e.verb === "accompany" &&
    e.accepted && e.actorId === viewer && e.targetId === seer &&
    e.fromLocationId === was.place && e.destinationId === now.place &&
    e.witnesses?.includes(viewer));
  return { gift, seer, court: now.place === "greek-oedipus-court",
    escort: escort ? { from: was.place, to: now.place, viewer, companion: maiden } : null,
    paintings: [portrait(maiden, null, before), portrait(seer, null, after)] };
}

const ease = v => {
  const x = Math.min(1, Math.max(0, v));
  return x * x * (3 - 2 * x);
};
const tau = 2 * Math.PI;
function stars(ctx, t, veil) {
  ctx.save();
  ctx.translate(0, -68);
  ctx.rotate(t * 0.039);
  ctx.strokeStyle = "#ffdb8b";
  ctx.fillStyle = "#ffedbe";
  for (const [radius, dash] of [[165, []], [173, [1, 8]], [181, [52, 4]]]) {
    ctx.setLineDash(dash);
    ctx.globalAlpha = 0.5 + 0.38 * veil;
    ctx.beginPath();
    ctx.arc(0, 0, radius + 17 * veil, 0, tau);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  for (let j = 0; j < 7; j++) {
    ctx.rotate(tau / 7);
    ctx.beginPath();
    ctx.moveTo(0, -154 - veil * 17);
    ctx.lineTo(4, -174 - veil * 17);
    ctx.lineTo(0, -198 - veil * 17);
    ctx.lineTo(-4, -174 - veil * 17);
    ctx.fill();
  }
  ctx.restore();
}
function threads(ctx, t, veil) {
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  ctx.fillStyle = "#ffcb72";
  for (let j = 1; j <= 96; j++) {
    const a = j * 2.4 + t * (0.08 + j % 6 / 30);
    const r = 105 + (j * 53) % 267 - 92 * veil;
    ctx.globalAlpha = (.3 + veil * .5) * (.55 + .45 * Math.sin(j + t * 3));
    ctx.beginPath();
    ctx.arc(r * Math.cos(a), r * Math.sin(a) - 60, (1 + j % 3) * .53, 0, tau);
    ctx.fill();
  }
  if (veil) {
    const light = ctx.createRadialGradient(0, -60, 3, 0, -60, 285);
    light.addColorStop(0, "#ffeb9d");
    light.addColorStop(1, "#f9a43300");
    ctx.globalAlpha = veil;
    ctx.fillStyle = light;
    ctx.fillRect(-285, -345, 570, 570);
    for (let j = 0; j < 7; j++) {
      const y = 94 * Math.sin(t * 2 + j * .79);
      ctx.globalAlpha = veil * .64;
      ctx.strokeStyle = "#ffca80";
      ctx.beginPath();
      ctx.moveTo(-610, y * 3);
      ctx.bezierCurveTo(-148, y - 90, 92, -y - 70, 610, -2 * y);
      ctx.stroke();
    }
  }
  ctx.restore();
}

export async function showChange(scene, backdrop, reduced, sfx, signal) {
  const dialog = document.createElement("dialog");
  dialog.className = "ismene-scene";
  dialog.setAttribute("aria-label", "Ismene becomes Tiresias");
  const canvas = document.createElement("canvas");
  let ctx, theatre;
  const heading = document.createElement("h2"), line = document.createElement("p");
  const caption = document.createElement("div"), skip = document.createElement("button");
  const ground = new Image();
  ground.alt = "";
  caption.setAttribute("aria-live", "polite");
  caption.append(heading, line);
  dialog.append(ground, canvas, caption, skip);
  document.body.append(dialog);
  const loading = new AbortController();
  let frame, timeout, began;
  const stills = [...scene.paintings];
  if (scene.gift) stills.push("./assets/greek-drama/household-token.png");
  let art;
  function illustrations() {
    if (art) return art;
    ground.src = scene.court ? "./assets/greek-drama/repertoire-greek-oedipus-court.webp" : backdrop.currentSrc;
    return art = stills.map(src => { const img = new Image(); img.src = src; return img; });
  }
  const title = phase => {
    if (dialog.dataset.phase === phase) return;
    dialog.dataset.phase = phase;
    const end = phase === "seer";
    skip.textContent = end ? "Continue" : "Skip";
    heading.textContent = end ? "Tiresias" : phase === "thread" ? "Seven lives" : "Ismene";
    line.textContent = end ? "“I remember being Ismene.”" : phase === "thread"
      ? "A single thread runs through them all."
      : scene.gift ? "“Father, the house is yours.”" : "“I hear the gods.”";
    if (end) sfx.chime("rare");
  };
  const paint = now => {
    began ??= now;
    const t = reduced.matches ? 7 : (now - began) / 1000;
    if (theatre) {
      const progress = reduced.matches ? 1 : t / 8.2;
      if (progress > 1) return dialog.close();
      try {
        theatre.draw(progress);
        title(progress < .36 ? "maiden" : progress < .74 ? "thread" : "seer");
        if (!reduced.matches) frame = requestAnimationFrame(paint);
        return;
      } catch {
        theatre.dispose();
        theatre = null;
        canvas.hidden = false;
        dialog.dataset.renderer = "painted";
      }
    }
    illustrations();
    ctx ??= canvas.getContext("2d");
    const w = canvas.clientWidth, h = canvas.clientHeight;
    const size = Math.min(h * .91, w * 1.3), density = Math.min(2, 1620 / Math.max(w, h));
    if (!size || t > 8.2) return dialog.close();
    if (canvas.width !== Math.round(w * density) || canvas.height !== Math.round(h * density)) {
      canvas.width = Math.round(w * density);
      canvas.height = Math.round(h * density);
    }
    const scale = size * density / 600;
    ctx.setTransform(scale, 0, 0, scale, canvas.width / 2, canvas.height * .51);
    ctx.clearRect(-w / scale, -h / scale, 2 * w / scale, 2 * h / scale);
    const veil = ease((t - 2) / 1.35) * (1 - ease((t - 4.25) / 1.15));
    const end = t >= 3.8, index = Number(end);
    title(t < 2.8 ? "maiden" : t < 4.8 ? "thread" : "seer");
    stars(ctx, t, veil);
    ctx.save();
    ctx.globalAlpha = 1 - veil;
    const zoom = 1 + .08 * (end ? ease((t - 4) / 3.5) : ease(t / 3));
    ctx.scale(zoom, zoom);
    const picture = art[index];
    if (picture.naturalWidth) {
      const width = 880 * picture.naturalWidth / picture.naturalHeight;
      ctx.drawImage(picture, -width / 2, -235, width, 880);
    }
    ctx.restore();
    threads(ctx, t, veil);
    if (veil && art[2]?.naturalWidth) {
      ctx.globalAlpha = veil;
      ctx.translate(0, -55);
      ctx.scale(.18 + .82 * Math.abs(Math.cos((t - 3.8) * 2)), 1);
      ctx.drawImage(art[2], -113, -113, 226, 226);
    }
    if (!reduced.matches) frame = requestAnimationFrame(paint);
    else if (!picture.complete) picture.onload = () => { if (dialog.open) paint(now); };
  };
  const finish = () => dialog.close();
  if (signal.aborted) { dialog.remove(); return; }
  try {
    const done = new Promise(resolve => { dialog.onclose = resolve; });
    skip.onclick = finish;
    title(reduced.matches ? "seer" : "maiden");
    dialog.showModal();
    signal.addEventListener("abort", finish, { once: true });
    timeout = setTimeout(finish, 12000);
    const enabled = document.querySelector("#greek-stage-toggle")?.getAttribute("aria-pressed") === "true";
    const prepare = async () => {
      const [{ createStage }, { court }] = await Promise.all([
        import("./rites-stage.mjs"), import("./rites-court.mjs"),
      ]);
      const layer = document.createElement("canvas");
      const ids = [maiden, seer];
      if (scene.gift) ids.push("greek-colonus-keeper");
      const stage = await createStage(layer, scene.court ? "court" : "vision", ids, loading.signal);
      if (loading.signal.aborted || !dialog.open) return stage.dispose();
      canvas.after(layer);
      canvas.hidden = true;
      theatre = {
        draw: t => stage.render(g => court(g, scene.gift, t), .64 + .36 * ease((t - .55) / .34)),
        dispose() { layer.remove(); stage.dispose(); },
      };
    };
    let deadline;
    await Promise.race([done, enabled ? prepare().catch(error => {
      if (!loading.signal.aborted) console.warn("Using illustrated transformation", error);
    }) : Promise.allSettled(illustrations().map(img => img.decode())),
      new Promise(resolve => { deadline = setTimeout(resolve, 2600); })]);
    clearTimeout(deadline);
    if (!dialog.open) return;
    if (!theatre) loading.abort();
    dialog.dataset.renderer = theatre ? "3d" : "painted";
    paint(performance.now());
    await done;
  } finally {
    clearTimeout(timeout);
    signal.removeEventListener("abort", finish);
    cancelAnimationFrame(frame);
    loading.abort();
    theatre?.dispose();
    dialog.remove();
  }
}
