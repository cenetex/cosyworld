"""Beards and brows for the Greek stage, in head-local centimetres."""

from math import cos, pi, sin

import numpy as np
from clumps import CENTRE, SKULL, ease, ribbon, taper
from geometry import local, rgb, unit
from neck import hits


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


class Lip:
    """The finished skin round the mouth, for hair that grows from it."""

    def __init__(self, body):
        q = local(body.p)
        lips = q[body.section("lips")]
        self.corner = 0.92 * abs(lips[:, 0]).max()
        x = np.linspace(-self.corner, self.corner, 13)
        self.x = x
        self.top = np.array([lips[abs(lips[:, 0] - a) < 0.3, 1].max() for a in x])
        faces = body.faces[(body.faces < body.sections["complexion"][1]).all(1)
                           | ((body.faces >= body.sections["lips"][0]) & (body.faces < body.sections["lips"][1])).all(1)]
        near = q[faces]
        middle = near.mean(1)
        self.skin = near[(middle[:, 2] > 2) & (abs(middle[:, 0]) < 8) & (middle[:, 1] < -2) & (middle[:, 1] > -13)]

    def line(self, x):
        """Upper edge of the lip, levelled past the corners and across the bow."""
        return np.interp(x, self.x, np.convolve(np.pad(self.top, 1, mode="edge"), [0.25, 0.5, 0.25], "valid"))

    def front(self, x, y):
        """Depth of the skin straight behind each point."""
        a, b, c = self.skin.transpose(1, 0, 2)
        u, v = (b - a)[:, :2], (c - a)[:, :2]
        d = u[:, 0] * v[:, 1] - u[:, 1] * v[:, 0]
        keep = abs(d) > 1e-9
        a, b, c, u, v, d = (k[keep] for k in (a, b, c, u, v, d))
        p = np.column_stack([x, y])[:, None] - a[:, :2]
        s = (p[..., 0] * v[:, 1] - p[..., 1] * v[:, 0]) / d
        t = (u[:, 0] * p[..., 1] - u[:, 1] * p[..., 0]) / d
        z = a[:, 2] + s * (b - a)[:, 2] + t * (c - a)[:, 2]
        return np.where((s > -0.01) & (t > -0.01) & (s + t < 1.01), z, -np.inf).max(1)


class Jaw:
    """The finished chin and jaw, so that beard locks lie on each man's own face."""

    CORE = np.array([0, -5.5, 2.0])

    def __init__(self, body):
        q = local(body.p)
        faces = body.faces[(body.faces < body.sections["complexion"][1]).all(1)]
        near = q[faces]
        middle = near.mean(1)
        self.skin = near[(middle[:, 1] < -2) & (middle[:, 2] > -2)].transpose(1, 0, 2)
        chin = q[body.section("complexion")]
        self.low = chin[(abs(chin[:, 0]) < 2) & (chin[:, 2] > 4), 1].min()

    def rest(self, path, clear):
        """Move a lock out along the rays from the jaw's core until it clears the skin."""
        way = path - self.CORE
        reach = np.linalg.norm(way, axis=1)
        way = way / reach[:, None]
        skin, *_ = hits(np.broadcast_to(self.CORE, way.shape), way, *self.skin)
        push = np.where(skin > 0, np.maximum(0, skin + clear - reach), 0)
        # Spread each push along the lock, so that it bends instead of kinking.
        wide = np.pad(push, 1, mode="edge")
        wide = np.maximum(push, 0.7 * np.maximum(wide[:-2], wide[2:]))
        return path + way * wide[:, None]


def moustache(trim, w, h, tint, *, reach=4.4, drop=1.5, width=0.72, curl=0):
    """Two locks that meet under the nose, lie on the lip and run into the beard."""
    lip = trim.lip
    f = np.linspace(0, 1, 12)
    for sign in (-1, 1):
        x = sign * w * (-0.25 + (reach + 0.25) * f)
        y = lip.line(np.clip(x, -lip.corner, lip.corner)) + 0.42 - h * drop * f**3.2 + h * curl * f**5
        if trim.jaw:
            # A wide smile lifts the corners of the mouth, so the lock rides higher there.
            y += 0.36 * np.exp(-((abs(x) - lip.corner) / 1.7) ** 2)
        size = 0.02 + width * taper(f, tip=2.2, root=0.75, full=0.3)
        # Rest on the highest skin under the width of the lock.
        z = np.max([lip.front(x, y + k * size) for k in (-0.6, 0, 0.6)], axis=0)
        seen = np.isfinite(z)
        z = np.interp(f, f[seen], z[seen])
        z = np.convolve(np.pad(z, 1, mode="edge"), [0.25, 0.5, 0.25], "valid")
        path = np.column_stack([x, y, z + 0.12 + 0.6 * f**2])
        out = np.column_stack([sign * 0.75 * f, 0.3 * (1 - f), 1 + 0 * f])
        points, normals, faces = ribbon(path, unit(out), size, 0.5)
        trim.add(points, normals, faces, tint, "Head")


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
    skin = trim.jaw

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
        # A long chin draws the front locks down with it.
        chin = max(0, h * (y - 2.4 - reach) - skin.low + 1.8) / h * ease(0.8, 0.2, abs(u))
        fall = (2.4 + 2.6 * abs(u) ** 2 + reach + chin) * t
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
        path = skin.rest(path, 0.8 * ease(0, 0.2, t) - 0.4 + 0.5 * proud)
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
    moustache(trim, w, h, tint * 0.95)
    trim.hair.update(range(first, len(trim.parts)))
