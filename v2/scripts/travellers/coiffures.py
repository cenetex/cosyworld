"""Greek haircuts and dressed hair, in head-local centimetres."""

import numpy as np
from clumps import CENTRE, SKULL, ease, edge, lay_cap, outward, surface, trim_line
from geometry import rings, unit


def turned(theta):
    return (np.asarray(theta) + np.pi) % (2 * np.pi) - np.pi


def rim(theta):
    return trim_line(turned(theta))


def sides(do, *, width=1.7, lift=0.12, front=0.92, wave=0.0, burns=True, rows=2):
    """Short locks laid flat from the temples round the back, clear of the ear."""
    for row, (gap, shade, count) in enumerate(((0.62, 0.84, 8), (0.95, 0.92, 8))[:rows]):
        for sign in (-1, 1):
            for i in range(count):
                theta = front + (np.pi - front) * (i + 0.5 * row) / (count - 0.5)
                down = rim(theta) - 0.34 * row
                base = surface(theta, down - 0.45 * gap, do.loft) + 0.1 + 0.25 * row
                do.add((sign * (theta - 0.16), max(0.3, down - gap)), (sign * (theta + 0.1), down), do.near(width),
                       shade + 0.06 * (i % 2), lift=lift, base=base, flick=-0.7 * ease(1.6, 2.2, theta), root_width=0.3, thick=0.34, tail=2.6,
                       curl=wave, phase=1.7 * i, turns=1, steps=6, sides=5)
    if burns:
        for sign in (-1, 1):
            do.add((sign * 0.9, 1.08), (sign * 1.03, 1.80), 0.95, 0.9, root_width=0.25, base=-0.1, lift=0.1, thick=0.3,
                   tail=1.6, steps=8, sides=5)


