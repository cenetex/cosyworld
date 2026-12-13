"""Small swept sections following an elliptical scalp, in local centimetres."""

from math import cos, pi, sin

import numpy as np
from geometry import rgb


def crown(trim, recipe, tint, rng):
    style = recipe["hair"]
    w, h = recipe["face"][:2]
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
        if layer == 0 and (hidden or pulled or style == "tonsure"):
            continue
        count = 20 if layer else 14
        for i in range(count):
            a = (i + 0.27) * 2 * pi / count
            if style == "tonsure" and sin(a) > 0.15:
                continue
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
