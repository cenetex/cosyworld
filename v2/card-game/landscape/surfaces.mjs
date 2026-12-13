// Metres, Y up. These are the authored walking surfaces shared with the
// region builders. Run-specific relief stays outside the occupied areas.
export function smoothStep(t) {
  const u = Math.max(0, Math.min(1, t));
  return u * u * (3 - 2 * u);
}

export const station = {
  left: -8.62,
  right: -2.15,
  back: -4.31,
  front: -0.49,
  floor: 0.608,
  step: 0.465,
  toe: -0.046,
};
export const yard = {
  left: -15,
  right: -7.85,
  back: -7.79,
  front: 1.84,
  floor: 0.322,
};

export function bankHeight(z) {
  return 0.32 - 0.21 * smoothStep((z - 4.4) / 2.4);
}

// The soles ease over the two risers while the treads remain level.
export function forestHeight(x, z) {
  const base = bankHeight(z);
  if (x >= station.left && x <= station.right && z >= station.back) {
    const rise = (edge) => smoothStep(0.5 + (edge - z) / 0.16);
    return (
      base +
      (station.step - base) * rise(station.toe) +
      (station.floor - station.step) * rise(station.front)
    );
  }
  if (x >= yard.left && x <= yard.right && z >= yard.back && z <= yard.front)
    return yard.floor;
  return base;
}

export function quayHeight(z) {
  return 0.34 + Math.min(7.6, Math.max(0, -z - 2)) * 0.134;
}
