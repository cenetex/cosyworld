"""Optional face-framing locks, swept in portrait-local centimetres."""

import numpy as np
from geometry import Trim, rgb
from hair_flow import hair_loose

STEPS = {"wisps": 9, "ringlets": 16, "twists": 15}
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


def _strand(trim, path, width, dye, value, sides=5):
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
        x = -1.8 + 2.12 * arch - (1.35 + i * 2.35) * t
        y = 8.5 - 5.55 * t + 0.94 * i * t
        z = 8.4 + 2.47 * t + 1.42 * arch
        _strand(trim, np.column_stack([x, y, z]), 0.64 - i * 0.21, dye, 2.15 - i, 4)


def _forelock(trim, dye, w, h, glasses):
    t = np.linspace(0, 1, 10)
    arch = np.sin(np.pi * t)
    for i in range(2):
        x = (-0.55 + (6.47 + 1.59 * i) * t - 1.8 * t**4) * w
        drop = 5.04 if glasses else 5.73
        y = (8.7 - drop * t + 0.58 * i * arch) * h
        z = 6.9 + 3.32 * arch + 2.46 * t - i * 0.35
        _strand(trim, np.column_stack([x, y, z]), 0.94 - 0.43 * i, dye, 1.55 + i)


def finish(trim, recipe):
    """Add static hair before the moving tail or braid, preserving its bindings."""
    if not recipe or recipe.get("locks") is None or recipe["hair"] == "tonsure":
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
    if kind == "wisps" and not details & COVERED:
        _forelock(locks, dye, w * part, h, glasses)

    short = recipe["hair"] in ("short", "crop", "coils")
    t = np.linspace(0, 1, STEPS[kind])
    bend = np.sin(np.pi * t)
    # Keep the root inside the scalp and below hat rims. Stagger the tips,
    # sweeping past the ears and leaving the front of spectacles clear.
    for sign in (-1, 1):
        drop = (6.15 if short else 9.05) + sign * part * 1.04
        x = 5.72 + 2.68 * t + 1.96 * bend
        y = 2.80 - drop * t
        z = 4.72 + 1.63 * bend
        if glasses:
            x += 3.48 * (1 - np.exp(-24 * t)) * (1 - t) ** 1.32
        for i, value in enumerate((2.18, 0.73)):
            if kind == "wisps":
                turn = 6.18 * t + 1.05 * i
                dx = 0.88 * np.sin(turn) + i * 1.49
                dz = 0.95 * np.cos(turn) - i * 1.45
                width = 0.85 - 0.38 * i
            elif kind == "ringlets":
                turn = 14.7 * t + 0.63 * sign * part + i
                dx = 1.04 * np.sin(turn) + 1.34 * i
                dz = 1.21 * np.cos(turn) - 0.78 * i
                width = 0.92 - 0.28 * i
            else:
                turn = 14.6 * t + np.pi * i
                dx = 0.62 * np.sin(turn)
                dz = 0.62 * np.cos(turn)
                width = 0.78
            path = np.column_stack(
                [sign * w * (x + dx * t**0.5), h * (y + i * t), z + dz * t**0.5]
            )
            _strand(locks, path, width, dye, value)
    trim.parts[insert:insert] = locks.parts
