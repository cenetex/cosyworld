const wave = (t, every, length, shift = 0) => {
  const at = (t + shift) % every;
  return at < length ? Math.sin(at / length * Math.PI) : 0;
};

export const limbNames = ["head", "tail", "ring", "eyes", "earLeft", "earRight", "mouth", "jaw", "arms", "fore", "hind"];
export const limbOf = Object.fromEntries(limbNames.map((name, i) => [name, i + 1]));

export function stir(life, time, out, { still = false, talk = false, act = null } = {}) {
  const t = still ? 0 : time + (life.shift ?? 0), move = still ? 0 : 1;
  out.fill(0);
  const joint = (name, turn, squash = 1) => {
    const pivot = life.joints[name], i = 8 * (limbOf[name] - 1);
    if (pivot) for (const [k, v] of pivot.entries()) out[i + k] = v;
    turn.forEach((v, k) => { out[i + 4 + k] = v; });
    out[i + 7] = squash;
  };
  const [nod, look, tilt] = life.head ?? [0, 0, 0];
  const slow = life.asleep ? 0.3 : 1;
  joint("head", [
    nod + (act?.nod ?? 0) + move * slow * 0.022 * Math.sin(t * 1.1) + (talk ? 0.035 * Math.sin(t * 7.3) : 0),
    look + (act?.look ?? 0) + move * slow * 0.05 * Math.sin(t * 0.37),
    tilt + (act?.tilt ?? 0) + move * slow * 0.024 * Math.sin(t * 0.53 + 1),
  ]);
  joint("tail", [t * (life.pace ?? 1.3) * (life.asleep ? 0.4 : 1), move * slow * (life.sway ?? 0.2) + (act?.wag ?? 0), move * slow * (life.sway ?? 0.2) + (act?.wag ?? 0)]);
  joint("ring", [0, t * (life.orbit ?? 0) + (act?.gust ?? 0), 0]);
  joint("eyes", [0, 0, 0], 1 - 0.93 * Math.max(wave(t, 4.7, 0.19), wave(t, 13.1, 0.17, 6.2)));
  const flick = (shift) => 0.28 * wave(t, 6.1, 0.34, shift) + 0.18 * wave(t, 9.7, 0.7, shift * 2);
  joint("earLeft", [act?.ears ?? 0, -flick(0), 0.5 * flick(0)]);
  joint("earRight", [act?.ears ?? 0, flick(2.9), -0.5 * flick(2.9)]);
  joint("mouth", [0, 0, 0], talk ? 0.35 + 0.65 * Math.abs(Math.sin(t * 8.1) * Math.cos(t * 3.1)) : life.gape ?? 0);
  for (const name of ["jaw", "arms", "fore", "hind"]) joint(name, [act?.[name] ?? 0, 0, 0]);
  return move * (life.hover ?? 0) * Math.sin(t * 1.25);
}
