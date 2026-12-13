"""Small swept sections following an elliptical scalp, in local centimetres."""

from math import cos, pi, sin

import numpy as np
from geometry import rgb


def receding(trim, w, h, tint, rng):
    """Grow two staggered rows around the ears and nape, leaving the dome bare."""
    f = np.linspace(0, 1, 10)
    wave = np.sin(pi * f)
    for layer in range(2):
        for i, a in enumerate(np.linspace(-2.03, 2.03, 16 + layer)):
            side = abs(a) / 2.03
            start = 0.90 + 0.56 * layer + rng.uniform(-0.10, 0.10)
            end = 1.98 + 0.50 * layer - (0.39 + 0.13 * layer) * side**3
            theta = start + (end - start) * f
            azimuth = a + 0.12 * np.sin(f * 6.8 + i) - 0.065 * a * f
            lift = -0.98 + (2.08 + 0.32 * np.sin(f * 7 + i)) * wave
            points = np.column_stack(
                [
                    w * (8.24 + lift) * np.sin(theta) * np.sin(azimuth),
                    h * (0.85 + (9.94 + lift) * np.cos(theta)),
                    -0.82 - (9.45 + lift) * np.sin(theta) * np.cos(azimuth),
                ]
            )
            trim.cord(
                points, 0.06 + 1.85 * wave**0.55, tint * rng.uniform(0.77, 1.34), n=6
            )


def curls(trim, w, h, jaw, tint):
    """Rounded locks turn back under the jaw, with a swept moustache above."""
    f = np.linspace(0, 1, 12)
    wave = np.sin(pi * f)
    for sign in (-1, 1):
        for i in range(9):
            u = (i + 0.43) / 9
            a = u * 1.37
            x = 8.1 * w * sin(a) * (1 + (jaw - 1) * 0.6)
            y = -6.98 + 4.65 * u**2
            z = 7.9 * cos(a) + 1.56 * u
            path = np.column_stack(
                [
                    sign * (x * (1 - 0.32 * f**2) + 0.58 * wave * np.sin(9 * f + i)),
                    h * (y - f * (7.6 + 0.55 * np.cos(i * 4)) + 1.12 * f**6),
                    z + 1.32 * wave + 0.38 * np.cos(11 * f + i) - 4.03 * f**3,
                ]
            )
            trim.cord(
                path,
                0.16 + 1.88 * np.sin(0.31 + 2.8 * f) ** 0.52,
                tint * (0.79 + 0.20 * (i % 4)),
                n=6,
            )
        trim.cord(
            [
                [0, -4.52 * h, 9.13],
                [sign * 1.27 * w, -4.57 * h, 9.48],
                [sign * 2.73 * w, -5.03 * h, 9.18],
                [sign * 3.57 * w, -5.95 * h, 8.87],
                [sign * 4.40 * w, -6.54 * h, 8.51],
                [sign * 5.16 * w, -6.14 * h, 7.89],
            ],
            [0.42, 0.95, 0.92, 0.78, 0.56, 0.06],
            tint * 0.93,
            n=8,
        )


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


