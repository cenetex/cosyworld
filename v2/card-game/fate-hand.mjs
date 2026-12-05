import { mediaUrl } from "./media.mjs";

const names = {
  blind: "Blind", death: "Death", mute: "Mute",
  exile: "Exile", raving: "Raving", mad: "Mad",
};

const delivered = (receipts = {}) => Object.entries(receipts)
  .filter(([id]) => Object.hasOwn(names, id))
  .sort(([a, turnA], [b, turnB]) => turnA - turnB || a.localeCompare(b));

function face(tray, id) {
  const image = tray.ownerDocument.createElement("img");
  image.src = mediaUrl(`assets/fates/${id}.webp`);
  image.alt = names[id];
  image.draggable = false;
  tray.append(image);
  return image;
}

export function showResidentFates(frame, receipts, owner) {
  const received = delivered(receipts);
  if (!received.length) return;
  const tray = frame.ownerDocument.createElement("div");
  tray.className = "held-fates";
  tray.setAttribute("role", "group");
  tray.setAttribute("aria-label", `${owner}’s permanent Fate cards`);
  for (const [id] of received) face(tray, id);
  frame.append(tray);
}

export function createFateHand(tray, announcement, sound, reducedMotion) {
  let previousActor, previousRun, previousTurn = -1;
  const cards = new Map();

  return function showFates(world, actor, opening = false) {
    const run = world.run?.seed;
    const continuing = !opening && previousActor === actor &&
      previousRun === run && world.turn >= previousTurn;
    const received = delivered(world.actors[actor]?.fateCards);
    const held = new Map(received);
    for (const [id, card] of cards) {
      if (continuing && held.has(id)) continue;
      card.remove();
      cards.delete(id);
    }

    const arrived = [];
    for (const [id, turn] of received) {
      if (cards.has(id)) continue;
      const image = face(tray, id);
      cards.set(id, image);
      if (continuing && turn >= previousTurn) {
        arrived.push(names[id]);
        if (reducedMotion.matches) sound(turn);
        else {
          image.classList.add("fate-arriving");
          image.addEventListener("animationend", () => {
            image.classList.remove("fate-arriving");
            if (image.isConnected) sound(turn);
          }, { once: true });
        }
      }
    }
    tray.hidden = !cards.size;
    tray.parentElement.style.setProperty("--fate-count", String(cards.size));
    if (!continuing) announcement.textContent = "";
    if (arrived.length) announcement.textContent = `Fate received: ${arrived.join(", ")}.`;
    previousActor = actor;
    previousRun = run;
    previousTurn = world.turn;
  };
}
