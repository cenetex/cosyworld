import { fateTraits } from "./rules.mjs";
import { seenAs } from "./player-fate-art.mjs";
import { shoreRig } from "./shore-rig.mjs";
import { strokePart } from "./render/surface-ink.mjs";

const mounts = { "walking-staff": "Hand.R" };
const regalia = Object.entries({ death: "mourning-veil", mad: "red-cord", raving: "laurel-wreath", exile: "carried-oar" });
const has = (curses, ...names) => names.some(name => Object.hasOwn(curses, name));

export function actorFates(world, id) {
  const actor = world?.actors?.[id];
  if (!actor) return null;
  const curses = actor.curses ?? {}, traits = fateTraits(world, id);
  return {
    blind: has(curses, "blind") || !!traits.senses?.includes("blind"),
    exile: has(curses, "exile") || !!traits.exile || Object.hasOwn(actor, "exile"),
    mute: has(curses, "mute"),
    mad: has(curses, "mad"),
    raving: has(curses, "raving", "unbelieved") || !!traits.unbelieved,
    death: has(curses, "death"),
    doomed: has(curses, "death") || !!actor.doom,
    shade: seenAs(world, id) ?? null,
  };
}

export function wornAccessories(id, fates, held) {
  const worn = [];
  if (fates?.blind || id === "fate-blind") worn.push("blindfold");
  if (fates?.blind && !held) worn.push("walking-staff");
  if (fates?.mute && id !== "fate-mute") worn.push("mouth-wrap");
  for (const [curse, piece] of regalia) if (fates?.[curse] && id !== `fate-${curse}`) worn.push(piece);
  return worn;
}

function outline({ positions }) {
  const best = new Map();
  for (let i = 0; i < positions.length / 3; i++) {
    const x = positions[3 * i], bin = Math.round(10 * positions[3 * i + 1]);
    if (!(best.get(bin)?.[1] >= x)) best.set(bin, [i, x]);
  }
  const points = [...best].sort(([a], [b]) => a - b).map(([, [i]]) => i);
  return [{ kind: "lamp", id: "accessory", points, width: 2.2, color: "#4a2a22", opacity: .86 }];
}

function orientStaff(matrix) {
  const m = Float32Array.from(matrix), c = Math.cos(2.92), s = Math.sin(2.92);
  for (let i = 0; i < 3; i++) {
    const y = m[4 + i], z = m[8 + i];
    m[4 + i] = c * y + s * z;
    m[8 + i] = -s * y + c * z;
  }
  return m;
}

export function accessoryKit(gl, bind, onReady) {
  const ready = new Map();
  let disposed = false;
  function load(name) {
    ready.set(name, null);
    fetch(new URL(`./assets/black-pond/cast/${name}.glb`, import.meta.url))
      .then(response => response.ok ? response.arrayBuffer() : Promise.reject(Error(name)))
      .then(async bytes => {
        const parts = [];
        const rig = await shoreRig(gl, bytes, (material, _vao, mesh) => {
          parts.push(strokePart(material, mesh, outline(mesh)));
        });
        if (disposed) return rig.dispose();
        ready.set(name, { rig, ink: bind(parts) });
        onReady?.();
      }, () => {});
  }
  const inks = new Map();
  function mounted(model, names) {
    const worn = [];
    for (const name of names) {
      if (!mounts[name]) continue;
      if (!ready.has(name)) load(name);
      const kit = ready.get(name), raw = kit && model.bone(mounts[name]);
      if (raw) worn.push({ ink: kit.ink, draw: kit.rig.draw, matrix: orientStaff(raw) });
    }
    for (const wrap of model.dress(names)) {
      if (!inks.has(wrap)) inks.set(wrap, bind(wrap.strokes()));
      worn.push({ ink: inks.get(wrap), draw: wrap.draw });
    }
    return worn;
  }
  mounted.dispose = () => {
    disposed = true;
    for (const ink of inks.values()) ink.dispose();
    for (const kit of ready.values()) {
      kit?.rig.dispose();
      kit?.ink.dispose();
    }
  };
  return mounted;
}
