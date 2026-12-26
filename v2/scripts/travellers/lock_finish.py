"""Optional face-framing locks, swept in portrait-local centimetres."""

import numpy as np
from clumps import SKULL, guide, outward, ribbon, seat, taper
from geometry import Trim, rgb
from hair_flow import hair_loose

STEPS = {"wisps": 12, "ringlets": 18, "twists": 14}
COVERED = {
    "straw",
    "helm",
    "crest",
    "scarf",
    "cap",
    "brim",
    "wings",
    "headband",
    "laurel",
    "diadem",
    "crown",
    "veil",
    "serpents",
}


def _strand(trim, path, width, dye, value, sides=4):
    """A dark root, a broad highlight on the bend and a fine tapered tip."""
    t = np.linspace(0, 1, len(path))
    radius = 0.035 + width * np.sin(0.48 + 2.66 * t) ** 0.76
    light = (0.48 + 0.62 * np.sin(np.pi * t)) * value
    # Compress the lightest dyes without clipping individual colour channels.
    peak = dye.max() * light
    light /= 1 + np.maximum(0, peak - 0.62) * 1.25
    color = np.repeat(light, sides)[:, None] * dye
    trim.cord(path, radius, color, n=sides, flat=0.83)


def _vale(trim, dye):
    # Vale's original fringe falls across the left brow. Split the tips over
    # that existing lock, using 128 of the master's remaining 145 triangles.
    t = np.linspace(0, 1, 9)
    arch = np.sin(np.pi * t)
    for i in range(2):
        ray = outward(0.1 - (0.6 + 0.3 * i) * t, 0.66 + (0.42 + 0.06 * i) * t)
        path = [0, 1, -1.2] + ray * (SKULL + 1.5 + 0.8 * arch[:, None])
        _strand(trim, path, 0.42 - i * 0.14, dye, 1.4)


def finish(trim, recipe):
    """Add static hair before the moving tail or braid, preserving its bindings."""
    if not recipe or recipe.get("locks") is None or recipe["hair"] in ("tonsure", "bald"):
        return
    kind = recipe["locks"]
    if kind not in STEPS:
        raise ValueError(f"Unknown lock finish {kind}")
    dye = rgb(recipe["hairColor"])
    if not trim.parts and recipe["hair"] == "tousled" and kind == "wisps":
        _vale(trim, dye)
        return
    loose = hair_loose(trim.parts, len(trim.parts), recipe)
    insert = len(trim.parts) - len(loose)
    locks = Trim()
    w, h = recipe["face"][:2]
    details = set(recipe["details"])
    part = -1 if recipe.get("hairVariant", 0) % 2 else 1
    glasses = "spectacles" in details

    # One soft lock and a finer one ahead of each ear, rooted below hat rims.
    short = recipe["hair"] in ("short", "crop", "coils", "spiky")
    curl, turns = {"wisps": (0.25, 0.8), "ringlets": (0.75, 1.7), "twists": (0.5, 1.2)}[kind]
    curl *= 0.5 if short else 1
    # Glasses push the roots back under the swept hair, clear of the arms.
    back, high = (0.3, 1.72) if glasses else (0, 1.42)
    for sign in (-1, 1):
        hang = (3.2 if short else 6.6) + 0.8 * sign * part
        for i in range(2):
            path, out = guide(
                (sign * (1.12 + back + 0.16 * i), high), (sign * (1.16 + 0.16 * i), high + 0.2),
                lift=0.9, hang=hang * (1 - 0.25 * i), flare=0.8 + 0.5 * i,
                sway=0.4 * sign, curl=curl, turns=turns, phase=0.3 * i, steps=STEPS[kind],
            )
            path = seat(path, np.array([w, h, 1.0]))
            t = np.linspace(0, 1, len(path))
            width = 0.02 + (0.55 if i else 1.05) * taper(t, tip=2.2)
            points, normals, faces = ribbon(path, out, width, 0.5, 5)
            locks.add(points, normals, faces, np.minimum(dye * (1.05 - 0.1 * i), 0.9), "Head")
    trim.parts[insert:insert] = locks.parts
