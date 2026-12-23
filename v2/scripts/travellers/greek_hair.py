"""Beards and brows for the Greek stage, in head-local centimetres."""

from math import cos, pi, sin

import numpy as np
from clumps import CENTRE, SKULL, ease, ribbon, taper
from geometry import rgb, unit


def brows(trim, w, h, tint):
    for sign in (-1, 1):
        path = np.array(
            [
                [0.8, 2.18, 8.78],
                [1.48, 2.39, 9.03],
                [2.5, 2.77, 8.91],
                [3.7, 2.95, 8.5],
                [4.86, 2.79, 7.92],
                [5.58, 2.6, 7.17],
                [6.26, 2.02, 5.97],
            ]
        ) * [sign * w, h, 1]
        trim.cord(path, [0.09, 0.59, 0.75, 0.65, 0.48, 0.33, 0.03], tint * 0.9, n=7)
        trim.cord(
            path + [0, 0.36, 0.19],
            [0.04, 0.25, 0.35, 0.34, 0.21, 0.08, 0.01],
            tint * 1.29,
            n=6,
        )


def beard(trim, recipe, kind):
    """Broad layered clumps grow from the jaw and close to a soft point."""
    w, h, jaw = recipe["face"][:3]
    tint = rgb(recipe["hairColor"])
    # Round, square, pointed or forked, by the man.
    shape = recipe.get("hairVariant", 0) if recipe.get("greek") else 0
    clumps(trim, w, h, jaw, tint, *{
        "shortbeard": (2.0, 0.3, 0), "beard": (5.2, 0.5, 0), "longbeard": (10.5, 0.72, 0),
        "curlybeard": (6.2, 0.4, 0.7),
    }[kind], shape)


def clumps(trim, w, h, jaw, tint, length, close, curl, shape=0):
    t = np.linspace(0, 1, 12)
    arch = np.sin(pi * t)
    # Long beards gather to the chin; the others spread and round the jaw.
    long = length > 8
    bulk, turn, side = (1.1, 0.3, 0.75) if long else (1.3, 0.1, 0.5)
    first = len(trim.parts)

    def edge(sign):
        # The sideburn drops from the hair in front of the ear and turns
        # along the edge of the jaw.
        low = 0.12 * length
        x = np.interp(t, [0, 0.2, 0.4, 0.6, 0.8, 1], [7.2, 7.6, 7.6, 7.1, 6.3, 5.3])
        y = np.interp(t, [0, 1], [2.05, -8.2 - low])
        z = np.interp(t, [0, 0.4, 0.6, 0.8, 1], [2.9, 2.2, 2.3, 3.0, 4.2 + low])
        x = x * (1 + (jaw - 1) * 0.6 * ease(1, -5, y))
        path = np.column_stack([sign * w * x, h * y, z])
        out = np.column_stack([sign + 0 * t, -0.25 * t, 0.25 + 0.3 * t])
        points, normals, faces = ribbon(path, unit(out), 0.02 + 2.0 * taper(t, full=0.42, tip=2.8, root=0.3), 0.38)
        trim.add(points, normals, faces, tint * 0.88, "Head")

    def lock(u, reach, width, proud, shade, sway):
        # Clumps by the ear run forward along the jaw; the chin falls straight.
        slide = u * (1 - turn * abs(u) * t**1.5)
        a = 1.4 * slide * (1 - 0.05 * abs(u))
        x = 7.9 * w * np.sin(a) * (1 + (jaw - 1) * 0.6)
        y = -6.9 + 6.6 * abs(u) ** 2.6
        z = 7.6 * np.cos(a) + 1.4 * abs(slide) - 0.8 * abs(u) ** 3 + proud - 0.7 * (1 - ease(0, 0.2, t))
        fall = (2.4 + 2.6 * abs(u) ** 2 + reach) * t
        wave = 2 * pi * 1.4 * t + 2.6 * u
        path = np.column_stack([
            x * (1 - close * (1 - 0.6 * abs(u)) * t**1.5) + sway * np.sin(2 * pi * t) + curl * t**0.5 * np.sin(wave),
            h * (y - fall),
            z + (0.5 + 0.07 * reach) * arch + 0.5 * abs(u) ** 3 - 1.2 * t**2 + 0.6 * curl * np.cos(wave),
        ])
        # Lay the cheek locks on the skin; only the lower half hangs free.
        ray = (path / [w, h, 1] - CENTRE) / SKULL
        near = np.linalg.norm(ray, axis=1)
        cheek = max(1.1, 1.05 * (1 + 0.6 * (jaw - 1)))
        hold = cheek * ease(0.35, 0.7, abs(u)) * ease(-9, -7, path[:, 1] / h) * ease(0, 0.2, t)
        path = (CENTRE + ray * np.maximum(1, hold / near)[:, None] * SKULL) * [w, h, 1]
        out = unit(np.column_stack([np.sin(a), 0.1 + 0 * a, np.cos(a) + 0.2]))
        size = bulk * width * taper(t, tip=2.0, root=0.4 - 0.32 * ease(0.3, 0.6, abs(u)), full=0.25 + 0.2 * abs(u))
        points, normals, faces = ribbon(path, out, 0.02 + size, 0.5)
        trim.add(points, normals, faces, tint * shade, "Head")

    def fall(u):
        a = abs(u)
        return length * [1 - side * a, 0.88 - 0.35 * side * a, 1.18 - 1.7 * side * a,
                         0.78 + 0.5 * np.sin(pi * min(1, 1.7 * a)) - side * a][shape]

    if length > 2.5:
        close *= [1.1, 0.6, 1.6, 0.4][shape]
    wide = 1.6 + 0.55 * min(1, length / 5)
    # The jaw to the ears, then the chin, then proud locks on top.
    count = 9
    for sign in (-1, 1):
        edge(sign)
    for i in range(1, count - 1):
        u = 2 * i / (count - 1) - 1
        lock(u, fall(u) * (1 + 0.05 * (-1) ** i), wide, 0, 0.86 + 0.05 * (i % 2), 0.3 * (-1) ** i)
    for i in range(5):
        u = (i - 2) / 3.1
        lock(u, 0.9 * fall(u), 0.7 * wide, 0.6, 1.02, -0.4 * (-1) ** i)
    f = np.linspace(0, 1, 12)
    for sign in (-1, 1):
        path = np.column_stack([
            sign * w * (0.15 + 5.1 * f), h * (-4.45 - 0.2 * f - 2.6 * f**2.2 + (0.9 * f**6 if curl else 0)),
            9.35 + 0.5 * np.sin(pi * f) - 1.7 * f**2,
        ])
        out = np.column_stack([sign * 0.6 * f, 0.35 + 0 * f, 1 + 0 * f])
        points, normals, faces = ribbon(path, unit(out), 0.02 + 0.85 * taper(f, tip=1.2, root=0.6), 0.5)
        trim.add(points, normals, faces, tint * 0.95, "Head")
    trim.hair.update(range(first, len(trim.parts)))