def crown_curls(do, count, *, size, width, lift, side=1.3, back=1.5, front=0.05, steps=10):
    """Snail curls over the top, packed so no scalp shows between them."""
    def low(theta):
        a = abs(turned(theta))
        return np.interp(a, [0, 0.45, 0.75, 1.1, 1.6, 2.4], [0.92 - front, 0.95 - front, 1.02, side, side, back])

    for i in range(count):
        theta = float(turned(2.39996 * i))
        phi = np.arccos(1 - (1 - np.cos(low(theta))) * (i + 0.5) / count)
        do.snail(theta, phi, (-1) ** (i // 2), width=width, size=size, lift=lift * (1 - 0.35 * phi), steps=steps)


def cropped(do, lift):
    """Close sides under a loose, curly top that falls onto the brow."""
    sides(do)
    crown_curls(do, 30, size=1.95, width=1.85, lift=0.6 * lift, steps=8)
    for i, (theta, low, hand) in enumerate(((-0.62, 1.16, 1), (-0.3, 1.12, -1), (0.02, 1.05, 1), (0.36, 1.13, 1), (0.68, 1.18, -1))):
        do.add((0.8 * theta + 0.1 * hand, 0.66), (theta, low), 1.35, 1.0 + 0.05 * (i % 2), thick=0.55, tail=2.6, base=0.7,
               lift=0.9 * lift, bow=0.12 * hand, curl=0.35, turns=1, phase=1.9 * i, flick=0.5, steps=10)
    flowing(do, lift, 0.35)


def tight(do, lift):
    """Small round curls over the whole head, trimmed clear of the ears."""
    sides(do, lift=0.05, width=1.2, rows=1)
    count = 48
    for i, (theta, phi) in enumerate(do.scatter(count, lambda a: rim(a) - 0.12)):
        do.snail(theta, phi, 1 if i % 3 else -1, width=1.9, size=1.85, lift=0.35 * lift, steps=7)
    do.fill(lambda a: rim(a) - 0.12 + 0.07 * (abs(a) < 0.9), lambda a, b, i: do.snail(a, b, (-1) ** i, width=1.6, size=1.4, lift=0.2 * lift, steps=6))


def flowing(do, lift, wave=0.2, *, low=None, most=16):
    """Fill bare scalp with locks that follow the sweep to the nape."""
    def draw(a, b, i):
        side = 1 if a > 0 else -1
        do.add((a - 0.42 * side, max(0.15, b - 0.2)), (a + 0.42 * side, b + 0.22), do.near(1.9, 0.08), 0.92 + 0.07 * (i % 2), lift=0.3 * lift,
               base=float(surface(a, b, do.loft)) + 0.25, root_width=0.4, tail=2.6, curl=wave, phase=i, steps=8, sides=5)

    do.fill(low or (lambda a: rim(a) - 0.12), draw, most=most)


def roots(do, part, lift, *, count=9, line=edge, long=0.5):
    """Short locks that lift straight off the hairline and hide the cap's rim."""
    for i in range(count):
        a = part + 1.05 * (2 * i / (count - 1) - 1) * (1 - 0.1 * abs(part))
        side = np.sign(a - part + 0.01)
        do.add((a, line(a) + 0.03), (a + 0.3 * side, line(a) - long), do.near(1.9, 0.08), 0.96 + 0.06 * (i % 2), lift=0.35 * lift,
               base=0.75 * lift + 0.15, root_width=0.8, tail=3, steps=7, sides=5)


def flanks(do, lift, *, count=5):
    """Locks over the ear that follow the sweep from the temple to the nape."""
    for sign in (-1, 1):
        for i in range(count):
            f = i / (count - 1)
            do.add((sign * (0.95 + 0.35 * f), 1.2 - 0.62 * f), (sign * (2.0 + 0.55 * f), 1.72 - 0.3 * f), do.near(2.0, 0.08), 0.9 + 0.07 * (i % 2),
                   lift=0.35 * lift, base=do.loft * 0.9 + 0.1, settle=0.3, root_width=0.4, tail=3.2, curl=0.2, phase=i, steps=9, sides=5)


def swept(do, lift, part):
    """Long waves drawn off the forehead and over the crown."""
    sides(do, width=1.8)
    for row, (count, start, width, base, shade) in enumerate(((7, 0.0, 2.1, 1.0, 1.0), (6, 0.28, 1.9, 1.35, 1.04))):
        for i in range(count):
            a = part + 1.02 * (2 * i / (count - 1) - 1) * (1 - 0.2 * row)
            a = np.clip(a, -1.05, 1.05)
            tip = np.pi - (1.5 - 0.7 * abs(a)) * np.sign(a - part + 0.01) if abs(a) > 0.4 else np.pi - 0.6 * (a - part)
            tip = np.sign(a - part + 0.01) * (2.0 + 0.9 * (1 - abs(a)))
            do.add((a, edge(a) - 0.02 - start), (tip, 1.62 - 0.12 * row + 0.1 * (i % 2)), do.near(width, 0.08), shade + 0.05 * (i % 2),
                   lift=(1.0 - 0.45 * abs(a)) * lift, base=base * lift, settle=1.1, root_width=0.35, tail=3.4, back=True,
                   curl=0.42, turns=1.5, phase=0.9 * i + row, steps=13)
    # Fine strands ride the big waves.
    for i in range(5):
        a = part + 0.8 * (2 * i / 4 - 1)
        do.add((a, edge(a) - 0.12), (np.sign(a - part + 0.01) * (2.2 + 0.5 * (1 - abs(a))), 1.35), 0.6, 1.12, lift=0.8 * lift,
               base=0.9 * lift, settle=1.1, root_width=0.3, back=True, curl=0.42, turns=1.5, phase=0.9 * i, steps=12, sides=4)
    roots(do, part, lift)
    flanks(do, lift, count=4)
    flowing(do, lift)


def fringed(do, lift):
    """Straight locks brushed forward from the crown to a short, soft fringe."""
    sides(do)
    for row, (count, start, low, width, base) in enumerate(((9, 0.35, 1.32, 2.0, 0.3), (8, 0.25, 1.05, 1.9, 0.75))):
        for i in range(count):
            theta = float(turned(np.pi / count + 2 * np.pi * i / count + 0.35 * row))
            down = min(low, rim(theta) + (0.16 if abs(theta) < 0.75 else -0.12)) if row == 0 else low * (0.86 if abs(theta) < 0.8 else 1)
            do.add((theta + 0.35, start), (theta, down), do.near(width, 0.08), 0.95 + 0.07 * row + 0.05 * (i % 2),
                   lift=0.7 * lift, base=base * lift, settle=1.1, flick=0.25, bow=0.12, root_width=0.3, tail=2.8, steps=10)
    for i, (theta, low) in enumerate(((-0.7, 1.22), (-0.42, 1.17), (-0.12, 1.13), (0.2, 1.16), (0.5, 1.15), (0.76, 1.24))):
        do.add((0.75 * theta + 0.12, 0.45), (theta, low), 1.25, 1.02 + 0.05 * (i % 2), lift=0.9 * lift, base=0.6 * lift, settle=1.1, bow=0.1,
               flick=0.35, tail=2.4, root_width=0.4, steps=10)
    flowing(do, lift, 0.1, most=10)


def curtained(do, lift, part):
    """Ear-length waves that fall from a parting and tuck behind the ears."""
    sides(do, burns=False, width=1.8)
    for sign in (-1, 1):
        for i in range(6):
            f = i / 5
            root = (part + 0.04 * sign, 0.84 - 0.62 * f)
            tip = (sign * (1.05 + 1.75 * f), 1.5 + 0.72 * ease(0.3, 0.7, f) + 0.06 * (i % 2))
            do.add(root, tip, do.near(2.1, 0.08), 0.94 + 0.05 * (i % 2), lift=1.15 * lift, base=0.45 * lift, settle=1.1, bow=-0.12 * sign * (1 - f),
                   flick=0.5 - 0.3 * f, curl=0.45, turns=1.4, phase=1.1 * i, root_width=0.3, steps=13)
        for i in range(3):
            f = i / 2
            do.add((part + 0.05 * sign, 0.72 - 0.4 * f), (sign * (1.0 + 1.1 * f), 1.4 + 0.3 * f), 0.75, 1.08, lift=1.7 * lift,
                   base=0.6 * lift, settle=1.1, bow=-0.2 * sign * (1 - f), flick=0.9, curl=0.5, turns=1.5, phase=2.3 * i, steps=12, sides=5)
    do.add((part - 0.5, 0.2), (np.pi, 1.5), 2.2, 1.0, lift=0.9 * lift, base=0.4 * lift, settle=1.1, root_width=0.3, curl=0.3, steps=11)


def thinning(do, lift):
    """An older man's fine hair, combed back from high temples."""
    sides(do, lift=0.3)
    for row in range(2):
        for i in range(6):
            a = 0.62 * (2 * i / 5 - 1) * (1 - 0.25 * row)
            do.add((a, receded(a) - 0.02 - 0.3 * row), (np.sign(a) * (2.0 + 0.8 * (1 - abs(a))), 1.5 - 0.1 * (i % 2)),
                   do.near(1.7 - 0.5 * row, 0.08), 0.98 + 0.08 * row, lift=0.3 * lift, base=(0.25 + 0.35 * row) * lift, settle=1.1, root_width=0.3,
                   tail=3, curl=0.2, turns=1.3, phase=i, steps=11, sides=5)
    do.add((0.05, receded(0) - 0.03), (np.pi, 1.4), 1.9, 1.04, lift=0.4 * lift, base=0.5 * lift, settle=1.1, root_width=0.4, steps=11)
    for sign in (-1, 1):
        for i in range(2):
            do.add((sign * (0.98 + 0.1 * i), 1.0 - 0.2 * i), (sign * (1.95 + 0.2 * i), 1.5 - 0.15 * i), 1.6, 0.95 + 0.05 * i, lift=0.7 * lift,
                   base=0.1, settle=1.1, flick=0.7, root_width=0.25, curl=0.25, steps=10)
    flowing(do, lift, low=lambda a: np.minimum(rim(a), receded(turned(a))) - 0.12)


def close(do, lift):
    """An old man's short cut: flat on top, clipped at the sides, high at the temples."""
    sides(do, lift=0.05, width=1.5, burns=False)

    def low(theta):
        return np.minimum(rim(theta) - 0.1, receded(turned(theta)) - 0.06)

    def angles(ray):
        return np.arctan2(ray[0], ray[2]), np.arctan2(np.hypot(ray[0], ray[2]), ray[1])

    def lock(theta, phi, i):
        # The top is brushed back; the sides fall back and down.
        middle = outward(theta, phi)
        flow = np.array([0.25 * np.sin(2.4 * i), 0, -1]) - [0, 1.3 * ease(0.75, 1.25, phi), 0]
        along = unit(flow - middle * (middle @ flow))
        do.add(angles(unit(middle - 0.17 * along)), angles(unit(middle + 0.24 * along)), do.near(1.45, 0.1), 0.95 + 0.05 * (i % 3), thick=0.34,
               lift=0.15 * lift, base=float(surface(theta, phi, do.loft)) + 0.12, root_width=0.45, tail=2.6, steps=6, sides=5)

    for i, (theta, phi) in enumerate(do.scatter(58, low)):
        lock(theta, phi, i)
    do.fill(low, lock, most=16)


def receded(theta):
    """The hairline of a thinning head: high temples and a middle peak."""
    a = np.abs(theta)
    return edge(theta) - 0.12 - 0.26 * np.exp(-((a - 0.62) / 0.22) ** 2)


def recede(q):
    """Draw the scalp cap back to the thinning hairline."""
    x, y, z = ((q - CENTRE) / SKULL).T
    theta, phi = np.arctan2(x, z), np.arctan2(np.hypot(x, z), y)
    t = phi / edge(theta)
    phi = phi * receded(theta) / edge(theta)
    return lay_cap(theta, phi, ease(1, 0.75, t))[0]


def clubbed(do, lift, tint):
    """Long hair drawn back over the ears and bound short at the nape."""
    target = (np.pi, 2.0)
    do.comb(target, part=0.15, lift=0.6 * lift, rows=5, nape=5)
    knot(do, [0, -4.2, -10.6], [2.6, 2.4, 2.3], petals=4, tint=tint)
    # The bound ends roll under into one soft, round club.
    do.trim.bead([0, -7.6 * do.scale[1], -11.0], [2.3, 2.5, 1.9], 0.8 * tint, n=10)
    for i in range(6):
        a = 2 * np.pi * i / 6
        t = np.linspace(0, 1, 10)
        ring = 0.35 + 2.4 * np.sin(np.pi * (0.12 + 0.88 * t)) ** 0.8
        path = np.column_stack([ring * np.sin(a), (-5.0 - 5.4 * t) * do.scale[1], -11.0 - 0.85 * ring * np.cos(a)])
        out = np.tile([np.sin(a), 0, -np.cos(a)], (10, 1))
        do.trim.add(*do.spread(path, out, 1.35 * np.sin(np.pi * (0.2 + 0.72 * t)) ** 0.6, 0.45), tint * (0.94 + 0.07 * (i % 2)), "Head")


def knot(do, centre, radii, *, petals=6, tint, turn=2.0, axis=(0, 0.1, -1)):
    """Hair coiled round itself: broad petals spiral over a round core."""
    centre, radii = np.array(centre, float) * [1, do.scale[1], 1], np.array(radii, float)
    do.trim.bead(centre, 0.96 * radii, 0.8 * tint, n=12)
    pole = unit(np.array(axis, float))
    x = unit(np.cross([0, 1, 0] if abs(pole[1]) < 0.9 else [0, 0, 1], pole))
    y = np.cross(pole, x)
    t = np.linspace(0, 1, 12)
    for i in range(petals):
        down = 2.1 - 1.95 * t
        a = 2 * np.pi * i / petals + turn * t
        ray = np.outer(np.cos(down), pole) + (np.sin(down) * np.cos(a))[:, None] * x + (np.sin(down) * np.sin(a))[:, None] * y
        path = centre + ray * radii * (0.93 + 0.08 * np.sin(np.pi * t))[:, None]
        width = 2 * np.pi / petals * radii.mean() * 0.74
        points = do.spread(path, ray, width * (0.25 + 0.75 * np.sin(np.pi * np.minimum(1, 0.25 + 0.75 * t)) ** 0.7), 0.4)
        do.trim.add(*points, tint * (0.94 + 0.07 * (i % 2)), "Head")


def tendrils(do, lift, *, reach=4.5, curl=0.45, near=0.9):
    """Soft locks that slip out in front of the ears."""
    for sign in (-1, 1):
        for i, (hang, width) in enumerate(((reach, 0.8), (0.55 * reach, 0.5))):
            do.add((sign * (near + 0.1 * i), 1.0), (sign * (1.1 + 0.1 * i), 1.62), width, 1.05 - 0.08 * i, lift=0.8 * lift, base=0.2, hang=hang, flare=0.5 + 0.3 * i,
                   curl=curl, turns=1.4, phase=(sign > 0), tail=2, steps=13, sides=5)


def draped(do, target, lift, *, part=0.0, rows=5, wave=0.35, low=1.42, width=2.1, tuck=0.0):
    """Waves that leave a centre parting, dip over the temples and tuck back."""
    for sign in (-1, 1):
        for i in range(rows):
            f = i / (rows - 1)
            root = np.array([part + 0.03 * sign, 0.86 - 0.7 * f])
            dip = np.array([sign * (1.12 + 0.55 * f), low - 0.42 * f])
            t = np.linspace(0, 1, 14)
            a, b, c = outward(*root), outward(*dip), outward(*target)
            ray = unit(np.outer((1 - t) ** 2, a) + np.outer(2.6 * t * (1 - t), b) + np.outer(t**2, c))
            rise = 0.3 + (0.9 + 0.25 * (i % 2)) * lift * np.sin(np.pi * t) ** 0.7 + wave * np.sin(4.5 * np.pi * t + 0.8 * i) * np.sin(np.pi * t)
            rise -= tuck * ease(0.45, 0.75, t)
            path = CENTRE + ray * (SKULL + rise[:, None])
            do.lay(path, ray, do.near(width, 0.06), 0.96 + 0.05 * (i % 2), 0.45, 6, 6, 0.35)
        for i in range(3):
            f = (i + 0.5) / 3
            t = np.linspace(0, 1, 13)
            a, b, c = outward(part + 0.03 * sign, 0.86 - 0.6 * f), outward(sign * (1.14 + 0.5 * f), low - 0.36 * f), outward(*target)
            ray = unit(np.outer((1 - t) ** 2, a) + np.outer(2.6 * t * (1 - t), b) + np.outer(t**2, c))
            rise = 0.8 + 1.0 * lift * np.sin(np.pi * t) ** 0.7 + wave * np.sin(4.5 * np.pi * t + 0.8 * i) * np.sin(np.pi * t)
            rise -= tuck * ease(0.4, 0.7, t)
            do.lay(CENTRE + ray * (SKULL + rise[:, None]), ray, 0.6, 1.1, 0.6, 4, 5, 0.4)
    for sign in (-1, 1):
        for i in range(2):
            do.add((sign * (1.55 + 0.12 * i), 1.2), (sign * (1.7 + 0.2 * i), 2.38), 1.7, 0.85, lift=0.2, base=0.1, root_width=0.3, steps=8, sides=5)
    for i in range(6):
        a = np.pi + (i - 2.5) * 0.5
        do.add((a, edge(turned(a))), target, width * 0.95, 0.88, lift=0.25, tail=7, root_width=0.5, steps=8, sides=5)


def braid(do, path, out, tint, *, radius=1.0, turns=9, spread=0.95):
    """Three strands crossing over a path."""
    path, out = np.asarray(path, float), unit(np.asarray(out, float))
    across = unit(np.cross(np.gradient(path, axis=0), out))
    t = np.linspace(0, 1, len(path))
    for i in range(3):
        a = 2 * np.pi * (turns * t + i / 3)
        strand = path + across * (spread * radius * np.sin(a))[:, None] + out * (0.5 * radius * np.sin(2 * a))[:, None]
        do.trim.cord(strand, radius * (0.02 + 0.98 * np.sin(np.pi * np.clip(t, 0.02, 0.98)) ** 0.25), tint * (0.94 + 0.07 * i), n=5)


def coronet(do, lift, tint):
    """Hair drawn up under a braid that circles the head."""
    do.comb((np.pi, 0.9), lift=0.4 * lift, nape=10, width=2.2, fine=False)
    knot(do, [0, 9.4, -6.2], [3.6, 3.0, 3.4], petals=5, tint=tint, axis=(0, 0.85, -0.5))
    a = np.linspace(0, 2 * np.pi, 64) + np.pi
    w, h = do.scale[:2]
    ring = np.column_stack([9.0 * w * np.sin(a), h * (8.1 - 0.9 * (1 - np.cos(a - np.pi))) + 0 * a, -1.3 + 9.4 * np.cos(a)])
    ring[:, 1] = h * (6.6 + 1.7 * np.cos(a))
    braid(do, ring, ring - [0, 1.5, -1.3], tint, radius=1.15, turns=11)
    tendrils(do, lift, reach=3.6)


def chignon(do, lift, tint):
    """Waves parted in the middle and rolled low on the nape."""
    draped(do, (np.pi, 2.0), lift)
    knot(do, [0, -3.2, -10.6], [5.2, 3.7, 3.3], petals=6, tint=tint)
    tendrils(do, lift, reach=2.8, near=0.95)


def topknot(do, lift, tint):
    """A high coil with short curls loose at the brow."""
    do.comb((np.pi, 0.62), lift=0.45 * lift, nape=8, width=2.4)
    knot(do, [0, 12.6, -5.4], [3.9, 3.5, 3.8], petals=6, tint=tint, axis=(0, 0.92, -0.4))
    for i, (theta, low) in enumerate(((-0.72, 1.18), (-0.42, 1.10), (0.4, 1.10), (0.74, 1.2))):
        do.add((0.85 * theta, 0.72), (theta, low), 0.9, 1.05, thick=0.6, sides=5, base=0.5 * lift, lift=0.7 * lift, curl=0.5, turns=1.3, phase=1.9 * i,
               flick=0.4, tail=2.2, steps=11)
    tendrils(do, lift, reach=4.0, curl=0.7)


def sakkos(do, lift):
    """Waves at the brow, the back hair bagged in a banded cloth."""
    draped(do, (np.pi, 1.6), 0.85 * lift, low=1.5, tuck=2.2)
    tendrils(do, lift, reach=3.2)


def dress(do, recipe, tint, lift):
    """Lay the named Greek haircut."""
    name = recipe["coif"]
    part = 0.28
    if name == "curls":
        cropped(do, lift)
    elif name == "tight":
        tight(do, lift)
    elif name == "swept":
        swept(do, lift, part)
    elif name == "fringe":
        fringed(do, lift)
    elif name == "curtain":
        curtained(do, lift, part)
    elif name == "close":
        close(do, lift)
    elif name == "thin":
        thinning(do, lift)
    elif name == "club":
        clubbed(do, lift, tint)
    elif name == "chignon":
        chignon(do, lift, tint)
    elif name == "coronet":
        coronet(do, lift, tint)
    elif name == "topknot":
        topknot(do, lift, tint)
    elif name == "sakkos":
        sakkos(do, lift)
    elif name == "ribbon":
        do.fall(21, frame=1.15, lift=0.8 * lift, flare=2.2, curl=0.9, turns=1.8, steps=15, count=7)
    else:
        raise ValueError(f"Unknown coiffure {name}")


def wrap(trim, recipe):
    """The cloth that dresses a coiffure: a banded bag or a ribbon."""
    name = recipe.get("coif")
    w, h = recipe["face"][:2]
    if not name:
        return
    cloth, band = recipe["lining"], recipe["trim"]
    if name == "sakkos":
        t, n = np.linspace(0, 1, 10), 20
        # The bag narrows from the crown band to a soft point behind the nape.
        middle = np.column_stack([0 * t, h * (3.0 - 5.2 * t**1.4), -2.6 - 13.4 * t])
        size = np.array([10.9, 11.5, 11.4, 10.9, 10.0, 8.7, 7.1, 5.2, 3.0, 0.1])
        a = -np.arange(n) * 2 * np.pi / n
        fold = 1 + 0.03 * np.cos(5 * a)[None, :] * np.sin(np.pi * t)[:, None]
        ring = size[:, None, None] * np.stack([0.94 * w * np.cos(a) * fold, h * np.sin(a) * fold, 0.42 * np.sin(a) + 0 * fold], -1)
        p = middle[:, None] + ring
        normal = unit(np.cross(np.roll(p, -1, 1) - np.roll(p, 1, 1), np.gradient(p, axis=0)))
        faces = rings(n, len(t))
        if (normal * (p - middle[5])).sum() < 0:
            normal, faces = -normal, faces[:, [1, 0, 2]]
        trim.add(p, normal, faces, cloth, "Head")
        for k, radius in ((0, 0.55), (2, 0.32), (6, 0.4)):
            path = np.vstack([p[k], p[k][:1]]) + 0.12 * np.vstack([normal[k], normal[k][:1]])
            trim.cord(path, radius, band, n=5)
    elif name == "ribbon":
        a = np.linspace(0, 2 * np.pi, 33)
        path = np.column_stack([11.0 * w * np.sin(a), h * (7.6 - 2.2 * (1 - np.cos(a)) / 2), -1.2 + 11.9 * np.cos(a)])
        trim.cord(path, 0.6, cloth, n=5)
