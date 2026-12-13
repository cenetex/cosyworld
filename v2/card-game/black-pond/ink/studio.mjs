import {
  member,
  wardrobe,
  selection,
  count,
  collections,
  population,
} from "./cast.mjs";
import { start } from "./pose.mjs";
import { bust } from "./model.mjs";

const get = (id) => document.getElementById(id);
export function director(scene, refresh) {
  const drawer = get("studio"),
    open = get("cast"),
    menu = get("actor"),
    number = get("seed"),
    turn = get("yaw");
  const groups = [...drawer.querySelectorAll("[data-group]")];
  const search = location.search || document.body.dataset.study || "";
  const params = new URLSearchParams(search);
  let [group, index] = selection(search);
  const selected = { shore: 242, greek: 3, pond: 1, void: 0, spirits: 0 };
  const state = { yaw: 0.46, smile: 0.17, speaking: false };
  state.pitch = 0;
  state.finish = ["drawn", "paint", "paths"].includes(params.get("finish"))
    ? params.get("finish")
    : "trace";
  for (const button of drawer.querySelectorAll("[data-finish]"))
    button.onclick = () => {
      state.finish = button.dataset.finish;
      refresh();
    };
  const take = () => {
    if (!scene.cross) scene.camera = "face";
  };
  if (
    [
      "auto",
      "face",
      "hand",
      "wide",
      "vista",
      "talk",
      "lamp",
      "oil",
      "cloth",
      "glass",
    ].includes(params.get("shot"))
  )
    scene.camera = params.get("shot");
  if (params.get("studio") === "1" && !matchMedia("(max-height:530px)").matches)
    drawer.hidden = false;
  open.setAttribute("aria-expanded", String(!drawer.hidden));

  const tiles = [...drawer.querySelectorAll(".card")];
  function previews() {
    get("portraits").hidden = group === "spirits";
    if (group === "spirits") return;
    const n = count(group);
    for (let i = 0; i < tiles.length; i++) {
      const j = (index + i - 1 + n) % n,
        el = tiles[i],
        r = member(group, j);
      el.title = r.name;
      el.setAttribute("aria-label", r.name);
      el.setAttribute("aria-pressed", String(i === 1));
      el.onclick = () => {
        index = j;
        update();
      };
      const ctx = el.querySelector("canvas").getContext("2d");
      const grd = ctx.createLinearGradient(0, 0, 0, 178);
      grd.addColorStop(0, "#1a2541");
      grd.addColorStop(1, "#" + r.lining);
      ctx.fillStyle = grd;
      ctx.fillRect(0, 0, 156, 178);
      ctx.save();
      ctx.scale(0.39, 0.39);
      ctx.translate(-185, 0);
      ctx.lineJoin = ctx.lineCap = "round";
      bust(ctx, r, {
        time: 0,
        yaw: (1 - i) * 0.45,
        glow: 1,
        look: 0.58,
        smile: 0.18,
        talk: 0,
        blink: 0,
      });
      ctx.restore();
    }
  }
  function update(classic = false) {
    const r = member(group, index);
    selected[group] = index;
    get("smile").disabled = Boolean(r.spirit);
    get("voice").title = r.spirit
      ? "Animate the speaking gesture"
      : "Animate the mouth silently";
    scene.actor = classic ? null : r;
    open.querySelector("span").textContent = r.name;
    get("actor-title").textContent = r.title;
    const pieces = wardrobe(r);
    get("wardrobe").hidden = pieces.length === 0;
    get("wardrobe")
      .querySelector("ul")
      .replaceChildren(
        ...pieces.map(({ name, rarity }) => {
          const li = document.createElement("li");
          const tier = document.createElement("span");
          tier.textContent = rarity;
          li.append(name, tier);
          return li;
        }),
      );
    get("total").textContent =
      (index + 1).toLocaleString("en-US") +
      " / " +
      count(group).toLocaleString("en-US");
    number.hidden = group !== "shore";
    menu.hidden = !number.hidden;
    if (group === "shore") number.value = index;
    else menu.value = index;
    for (const b of groups)
      b.setAttribute("aria-pressed", String(group === b.dataset.group));
    if (!drawer.hidden) previews();
    refresh();
  }
  function options() {
    const roster = collections[group];
    if (group !== "shore")
      menu.replaceChildren(
        ...roster.map((a, i) => {
          const repeated = roster.some(
            (b) => b.id !== a.id && a.name === b.name,
          );
          return new Option(a.name + (repeated ? " · " + a.title : ""), i);
        }),
      );
  }
  function toggle(value) {
    drawer.hidden = !value;
    open.setAttribute("aria-expanded", String(value));
    if (value) {
      take();
      update();
    } else refresh();
  }
  options();
  update(params.get("classic") === "1" && index === 0 && group === "pond");
  let previous;
  get("place").onclick = () => {
    if (scene.cross) return;
    const pencil = scene.pencil;
    if (!scene.academy) {
      previous = {
        scene: { ...scene, playing: false },
        group,
        index,
        drawer: drawer.hidden,
        selected: { ...selected },
      };
      Object.assign(scene, start(true));
      [group, index] = selection("?actor=greek-academy-socrates");
      drawer.hidden = true;
    } else {
      ({ group, index } = previous);
      Object.assign(scene, previous.scene);
      Object.assign(selected, previous.selected);
      drawer.hidden = previous.drawer;
    }
    scene.pencil = pencil;
    open.setAttribute("aria-expanded", String(!drawer.hidden));
    options();
    update(!scene.academy && !scene.actor);
  };
  if (params.get("place") === "academy") {
    get("place").click();
    if (params.has("shot")) scene.camera = previous.scene.camera;
    if (params.has("actor") || params.has("resident")) {
      ({ group, index } = previous);
      options();
      update();
    }
    drawer.hidden = previous.drawer;
    open.setAttribute("aria-expanded", String(!drawer.hidden));
    if (!drawer.hidden) previews();
  }
  open.onclick = () => toggle(drawer.hidden);
  get("dismiss").onclick = () => {
    toggle(false);
    open.focus();
  };
  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !drawer.hidden) toggle(false);
  });
  for (const b of groups)
    b.onclick = () => {
      group = b.dataset.group;
      index = selected[group];
      options();
      update();
    };
  menu.onchange = () => {
    index = Number(menu.value);
    update();
  };
  number.onchange = () => {
    if (number.value !== "" && number.validity.valid)
      index = Number(number.value);
    update();
  };
  number.onkeydown = (e) => {
    if (e.key === "Enter") number.blur();
  };
  const step = (delta) => {
    const n = count(group);
    index = (n + index + delta) % n;
    update();
  };
  get("prev").onclick = () => step(-1);
  get("next").onclick = () => step(1);
  get("pick").onclick = () =>
    step(
      1 +
        Math.floor(
          Math.random() * ((group === "shore" ? population : count(group)) - 1),
        ),
    );
  const slider = (input) =>
    input.style.setProperty(
      "--t",
      (100 * (Number(input.value) - Number(input.min))) /
        (Number(input.max) - Number(input.min)) +
        "%",
    );
  function pose(input, key) {
    state[key] = Number(input.value) / 100;
    slider(input);
    refresh();
  }
  turn.oninput = () => pose(turn, "yaw");
  const smile = get("smile");
  smile.oninput = () => pose(smile, "smile");
  const weight = get("weight");
  weight.oninput = () => {
    slider(weight);
    refresh();
  };
  slider(weight);
  slider(turn);
  slider(smile);
  get("voice").onclick = () => {
    state.speaking = !state.speaking;
    get("voice").setAttribute("aria-pressed", String(state.speaking));
    refresh();
  };
  let drag;
  const canvas = get("view");
  canvas.addEventListener("pointerdown", (e) => {
    if (!["face", "talk"].includes(canvas.dataset.shot) || !scene.actor) return;
    drag = { x: e.clientX, y: e.clientY, pitch: state.pitch, start: state.yaw };
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!drag) return;
    const amount = e.clientX - drag.x;
    if (Math.hypot(amount, e.clientY - drag.y) < 3 && !drag.moved) return;
    drag.moved = true;
    state.pitch = Math.max(
      -0.36,
      Math.min(
        0.36,
        drag.pitch - ((e.clientY - drag.y) * 1.2) / canvas.clientHeight,
      ),
    );
    turn.value = Math.round(
      100 * (drag.start + (amount * 3) / canvas.clientWidth),
    );
    pose(turn, "yaw");
  });
  canvas.addEventListener("pointercancel", () => (drag = null));
  canvas.addEventListener(
    "click",
    (e) => {
      if (drag?.moved || (!drawer.hidden && canvas.dataset.shot === "face"))
        e.stopImmediatePropagation();
      drag = null;
    },
    true,
  );
  let spring = state.yaw,
    velocity = 0;
  return (time, reduced, dt) => {
    if (reduced) {
      spring = state.yaw;
      velocity = 0;
    } else {
      for (let i = 0; i < 4; i++) {
        velocity =
          (velocity + (state.yaw - spring) * dt * 50) * Math.exp(-4 * dt);
        spring += (velocity * dt) / 4;
      }
    }
    return {
      finish: state.finish,
      weight: Number(weight.value) / 100,
      pitch: state.pitch,
      sway: Math.max(-1, Math.min(1, spring - state.yaw)),
      yaw: Math.max(
        -1,
        Math.min(1, state.yaw + (reduced ? 0 : 0.052 * Math.sin(time * 1.7))),
      ),
      smile: state.smile,
      talk: state.speaking
        ? reduced
          ? 0.65
          : Math.max(
              0,
              0.37 + 0.36 * Math.sin(13 * time) + 0.27 * Math.sin(21 * time),
            )
        : 0,
    };
  };
}
