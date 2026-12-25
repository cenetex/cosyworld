"""Big pointed blades of hair that leave the skull, in head-local centimetres."""

import numpy as np
from clumps import CENTRE, SKULL, ease, outward
from geometry import unit

# Each setting with its default and range. A sweep below zero blows to the
# character's right. The part is the azimuth where the fringe divides.
SETTINGS = {
    "sweep": (0.0, -1, 1),
    "rise": (0.45, -0.5, 1.2),
    "length": (1.0, 0.5, 1.3),
    "part": (0.12, -0.6, 0.6),
    "sway": (1.0, 0, 1.5),
}
# Rows from crown to nape: angle down, first azimuth, blades, width, length, fall.
ROWS = (
    (0.28, 0.35, 6, 3.4, 12.0, 0.0),
    (0.62, 0.80, 7, 3.6, 12.5, 0.1),
    (0.95, 1.00, 8, 3.3, 11.5, 0.45),
    (1.28, 1.32, 7, 2.9, 9.5, 0.95),
    (1.62, 1.85, 5, 2.6, 7.5, 1.7),
)
# Narrow blades break the outline between the big ones.
SLIVERS = ((-0.55, 0.45), (0.75, 0.5), (-1.05, 0.85), (1.25, 0.95))
BLADES = sum(row[2] for row in ROWS) + len(SLIVERS)
STEPS = 11


def settings(recipe):
    given = recipe.get("spikes", {})
    if set(given) - set(SETTINGS):
        raise ValueError(f"Unknown spike setting {sorted(set(given) - set(SETTINGS))}")
    chosen = {}
    for key, (default, low, high) in SETTINGS.items():
        chosen[key] = given.get(key, default)
        if not low <= chosen[key] <= high:
            raise ValueError(f"Spike {key} must lie between {low} and {high}")
    return chosen


def fringe(do, look):
    """Pointed blades fall from the part and frame the eyes."""
    part, long = look["part"], 0.6 + 0.4 * look["length"]
    t = np.linspace(0, 1, STEPS)
    for i, (turn, low, wide, stand) in enumerate(
        ((-0.40, 1.28, 1.6, 1.6), (-0.76, 1.55, 2.0, 1.9), (-1.10, 1.92, 2.0, 1.5),
         (0.36, 1.32, 1.6, 1.7), (0.72, 1.60, 1.9, 1.8), (1.06, 1.92, 1.9, 1.5))
    ):
        tip = np.clip(part + turn, -1.12, 1.12)
        theta = part + 0.08 * np.sign(turn) + (tip - part) * t**0.8
        ray = outward(theta, 0.42 + (low * long - 0.42) * t)
        path = CENTRE + ray * (SKULL + (0.7 + stand * np.sin(0.8 * np.pi * t))[:, None])
        do.lay(path, ray, wide, 1 + 0.05 * (i % 2), 0.45, 6, 1.5, 0.6)


def blade(do, look, theta, phi, width, length, fall, shade):
    ray = outward(theta, phi)
    # The far side is only ruffled by the sweep, so no blade crosses the crown.
    lean = look["sweep"] * (0.3 if ray[0] * look["sweep"] < 0 else 1)
    away = 0.22 * np.sign(np.sin(theta - look["part"])) * (1 - abs(look["sweep"])) * ease(0.9, 0.2, phi)
    aim = unit(ray * [0.75, 0.4, 0.7] + [1.2 * lean + away, look["rise"] - fall, -0.3])
    if ray[2] > 0:
        aim = unit(aim * [1, 1, 0.3])
    reach = look["length"] * length * (1 + 0.35 * ray[0] * look["sweep"])
    # Bend once, in the plane of the root and the aim, so no blade can twist.
    across = np.cross(aim, ray)
    lying = np.linalg.norm(across)
    across = unit(across + (1 - ease(0.05, 0.35, lying)) * np.cross(aim, [0, 0.3, -1]))
    toward = unit(aim - ray * (aim @ ray) + 1e-6)
    turn = 0.95 * lying
    knee = unit(np.cos(turn) * ray + np.sin(turn) * toward)
    root = CENTRE + ray * (SKULL - 0.6)
    bend = CENTRE + knee * (SKULL + 2.2)
    tip = bend + reach * aim
    droop = np.array([0.12 * lean, -0.24 if fall or lying > 0.5 else -0.1, 0])
    t = np.linspace(0, 1, STEPS)[:, None]
    path = (1 - t) ** 2 * root + 2 * t * (1 - t) * bend + t**2 * tip + t**2.5 * reach * droop
    out = np.cross(across, unit(np.gradient(path, axis=0)))
    out *= np.sign((out @ ray).sum() + 1e-9)
    do.lay(path, out, 1.12 * width * (0.5 + 0.5 * look["length"]), shade, 0.42, 6, 1.6, 0.45)


def spikes(do, look):
    """The free blades come last so that they can be bound to their springs."""
    for row, (phi, first, count, width, length, fall) in enumerate(ROWS):
        for i in range(count):
            theta = first + (2 * np.pi - 2 * first) * i / (count - 1)
            blade(do, look, theta + do.rng.uniform(-0.1, 0.1), phi + 0.1 * (i % 2 - 0.5), do.near(width, 0.08),
                  do.near(length, 0.14), fall, 0.94 + 0.06 * ((i + row) % 3))
    for theta, phi in SLIVERS:
        blade(do, look, theta, phi, 1.4, 11, 0.2, 1.06)


def bundle(path):
    """Name the spring that carries a blade, by where its tip points."""
    x, _, z = path[-1]
    if z < -13 and abs(x) < 9:
        return "Spikes.Back"
    return "Spikes.L" if x > 0 else "Spikes.R"
