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
    if (row.mine) who.append(node("small", "lobby-mine", people ? "You" : "Your world"));
    item.append(node("span", "lobby-rank", "#" + row.rank), who,
      node("span", "lobby-level", "Lv " + row.level));
    list.append(item);
  }
  if (!rows.length) return node("p", "lobby-note", "No scores yet on this server.");
  return list;
}

function installLink(url) {
  const text = "To create a new world, install the app on your Discord server.";
  const line = node("p", "lobby-note", text);
  if (typeof url === "string" && url.startsWith("https://discord.com/")) {
    const link = node("a", "lobby-install", text);
    link.href = url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    line.replaceChildren(link);
  }
  return line;
}

// A /who link and the player's active seats are the only sources of
// destinations. The anonymous board never supplies a joinable world.
export function installLobby({ menu, session, allowShared }) {
  const box = node("section", "ranked-lobby");
  box.setAttribute("aria-label", "Server rankings");
  menu.prepend(box);
  const here = session?.state.mode === "worlds" ? session.id : null;
  let mode = here ? "worlds" : "global";
  let linked = null, busy = false, expiry;
  const note = (text) => node("p", "lobby-note", text);
  const message = node("p", "lobby-notice");
  message.setAttribute("role", "status");

  function render(data, now) {
    const tabs = node("div", "lobby-tabs");
    const content = node("div", "lobby-content");
    content.id = "lobby-content";
    for (const key of ["global", "worlds"]) {
      const tab = button("lobby-" + key, key === "global" ? "Global" : "Worlds", () => {
        mode = key;
        redraw();
      });
      tab.setAttribute("aria-controls", content.id);
      tabs.append(tab);
    }

    const servers = node("select", "lobby-character");
    servers.setAttribute("aria-label", "Discord server");
    servers.onchange = () => {
      redraw();
      servers.focus();
    };
    const characters = node("select", "lobby-character");
    characters.setAttribute("aria-label", "Character for Worlds");

    function playButton(label, seat, world) {
      const play = button("lobby-play", label, async () => {
        if (busy) return;
        if (world && seat && seat.expiresAt <= now()) return redraw();
        if (session && seat && session.id === seat.id && session.state.actor === seat.actor)
          return menu.hidePopover();
        const avatar = !seat && characters.value;
        const body = world ? { mode: "worlds", world } : { mode: "solo" };
        if (world && avatar) body.avatar = avatar;
        busy = true;
        const controls = [play, servers, characters, ...tabs.children];
        for (const control of controls) control.disabled = true;
        message.textContent = "Opening…";
        try {
          const target = await request(LOBBY, body);
          try { accountSessionStorage.removeItem(INVITE_KEY); } catch {}
          await leavePage(() => location.assign("/?world=" + encodeURIComponent(target.id)));
        } catch (error) {
          busy = false;
          for (const control of controls) control.disabled = false;
          message.textContent = error.message || "Could not join. Try again.";
        }
      });
      content.append(play);
    }

    function showWorlds() {
      const active = data.seats.filter((seat) => seat.expiresAt > now());
      if (active.length) {
        const next = Math.min(...active.map((seat) => seat.expiresAt));
        expiry = setTimeout(redraw, Math.max(0, next - now()));
      }
      const choices = (data.servers || []).filter((s) =>
        s.id === linked || s.id === here || active.some((seat) => seat.id === s.id));
      const wanted = servers.value || linked || here || choices[0]?.id;
      const server = choices.find((s) => s.id === wanted);
      servers.replaceChildren();
      if (!server) {
        if (wanted) content.append(note("This world is unavailable."));
        content.append(note("Use /who on your Discord server to get your world link."));
        servers.append(new Option("Choose a Discord server", ""));
      }
      for (const s of choices) servers.append(new Option(s.name, s.id));
      if (choices.length > 1 || (!server && choices.length)) {
        servers.value = server?.id || "";
        content.append(servers);
      } else if (server) content.append(node("p", "lobby-server", server.name));
      if (!server) return;
      const seat = active.find((s) => s.id === server.id);
      const title = worldName(server.seed);
      if (seat) {
        const until = new Date(seat.expiresAt).toLocaleString(undefined, {
          month: "short", day: "numeric", hour: "numeric", minute: "2-digit",
        });
        content.append(note(title + " · 24h seat ends " + until));
        return playButton("Resume as " + name(seat.actor), seat, server.id);
      }
      if (server.full) {
        content.append(note(title + " is full. Try again when a seat opens."));
        return;
      }
      content.append(note(title + " · Your seat lasts 24 hours."));
      characters.replaceChildren(new Option("Automatic character", ""));
      for (const a of humanAvatars)
        if (data.unlocked.includes(a.id) && !active.some((s) => s.actor === a.id))
          characters.append(new Option(a.name, a.id));
      if (characters.options.length > 1) content.append(characters);
      playButton("Join this world", null, server.id);
    }

    function redraw() {
      clearTimeout(expiry);
      for (const tab of tabs.children)
        tab.setAttribute("aria-pressed", String(tab.id === "lobby-" + mode));
      const worlds = mode === "worlds";
      const caption = worlds ? "Best world levels" : "Best character level per player, including solo";
      content.replaceChildren(note(caption), board(data, mode));
      if (worlds) {
        showWorlds();
        content.append(installLink(data.installUrl));
      } else playButton(data.solo ? "Resume solo" : "Play solo", data.solo);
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
      const info = await request("/card-game/shared/discord").catch(() => null);
      if (current()) box.append(installLink(info?.installUrl));
      return;
    }
    const world = linked || here;
    const path = world ? LOBBY + "?world=" + encodeURIComponent(world) : LOBBY;
    try {
      const data = await request(path);
      if (!current()) return;
      const read = Date.now();
      render(data, () => data.now + Date.now() - read);
    } catch {
      if (current()) box.replaceChildren(note("Rankings unavailable. Reopen the menu to retry."));
    }
  };
}
