"""Redraw the master head after the painted cards, once per source mesh."""

import numpy as np
from face_shapes import bell
from geometry import local, rgb, rings, rot, unit, world

EYES = ((0, -3.15), (600, 3.95))
SKIN = "eeb48c"


def ease(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def field(q):
    """A longer face, a small chin and narrow almond eyes."""
    x, y, z = q.T
    side = abs(x)
    front = ease(1.5, 5, z)
    inner = ease(8.4, 6, side) * ease(0, 1.3, side)
    socket = front * inner * ease(5.2, 1.8, y) * ease(-3.9, -1.5, y)
    skull = ease(8, 6.8, side)
    cheek = ease(-1, 4, z) * bell(y + 4.6, 4.2) * skull
    chin = front * bell(y + 9.6, 2.6)
    corner = front * bell(y + 9.4, 3.2) * ease(-0.6, 5.2, side)
    under = ease(-6.5, -9, y) * (0.6 * ease(7.5, 1.5, z) + 0.5 * ease(6.8, 8.4, z))
    jaw = ease(-2.8, -6.6, y) * ease(-3, 2, z) * ease(1.2, 3.8, side) * skull
    nose = front * bell(y + 2.7, 1.5) * bell(x, 1.8)
    across = 0.10 + 0.23 * (side - 3.5)
    upright = 0.29 * (y - 0.05) - 0.02 * (side - 3.5)
    return np.column_stack(
        [
            x * (1 - 0.055 * cheek - 0.13 * jaw - 0.05 * chin - 0.20 * corner - 0.10 * nose)
            - np.sign(x) * across * socket,
            y - upright * socket + 0.11 * np.maximum(0, -6.3 - y) * ease(-4, 3, z) + 0.8 * corner + under,
            z + 0.12 * socket - 0.16 * nose - 0.10 * chin,
        ]
    )


class Face:
    def __init__(self, q):
        rest = field(q)
        self.shift = np.zeros((len(q), 3))
        self.iris = np.zeros(len(q), int)
        self.lids = []
        self.still, self.ball = np.zeros((2, len(q)), bool)
        self.rest = rest
        ears = np.r_[1922:2042, 2180:2300]
        flare = (abs(q[ears, 0]) - 7.4) * ease(-5.1, -3.7, q[ears, 1])
        rest[ears] = q[ears] - np.outer(flare, [0, 0, 0.25])
        rest[ears, 0] -= 0.55 * flare * np.sign(q[ears, 0])
        for plate in (1982, 2012, 2240, 2270):
            rest[plate : plate + 30] = [np.sign(q[plate, 0]) * 7.6, -2.5, 1.5]
        rest[np.r_[1952:1982, 2210:2240], 2] += 0.15
        self.still[ears] = True
        lower = slice(2669, 2784)
        self.shift[lower, 1] = -0.24 * bell(q[lower, 0], 1.5)
        inside = slice(2438, 2519)
        depth = np.clip((-5.05 - q[inside, 1] - 0.09 * q[inside, 0] ** 2) / 0.7, 0, 1)
        self.shift[inside, 1] = -0.24 * bell(q[inside, 0], 1.5) * depth
        for side, (step, center) in enumerate(EYES):

            def part(a, b):
                return slice(*(i + step + 3 * (step > 0 and i > 3029) for i in (a, b)))

            white = rest[part(2784, 2917)]
            knots = np.linspace(abs(white[:, 0]).min(), abs(white[:, 0]).max(), 15)
            near = abs(abs(white[:, :1]) - knots) < 0.28
            high = np.where(near, white[:, 1:2], -9).max(0)
            low = np.where(near, white[:, 1:2], 9).min(0)
            self.lids.append((knots, high, low))

            ball = part(2917, 3163)
            self.iris[part(2917, 3106)] = side + 1
            self.ball[ball] = True
            middle = field(np.array([[center, 0.17, 8]]))[0, :2]
            middle[1] = np.interp(abs(middle[0]), knots, low) + 0.80
            size = np.full((len(q), 1), 0.75)
            size[part(3029, 3106)] = 0.56
            self.shift[ball, :2] = (
                middle + (q[ball, :2] - [center, 0.17]) * size[ball] - rest[ball, :2]
            )
            self.shift[ball, 2] = 0.05
            self.shift[part(3029, 3163), 2] = 0.11
            self.shift[part(3125, 3163), 2] = -1

            lash = part(3163, 3212)
            x, y = abs(rest[lash, 0]), rest[lash, 1]
            above = np.maximum(0, y - np.interp(x, knots, high))
            out = ease(1.8, 4.6, x)
            self.shift[lash, 1] = 0.34 * np.tanh(above * (1.5 + 9 * out)) + 0.02
            self.shift[lash, 2] = 0.10 + 0.9 * above
            for first, spot in ((3269, 3.75), (3286, 4.5)):
                tick = part(first, first + 17)
                self.still[tick] = True
                root = rest[tick, :2][abs(rest[tick, 0]).argmin()]
                point = np.array([np.sign(center) * spot, np.interp(spot, knots, low) + 0.2])
                rest[tick, :2] = point + (rest[tick, :2] - root) * [0.7, -0.75]
                rest[tick, 2] += 0.55
            crease = part(3231, 3250)
            self.shift[crease, 1] = 0.10 + 0.16 * ease(1.8, 5, abs(rest[crease, 0]))
            brow = part(3303, 3384)
            x, y = abs(rest[brow, 0]), rest[brow, 1]
            line = np.polyval(np.polyfit(x, y, 3), x)
            self.shift[brow, 1] = (line - y) * 0.15

    def __call__(self, q, ids):
        out = field(q)
        moved = out - self.rest[ids]
        gaze = self.ball[ids] & (abs(moved[:, 0]) > 1e-4)
        out[gaze] -= 0.35 * moved[gaze]
        out += self.shift[ids]
        out = np.where(self.still[ids, None], self.rest[ids], out)
        for side, (knots, high, low) in enumerate(self.lids, 1):
            i = np.flatnonzero(self.iris[ids] == side)
            x = abs(out[i, 0])
            out[i, 1] = np.clip(out[i, 1], np.interp(x, knots, low), np.interp(x, knots, high) + 0.03)
        return out


def paint(body, q):
    c = body.color
    base = rgb(SKIN)
    x, y, z = q[:1922].T
    c[:1922] = base * (c[:1922] / base) ** 0.22
    glow = bell(abs(x) - 4.4, 2.1) * bell(y + 2.7, 1.25)
    glow += 0.8 * bell(x, 1.3) * bell(y + 2.6, 0.9)
    c[:1922] *= 1 - (ease(3, 6, z) * glow)[:, None] * [0, 0.17, 0.15]
    for a, b in ((2055, 2180), (2313, 2438)):
        c[a:b] = base * [0.62, 0.42, 0.36]
    lids = body.section("eyelids")
    c[lids] = base * (c[lids] / base) ** 0.45
    lips = body.section("lips")
    c[lips] += 0.12 * (base * [0.95, 0.62, 0.6] - c[lips])
    for iris in ("irisR", "irisL"):
        c[body.section(iris)] *= [0.9, 0.62, 1.1]


def smooth(body):
    """Lean the open skin towards an egg, keeping the nose, lips and lids."""
    q = local(body.p[body.section("face")])
    x, y, z = q[:1922].T
    egg = unit(q / np.array([8.6, 11.5, 9.5]) ** 2)
    keep = bell(x, 1.9) * bell(y + 2.4, 2.2) + bell(x, 2.9) * bell(y + 5.7, 1.5)
    lean = 0.8 * ease(-2, 2, z) * (1 - np.clip(1.3 * keep, 0, 1))
    n = body.normal[:1922] @ rot
    body.normal[:1922] = unit(n + (egg[:1922] - n) * lean[:, None]) @ rot.T
    lids = body.section("eyelids")
    body.normal[lids] = unit(body.normal[lids] + 2 * egg[lids] @ rot.T)


SKULL = np.array([8.9, 11.2, 10.4])
FRINGE = (
    (-0.12, 1.20, 2.7), (-0.46, 1.32, 2.7), (-0.88, 1.72, 2.5), (0.52, 1.24, 2.6), (0.9, 1.5, 2.4),
    (-1.08, 1.5, 2.4), (-1.22, 1.72, 2.2), (-1.36, 1.6, 2.4), (-1.5, 1.7, 2), (-1.66, 1.8, 2),
    (-0.7, 1.05, 2.4), (-0.3, 0.98, 2.2), (0.36, 0.95, 2.2), (0.75, 1.1, 2.4),
    (1.1, 1.5, 2.4), (1.26, 1.72, 2.2), (1.42, 1.6, 2.2), (1.6, 1.8, 2),
)


def outward(theta, phi):
    return np.stack([np.sin(phi) * np.sin(theta), np.cos(phi), np.sin(phi) * np.cos(theta)], -1)


def guides(rng):
    """Root and tip angles, width, lift, flick, sway, shade, steps, sides, fall."""
    rows = []

    def ring(count, gap, root, tip, width, lift, flick, shade, steps):
        for i in range(count):
            theta = gap + (2 * np.pi - 2 * gap) * (i + 0.5) / count
            down = rng.uniform(*tip)
            swirl = rng.uniform(0.1, 0.45) * (1 if i % 3 else -1)
            rows.append(
                (theta - swirl, down - rng.uniform(*root), theta + swirl / 2, down,
                 width * rng.uniform(0.8, 1.2), lift, rng.uniform(*flick),
                 rng.uniform(-0.2, 0.2), shade, steps, 3, 0)
            )

    for i in range(4):
        theta = 2.2 + 0.63 * i
        rows.append((theta, 0.9, theta, 2.15, 2.4, 0.4, 0.6, 0.1, 0.4, 9, 4, 0))
    ring(12, 1.55, (1.2, 1.4), (2.05, 2.45), 1.9, 0.3, (0.6, 1.6), 0.4, 12)
    ring(12, 1.05, (1.2, 1.4), (1.65, 1.95), 2.1, 0.9, (2.0, 3.6), 1, 12)
    ring(12, 0.40, (0.9, 1.1), (1.05, 1.40), 2.4, 1.5, (2.0, 3.4), 1.2, 12)
    for theta, phi, width in FRINGE:
        root = 0.24 + 0.45 * (theta - 0.24)
        rows.append((root, 0.62, theta, phi, width, 1.4, 0.5, -0.04 * np.sign(theta), 1, 10, 3, 0.3))
    ring(13, 0.8, (0.7, 0.9), (0.85, 1.5), 1.5, 1.6, (3.2, 5.4), 1.6, 10)
    ring(14, 1.4, (0.6, 0.9), (1.7, 2.4), 1.3, 0.6, (2.6, 4.8), 1, 10)
    ring(17, 1.35, (0.7, 1.0), (1.2, 2.3), 0.8, 1.2, (3.4, 6.0), 1, 10)
    ring(12, 0.9, (0.6, 0.9), (0.5, 1.2), 0.8, 1.6, (3.0, 5.4), 1, 10)
    ring(1, 2.9, (0.5, 0.6), (0.4, 0.5), 0.7, 1.4, (2.6, 3.0), 1, 8)
    return rows


def lock(guide):
    """Sweep one tapered lock with a raised spine, close to the skull at its root."""
    a, b, c, d, width, lift, flick, sway, _, steps, sides, fall = guide
    t = np.linspace(0, 1, steps)
    wide = max(0.5, np.sin(d))
    turn = a + (c - a) * (1 - (1 - t) ** (1 + fall)) + sway * np.sin(2 * np.pi * t) / wide
    turn += 0.05 * flick * np.sign(sway) * t**3 / wide
    ray = outward(turn, b + (d - b) * (1 - (1 - t) ** (1 + 0.14 * flick - 0.3 * fall)))
    rise = 0.2 + lift * np.sin(np.pi * t**0.8) + flick * t**2
    path = [0, 1.0, -1.2] + ray * (SKULL + rise[:, None])
    flow = unit(np.gradient(path, axis=0))
    out = unit(ray - flow * (ray * flow).sum(1, keepdims=True))
    across = np.cross(flow, out)
    w = width * (0.45 + 0.55 * ease(0, 0.35, t)) * (1 - t**2) + 0.015
    angle = np.arange(sides) * 2 * np.pi / sides
    u, v = np.cos(angle)[None, :, None], np.sin(angle)[None, :, None]
    ring = out[:, None] * u * 0.55 + across[:, None] * v
    points = (path[:, None] + ring * w[:, None, None]).reshape(-1, 3)
    normals = unit(ring + 0.5 * out[:, None]).reshape(-1, 3)
    return points, normals, rings(sides, steps)


def tousle(body):
    """Resweep the master's loose locks in place and part the cap at the brow."""
    start, end = body.sections["nape"][1], body.sections["hair"][1]
    inside = (body.faces >= start) & (body.faces < end)
    faces = [body.faces[~inside.any(1)]]
    dye = body.color[start:end].mean(0)
    cap = body.section("cap")
    x, y, z = local(body.p[cap]).T
    lift = 1 + 1.3 * ease(5.5, 3, abs(x))
    raised = np.column_stack([x, y + lift, z - 0.8 * lift])
    low = (abs(x) < 7) & (y < 6.3) & (z > 5.3)
    body.p[cap] = np.where(low[:, None], world(raised), body.p[cap])
    swept = np.column_stack([x * 1.02, y + 0.8, z - 2.6])
    temple = (abs(x) > 6) & (y < 0.5) & (z > 2)
    body.p[cap] = np.where(temple[:, None], world(swept), body.p[cap])
    sideburn = slice(4999, start)
    body.p[sideburn] = world(local(body.p[sideburn]) * [0.6, 1, 0.3])
    body.p[4975:4999] = world(local(body.p[4975:4999]) - [0, 0, 2.4])
    x, y, z = local(body.p[4491:4999]).T
    back = ease(0.5, -7, y) * ease(-7, 0, z)
    body.p[4491:4999] = world(np.column_stack([x * (1 - 0.1 * back), y + 1.4 * back, z - 1.9 * back]))
    at = start
    for guide in guides(np.random.default_rng(7)):
        points, normals, triangles = lock(guide)
        stop = at + len(points)
        body.p[at:stop] = world(points)
        body.normal[at:stop] = normals @ rot.T
        body.color[at:stop] = dye * guide[8]
        faces.append(triangles + at)
        at = stop
    neck = body.section("neck")
    x, y, z = local(body.p[neck]).T
    slim = 1 - 0.13 * ease(-15, -9, y)
    core = [np.average(v, weights=ease(-15, -9, y)) for v in (x, z)]
    thin = np.column_stack([core[0] + (x - core[0]) * slim, y, core[1] + (z - core[1]) * slim])
    body.p[neck] = world(thin)
    if at != end:
        raise ValueError("Loose locks must fill the labelled hair range")
    body.faces = np.concatenate(faces).astype("<H")


def redraw(pattern, body, refit):
    extras = pattern.mesh["extras"]
    if extras.get("drawn"):
        return
    refit(body, Face(local(body.p[body.section("face")])), field)
    q = local(body.p[body.section("face")])
    paint(body, q)
    smooth(body)
    tousle(body)
    extras["drawn"] = 1
