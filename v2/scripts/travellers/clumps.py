"""Hair as big tapered clumps that follow the skull, in head-local centimetres.

Directions are (azimuth from the brow, angle down from the crown). Every haircut
is a few wide clumps for the outline, medium locks over them and some flyaways.
"""

import numpy as np
from geometry import rings, unit

CENTRE = np.array([0, 1.0, -1.2])
SKULL = np.array([8.9, 11.2, 10.4])
# The skin that has to cover every root, and the point it is measured from.
ROOT = np.array([7.0, 8.2, 8.0])
CORE = np.array([0, 1.6, -0.3])


def ease(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def outward(theta, phi):
    return np.stack([np.sin(phi) * np.sin(theta), np.cos(phi), np.sin(phi) * np.cos(theta)], -1)


def ribbon(path, out, width, thick=0.42, sides=6):
    """Sweep a lens-shaped section that lies flat against the head."""
    path = np.asarray(path, float)
    flow = unit(np.gradient(path, axis=0))
    out = unit(out - flow * (out * flow).sum(1, keepdims=True))
    # Settle the frame along the lock so a tight curl cannot flip the ribbon.
    for _ in range(2):
        out[1:-1] = (out[:-2] + 2 * out[1:-1] + out[2:]) / 4
        out = unit(out - flow * (out * flow).sum(1, keepdims=True))
    across = np.cross(flow, out)
    angle = np.arange(sides) * 2 * np.pi / sides + np.pi / 2
    u, v = np.sin(angle)[None, :, None], np.cos(angle)[None, :, None]
    ring = out[:, None] * u * thick + across[:, None] * v
    points = path[:, None] + ring * np.asarray(width).reshape(-1, 1, 1)
    normals = unit(out[:, None] * (u + 0.35) + across[:, None] * v * 0.75)
    return points.reshape(-1, 3), normals.reshape(-1, 3), rings(sides, len(path))


def taper(t, full=0.25, tip=3.2, root=0.5):
    """Widen from the root, hold for most of the length, then a soft point."""
    return (root + (1 - root) * ease(0, full, t)) * (1 - t**tip) ** 0.85


def guide(root, tip, *, lift=0.8, flick=0, sway=0, hang=0, flare=0, curl=0, turns=1.2,
          bow=0, base=0, phase=0, steps=12):
    """A path over the scalp between two directions, then an optional free fall."""
    a, b = outward(*root), outward(*tip)
    angle = max(np.arccos(np.clip(a @ b, -1, 1)), 1e-3)
    t = np.linspace(0, 1, steps)
    reach = angle * 10
    s = t * (reach + hang)
    over = np.minimum(s / reach, 1)[:, None] * angle
    ray = (np.sin(angle - over) * a + np.sin(over) * b) / np.sin(angle)
    drop = np.maximum(s - reach, 0)
    side = np.cross(unit(b - a), unit(a + b))
    # Bow the lock sideways around the skull, as hair combed past a temple.
    ray = unit(ray + np.outer(bow * np.sin(np.pi * np.minimum(s / reach, 1)) ** 0.8, side))
    # Rise off the scalp through the middle; the tip settles or flicks away.
    rise = 0.25 + base * ease(0, 0.3, t) + lift * np.sin(np.pi * np.minimum(t * 0.98, 1)) ** 0.8 + flick * t**3
    path = CENTRE + ray * (SKULL + rise[:, None])
    path[:, 1] -= drop
    flat = unit(b * [1, 0, 1])
    path += np.outer(flare * (drop / max(hang, 1e-3)) ** 1.5, flat)
    wave = 2 * np.pi * turns * t + phase
    swing = sway * np.sin(2 * np.pi * t) + 0.35 * sway * t**2
    grow = ease(0.05, 0.5, t)
    path += np.outer(swing + curl * grow * np.sin(wave), side)
    path += ray * (0.8 * curl * grow * np.cos(wave))[:, None]
    out = unit(path - CENTRE + np.outer(drop, [0, 1, 0]))
    return path, out


def seat(path, scale):
    """Tuck the root under the skin whatever the head's proportions."""
    path = path * scale
    core = CORE * scale
    root = path[0] - core
    depth = np.linalg.norm(root / (ROOT * scale))
    t = np.linspace(0, 1, len(path))
    return path - np.outer((1 - t) ** 9, root * (1 - 1 / max(1, depth)))


class Coiffure:
    """Collect clumps for one head, scaled to its face."""

    def __init__(self, trim, shape, tint, rng):
        self.trim, self.rng, self.tint = trim, rng, tint
        self.scale = np.array([*shape, 1.0])

    def add(self, root, tip, width, shade=1, thick=0.42, sides=6, tail=3.2, root_width=0.5, tint=None, **flow):
        path, out = guide(root, tip, **flow)
        path = seat(path, self.scale)
        t = np.linspace(0, 1, len(path))
        points, normals, faces = ribbon(
            path, out, 0.02 + width * taper(t, tip=tail, root=root_width), thick, sides
        )
        dye = self.tint if tint is None else tint
        self.trim.add(points, normals, faces, dye * shade, "Head")

    def jitter(self, amount):
        return self.rng.uniform(-amount, amount)

    def under(self, side, nape, width, shade=0.72, **flow):
        """A close layer that fills the temples, the ears' backs and the nape."""
        for sign in (-1, 1):
            for theta, down in ((1.12, side - 0.1), (1.5, side + 0.22), (1.86, nape + 0.05), (2.3, nape + 0.1),
                                (2.78, nape + 0.1)):
                self.add((sign * theta, 0.75), (sign * (theta + 0.04), down), width * 0.95, shade,
                         lift=0.05, steps=7, sides=5, **flow)
        self.add((np.pi, 0.75), (np.pi - 0.05, nape + 0.1), width, shade, lift=0.05, steps=7, sides=5, **flow)

    def mop(self, *, part=0.25, fringe=1.35, side=1.7, nape=2.3, big=11, width=2.9,
            lift=1.0, flick=0.8, sway=0.5, curl=0, turns=1.1, open_brow=0.35,
            medium=11, small=6, hang=0, steps=13):
        """A short cut: hair leaves the part and whorl and falls all round."""

        def edge(theta):
            d = abs(theta)
            return np.interp(d, [0, 0.8, 1.2, 1.55, 2.0, np.pi], [fringe, fringe + 0.15, side, side + 0.42, nape, nape])

        def root(theta, high):
            front = 1 - ease(0.7, 1.9, abs(theta))
            near = part + 0.4 * (theta - part)
            return theta + (near - theta) * front, high + 0.3 * front

        self.under(side, nape, width, curl=0.5 * curl, turns=turns, hang=hang)
        # Big clumps: spaced from the part outwards, so it always stays open.
        for i in range(big):
            theta = part + open_brow + (2 * np.pi - 2 * open_brow) * (i + 0.5) / big
            theta = (theta + np.pi) % (2 * np.pi) - np.pi
            hand = np.sign(theta - part) or 1
            down = edge(theta) + self.jitter(0.12)
            self.add(root(theta, 0.12), (theta + hand * 0.08, down), width * self.rng.uniform(0.9, 1.12),
                     self.rng.uniform(0.92, 1.04), lift=lift, flick=flick * self.rng.uniform(0.7, 1.4),
                     sway=hand * sway, curl=curl, turns=turns, phase=1.9 * i, hang=hang * self.rng.uniform(0.8, 1.2),
                     steps=steps)
        for i in range(medium):
            theta = part + open_brow * 0.8 + (2 * np.pi - 1.6 * open_brow) * (i + 0.02 + 0.96 * (i % 2) * 0.3) / medium
            theta = (theta + np.pi) % (2 * np.pi) - np.pi
            hand = np.sign(theta - part) or 1
            down = edge(theta) * (0.98 if i % 2 else 0.8)
            self.add(root(theta, 0.3), (theta + hand * 0.16, down), width * 0.5 * self.rng.uniform(0.85, 1.15),
                     self.rng.uniform(1.0, 1.14), lift=lift + 0.75, flick=1.5 * flick,
                     sway=-hand * sway, curl=curl * 0.9, turns=turns, phase=2.3 * i + 1, hang=0.7 * hang,
                     steps=steps - 1, sides=5)
        for i in range(small):
            theta = part + 0.9 + (2 * np.pi - 1.8) * (i + 0.5) / small
            theta = (theta + np.pi) % (2 * np.pi) - np.pi
            down = edge(theta) * (0.75, 1.04, 0.9)[i % 3]
            self.add((theta - 0.15, down - 0.75), (theta + 0.2 * (-1) ** i, down), width * 0.2, 1.05,
                     lift=0.6 * lift, flick=1.6 * flick + 0.6, sway=0.4 * (-1) ** i, curl=0.6 * curl,
                     turns=turns, phase=i, steps=9, sides=4)


    def curls(self, count, *, width=1.7, lift=1.2, fringe=1.05, side=1.65, nape=2.2, steps=9,
              flick=-0.4):
        """Round comma curls laid over the whole scalp, each showing its bend."""
        self.under(side, nape, 2.4, 0.8)
        for i in range(count):
            theta = (i * 2.39996 + np.pi) % (2 * np.pi) - np.pi
            low = np.interp(abs(theta), [0, 0.8, 1.2, 1.6, np.pi], [fringe, fringe + 0.1, side, nape - 0.1, nape])
            phi = np.arccos(1 - (1 - np.cos(low)) * (i + 0.6) / count)
            hand = 1 if (i // 3) % 2 else -1
            spread = 0.34 / max(0.35, np.sin(phi))
            self.add((theta - hand * spread, max(phi - 0.42, 0.03)), (theta + hand * spread * 0.4, phi + 0.05),
                     width * self.rng.uniform(0.85, 1.15), self.rng.uniform(0.9, 1.08), lift=lift,
                     bow=hand * 0.3, flick=flick, tail=4, steps=steps, sides=5, thick=0.6)

    def comb(self, target, *, part=0.2, high=0.98, width=2.3, lift=0.8, rows=6, reach=0.7, nape=5, near=1.0,
             steps=14, sway=0.3):
        """Comb everything from a part, past the temples and into one tie."""
        for sign in (-1, 1):
            # The side that faces the tie falls straight to it.
            pull = sign * reach * (near if sign * (target[0] - np.pi) < 0 else 1)
            for i in range(rows):
                f = i / (rows - 1)
                self.add((part + sign * (0.1 + 1.25 * f), high + 0.4 * f**1.5), target,
                         width * self.rng.uniform(0.9, 1.1), self.rng.uniform(0.9, 1.05), tail=6, root_width=0.65,
                         lift=lift * (1 - 0.55 * f) * self.rng.uniform(0.7, 1.3), bow=pull * (0.1 + f),
                         base=0.3 * (i % 2), sway=sign * sway, steps=steps)
            for i in range(rows - 2):
                f = (i + 1.3) / (rows - 1)
                self.add((part + sign * (0.1 + 1.2 * f), high - 0.06 + 0.3 * f), target,
                         width * 0.42, 1.1, tail=6, thick=0.55, lift=lift * (1 - 0.4 * f) + 0.1, base=0.4,
                         bow=pull * (0.1 + f), sway=-sign * sway, steps=steps - 1, sides=5)
        for i in range(nape):
            theta = np.pi + (i - (nape - 1) / 2) * 0.42
            self.add((theta, 2.25), target, width * 0.75, 0.86, lift=0.3, tail=6, steps=8, sides=5)

    def fall(self, length, *, part=0.1, width=2.3, lift=0.7, flare=1.5, curl=0.5, turns=1.6, count=8,
             frame=1.15, sway=0.5, steps=18, bangs=0):
        """Long hair: curtains from a part, over the temples and down the back."""
        def line(f):
            # Along the parting, from the brow over the crown.
            down = 0.98 - 1.45 * f
            return (part, down) if down > 0 else (np.pi, -down)

        self.under(1.5, 1.9, width, hang=0.5 * length)
        for sign in (-1, 1):
            for i in range(count):
                f = i / (count - 1)
                theta = part * (1 - f) + sign * (frame + (np.pi - 0.15 - frame) * f)
                drop = length * self.rng.uniform(0.88, 1.08) * (0.8 + 0.2 * f)
                self.add(line(f), (theta, 1.6), width,
                         self.rng.uniform(0.88, 1.04) - 0.1 * f, lift=lift, base=0.3 * (i % 2), hang=drop, flare=flare,
                         sway=sign * sway, curl=curl, turns=turns, phase=1.7 * i, steps=steps)
            for i in range(4):
                f = (i + 0.5) / 4
                theta = sign * (frame + 0.12 + (2.6 - frame) * f)
                self.add(line(0.15 + 0.7 * f), (theta, 1.6), width * 0.42, 1.1,
                         lift=lift + 0.8, hang=0.72 * length * self.rng.uniform(0.7, 1.1), flare=flare + 0.6,
                         sway=-sign * sway, curl=curl * 1.2, turns=turns, phase=2.1 * i, steps=steps - 2, sides=5)
        for i in range(bangs):
            theta = part + (i - (bangs - 1) / 2) * 1.7 / bangs
            self.add((part + 0.3 * (theta - part), 0.45), (theta * 1.1, 1.3 + 0.1 * abs(theta)), width * 0.8,
                     1.03, lift=lift + 0.8, flick=0.6, sway=0.5 * np.sign(theta - part + 0.01))


def hairline(q):
    """Pull the scalp cap in under the clumps, clear of the brow, ears and nape."""
    x, y, z = q.T
    front = ease(4, 7, z)
    low = ease(1, -7, y)
    slim = 0.965 - 0.13 * low
    temple = ease(4.5, 7, abs(x)) * ease(6.5, 2, y) * ease(-0.5, 2.5, z)
    y = np.minimum(y, 8 + 0.92 * (y - 8)) + 2.3 * front * ease(9, 5.5, y) + 1.6 * low + 0.8 * temple
    return np.column_stack([x * slim, y, z * slim - 1.3 * front - 1.8 * temple - 1.6 * low * ease(-3, 2, z)])


def vale(do):
    """Black, tousled and parted off centre, filling the master's 4,044 vertices."""
    do.mop(part=0.22, fringe=1.34, side=1.78, nape=2.35, big=13, width=2.7, lift=1.9, flick=2.8,
           sway=0.9, curl=0.3, open_brow=0.42, medium=16, small=10, steps=15)
    left = 4044 - sum(len(p[0]) for p in do.trim.parts)
    # Hidden inside the skull: spend what the labelled range has left over.
    extra = (2 * left) % 3
    for sides, steps in ((4, 2 * extra), (3, (left - 8 * extra) // 3)):
        if steps:
            do.add((3, 0.5), (3.1, 0.7), 0.3, steps=steps, sides=sides, lift=-3)
