"""Build locks from crown-to-hairline guides in head-local centimetres."""

from math import cos, pi, sin

import numpy as np
from geometry import rgb, unit


def sweep(trim, recipe):
    if not recipe.get("stageSculpt"):
        return trim.cord
    width, height = recipe["face"][:2]
    center = np.array([0, 1.6 * height, -0.3])
    scalp = np.array([7.25 * width, 8.5 * height, 8.35])
    covered = {"straw", "helm", "crest", "cap", "brim", "wings", "scarf", "veil"}
    lift = recipe["hair"] != "tonsure" and not covered.intersection(recipe["details"])

    def cord(path, radius, color, n=6, flat=1):
        t = np.linspace(0, 1, len(path))
        root = path[0] - center
        depth = np.linalg.norm(root / scalp)
        guide = path - np.outer((1 - t) ** 7, root * (1 - 1 / max(1, depth)))
        if lift:
            crown = np.clip((path[:, 1] / height - 1) / 9, 0, 1)
            arc = np.sin(np.pi * t) ** 2 * crown
            guide += arc[:, None] * (0.8 * unit(path - center) - [0, 0, 0.45])
        trim.cord(guide, radius * (1 - 0.84 * t**5), color, n=n, flat=flat)

    return cord


def crop(cord, shape, tint, rng, coils):
    # Sweep overlapping crescent-shaped locks across the cap. A higher crown
    # and silver temple curls distinguish the coils from the close crop.
    w, h = shape
    count = 59 if coils else 68
    t = np.linspace(0, 1, 10 if coils else 8)
    for i in range(count):
        a = i * 2.39996
        u = (i + 0.5) / count
        theta = np.arccos(1 - u * (1.29 - 0.61 * sin(a)))
        outward = np.array([sin(theta) * cos(a), cos(theta), sin(theta) * sin(a)])
        side = np.array([-sin(a), 0, cos(a)])
        down = np.cross(outward, side)
        radius = 2.25 if coils else 2.0
        r = radius * rng.uniform(0.84, 1.2) * (1 - 0.18 * u)
        phase = (t - 0.4) * (3.25 if coils else 2.65) + 0.85 * sin(i * 2.9)
        bend = np.sin(pi * t)
        spiral = np.outer(np.sin(phase), side) - np.outer(np.cos(phase), down)
        lift = (2.23 if coils else 1.68) * bend - 0.68
        arc = np.outer(lift, outward) + spiral * r + np.outer(t - 0.5, down) * r
        center = [0, 1.75, -1.27] + outward * [9.3, 10.95, 10.2]
        path = (center + arc) * [w, h, 1]
        silver = coils and ((u > 0.68 and sin(a) < 0.5) or i % 11 == 0)
        color = rgb("98837a") if silver else tint
        cord(
            path,
            0.12 + r * (1.19 if coils else 1.02) * np.sin(0.51 + 2.62 * t) ** 0.72,
            color * rng.uniform(0.83, 1.23),
            n=5,
            flat=0.82,
        )


def comb(cord, shape, tint, rng, style):
    """A side part opens around the brow, sweeping towards the nape."""
    w, h = shape
    bob = style == "bob"
    t = np.linspace(0, 1, 12 if bob else 10)
    arch = np.sin(t * pi)
    count = 10 if bob else 15
    for sign in (-1, 1):
        for i in range(count):
            a = (i + 0.4) / count * pi
            if bob and i < 2:
                continue
            # A crown part, temple sheets, then an inward curl at the jaw.
            s = np.sin(1.73 * t)
            length = (
                (1.6 + 0.62 * (1 - cos(a)) + 0.13 * sin(i * 1.79))
                if bob
                else (1.14 + 1.42 * t)
            )
            v = t * length
            x = 2.3 * (1 - s) + sign * sin(a) * np.sin(v) * (11.6 if bob else 10.2)
            z = -1.4 + 10.5 * np.sin(v) * cos(a)
            y = 1.8 + 11.15 * np.cos(v)
            if bob:
                x += sign * (
                    arch + 2.36 * np.sin(t * 5 + i * 0.47) * t**2 + 2.15 * t**3
                )
                y -= (1 - abs(cos(a))) * 1.26 * t**3
            else:
                # Draw the sides back into the tie, keeping glasses uncovered.
                z -= (6.5 * t**2) * (1 + cos(a))
                y += 1.82 * arch * max(cos(a), 0) - 1.3 * t * cos(a)
            ridge = 1.06 if i % 3 == 1 else 0.98
            path = np.column_stack([x * w, y * h, z]) * ridge
            cord(
                path,
                0.12 + (2.36 if bob else 1.4) * (1.1 if i % 3 == 1 else 0.86) * np.sin(0.28 + 2.84 * t) ** 0.54,
                tint * rng.uniform(0.76, 1.23),
                n=6 if bob else 5,
                flat=0.82,
            )

    # Sweep the forelock from an offset part to the outer temple.
    part = 1.8 if bob else -4.05
    for sign in (-1, 1):
        spread = 1 if part * sign < 0 else 0.39
        for i in range(6):
            x = part * (1 - t) + sign * (10.15 * t + 0.36 * i + 1.33 * arch)
            y = (
                8.4
                + 0.24 * i
                - t * (7.15 if bob else 7.5)
                + 0.96 * (i - 1) * arch * spread
            )
            z = 7.3 + 3.2 * arch - 4.96 * t**3 - 0.32 * i - 0.62 * (1 - t) ** 4
            if bob:
                x -= sign * np.sin(6.3 * t) * spread
                y -= np.sin(6 * t) * spread + t**4 * (1.54 - i * 0.52)
            else:
                x -= sign * (1.12 * spread * arch)
                z -= 0.6 * arch * (i * 0.63)
                y += (
                    spread * 0.98 * np.sin(3.9 * t)
                    + 0.48 * i * t
                    - (1 - spread) * 1.92 * t
                )
            path = np.column_stack([x * w, y * h, z - (1 - spread) * 2.32])
            cord(
                path,
                0.07 + (1.26 + (i % 3) * 0.41) * np.sin(0.44 + 2.69 * t) ** 0.78,
                tint * rng.uniform(0.78, 1.24),
                n=5,
                flat=0.68,
            )


