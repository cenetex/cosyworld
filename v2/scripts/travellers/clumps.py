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


# Where hair begins, measured around the head: brow, temple, sideburn, ear, nape.
AROUND = [0, 0.45, 0.7, 0.85, 0.95, 1.03, 1.2, 1.35, 1.45, 1.65, 1.95, np.pi]
EDGE = [0.92, 0.97, 1.12, 1.33, 1.50, 1.60, 1.58, 1.68, 1.88, 2.34, 2.52, 2.55]


def edge(theta):
    return np.interp(np.abs(theta), AROUND, EDGE)


# Close hair stops above the ear and drops behind it to the nape.
RIM = ([0, 0.45, 0.7, 0.9, 1.1, 1.3, 1.5, 1.62, 1.8, 2.1, np.pi],
       [0.92, 0.97, 1.12, 1.40, 1.50, 1.46, 1.62, 2.02, 2.40, 2.52, 2.56])


def trim_line(theta):
    return np.interp(np.abs(theta), *RIM)


def ease(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def outward(theta, phi):
    return np.stack([np.sin(phi) * np.sin(theta), np.cos(phi), np.sin(phi) * np.cos(theta)], -1)


def ribbon(path, out, width, thick=0.42, sides=6, lens=0.6):
    """Sweep a lens-shaped section that lies flat against the head.

    A higher `lens` rounds the shading across the lock.
    """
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
    # Shade the lock as one soft band; its silhouette supplies the edge.
    normals = unit(out[:, None] * (u + 1.35 - lens) + across[:, None] * v * lens)
    return points.reshape(-1, 3), normals.reshape(-1, 3), rings(sides, len(path))


def taper(t, full=0.25, tip=3.2, root=0.5):
    """Widen from the root, hold for most of the length, then a soft point."""
    return (root + (1 - root) * ease(0, full, t)) * (1 - t**tip) ** 0.85


def guide(root, tip, *, lift=0.8, flick=0, sway=0, hang=0, flare=0, curl=0, turns=1.2,
          bow=0, base=0, settle=0, phase=0, steps=12, back=False):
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
    if back:
        # Combed hair keeps behind the hairline and off the face.
        x, y, z = ray.T
        turn = np.arctan2(x, z)
        ray = outward(turn, np.minimum(np.arccos(np.clip(y, -1, 1)), edge(turn) + 0.05))
    # Rise off the scalp through the middle; the tip settles or flicks away.
    rise = 0.25 + base * ease(0, 0.3, t) * (1 - settle * ease(0.45, 1, t)) + lift * np.sin(np.pi * np.minimum(t * 0.98, 1)) ** 0.8 + flick * t**3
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
        self.loft = 0
        self.laid = []

    def add(self, root, tip, width, shade=1, thick=0.42, sides=6, tail=3.2, root_width=0.5, **flow):
        path, out = guide(root, tip, **flow)
        self.lay(path, out, width, shade, thick, sides, tail, root_width)

    def lay(self, path, out, width, shade=1, thick=0.42, sides=6, tail=3.2, root_width=0.5, lens=0.6):
        path = seat(path, self.scale)
        t = np.linspace(0, 1, len(path))
        self.laid.append(np.column_stack([path, width * taper(t, tip=tail, root=root_width)]))
        points, normals, faces = ribbon(
            path, out, 0.02 + width * taper(t, tip=tail, root=root_width), thick, sides, lens
        )
        self.trim.add(points, normals, faces, self.tint * shade, "Head")

    def spread(self, path, out, width, thick):
        """A ribbon fitted to the head without tucking its root away."""
        return ribbon(path * [self.scale[0], 1, 1], out, width, thick, 6)

    def near(self, value, spread=0.12):
        return value * self.rng.uniform(1 - spread, 1 + spread)

    def under(self, nape=2.5, width=2.6, shade=0.72, hang=0, start=1.45):
        """A close layer that closes the nape and the skin behind the ears."""
        for i in range(8):
            theta = start + (2 * np.pi - 2 * start) * i / 7
            self.add((theta, 1.1), (theta, min(nape, edge(min(theta, 2 * np.pi - theta)) + 0.1)), width, shade,
                     lift=0.05, steps=6, sides=5, hang=hang)

    def brow(self, part, *, first=0.1, count=5, width=1.15, lift=0.45, swing=0.42, curl=0, flick=0.1):
        """Root clumps that spring from the hairline and lie along it to the ear."""
        for sign in (-1, 1):
            for i in range(count):
                a = part + (sign * 1.0 - part) * (i + first) / (count - 0.1 + first)
                b = a + sign * swing
                b = np.clip(b, -1.28, 1.28)
                self.add((a, edge(a) - 0.02), (b, edge(b) - 0.02), self.near(width), 0.9 + 0.05 * (i % 2),
                         root_width=0.3, base=0.35, lift=lift, flick=flick, tail=2, bow=-0.1 * sign, curl=curl, phase=i,
                         steps=8, sides=5)
            # A pointed sideburn closes the corner in front of the ear.
            self.add((sign * 0.92, 1.12), (sign * 1.0, 1.82), 0.95, 0.95, root_width=0.3, base=0.15, lift=0.3,
                     tail=1.6, curl=curl, steps=7, sides=5)

    def temples(self, *, lift=1.0, flick=0.6, low=1.54, width=2.3, sides=6, steps=11):
        """Two broad clumps a side fall from the crown and cover the scalp ahead of the ear."""
        for sign in (-1, 1):
            for i, (start, end, wide) in enumerate(((1.1, 1.36, 1.0), (0.78, 1.06, 1.05))):
                self.add((sign * start, 0.55 + 0.1 * i), (sign * end, low + 0.14 * i), width * wide, 0.96 + 0.06 * i,
                         lift=lift, base=0.35 + 0.3 * i, flick=flick, sway=0.25 * sign, steps=steps, sides=sides)

    def fringe(self, locks, *, lift=1.1, base=0, steps=13, curl=0.2, turns=1):
        """Shaped clumps over the forehead: root, tip, width, bow, flick."""
        for i, (root, tip, width, bow, flick) in enumerate(locks):
            self.add(root, tip, width, 1.0 + 0.05 * (i % 2), lift=lift + 0.2 * (i % 2), base=base, bow=bow,
                     flick=flick,
                     curl=curl, turns=turns, phase=1.7 * i, steps=steps)

    def shag(self, part, *, nape=2.45, side=1.6, width=2.3, lift=1, flick=0.8, curl=0.25, turns=1, sway=0.3,
             counts=(8, 9, 9), steps=11, sides=6, wild=0, ear=0.55):
        """Short layers: nape, sides and crown each overlap the row below."""
        rows = ((1.45, nape, 1.4, 0.88), (0.85, 2.05, 1.1, 0.95), (0.16, 1.45, 0.75, 1.02))
        for row, ((top, low, start, shade), count) in enumerate(zip(rows, counts)):
            for i in range(count):
                theta = part + start + (2 * np.pi - 2 * start) * (i + 0.5 * (row % 2) * (count > 1) * 0.5) / (count - 0.75)
                theta = (theta + np.pi) % (2 * np.pi) - np.pi
                hand = np.sign(theta - part) or 1
                down = min(low, np.interp(abs(theta), [0.5, 0.9, 1.05, 1.35, 1.6, 1.9], [1.2, 1.45, side, side, side + ear, low]))
                down += self.rng.uniform(-0.1, 0.1)
                # A few tips turn out hard; the rest lie down.
                turned = flick * ((2.4, 2.4, 1.2)[row] if (i + row) % 4 == 1 else 0.7)
                self.add((theta - hand * 0.12, min(top, down - 0.7)), (theta + hand * 0.16, down), self.near(width),
                         shade * self.rng.uniform(0.95, 1.05), lift=lift * (0.55 + 0.3 * row), flick=turned,
                         sway=hand * sway, curl=curl, turns=turns, phase=1.9 * i + row, steps=steps, sides=sides)
        # Two locks close the crown behind the parting.
        for hand in (-1, 1):
            self.add((part + 0.7 * hand, 0.45), (np.pi - 0.45 * hand, 1.1), width * 1.2, 0.98, lift=0.7 * lift, base=0.2,
                     flick=0.4 * flick, root_width=0.25, sway=0.4 * hand, curl=curl, turns=turns, steps=steps)
        # One lock falls across the parting so the crown stays round.
        self.add((part - 0.9, 0.3), (part + 0.35, 0.92), width * 0.8, 1.04, lift=0.5 * lift, base=0.4, flick=0.3 * flick,
                 bow=0.1, curl=curl, turns=turns, steps=steps, sides=5)
        for i in range(wild):
            theta = part + 1.0 + (2 * np.pi - 2.0) * (i + 0.5) / wild
            low = min(0.95 + 0.5 * (i % 3), edge((theta + np.pi) % (2 * np.pi) - np.pi) + 0.05)
            hand = (-1) ** i
            self.add((theta, low - 0.75), (theta + 0.3 * hand, low), width * 0.32, 1.08, lift=lift, flick=3.0 * flick,
                     sway=0.5 * hand, curl=curl, phase=i, steps=9, sides=4, tail=2)

    def scatter(self, count, low):
        """Evenly spaced directions above a line that depends on the turn."""
        i = np.arange(2400)
        theta = (i * 2.39996 + np.pi) % (2 * np.pi) - np.pi
        phi = np.arccos(1 - 1.95 * (i + 0.5) / len(i))
        keep = phi < low(theta)
        theta, phi = theta[keep], phi[keep]
        rays = outward(theta, phi) * SKULL
        picks = [0]
        far = np.linalg.norm(rays - rays[0], axis=1)
        while len(picks) < count:
            picks.append(int(far.argmax()))
            far = np.minimum(far, np.linalg.norm(rays - rays[picks[-1]], axis=1))
        return list(zip(theta[picks], phi[picks], strict=True))

    def fill(self, low, draw, *, most=26, gap=0.4):
        """Draw small locks over the widest bare spots of the scalp."""
        i = np.arange(1500)
        theta = (i * 2.39996 + np.pi) % (2 * np.pi) - np.pi
        phi = np.arccos(1 - 1.95 * (i + 0.5) / len(i))
        keep = phi < low(theta)
        theta, phi = theta[keep], phi[keep]
        spots = (CENTRE + outward(theta, phi) * (SKULL + self.loft)) * self.scale
        bare = np.full(len(spots), 99.0)
        done = 0
        for k in range(most + 1):
            new = np.vstack(self.laid[done:])
            done = len(self.laid)
            # A buried root covers nothing.
            v = (new[:, :3] / self.scale - CENTRE) / SKULL
            down = np.arctan2(np.hypot(v[:, 0], v[:, 2]), v[:, 1])
            rise = 10 * (np.linalg.norm(v, axis=1) - 1)
            new = new[rise > surface(np.arctan2(v[:, 0], v[:, 2]), down, self.loft)]
            if not len(new):
                continue
            far = np.linalg.norm(spots[:, None] - new[None, :, :3], axis=2) - 0.7 * new[:, 3]
            bare = np.minimum(bare, far.min(1))
            spot = int(bare.argmax())
            if bare[spot] < gap or k == most:
                return
            draw(float(theta[spot]), float(phi[spot]), k)

    def curls(self, count, *, width=1.15, size=1.7, lift=0.9, reach=0.0, steps=11, spring=0.15, fill=26, gap=0.4,
              brow=0.07):
        """Round comma curls over the whole scalp, each a clear C on the surface."""
        def low(theta):
            return trim_line(theta) - 0.1 + reach * ease(0.9, 1.3, abs(theta))

        for i, (theta, phi) in enumerate(self.scatter(count, low)):
            self.snail(theta, phi, 1 if self.rng.random() < 0.5 else -1, width=width, size=size,
                       lift=lift + spring * (i % 3), steps=steps)
        self.fill(lambda a: low(a) + brow * (abs(a) < 0.9),
                  lambda a, b, i: self.snail(a, b, (-1) ** i, width=0.85 * width, size=0.75 * size, lift=0.6 * lift, steps=7),
                  most=fill, gap=gap)

    def comma(self, theta, phi, hand, *, width, size, lift, rank=0, steps=11):
        """One round curl centred on a direction."""
        t = np.linspace(0, 1, steps)
        middle = outward(theta, phi)
        down = unit(np.array([middle[1] * middle[0], middle[1] ** 2 - 1, middle[1] * middle[2]]) + [0, -1e-6, 0])
        along = np.cross(middle, down)
        angle = np.pi * 0.9 - 4.6 * t
        r = self.near(size, 0.15) * (1.15 - 0.55 * t) / 10
        ray = unit(middle + np.outer(r * np.cos(angle) * hand, along) - np.outer(r * np.sin(angle), down))
        rise = 0.75 + lift * np.sin(np.pi * np.minimum(1, 0.12 + 0.8 * t)) + 0.35 * rank
        path = CENTRE + ray * (SKULL + rise[:, None])
        self.lay(path, ray + 0, self.near(width), self.rng.uniform(0.9, 1.08), 0.75, 5, 4, 0.6)

    def snail(self, theta, phi, hand, *, width, size, lift, steps=10):
        """A closed curl: the outer coil hugs the scalp and winds up to its eye."""
        steps = (5 * steps - 1) // 4
        t = np.linspace(0, 1, steps)
        middle = outward(theta, phi)
        down = unit(np.array([middle[1] * middle[0], middle[1] ** 2 - 1, middle[1] * middle[2]]) + [0, -1e-6, 0])
        along = np.cross(middle, down)
        angle = self.rng.uniform(1.6, 3.6) - 4.8 * t
        r = self.near(size, 0.12) * (1.1 - 0.85 * t) / 10
        ray = unit(middle + np.outer(r * np.cos(angle) * hand, along) - np.outer(r * np.sin(angle), down))
        # Follow the scalp under every point, so no side of the curl sinks in.
        under = surface(np.arctan2(ray[:, 0], ray[:, 2]), np.arccos(np.clip(ray[:, 1], -1, 1)), self.loft)
        rise = np.maximum(under, surface(theta, phi, self.loft) - 0.3) + 0.2 + lift * ease(0, 0.6, t)
        path = CENTRE + ray * (SKULL + rise[:, None])
        shade = self.rng.uniform(0.92, 1.06) * (0.72 + 0.38 * t)
        self.lay(path, ray + 0, self.near(width, 0.08), np.repeat(shade, 4)[:, None], 0.6, 4, 3, 0.6, 1.1)

    def spiral(self, root, tip, hang, *, width=1.05, size=0.95, turns=2, steps=17, lift=0.9, flare=0.8, phase=0,
               shade=1):
        """One hanging corkscrew."""
        self.add(root, tip, width, shade, thick=0.7, sides=5, tail=4, lift=lift, hang=hang, flare=flare, curl=size,
                 turns=turns, phase=phase, steps=steps)

    def comb(self, target, *, part=0.0, width=2.1, lift=0.45, rows=6, steps=10, nape=6, fine=True, arch=0):
        """Draw the whole hairline back over the crown and ears into one tie."""
        # Arch the forehead locks over the crown when the tie hangs to one side.
        def over(a):
            return arch * ease(-1.3, -0.5, a) * ease(1.1, 0.3, a)

        for sign in (-1, 1):
            for i in range(rows):
                f = (i + 0.35) / rows
                a = part + (sign * 1.5 - part) * f
                self.add((a, edge(a) + 0.03), target, self.near(width), self.rng.uniform(0.93, 1.03), tail=7,
                         root_width=0.25, lift=lift * (1.25 - 0.6 * f), base=0.4 + 0.2 * (i % 2), steps=steps, bow=over(a), back=True)
            for i in range(rows - 2 if fine else 0):
                f = (i + 1.0) / rows
                a = part + (sign * 1.5 - part) * f
                self.add((a, edge(a) + 0.01), target, self.near(width * 0.42), 1.1, tail=7, thick=0.6,
                         root_width=0.3, lift=lift * (1.1 - 0.4 * f), base=0.65, steps=steps, sides=4, bow=over(a), back=True)
        for i in range(3):
            self.add((part + 0.5 * (i - 1), 0.62), target, width * 1.15, 0.97, tail=7, root_width=0.2,
                     lift=lift * 0.8, base=0.4 + 0.1 * i, steps=steps - 2, bow=arch)
        for i in range(nape):
            a = np.pi + (i - (nape - 1) / 2) * 3.35 / (nape - 1)
            self.add((a, edge(min(a, 2 * np.pi - a))), target, width * 0.95, 0.88, lift=0.25, tail=7,
                     root_width=0.8, steps=8, sides=5)

    def sweep(self, part, sign, *, lift=1.0, width=1.8, aside=0):
        """A side-swept fringe: over the far brow and down past the temple.

        `aside` draws the tips up and back towards the ear, clear of the eye.
        """
        self.fringe([
            ((part - sign * 0.10, 0.50), (sign * (1.12 + aside), 1.62), width, -0.10 * sign, 0.5 - aside),
            ((part + sign * 0.02, 0.62), (sign * (1.00 + aside), 1.50 - 0.2 * aside), width, 0.02 * sign, 0.4 - aside),
            ((part + sign * 0.00, 0.72), (sign * (0.84 + aside), 1.36 - 0.3 * aside), width * 0.8, 0.10 * sign, 0.3 - aside),
            ((part + sign * 0.05, 0.60), (sign * (1.10 + aside), 1.78 - 0.6 * aside), width * 0.45, 0.06 * sign, 0.9 - 2 * aside),
            ((part - sign * 0.05, 0.60), (-sign * 1.03, 1.42), width, 0.18 * sign, 0.3),
            ((part - sign * 0.10, 0.50), (-sign * 1.15, 1.62), width * 0.7, 0.16 * sign, 0.5),
        ], lift=lift, base=0.45, steps=11)

    def bang(self, part, sign, *, lift=1.0, width=2.1):
        """A heavy fringe drawn from the parting across one side of the forehead."""
        self.fringe([
            ((part, 0.48), (sign * 1.10, 1.66), width, 0.10 * sign, 0.4),
            ((part, 0.58), (sign * 0.98, 1.48), width, 0.14 * sign, 0.4),
            ((part, 0.70), (sign * 0.80, 1.33), width * 0.9, 0.16 * sign, 0.4),
            ((part, 0.62), (sign * 1.06, 1.60), width * 0.4, 0.13 * sign, 0.9),
            ((part, 0.60), (-sign * 1.05, 1.50), width * 0.85, -0.08 * sign, 0.4),
            ((part, 0.50), (-sign * 1.15, 1.66), width * 0.6, -0.10 * sign, 0.6),
        ], lift=lift, base=0.45, steps=11)

    def forelocks(self, lift):
        """Loose curls that fall over the hairline onto the forehead."""
        for i, (theta, low) in enumerate(((-0.72, 1.28), (-0.38, 1.24), (-0.05, 1.17), (0.33, 1.26), (0.7, 1.27))):
            self.add((0.8 * theta + 0.12, 0.62), (theta, low), 1.15, 1.02 + 0.05 * (i % 2), thick=0.7, sides=5, tail=3,
                     base=0.6, lift=0.8 * lift, curl=0.6, turns=1.3, phase=1.9 * i, flick=0.3, steps=11)

    def fall(self, length, *, part=0.1, width=2.3, lift=0.7, flare=1.5, curl=0.5, turns=1.6, count=8,
             frame=1.05, sway=0.5, steps=18, bangs=0):
        """Long hair: curtains from a part, over the temples and down the back."""
        def line(f):
            # Along the parting, from the brow over the crown.
            down = 0.86 - 1.4 * f
            return (part, down) if down > 0 else (np.pi, -down)

        self.under(2.4, width, hang=0.5 * length, start=1.3)
        self.brow(part, first=1, count=3, width=1.3, lift=0.2)
        for sign in (-1, 1):
            for i in range(count):
                f = i / (count - 1)
                theta = part * (1 - f) + sign * (frame + (np.pi - 0.15 - frame) * f)
                # Neighbours lean together and end at different heights.
                pair = (-1) ** i
                drop = length * (1 + 0.17 * np.sin(2.4 * i + sign) + 0.05 * pair) * (0.8 + 0.2 * f)
                self.add(line(f), (theta, 1.6), width,
                         self.rng.uniform(0.88, 1.04) - 0.1 * f, lift=lift, base=0.3 * (i % 2), bow=-0.16 * sign * (1 - f) ** 2, hang=drop, flare=1.6 * abs(flare) if i % 3 == 1 else 0.7 * flare,
                         tail=2.0, sway=(sign * 0.6 + 0.9 * pair) * sway, curl=curl, turns=turns, phase=1.7 * i, steps=steps)
            for i in range(4):
                f = (i + 0.5) / 4
                theta = sign * (frame + 0.12 + (2.6 - frame) * f)
                self.add(line(0.1 + 0.7 * f), (theta, 1.6), width * 0.42, 1.1,
                         lift=lift + 0.6, hang=0.72 * length * self.rng.uniform(0.7, 1.1), flare=flare + 0.6,
                         sway=-sign * sway, curl=curl * 1.2, turns=turns, phase=2.1 * i, steps=steps - 2, sides=5)
        for i in range(bangs):
            theta = part + (i - (bangs - 1) / 2) * 1.7 / bangs
            self.add((part + 0.3 * (theta - part), 0.45), (theta * 1.1, 1.3 + 0.1 * abs(theta)), width * 0.8,
                     1.03, lift=lift + 0.8, flick=0.6, sway=0.5 * np.sign(theta - part + 0.01))


# The master's own cap edge, and how far the skin lies from CENTRE down the
# front and the back of the head.
CAP = ([0, 0.3, 0.55, 0.73, 0.95, 1.22, 1.45, 1.57, 1.67, 1.86, np.pi],
       [1.15, 1.155, 1.31, 1.44, 1.63, 1.885, 2.11, 2.23, 2.34, 2.51, 2.525])
DOWN = [0, 0.4, 0.6, 0.8, 1.0, 1.2, 1.4, 1.6, 2.0, 2.6]
FRONT = [0.88, 0.90, 0.95, 0.98, 1.01, 1.025, 0.98, 0.92, 0.91, 0.90]
BACK = [0.87, 0.87, 0.88, 0.89, 0.90, 0.89, 0.88, 0.85, 0.83, 0.80]


def scalp(theta, phi, inner):
    """The cap's radius, as a share of SKULL."""
    behind = ease(1.2, 2.4, abs(theta))
    skin = np.interp(phi, DOWN, FRONT) * (1 - behind) + np.interp(phi, DOWN, BACK) * behind
    return np.maximum(skin + 0.015 + 0.03 * inner, 0.96 * inner)


def lay_cap(theta, phi, inner):
    ray = outward(theta, phi)
    return CENTRE + ray * SKULL * scalp(theta, phi, inner)[:, None], unit(ray / SKULL)


# How far each full haircut lifts the scalp cap, so no gap opens under it.
LOFT = {"spiky": 1.0, "coils": 1.0, "tousled": 1.3, "crop": 0.4, "curls": 1.0, "tight": 0.4, "swept": 1.1, "fringe": 0.5,
        "curtain": 0.9, "thin": 0.3, "close": 0.1}


def loft(recipe):
    covered = {"straw", "helm", "crest", "cap", "brim", "wings", "scarf", "veil"}.intersection(recipe["details"])
    if covered or recipe["hair"] == "tousled" and recipe.get("greek") and not recipe.get("coif"):
        return 0
    return LOFT.get(recipe.get("coif") or recipe["hair"] if recipe.get("coif") or recipe["hair"] == "spiky" or not recipe.get("greek") else None, 0)


def swell(theta, phi, amount):
    return amount * ease(1, 0.72, phi / edge(theta))


def surface(theta, phi, amount):
    """How far the padded cap stands off SKULL under a lock, in centimetres."""
    return 10 * (scalp(theta, phi, ease(1, 0.75, phi / edge(theta))) - 1) + swell(theta, phi, amount)


def pad(q, amount):
    """Raise the middle of the scalp cap to meet a full haircut."""
    x, y, z = ((q - CENTRE) / SKULL).T
    ray = np.stack([x, y, z], -1)
    ray /= np.linalg.norm(ray, axis=1, keepdims=True)
    return q + ray * swell(np.arctan2(x, z), np.arctan2(np.hypot(x, z), y), amount)[:, None]


def under_band(q, shell):
    """Keep the scalp cap inside a band, as the band only presses the locks."""
    v = q - CENTRE
    long = np.linalg.norm(v, axis=1)
    ray = v / long[:, None]
    e = v / SKULL
    theta, phi = np.arctan2(e[:, 0], e[:, 2]), np.arctan2(np.hypot(e[:, 0], e[:, 2]), e[:, 1])
    past = np.abs(phi - shell.rim(theta))
    room = 1 / np.linalg.norm(ray / shell.radii, axis=1) - 0.75
    hold = ease(0.4, 0.16, past)
    return q + ray * (hold * np.minimum(0, room - long))[:, None]


def hairline(q):
    """Refit the scalp cap so its rim meets the skin on one smooth curve."""
    x, y, z = ((q - CENTRE) / SKULL).T
    theta, phi = np.arctan2(x, z), np.arctan2(np.hypot(x, z), y)
    side = abs(theta)
    t = phi / np.interp(side, *CAP)
    t = np.where(t > 0.96, 1, t)
    phi = t * edge(theta)
    return lay_cap(theta, phi, ease(1, 0.75, t))


def vale(do):
    """Black, tousled and parted off centre, filling the master's 4,044 vertices."""
    part = -0.05
    do.under(2.35, 2.2, 0.8, start=1.76)
    do.brow(part, count=3, width=1.3)
    do.shag(part, nape=2.4, side=1.42, ear=0.12, width=2.4, lift=1.7, flick=1.3, curl=0.35, sway=0.6, steps=13, wild=0,
            counts=(7, 7, 7))
    do.temples(lift=1.0, flick=0.9)
    # Two overlapping clumps cross the near forehead and two frame the far temple.
    do.fringe([
        ((part - 0.35, 0.42), (-1.10, 1.60), 2.3, -0.03, 1.4),
        ((part + 0.05, 0.42), (-0.70, 1.36), 2.2, -0.10, 1.5),
        ((part + 0.10, 0.50), (-0.36, 1.32), 1.8, -0.10, 0.9),
        ((part + 0.02, 0.55), (0.10, 1.20), 0.9, 0.05, 0.7),
        ((part + 0.40, 0.42), (0.98, 1.68), 2.3, 0.04, 1.8),
        ((part + 0.10, 0.45), (0.66, 1.40), 2.1, 0.08, 1.6),
    ], lift=1.7, curl=0.3, steps=14)
    # Tips that break the outline at the nape and crown.
    for theta, low, turn, high, wide in (
        (2.0, 2.05, 1, 3.6, 1.3), (2.55, 2.35, -1, 3.6, 1.3), (3.1, 2.4, 1, 3.4, 1.4), (-2.6, 2.35, 1, 3.6, 1.3),
        (-2.05, 2.1, -1, 3.6, 1.3), (-1.7, 1.2, 1, 2.4, 1.3), (1.45, 1.15, -1, 2.4, 1.3), (-2.7, 1.35, -1, 2.4, 1.3),
        (2.5, 1.2, 1, 2.4, 1.3), (3.0, 0.8, -1, 2.4, 1.3),
    ):
        do.add((theta - 0.12 * turn, low - 0.8), (theta + 0.18 * turn, low), wide, 1.05, lift=1.6, flick=high,
               sway=0.5 * turn, steps=10, sides=4, tail=2)
    left = 4044 - sum(len(p[0]) for p in do.trim.parts)
    # Hidden inside the skull: spend what the labelled range has left over.
    extra = (2 * left) % 3
    for sides, steps in ((4, 2 * extra), (3, (left - 8 * extra) // 3)):
        if steps:
            do.add((3, 0.5), (3.1, 0.7), 0.3, steps=steps, sides=sides, lift=-3)
