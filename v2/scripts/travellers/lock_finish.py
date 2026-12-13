"""Optional face-framing locks, swept in portrait-local centimetres."""

import numpy as np
from geometry import Trim, rgb
from hair_flow import hair_loose


def _strand(trim, path, width, dye, value):
    """A dark root, a broad highlight on the bend and a fine tapered tip."""
    t = np.linspace(0, 1, len(path))
    radius = 0.035 + width * np.sin(0.48 + 2.66 * t) ** 0.76
    light = (0.48 + 0.62 * np.sin(np.pi * t)) * value
    # Compress the lightest dyes without clipping individual colour channels.
    peak = dye.max() * light
    light /= 1 + np.maximum(0, peak - 0.62) * 1.25
    color = np.repeat(light, 5)[:, None] * dye
    trim.cord(path, radius, color, n=5, flat=0.83)


def finish(trim, recipe):
    """Add static hair before the moving tail or braid, preserving its bindings."""
    if not recipe or recipe.get("locks") is None or recipe["hair"] == "tonsure":
        return
    kind = recipe["locks"]
    if kind not in ("wisps", "ringlets", "twists"):
        raise ValueError(f"Unknown lock finish {kind}")
    loose = hair_loose(trim.parts, len(trim.parts), recipe)
    insert = len(trim.parts) - len(loose)
    locks = Trim()
    w, h = recipe["face"][:2]
    details = set(recipe["details"])
    dye = rgb(recipe["hairColor"])
    short = recipe["hair"] in ("short", "crop", "coils")
    part = -1 if recipe.get("hairVariant", 0) % 2 else 1
    for sign in (-1, 1):
        # Stagger the ends and leave room behind the glasses and above earrings.
        drop = (6.6 if short else 9.2) + sign * part * 0.76
        t = np.linspace(0, 1, {"wisps": 9, "ringlets": 16, "twists": 15}[kind])
        bend = np.sin(np.pi * t)
        x = 5.84 + 3.23 * t + 1.45 * bend
        y = 3.05 - drop * t
        z = 4.88 + 1.45 * bend
        if "spectacles" in details:
            x += 1.8 * bend
        for i, value in enumerate((1.72, 0.88)):
            if kind == "wisps":
                turn = 6.1 * t + 1.25 * i
                dx = 1.14 * np.sin(turn) + i * 0.95
                dz = 0.90 * np.cos(turn) - i * 1.25
                width = 0.96 - 0.34 * i
            elif kind == "ringlets":
                turn = 11.6 * t + 1.65 * i
                dx = 1.17 * np.sin(turn) + 1.66 * i
                dz = 1.20 * np.cos(turn) - 0.85 * i
                width = 1.07 - 0.29 * i
            else:
                turn = 14.6 * t + np.pi * i
                dx = 0.72 * np.sin(turn)
                dz = 0.72 * np.cos(turn)
                width = 0.87
            path = np.column_stack(
                [sign * w * (x + dx * t**0.5), h * (y + i * t), z + dz * t**0.5]
            )
            _strand(locks, path, width, dye, value)
    trim.parts[insert:insert] = locks.parts