def under_brim(cord, shape, tint):
    """Low scalloped fringe clears the brim, eyes and temples."""
    w, h = shape
    t = np.linspace(0, 1, 9)
    for sign in [-1, 1]:
        for i in range(5):
            x = sign * (0.2 + 8.8 * t + i * 0.24)
            y = 6.8 - 3.6 * t - np.sin(t * pi) * (1.47 - i * 0.5)
            z = 8.9 - 5.5 * t**2 - i * 0.45
            cord(
                np.column_stack([x * w, y * h, z]),
                0.12 + np.sin(0.84 + 2.29 * t),
                tint * (0.81 + i * 0.07),
                n=5,
            )


def curls(cord, shape, tint, rng, ringlets):
    # Long vertical spirals at the temples for Mara. Short, wind-swept
    # tufts in a common direction for Tavi, with two lifted foreground tips.
    w, h = shape
    f = np.linspace(0, 1, 12)
    count = 34 if ringlets else 33
    for i in range(count):
        t = i * 2.39996
        u = (i + 0.5) / count
        a = np.arccos(1 - u * (1.33 - 0.69 * sin(t)))
        x = 9 * sin(a) * cos(t)
        y = 1 + 10.6 * cos(a)
        z = 9.9 * sin(a) * sin(t) - 1.3
        length = rng.uniform(6, 12) if ringlets else rng.uniform(4, 9)
        if z > 3 and abs(x) < 6.6:
            length = min(length, max(2, y - 1.4))
        radius = rng.uniform(1.35, 2.46)
        curl = f * (8.6 if ringlets else 4.65) + t
        direction = 0 if ringlets else -3.8 * f**2
        path = np.column_stack(
            [
                x * (0.8 + 0.58 * f) + radius * np.sin(curl) + direction,
                y + 2.56 - f * length + (0 if ringlets else 3.2 * f**4),
                z * (0.9 + 0.46 * f) + radius * np.cos(curl),
            ]
        )
        path[0] *= 0.80
        cord(
            path * [w, h, 1],
            0.07 + 1.88 * np.sin(0.65 + 2.48 * f) ** 0.75,
            tint * rng.uniform(0.67, 1.35),
            n=5,
            flat=0.88,
        )
    for i in range(8):
        t = i * pi / 4
        if ringlets:
            turn = f * 12 + i
            x = (6.4 + i * 0.52 + f * 3.3 + np.sin(turn) * 1.19) * (-1) ** i
            y = 8 - f * (8 + i * 1.38)
            z = 7 - i * 0.96 + 1.7 * np.cos(turn)
        else:
            x = 5 * cos(t) - f * (11 + 3 * cos(t)) + 0.8 * np.cos(5 * f + t)
            y = (
                7.95
                + 3.1 * sin(t)
                + f * (1.05 + 1.4 * sin(t))
                + 1.08 * np.sin(6 * f + t)
            )
            z = 4 + 4 * cos(t) + f * 1.7
        x[0] *= 0.71
        y[0] *= 0.72
        z[0] *= 0.64
        cord(
            np.column_stack([x * w, y * h, z]),
            0.04 + (1.28 if ringlets else 1.85) * (1 - f),
            tint * rng.uniform(0.73, 1.44),
            n=5,
        )
