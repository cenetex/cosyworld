import { accountStorage, accountSessionStorage } from "./account-reset-storage.mjs";
import { INVITE_KEY, PLAYING_KEY } from "./avatar-world.mjs";
import { leavePage } from "./page-fade.mjs";
import { humanAvatars, signInForLobby } from "./shared.mjs";
import { request } from "./shared-auth.mjs";
import { imageUrl } from "./images.mjs";
import { fnv1a32, worldName } from "./world-name.mjs";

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

const marks = {
  global: '<path d="M7 4h10v5a5 5 0 1 1-10 0zM7 6H3q0 6 5 6m9-6h4q0 6-5 6m-4 2v4m-4 2h8m-7 0 3-3 3 3"/>',
  worlds: '<circle cx="12" cy="12" r="8"/><path d="M12 4q-8 8 0 16 8-8 0-16ZM4 12h16M6 7.5q6 3 12 0M6 16.5q6-3 12 0"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.55 2.55 0 1 1 4 2c-1 .8-1.5 1.1-1.5 2.5m0 3v.2"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',
  go: '<path d="M4 12h15m-6-6 6 6-6 6"/>',
  home: '<path d="m3 11 9-8 9 8M6 9v11h12V9m-8 11v-6h4v6"/>',
  dice: '<rect x="4" y="4" width="16" height="16" rx="4" transform="rotate(-12 12 12)"/><path stroke-width="2.7" d="M8 9h.1m4 3h.1m3.9 3h.1"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  discord: '<path fill="currentColor" stroke="none" fill-rule="evenodd" d="M4.5 5.5Q7 4 9.5 4l.7 1.5q2-.3 3.6 0l.7-1.5q2.5 0 5 1.5Q23 11 22 17q-2 2-5.9 3l-1.3-2.1 2.4-1.1-.6-.5a13 13 0 0 1-9.2 0l-.6.5 2.4 1.1L7.9 20Q4 19 2 17 1 11 4.5 5.5Zm2.3 7a1.8 2.1 0 1 0 3.6 0 1.8 2.1 0 1 0-3.6 0Zm6.8 0a1.8 2.1 0 1 0 3.6 0 1.8 2.1 0 1 0-3.6 0Z"/>',
};
function icon(key) {
  const wrap = node("span", "lobby-icon");
  wrap.setAttribute("aria-hidden", "true");
  wrap.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">${marks[key]}</svg>`;
  return wrap;
}
function image(file, cls) {
  const img = node("img", cls);
  img.alt = "";
  img.src = imageUrl("/card-game/" + file, "card");
  return img;
}
function portrait(id) {
  const avatar = humanAvatars.find(a => a.id === id) || humanAvatars[0];
  const cover = node("span", "lobby-portrait");
  cover.append(image(avatar.image, "lobby-face"));
  return cover;
}
const views = ["pavilion", "hill", "belfry", "train", "pond", "glasshouse", "station", "theatre"];

function board(data, mode) {
  const people = mode === "global";
  const list = node("ol", "lobby-board");
  list.setAttribute("aria-label", people ? "Best character levels" : "Best world levels");
  const rows = scores(data[mode], mode);
  for (const row of rows) {
    const item = node("li", "lobby-score");
    if (row.mine) item.dataset.mine = true;
    if (row.outside) item.dataset.outside = true;
    const who = node("span", "lobby-name", people ? row.name : worldName(row.seed));
    const scene = people ? "pond" : views[fnv1a32(String(row.seed)) % views.length];
    const rank = node("span", "lobby-rank", row.rank);
    rank.setAttribute("aria-label", "Rank " + row.rank);
    item.append(image("assets/shared/places/" + scene + ".png", "lobby-landscape"), rank);
    if (people) {
      item.dataset.player = true;
      item.append(portrait(row.actor));
      who.append(node("small", "lobby-actor", name(row.actor)));
    }
    if (row.mine) {
      const mine = node("span", "lobby-mine", "✦");
      mine.setAttribute("aria-label", people ? "You" : "Your world");
      item.append(mine);
    }
    item.append(who, node("span", "lobby-level", "Lv " + row.level));
    list.append(item);
  }
  if (!rows.length) {
    const empty = node("li", "lobby-empty");
    empty.append(image("assets/shared/places/pond.png", "lobby-landscape"), node("span", "lobby-name", "No scores yet"));
    list.append(empty);
  }
  return list;
}

