import { accountStorage, accountSessionStorage } from "./account-reset-storage.mjs";
import { INVITE_KEY, PLAYING_KEY } from "./avatar-world.mjs";
import { leavePage } from "./page-fade.mjs";
import { humanAvatars, signInForLobby } from "./shared.mjs";
import { request } from "./shared-auth.mjs";
import { worldName } from "./world-name.mjs";

export const LOBBY = "/card-game/shared/lobby";
const name = (id) => humanAvatars.find((a) => a.id === id)?.name || "Traveler";
function node(tag, cls, text) {
  const el = document.createElement(tag);
  el.className = cls;
  if (text !== undefined) el.textContent = text;
  return el;
}
function button(id, label, run) {
  const el = node("button", "lobby-button", label);
  el.id = id;
  el.type = "button";
  el.dataset.keepMenu = "true";
  el.onclick = run;
  return el;
}

// A score contains no destination. Keep the server's order and ties.
export function scores({ top, you }, mode) {
  const rows = top.slice(0, 4).map((row) => ({ ...row }));
  if (!you) return rows;
  const found = rows.find((row) => row.rank === you.rank &&
    (mode === "worlds" ? row.seed === you.seed : row.actor === you.actor && row.name === you.name));
  if (found) found.mine = true;
  else rows.push({ ...you, mine: true, outside: true });
  return rows;
}

function board(data, mode) {
  const people = mode === "global";
  const list = node("ol", "lobby-board");
  list.setAttribute("aria-label", people ? "Best character levels" : "Best world levels");
  const rows = scores(data[mode], mode);
  for (const row of rows) {
    const item = node("li", "lobby-score");
    if (row.mine) item.dataset.mine = "true";
    if (row.outside) item.dataset.outside = "true";
    const who = node("span", "lobby-name", people ? row.name : worldName(row.seed));
    if (people) who.append(node("small", "lobby-actor", " · " + name(row.actor)));
    if (row.mine) who.append(node("small", "lobby-mine", people ? "You" : "Your room"));
    item.append(node("span", "lobby-rank", "#" + row.rank), who,
      node("span", "lobby-level", "Lv " + row.level));
    list.append(item);
  }
  if (!rows.length) return node("p", "lobby-note", "No scores yet on this server.");
  return list;
}

export function seatFor(data, avatar, now) {
  return data.seats.find((s) => (!avatar || s.actor === avatar) && s.expiresAt > now);
}

