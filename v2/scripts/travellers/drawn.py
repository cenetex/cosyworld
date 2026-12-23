"""Redraw the master head after the painted cards, once per source mesh."""

import numpy as np
from clumps import Coiffure, hairline, vale
from face_shapes import bell
from geometry import Trim, local, rgb, rings, rot, unit, world
from neck import carve

SKIN = "eeb48c"
EARS = np.r_[1922:2042, 2180:2300]
# Ear loops from the root to the hollow: size, height, lift, tint.
EAR = np.array([
    (0.82, -1.5, 0, 1), (1, -0.25, 0, 1), (0.97, 0.16, 0, 1),
    (0.8, 0.2, 0.05, 1), (0.62, 0, 0.25, 0.4), (0.3, -0.12, 0.3, 0.3),
])
EAR_SIDES = 20
NOSTRILS = slice(2042, 2055), slice(2300, 2313)
# Upper lashes, then the two loose lashes at each outer corner.
LASHES = slice(3163, 3212), slice(3766, 3815)
CREASES = slice(3231, 3250), slice(3834, 3853)
FLICKS = [slice(a, a + 17) for a in (3269, 3286, 3872, 3889)]


def ease(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def field(q):
    """Slim the jaw, lift it towards the ear and round the far cheek."""
    x, y, z = q.T
    side = abs(x)
    front = ease(1.5, 5, z)
    taper = ease(-1.5, -4.5, y) - 1.1 * ease(-5, -8, y)
    back = np.maximum(0, 6.8 - z)
    # A full lower cheek with a soft corner beside the mouth.
    corner = bell(y + 6.6, 1.9) * ease(2.2, 4.6, side) * ease(-2, 2, z)
    lift = 0.17 * ease(-4.5, -9.5, y) * back**2 / (back + 2)
    outer = ease(4, 6.4, side) * ease(-1, 3, z)
    cheek = bell(y + 2.7, 1.7) * outer
    temple = bell(y - 0.4, 1.5) * outer
    brow = bell(y - 3.4, 1.5) * outer
    eye = bell(y - 0.1, 2.2) * front
    # Widen the gap between the eyes and leave their outer corners in place.
    gap = 0.34 * eye * ease(0, 1.3, side) * ease(5.8, 1.3, side)
    # Tuck the outer corner in, so cheek shows beyond the far eye.
    gap -= 0.42 * eye * bell(side - 5.8, 1.2)
    # Sit the outer half of the eye behind the brow and cheekbone.
    socket = bell(y - 0.2, 2) * ease(1.2, 3.8, side) * ease(6.2, 5.2, side) * front
    rim = bell(y - 0.7, 2.3) * bell(side - 6.5, 1.1) * ease(0, 3, z)
    nose = front * bell(y + 2.7, 1.5) * bell(x, 1.8)
    # Fill the notch under the nose and seat the lips behind the chin line.
    lip = front * bell(x, 3) * (0.16 * bell(y + 4.2, 0.7) - 0.18 * bell(y + 5.7, 1.1))
    return np.column_stack(
        [
            x * (1 - 0.05 * taper + 0.02 * cheek - 0.02 * temple + 0.01 * brow - 0.08 * nose)
            + np.sign(x) * (gap + 0.44 * corner + 0.36 * rim),
            y + lift + 0.35 * bell(y + 10, 1.6) * front - 0.11 * (y - 0.1) * eye * bell(side - 3.5, 3),
            z + 0.12 * cheek - 0.08 * temple + 0.10 * brow - 0.22 * nose + lip + 0.30 * corner + 0.85 * rim - 0.60 * socket,
        ]
    )


def ears():
    """One closed ear a side, sunk into the cheek at the front."""
    size, height, lift, _ = EAR.T[:, :, None]
    t = -np.arange(EAR_SIDES) * 2 * np.pi / EAR_SIDES
    up = np.sin(t)
    back = 1.35 * np.cos(t) * (1 + 0.24 * up) - 0.12 * up
    height = height - 0.9 * ease(0, -1.3, back + 0.5 * np.minimum(up, 0))
    c, s = np.cos(0.5), np.sin(0.5)
    p = np.stack(
        [
            8.1 + s * size * back + c * height,
            -2.45 + 2.4 * size * up + lift,
            0.85 - c * size * back + s * height + 0.35 * size * up,
        ],
        -1,
    )
    n = len(EAR) * EAR_SIDES
    middle = np.arange(n - EAR_SIDES, n)
    cap = np.stack([np.full(EAR_SIDES - 2, middle[0]), middle[1:-1], middle[2:]], 1)
    faces = np.concatenate([rings(EAR_SIDES, len(EAR)), cap])
    p = p.reshape(-1, 3)
    a, b, d = p[faces].transpose(1, 0, 2)
    normal = np.zeros_like(p)
    for k in range(3):
        np.add.at(normal, faces[:, k], np.cross(b - a, d - a))
    normal = unit(normal)
    if (normal[-EAR_SIDES:, 0]).mean() < 0:
        normal, faces = -normal, faces[:, ::-1]
    flip = [-1, 1, 1]
    return (
        np.concatenate([p * flip, p]),
        np.concatenate([normal * flip, normal]),
        np.concatenate([EARS[faces[:, ::-1]], EARS[faces + n]]),
    )


class Face:
    def __init__(self, q):
        self.rest = field(q)
        self.shift = np.zeros((len(q), 3))
        self.still = np.zeros(len(q), bool)
        self.rest[EARS] = ears()[0]
        self.still[EARS] = True
        # Keep the irises clear of the curved white behind them.
        for ball in (slice(2917, 3163), slice(3517, 3766)):
            self.shift[ball, 2] = 0.07
        for flick in FLICKS:
            self.shift[flick] = [-0.3 * np.sign(q[flick.start, 0]), 0, -0.35]
        for wing in LASHES:
            x = self.rest[wing, 0]
            self.shift[wing, 0] = -0.25 * np.sign(x) * np.maximum(0, abs(x) - 5.1)
            self.shift[wing, 2] = -0.2 * ease(5.1, 5.6, abs(x))
        lower = slice(2669, 2784)
        self.shift[lower, 1] = -0.24 * bell(q[lower, 0], 1.5)
        inside = slice(2438, 2519)
        depth = np.clip((-5.05 - q[inside, 1] - 0.09 * q[inside, 0] ** 2) / 0.7, 0, 1)
        self.shift[inside, 1] = -0.24 * bell(q[inside, 0], 1.5) * depth
        for part in (*NOSTRILS, *FLICKS):
            self.shift[part] += -0.3 * (self.rest[part] - self.rest[part].mean(0))

    def __call__(self, q, ids):
        return np.where(self.still[ids, None], self.rest[ids], field(q) + self.shift[ids])


def seal(pattern, body):
    """Close the outer lashes with the lid, so a blink ends in one clean line."""
    names = pattern.mesh["extras"]["targetNames"]
    for name, lash, crease, flicks in zip("RL", LASHES, CREASES, (FLICKS[:2], FLICKS[2:])):
        entry = pattern.access[body.part["targets"][names.index("Blink." + name)]["POSITION"]]
        sparse = entry["sparse"]
        ids = pattern.array(sparse["indices"], "<H", 1).ravel()
        move = np.zeros((len(body.p), 3))
        move[ids] = pattern.array(sparse["values"])
        rest = local(body.p[lash])
        shut = local(body.p[lash] + move[lash])
        # The still tip follows the lash beside it.
        side = abs(rest[:, 0])
        near = (side > 4.4) & (side < 5) & np.isin(np.r_[lash], ids)
        fall = (shut - rest)[near].mean(0)
        tip = ease(4.4, 5.2, side)[:, None]
        shut += (rest + fall - shut) * tip
        floor = np.median(shut[(side > 4.1) & (side < 4.7), 1]) - 0.14
        shut[:, 1] += (floor + 0.35 * (shut[:, 1] - floor) - shut[:, 1]) * tip[:, 0]
        move[lash] = world(shut) - body.p[lash]
        # The loose lashes and the open eye's crease fold away behind the lid.
        for part in (*flicks, crease):
            hidden = local(body.p[part]).mean(0) * [0.9, 0, 1] + [0, floor, -1.5]
            move[part] = world(hidden[None]) - body.p[part]
        # So do the outer ends of the lower rim and waterline beside it.
        for part in (slice(crease.start - 19, crease.start), slice(crease.stop, crease.stop + 19)):
            q = local(body.p[part] + move[part])
            end = ease(4.4, 4.9, abs(q[:, 0]))[:, None]
            goal = np.column_stack([np.sign(q[:, 0]) * 4.6, 0 * q[:, 1] + floor, q[:, 2] - 1])
            move[part] = world(q + (goal - q) * end) - body.p[part]
        ids = np.union1d(ids, np.r_[lash, crease.start - 19 : crease.stop + 19, flicks[0], flicks[1]]).astype("<H")
        values = move[ids].astype("<f4")
        sparse["count"] = len(ids)
        sparse["indices"]["componentType"] = 5123
        pattern.replace(sparse["indices"], ids)
        pattern.replace(sparse["values"], values)
        entry.update(min=np.minimum(values.min(0), 0).tolist(), max=np.maximum(values.max(0), 0).tolist())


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
    c[lids] = base * (c[lids] / base) ** 0.2 * [1.05, 1.08, 1.1]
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
    q, normal = hairline(local(body.p[cap]))
    body.p[cap], body.normal[cap] = world(q), normal @ rot.T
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
    if at != end:
        raise ValueError("Loose locks must fill the labelled hair range")
    body.faces = np.concatenate(faces).astype("<H")


def redraw(pattern, body, refit):
    extras = pattern.mesh["extras"]
    if extras.get("drawn"):
        return
    refit(body, Face(local(body.p[body.section("face")])), field)
    seal(pattern, body)
    _, normal, faces = ears()
    body.normal[EARS] = normal @ rot.T
    body.color[EARS] = rgb(SKIN) * np.tile(np.repeat(EAR[:, 3:], EAR_SIDES, 0), (2, 1)) ** [0.5, 0.9, 1]
    body.faces = np.concatenate([body.faces[~np.isin(body.faces, EARS).any(1)], faces]).astype("<H")
    pendant = body.section("pendant")
    body.p[pendant] = world(local(body.p[pendant]) + [0.45, -0.1, -1.9])
    q = local(body.p[body.section("face")])
    paint(body, q)
    smooth(body)
    tousle(body)
    carve(body)
    extras["drawn"] = 1