def crown(trim, recipe, tint, rng):
    style = recipe["hair"]
    w, h = recipe["face"][:2]
    if style == "tonsure":
        receding(trim, w, h, tint, rng)
        return
    details = recipe["details"]
    hidden = any(
        key in details for key in ("helm", "crest", "cap", "brim", "wings", "scarf")
    )
    pulled = style in ("loose", "plait", "knot", "queue")
    scale = np.array([w, h, 1])
    f = np.linspace(0, 1, 9)
    # The part curves to the temples on tied hair. Shorter curls form two
    # irregular rows. Keep the crown bare for receding hairlines.
    for layer in range(2):
        if layer == 0 and (hidden or pulled):
            continue
        count = 20 if layer else 14
        for i in range(count):
            a = (i + 0.27) * 2 * pi / count
            end = 1.65 - 0.54 * sin(a)
            if pulled:
                theta = end * (0.08 + f * 0.95)
                twist = a + 0.52 * (1 - f) + 0.21 * np.sin(pi * f)
            else:
                theta = end * (layer * 0.53 + f * 0.58)
                twist = a + 0.20 * np.sin(5 * f + i) + 0.26 * f
            points = np.column_stack(
                [
                    9.47 * np.sin(theta) * np.cos(twist),
                    1.82 + 10.55 * np.cos(theta),
                    -1.25 + 10.46 * np.sin(theta) * np.sin(twist),
                ]
            )
            r = 1.6 if style in ("short", "crop") else 2.15
            if style == "tousled":
                points[:, 0] -= f**3 * 3.2
                points[:, 1] += f**3 * 2.2
            if style in ("wave", "tousled"):
                points[:, 1] += rng.uniform(-1.32, 1.15) * f
            points[0] *= 0.80
            trim.cord(
                points * scale,
                0.08 + r * np.sin(0.45 + 2.66 * f) ** 0.65,
                tint * rng.uniform(0.72, 1.36),
                n=5,
                flat=0.87,
            )
    if style == "knot":
        trim.bead([0, 2, -11], [5.8, 5.2, 4.8], tint, n=12)
        for i in range(6):
            a = f * 5.8 + i * 1.05
            trim.cord(
                np.column_stack([5 * np.cos(a), 2 + 4.8 * np.sin(a), -11 - 4 * f]),
                1.18,
                tint * (0.76 + i * 0.10),
                n=5,
            )
    if style == "loose":
        t = np.linspace(0, 1, 13)
        for i in range(15):
            a = pi * (i / 14 - 0.5)
            trim.cord(
                np.column_stack(
                    [
                        sin(a) * (8.5 * w + 3.6 * t) + 1.1 * np.sin(9 * t + i),
                        5 - t * rng.uniform(21, 30),
                        -cos(a) * 11 - 1.6 + 1.4 * np.cos(10 * t + i) - 4.8 * t**2,
                    ]
                ),
                0.11 + 2.28 * np.sin(0.76 + 2.34 * t) ** 0.71,
                tint * rng.uniform(0.67, 1.34),
                n=5,
            )


def beard(trim, recipe, kind):
    """Taper the locks below the animated mouth, following the jaw."""
    w, h, jaw = recipe["face"][:3]
    tint = rgb(recipe["hairColor"])
    if kind == "curlybeard":
        curls(trim, w, h, jaw, tint)
        return
    length = {"shortbeard": 1.6, "beard": 4.5, "longbeard": 9.45}[kind]
    f = np.linspace(0, 1, 8)
    for sign in (-1, 1):
        for i in range(9):
            u = (i + 0.47) / 9
            a = u * 1.37
            x = 8.1 * w * sin(a) * (1 + (jaw - 1) * 0.6)
            y = -7.45 + 5.38 * u**2
            z = 7.92 * cos(a)
            path = np.column_stack(
                [
                    sign * (x * (1 - 0.35 * f**2) + 0.37 * np.sin(8 * f + i)),
                    h * (y - f * (length * (1 - 0.39 * u) + 2.9 + 1.65 * u**2)),
                    z + 0.65 * np.sin(f * pi) - 1.1 * f + 1.72 * u,
                ]
            )
            trim.cord(
                path,
                0.08 + (1.44 + 0.3 * u) * np.sin(0.73 + f * 2.38) ** 0.62,
                tint * (0.72 + 0.14 * (i % 4)),
                n=5,
            )
        trim.cord(
            [
                [0, -4.53 * h, 9.21],
                [sign * 1.53 * w, -4.55 * h, 9.28],
                [sign * 3.02 * w, -5.35 * h, 8.8],
                [sign * 4.05 * w, -6.34 * h, 8.15],
            ],
            [0.25, 0.79, 0.6, 0.09],
            tint * 0.75,
        )