// The same read supplies both tabs. Only pressing Play can request a seat.
export function installLobby({ menu, session, allowShared }) {
  const box = node("section", "ranked-lobby");
  box.setAttribute("aria-label", "Server rankings");
  menu.prepend(box);
  let mode = session?.state.mode === "worlds" ? "worlds" : "global";
  let avatar = mode === "worlds" ? session.state.actor : "";
  let linked = null, busy = false, expiry;
  const note = (text) => node("p", "lobby-note", text);
  const message = node("p", "lobby-notice");
  message.setAttribute("role", "status");

  function render(data, now) {
    const tabs = node("div", "lobby-tabs");
    const content = node("div", "lobby-content");
    const select = node("select", "lobby-character");
    select.setAttribute("aria-label", "Character for Worlds");
    select.append(new Option("Automatic character", ""));
    const eligible = new Set(data.unlocked);
    const held = new Set(data.seats.filter((s) => s.expiresAt > now()).map((s) => s.actor));
    for (const a of humanAvatars)
      if (eligible.has(a.id) || held.has(a.id)) select.append(new Option(a.name, a.id));
    if (!eligible.has(avatar) && !held.has(avatar)) avatar = "";
    select.value = avatar;
    select.onchange = () => {
      avatar = select.value;
      redraw();
      select.focus();
    };
    for (const key of ["global", "worlds"]) {
      const tab = button("lobby-" + key, key === "global" ? "Global" : "Worlds", () => {
        mode = key;
        redraw();
      });
      tab.setAttribute("aria-controls", "lobby-content");
      tabs.append(tab);
    }
    content.id = "lobby-content";
    const play = button("lobby-play", "", async () => {
      if (busy) return;
      const worlds = mode === "worlds";
      const seat = worlds ? seatFor(data, avatar, now()) : data.solo;
      if (session && seat && session.id === seat.id && session.state.actor === seat.actor)
        return menu.hidePopover();
      busy = true;
      play.disabled = true;
      select.disabled = true;
      for (const tab of tabs.children) tab.disabled = true;
      message.textContent = "Opening…";
      try {
        const target = await request(LOBBY, worlds
          ? { mode, ...(avatar ? { avatar } : {}) }
          : { mode: "solo" });
        try { accountSessionStorage.removeItem(INVITE_KEY); } catch {}
        await leavePage(() => location.assign("/?world=" + encodeURIComponent(target.id)));
      } catch (error) {
        busy = false;
        play.disabled = select.disabled = false;
        for (const tab of tabs.children) tab.disabled = false;
        message.textContent = error.message || "Could not join. Try again.";
      }
    });
    function redraw() {
      clearTimeout(expiry);
      for (const tab of tabs.children)
        tab.setAttribute("aria-pressed", String(tab.id === "lobby-" + mode));
      const worlds = mode === "worlds";
      const caption = worlds
        ? "Best world levels on this server"
        : "Best character level per player, including solo";
      content.replaceChildren(note(caption), board(data, mode));
      if (worlds) {
        for (const item of [...select.options])
          if (item.value && !eligible.has(item.value) && !seatFor(data, item.value, now())) {
            if (avatar === item.value) select.value = avatar = "";
            item.remove();
          }
        if (select.options.length > 1) content.append(select);
      }
      const seat = worlds ? seatFor(data, avatar, now()) : data.solo;
      if (worlds && seat) {
        const until = new Date(seat.expiresAt).toLocaleString(undefined, {
          month: "short", day: "numeric", hour: "numeric", minute: "2-digit",
        });
        content.append(note(name(seat.actor) + " · " + worldName(seat.seed) + " · 24h seat ends " + until));
        const next = Math.min(...data.seats.map((s) => s.expiresAt).filter((t) => t > now()));
        if (Number.isFinite(next)) expiry = setTimeout(redraw, Math.max(0, next - now()));
      } else if (worlds) content.append(note("The server chooses a room. Your seat lasts 24 hours."));
      play.textContent = worlds
        ? seat ? "Resume as " + name(seat.actor) : "Join a world"
        : seat ? "Resume solo" : "Play solo";
      content.append(play);
      message.textContent = "";
    }
    redraw();
    box.replaceChildren(tabs, content, message);
    if (session) {
      box.append(button("lobby-local", "Local game · Unranked", () => {
        try {
          accountStorage.removeItem(PLAYING_KEY);
          accountSessionStorage.removeItem(INVITE_KEY);
        } catch {}
        location.assign("/");
      }));
    } else box.append(note("Playing locally · Unranked"));
  }

  menu.addEventListener("beforetoggle", () => {
    clearTimeout(expiry);
    box.replaceChildren(note(allowShared() ? "Loading scores…" : "Local game · Unranked"));
  });
  return async (authenticated, current, incoming) => {
    if (incoming) {
      linked = incoming;
      mode = "worlds";
    }
    message.textContent = "";
    if (authenticated == null) {
      box.replaceChildren(note("Server unavailable · Local play is unranked"));
      return;
    }
    if (!authenticated) {
      box.replaceChildren(note("Local game · Unranked"),
        button("lobby-sign-in", "Use a passkey for ranked play", async () => {
          try { await signInForLobby(); }
          catch (error) { message.textContent = error.message; }
        }), message);
      return;
    }
    const world = linked || (session?.state.mode === "worlds" ? session.id : null);
    const path = world ? LOBBY + "?world=" + encodeURIComponent(world) : LOBBY;
    try {
      const data = await request(path);
      if (!current()) return;
      const read = Date.now();
      render(data, () => data.now + Date.now() - read);
      if (linked && !data.servers?.some((s) => s.id === linked))
        message.textContent = "This link is unavailable. Use /who in your Discord server for a new link.";
    } catch {
      if (current()) box.replaceChildren(note("Rankings unavailable. Reopen the menu to retry."));
    }
  };
}
