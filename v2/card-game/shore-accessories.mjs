import { fateTraits } from "./rules.mjs";
import { shadeAppearance } from "./player-fate-art.mjs";
import { shoreRig } from "./shore-rig.mjs";
import { strokePart } from "./black-pond/ink/surface-ink.mjs";

const mounts = { blindfold: "Head", "walking-staff": "Hand.R", "mouth-wrap": "Head" };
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
    doomed: has(curses, "death") || !!actor.doom,
    shade: shadeAppearance(world, id) ?? null,
  };
}

export function wornAccessories(id, fates, held) {
  const worn = [];
  if (fates?.blind && id !== "fate-blind") worn.push("blindfold");
  if ((fates?.blind || fates?.exile) && !held && id !== "fate-exile") worn.push("walking-staff");
  if (fates?.mute && id !== "fate-mute") worn.push("mouth-wrap");
  return worn;
}

function outline({ positions }, staff) {
  const best = new Map();
  for (let i = 0; i < positions.length / 3; i++) {
    const x = positions[3 * i], y = positions[3 * i + 1], z = positions[3 * i + 2];
    const bin = staff ? Math.round(10 * y) : Math.round(8 * Math.atan2(x, z) / Math.PI);
    const reach = staff ? x : Math.hypot(x, z) - Math.abs(y) * .2;
    if (!(best.get(bin)?.[1] >= reach)) best.set(bin, [i, reach]);
  }
  const points = [...best].sort(([a], [b]) => a - b).map(([, [i]]) => i);
  if (!staff) points.push(points[0]);
  return [{ kind: "lamp", id: "accessory", points, width: staff ? 2.2 : 1.8, color: "#4a2a22", opacity: .86 }];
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
          parts.push(strokePart(material, mesh, outline(mesh, name === "walking-staff")));
        });
        if (disposed) return rig.dispose();
        ready.set(name, { rig, ink: bind(parts) });
        onReady?.();
      }, () => {});
  }
  function mounted(model, id, fates, held) {
    const worn = [];
    for (const name of wornAccessories(id, fates, held)) {
      if (!ready.has(name)) load(name);
      const raw = ready.get(name) && model.bone(mounts[name]);
      if (raw) worn.push({ ...ready.get(name), matrix: name === "walking-staff" ? orientStaff(raw) : raw });
    }
    return worn;
  }
  mounted.dispose = () => {
    disposed = true;
    for (const kit of ready.values()) {
      kit?.rig.dispose();
      kit?.ink.dispose();
    }
  };
  return mounted;
}
