"""Redraw the master head after the painted cards, once per source mesh."""

import numpy as np
from clumps import Coiffure, hairline, vale
from face_shapes import bell
from geometry import Trim, local, rgb, rot, unit, world

SKIN = "eeb48c"
# Each ear hangs from this edge and folds this far back along the skull.
EAR = (6.9, 2.2, 1.2)
EARS = np.r_[1922:2042, 2180:2300]
NOSTRILS = slice(2042, 2055), slice(2300, 2313)
# The two loose lashes at each outer corner.
FLICKS = [slice(a, a + 17) for a in (3269, 3286, 3872, 3889)]


def ease(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def field(q):
    """Slim the jaw, lift it towards the ear and round the far cheek."""
    x, y, z = q.T
    side = abs(x)
    front = ease(1.5, 5, z)
    taper = ease(-0.5, -7, y) - 0.6 * ease(-6.5, -10, y)
    back = np.maximum(0, 6.8 - z)
    lift = 0.20 * ease(-3.5, -9.5, y) * back**2 / (back + 2)
    outer = ease(4, 6.4, side) * ease(-1, 3, z)
    cheek = bell(y + 2.7, 1.7) * outer
    temple = bell(y - 0.4, 1.5) * outer
    brow = bell(y - 3.4, 1.5) * outer
    eye = bell(y - 0.1, 2.2) * front
    # Widen the gap between the eyes and leave their outer corners in place.
    gap = 0.34 * eye * ease(0, 1.3, side) * ease(5.8, 1.3, side)
    nose = front * bell(y + 2.7, 1.5) * bell(x, 1.8)
    # Fill the notch under the nose and seat the lips behind the chin line.
    lip = front * bell(x, 3) * (0.16 * bell(y + 4.2, 0.7) - 0.18 * bell(y + 5.7, 1.1))
    return np.column_stack(
        [
            x * (1 - 0.08 * taper + 0.02 * cheek - 0.03 * temple + 0.01 * brow - 0.08 * nose)
            + np.sign(x) * gap,
            y + lift - 0.11 * (y - 0.1) * eye * bell(side - 3.5, 3),
            z + 0.12 * cheek - 0.14 * temple + 0.10 * brow - 0.22 * nose + lip,
        ]
    )


def fold(p, scale=1):
    """Turn ear points, or directions with no root, back to lie along the head."""
    root, depth, angle = EAR
    c, s = np.cos(angle), np.sin(angle)
    sign = np.repeat([-1, 1], len(p) // 2)
    out, ahead = sign * p[:, 0] - root * scale, p[:, 2] - depth * scale
    return np.column_stack(
        [sign * (root * scale + c * out + s * ahead), p[:, 1], depth * scale - s * out + c * ahead]
    )


class Face:
    def __init__(self, q):
        self.rest = field(q)
        self.shift = np.zeros((len(q), 3))
        self.still = np.zeros(len(q), bool)
        self.rest[EARS] = fold(q[EARS])
        # Sink the front edge into the cheek so only the free rim shows.
        root = ease(0.9, -0.3, abs(q[EARS, 0]) - EAR[0])
        sink = np.column_stack([1.6 * np.sign(q[EARS, 0]), 0 * root, 2.2 + 0 * root])
        self.rest[EARS] -= sink * root[:, None]
        # Hold the rim and the hollow clear of the ear they are drawn on.
        for plate in (1952, 1982, 2012, 2210, 2240, 2270):
            self.rest[plate : plate + 30, 0] += np.sign(q[plate, 0]) * 0.5
        self.still[EARS] = True
        lower = slice(2669, 2784)
        self.shift[lower, 1] = -0.24 * bell(q[lower, 0], 1.5)
        inside = slice(2438, 2519)
        depth = np.clip((-5.05 - q[inside, 1] - 0.09 * q[inside, 0] ** 2) / 0.7, 0, 1)
        self.shift[inside, 1] = -0.24 * bell(q[inside, 0], 1.5) * depth
        for part in (*NOSTRILS, *FLICKS):
            self.shift[part] = -0.3 * (self.rest[part] - self.rest[part].mean(0))

    def __call__(self, q, ids):
        return np.where(self.still[ids, None], self.rest[ids], field(q) + self.shift[ids])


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
    for nostril in NOSTRILS:
        c[nostril] = base * [0.42, 0.2, 0.16]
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


def tousle(body):
    """Restyle the master's locks in their labelled range and seat the cap."""
    start, end = body.sections["cap"][1], body.sections["hair"][1]
    inside = (body.faces >= start) & (body.faces < end)
    faces = [body.faces[~inside.any(1)]]
    dye = body.color[start:end].mean(0)
    cap = body.section("cap")
    q = local(body.p[cap])
    body.p[cap] = world(hairline(q))
    body.color[cap] = dye * 0.7
    trim = Trim()
    vale(Coiffure(trim, (1, 1), dye, np.random.default_rng(7)))
    at = start
    for points, normals, color, triangles, _ in trim.parts:
        stop = at + len(points)
        body.p[at:stop] = points
        body.normal[at:stop] = normals
        body.color[at:stop] = color
        faces.append(triangles + at)
        at = stop
    neck = body.section("neck")
    x, y, z = local(body.p[neck]).T
    slim = 1 - 0.12 * ease(-20, -10, y)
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
    ears = fold(body.normal[EARS] @ rot, 0)
    refit(body, Face(local(body.p[body.section("face")])), field)
    body.normal[EARS] = ears @ rot.T
    pendant = body.section("pendant")
    lobe = np.array([[-8.4, -4.7, 3.0], [8.4, -4.7, 3.0]])
    body.p[pendant] += (fold(lobe) - lobe)[0] @ rot.T * 0.01
    q = local(body.p[body.section("face")])
    paint(body, q)
    smooth(body)
    tousle(body)
    extras["drawn"] = 1