function installLink(url) {
  const text = "To create a new world, install the app on your Discord server.";
  const section = node("div", "lobby-discord");
  const line = node("div", "lobby-actions");
  const hint = node("p", "lobby-note", "Use /who in Discord to join. Each character is yours for 24 hours.");
  hint.hidden = true;
  hint.id = "lobby-hint";
  const help = button("lobby-help", "", () => {
    hint.hidden = !hint.hidden;
    help.setAttribute("aria-expanded", String(!hint.hidden));
  });
  help.setAttribute("aria-label", "How to join a world");
  help.setAttribute("aria-expanded", "false");
  help.setAttribute("aria-controls", hint.id);
  help.append(icon("help"));
  if (typeof url === "string" && url.startsWith("https://discord.com/")) {
    const link = node("a", "lobby-install", "Add to Discord");
    link.prepend(icon("discord"));
    link.href = url;
    link.title = text;
    link.setAttribute("aria-label", text);
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    line.append(link);
  } else {
    const instruction = node("span", "lobby-install", "/who on Discord");
    instruction.prepend(icon("discord"));
    line.append(instruction);
  }
  hint.textContent += " " + text;
  line.append(help);
  section.append(line, hint);
  return section;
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
      tab.prepend(icon(key));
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

    function playButton(label, seat, world, parent = content) {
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
      play.append(icon("go"));
      parent.append(play);
    }

    function showWorlds() {
      const stamp = now();
      const active = data.seats.filter((s) => s.expiresAt > stamp);
      const choices = (data.servers || []).filter((s) =>
        s.id === linked || s.id === here || active.some((seat) => seat.id === s.id));
      const wanted = servers.value || linked || here || choices[0]?.id;
      const server = choices.find((s) => s.id === wanted);
      servers.replaceChildren();
      if (!server && !wanted && !choices.length) return;
      const header = node("div", "lobby-heading");
      if (!server) {
        if (wanted) content.append(note("Link unavailable"));
        servers.append(new Option("Choose server", ""));
      }
      for (const s of choices) servers.append(new Option(s.name, s.id));
      if (choices.length > 1 || (!server && choices.length)) {
        servers.value = server?.id || "";
        header.append(servers);
      } else if (server) header.append(node("strong", "lobby-server", server.name));
      if (header.childElementCount) content.append(header);
      if (!server) return;
      const seat = active.find((s) => s.id === server.id);
      if (server.full && !seat) {
        header.append(note("Full"));
        return;
      }
      const clock = node("span", "lobby-clock");
      header.append(clock);
      const actions = node("div", "lobby-actions");
      content.append(actions);
      if (seat) {
        clock.title = "Claim ends " + new Date(seat.expiresAt).toLocaleString();
        const tick = () => {
          const left = seat.expiresAt - now();
          if (left <= 0) return redraw();
          const minutes = Math.ceil(left / 60000);
          const hours = Math.floor(minutes / 60);
          clock.replaceChildren(icon("clock"), hours + "h" + (minutes % 60 ? " " + minutes % 60 + "m" : ""));
          expiry = setTimeout(tick, Math.min(left, 60000));
        };
        tick();
        const held = node("span", "lobby-held", name(seat.actor));
        held.prepend(portrait(seat.actor));
        actions.append(held);
        return playButton("Resume", seat, server.id, actions);
      }
      clock.append(icon("clock"), "24h");
      characters.replaceChildren(new Option("Auto", ""));
      for (const a of humanAvatars)
        if (data.unlocked.includes(a.id) && !active.some((s) => s.actor === a.id))
          characters.append(new Option(a.name, a.id));
      if (characters.options.length > 1) {
        const picker = node("label", "lobby-picker");
        const face = icon("dice");
        picker.append(face, characters, icon("down"));
        characters.onchange = () => picker.firstChild.replaceWith(
          characters.value ? portrait(characters.value) : icon("dice"));
        actions.append(picker);
      }
      playButton("Join", null, server.id, actions);
    }

    function redraw() {
      clearTimeout(expiry);
      for (const tab of tabs.children)
        tab.setAttribute("aria-pressed", String(tab.id === "lobby-" + mode));
      const worlds = mode === "worlds";
      content.replaceChildren(board(data, mode));
      if (worlds) {
        showWorlds();
        content.append(installLink(data.installUrl));
      } else playButton(data.solo ? "Resume solo" : "Play solo", data.solo);
      message.textContent = "";
    }
    redraw();
    box.replaceChildren(tabs, content, message);
  }

  if (session) {
    const local = button("lobby-local", "Local", () => {
      try {
        accountStorage.removeItem(PLAYING_KEY);
        accountSessionStorage.removeItem(INVITE_KEY);
      } catch {}
      location.assign("/");
    });
    local.prepend(icon("home"));
    local.title = "Local game · Unranked";
    menu.querySelector(".menu-tools")?.prepend(local);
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
      box.replaceChildren(button("lobby-sign-in", "Sign in", async () => {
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
