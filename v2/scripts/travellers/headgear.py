"""Helmets, hats and bands laid on shells just outside the hair."""

from math import pi

import numpy as np
from clumps import CENTRE, SKULL, ease, outward
from geometry import local, rgb, rings, unit, world
from neck import hits

BRONZE, GOLD, RIM = "b07d3c", "e2ae52", "d6a24c"


def around(theta, turns, values):
    """A smooth, mirrored profile of the turn from the brow to the nape."""
    a = np.linspace(0, pi, 181)
    v = np.interp(a, turns, values)
    for _ in range(3):
        v = np.convolve(np.r_[v[8:0:-1], v, v[-2:-10:-1]], np.ones(17) / 17, "valid")
    return np.interp(np.abs(np.arctan2(np.sin(theta), np.cos(theta))), a, v)


class Shell:
    """An ellipsoid round the skull, with a rim and an optional swell."""

    def __init__(self, shape, grow, rim, swell=None):
        self.scale = np.array([*shape[:2], 1.0])
        self.radii = SKULL + grow
        self.turns, self.angles = rim
        self.swell = swell or (lambda theta, phi: 0 * theta)

    def rim(self, theta):
        return around(theta, self.turns, self.angles)

    def at(self, theta, phi, out=0):
        theta, phi, out = np.broadcast_arrays(theta, phi, out)
        ray = outward(theta, phi)
        return (CENTRE + ray * (self.radii + (self.swell(theta, phi) + out)[..., None])) * self.scale

    def press(self, parts, room=0.3, fade=0.35, above=None):
        """Lay the hair flat under the shell and let it spring free past the rim."""
        for points, *_, bone in parts:
            if bone != "Head":
                continue
            q = local(points) / self.scale - CENTRE
            ray = unit(q / self.radii)
            theta, phi = np.arctan2(ray[:, 0], ray[:, 2]), np.arccos(np.clip(ray[:, 1], -1, 1))
            reach = 1 / np.linalg.norm(ray / SKULL, axis=1)
            outer = np.linalg.norm(ray * (self.radii + self.swell(theta, phi)[:, None]), axis=1)
            rise = np.linalg.norm(q, axis=1) - 0.97 * reach
            space = np.maximum(0.25, outer - room - 0.97 * reach)
            flat = np.where(rise > 0, space * (1 - np.exp(-np.maximum(rise, 0) / space)), rise)
            past = phi - self.rim(theta)
            hold = 1 - ease(0.04, fade, past)
            if above is not None:
                hold = hold * ease(-fade, -above, past)
            q *= (1 + hold * (flat - rise) / np.maximum(np.linalg.norm(q, axis=1), 1e-6))[:, None]
            points[:] = world((q + CENTRE) * self.scale)


def bury(parts, w, h):
    """Sink the fringe under the skin when a hat covers the forehead."""
    for points, *_, bone in parts:
        if bone != "Head":
            continue
        q = local(points) / [w, h, 1]
        turn = np.abs(np.arctan2(q[:, 0], q[:, 2] + 1.2))
        hold = ease(1.18, 1.0, turn) * ease(-4.5, -3, q[:, 1]) * (q[:, 2] > 0)
        middle = CENTRE + [0, 1, 0]
        q = middle + (q - middle) * (1 - 0.3 * hold)[:, None]
        points[:] = world(q * [w, h, 1])


def sheet(trim, grid, color, closed=True, shade=None, flip=False):
    """Rows run from the lower edge up; columns run from the brow to the wearer's left."""
    rows, n = grid.shape[:2]
    across = np.roll(grid, -1, 1) - np.roll(grid, 1, 1) if closed else np.gradient(grid, axis=1)
    normal = unit(np.cross(across, np.gradient(grid, axis=0)))
    if closed:
        faces = rings(n, rows)
    else:
        k = (np.arange(rows - 1)[:, None] * n + np.arange(n - 1)).ravel()
        faces = np.stack([k, k + 1, k + n, k + 1, k + n + 1, k + n], 1).reshape(-1, 3)
    if flip:
        normal, faces = -normal, faces[:, ::-1]
    color = np.broadcast_to(rgb(color) if isinstance(color, str) else color, grid.shape)
    if shade is not None:
        color = color * np.broadcast_to(np.asarray(shade)[..., None], grid.shape)
    trim.add(grid, normal, faces, color.reshape(-1, 3), "Head")
    return len(trim.parts) - 1


def leaf(trim, root, tip, face, width, color, cup=0.25, bow=0, steps=6, edge=0.72, point=1.0):
    """A pointed blade with a raised midrib, for laurels and feathers."""
    root, tip, face = (np.asarray(v, float) for v in (root, tip, face))
    along = tip - root
    face = unit(face - along * (face @ along) / (along @ along))
    side = np.cross(unit(along), face)
    t = np.linspace(0, 1, steps)[:, None]
    spread = width * (0.02 + np.sin(pi * (0.08 + 0.92 * t**0.8)).clip(0) ** point)
    mid = root + along * t + face * bow * np.sin(pi * t)
    grid = np.stack([mid - side * spread, mid + face * cup * width, mid + side * spread], 1)
    return sheet(trim, grid, color, closed=False, shade=[edge, 1.12, edge])


def turns(n):
    return np.arange(n) * 2 * pi / n


def ribbon(trim, shell, half, color, rise=0.5, n=48, wave=None):
    """A band with soft edges that sits in the hair along the shell's rim."""
    a = turns(n)
    v = np.array([1, 0.8, 0, -0.8, -1])[:, None] * half / 11.5
    out = np.array([-0.35, 0.65, 1, 0.65, -0.35])[:, None] * rise
    if wave is not None:
        out = out * (1 + wave(a))
    return sheet(trim, shell.at(a, shell.rim(a) + v, out), color)


# Attic, Argive and other city helmets differ in the finish.
HELMS = {
    "lapis": "engraved", "moss": "rivets", "ochre": "ridge", "brown": "plain", "sand": "pilos",
    "scarlet": "engraved", "ivory": "gilded", "oxblood": "rivets",
}


def helmet(trim, recipe, hair):
    w, h = recipe["face"][:2]
    kind = HELMS.get(recipe.get("palette"), "plain")
    crest = "crest" in recipe["details"]
    tone = {"gilded": "c08a3c", "pilos": "a98a5e", "plain": "a0743e"}.get(kind, BRONZE)
    edge = RIM
    brimmed = kind == "pilos"
    grow = np.array([1.75, 1.9, 1.7]) if brimmed else np.array([1.15, 1.7, 1.35])
    if brimmed:
        rim = [0, 0.6, 1.3, 1.9, pi], [1.24, 1.27, 1.38, 1.5, 1.56]
    else:
        rim = [0, 0.35, 0.9, 1.25, 1.65, 2.05, 2.5, pi], [1.22, 1.27, 1.42, 1.5, 1.5, 1.72, 1.98, 2.04]

    def line(theta):
        # The brow band rises over the forehead and runs back above the ears.
        if brimmed:
            return around(theta, [0, pi], [1.13, 1.42])
        return around(theta, [0, 0.4, 1.0, 1.6, 2.3, pi], [0.8, 0.93, 1.14, 1.27, 1.46, 1.53])

    def swell(theta, phi):
        low = around(theta, *rim)
        behind = ease(1.7, 2.5, np.abs(np.arctan2(np.sin(theta), np.cos(theta))))
        flare = 0.15 * (1 - behind) * ease(low - 0.3, low, phi) + 0.8 * behind * ease(low - 0.45, low + 0.05, phi) ** 1.4
        if brimmed:
            flare = 2.6 * ease(low - 0.1, low + 0.02, phi)
        ridge = 0.55 * np.exp(-((np.sin(phi) * np.sin(theta) / 0.055) ** 2)) * (kind == "ridge") * ease(1.35, 1.0, phi)
        cone = 1.8 * ease(0.75, 0, phi) if brimmed else 0
        return flare + ridge + cone

    shell = Shell((w, h), grow, rim, swell)
    shell.press(hair, 0.45, 0.4)
    bury(hair, w, h)
    a = turns(48)
    low, mark = shell.rim(a), line(a)
    lower = mark + (low - mark) * np.linspace(1, 0.06, 5)[:, None]
    upper = mark * np.sin(np.linspace(1.5, 0.012, 10))[:, None] / np.sin(1.5)
    # The band stands proud of the bowl with one clean step between them.
    out = np.r_[np.full(5, 0.32), np.zeros(10)][:, None]
    phi = np.concatenate([lower, upper])
    grid = shell.at(a, phi, out)
    shade = np.ones(grid.shape[:2])
    shade[:5] *= 1.1
    metal = [sheet(trim, grid, tone, shade=shade)]
    inside = np.linspace(1, 0.55, 4)[:, None]
    metal.append(sheet(trim, shell.at(a, mark + (low - mark) * inside, 0.12), "5d4028", flip=True))
    loop = np.r_[a, a[0]]
    start = len(trim.parts)
    trim.cord(shell.at(loop, shell.rim(loop), 0.32), 0.27, edge, n=5)
    trim.cord(shell.at(loop, line(loop), 0.3), 0.2, edge, n=4)
    if kind in ("engraved", "gilded"):
        # A second ridge follows the band between two rosettes.
        t = np.linspace(-1.02, 1.02, 30)
        trim.cord(shell.at(t, 0.5 * line(t) + 0.5 * shell.rim(t), 0.44), 0.17, GOLD, n=4)
        for t in (-1.02, 1.02, *([0] if kind == "gilded" else [])):
            spot = 0.5 * line(t) + 0.5 * shell.rim(t)
            for size, out in ((0.85, 0.42), (0.42, 0.8)):
                trim.bead(shell.at(t, spot, out), [size, size, 0.7 * size], GOLD if size < 0.5 else edge, n=10)
    if kind == "rivets":
        for t in np.linspace(-1.2, 1.2, 9):
            spot = shell.at(t, 0.5 * line(t) + 0.5 * shell.rim(t), 0.45)
            trim.bead(spot, [0.38, 0.38, 0.3], GOLD, n=7)
    if kind == "pilos":
        for f in (0.68, 0.38):
            trim.cord(shell.at(loop, f * line(loop), 0.05), 0.2, tone, n=5)
    if not brimmed:
        cheeks(trim, recipe, hair, tone, edge)
        for s in (-1, 1):
            trim.bead(shell.at(s * 1.12, 1.33, 0.5), [0.5, 0.5, 0.4], GOLD, n=7)
    metal += range(start, len(trim.parts))
    trim.metal.update(metal)
    if crest:
        plume(trim, shell, kind)


def jowl(trim, recipe, sink=0, clear=0.2):
    """How far out a strap or cheek guard lies, always clear of the finished cheek."""
    w, h = recipe["face"][:2]
    rows = np.linspace(-11, 4, 61)
    # Widths at the ear, the cheekbone and beside the mouth, down the face.
    at = [np.interp(rows, [-11, -9, -7, -5, -3, -1, 2, 4], v) for v in (
        [3.6, 4.6, 5.9, 7.2, 8.4, 8.8, 9.0, 9.1],
        [3.9, 5.0, 6.1, 7.05, 7.95, 8.3, 8.5, 8.6],
        [3.7, 4.5, 5.3, 6.0, 6.9, 7.35, 7.4, 7.4],
    )]
    for _ in range(2):
        at = [np.convolve(np.pad(v, 4, "edge"), np.ones(9) / 9, "valid") for v in at]

    def usual(y, z):
        ear, bone, lip = (np.interp(y, rows, v) for v in at)
        f = np.clip(z / 3, -1, 2.4)
        return w * (ear - sink + f * (2 * bone - 1.5 * ear - 0.5 * lip) + f * f * (0.5 * ear - bone + 0.5 * lip))

    high, deep = np.linspace(-11, 4, 31), np.linspace(-0.5, 7, 16)
    y, z = (v.ravel() for v in np.meshgrid(high, deep, indexing="ij"))
    skin, *_ = hits(np.stack([0 * y, h * y, z], 1), np.tile([1.0, 0, 0], (len(y), 1)), *trim.skin)
    push = np.where(skin > 0, np.maximum(0, skin + clear - usual(y, z)), 0).reshape(31, 16)
    # Widen the lift and then ease it off, so that the plate stays smooth.
    for blend in (np.max, np.mean):
        wide = np.pad(push, 1, mode="edge")
        push = blend([wide[i : i + 31, j : j + 16] for i in range(3) for j in range(3)], 0)

    def x(y, z):
        a = np.clip((y - high[0]) / (high[1] - high[0]), 0, 29.999)
        b = np.clip((z - deep[0]) / (deep[1] - deep[0]), 0, 14.999)
        i, j = a.astype(int), b.astype(int)
        a, b = a - i, b - j
        lift = (1 - a) * ((1 - b) * push[i, j] + b * push[i, j + 1]) + a * (
            (1 - b) * push[i + 1, j] + b * push[i + 1, j + 1])
        return usual(y, z) + lift

    return x


def tuck(parts, w, h, inside, x):
    """Press locks and beard under a strap or plate at the side of the face."""
    for points, *_, bone in parts:
        if bone != "Head":
            continue
        q = local(points)
        y, z = q[:, 1] / h, q[:, 2]
        limit = x(y, z) - 0.25
        over = np.abs(q[:, 0]) - (limit - 0.9)
        flat = limit - 0.9 + 0.9 * (1 - np.exp(-np.maximum(over, 0) / 0.9))
        hold = inside(y, z) * (over > 0) * (np.abs(q[:, 0]) > 3 * w)
        q[:, 0] += np.sign(q[:, 0]) * hold * (flat - np.abs(q[:, 0]))
        points[:] = world(q)


def cheeks(trim, recipe, hair, tone, edge):
    w, h = recipe["face"][:2]
    x = jowl(trim, recipe)
    v = np.linspace(0, 1, 10)
    y = 2.4 - 11.0 * v
    front = 5.7 - 0.8 * np.sin(pi * np.clip(v / 0.7, 0, 1)) + 0.5 * ease(0.6, 0.85, v) - 0.6 * ease(0.85, 1, v)
    back = 0.2 + 1.0 * v + 3.4 * ease(0.45, 1, v) ** 1.3

    def inside(yy, zz):
        a, b = np.interp(-yy, -y, front), np.interp(-yy, -y, back)
        return ease(b - 1.4, b, zz) * ease(a + 1.2, a, zz) * ease(-10, -8.6, yy) * ease(3.4, 2, yy)

    tuck(hair + beards(trim), w, h, inside, x)
    f = np.linspace(0, 1, 6)
    for sign in (-1, 1):
        z = back[::-1, None] + (front - back)[::-1, None] * f
        yy = np.broadcast_to(y[::-1, None], z.shape)
        out = x(yy, z) + 0.12
        grid = np.stack([sign * out, h * yy, z], -1)
        if sign > 0:
            grid = grid[:, ::-1]
        sheet(trim, grid, tone, closed=False, shade=np.linspace(0.96, 1.06, 6) if sign < 0 else np.linspace(1.06, 0.96, 6))
        border = np.concatenate([grid[::-1, 0], grid[0, 1:-1], grid[:, -1]])
        trim.cord(border, 0.21, edge, n=4)


def beards(trim):
    return [trim.parts[i] for i in sorted(trim.hair)]


def plume(trim, shell, kind):
    """One curved fin of horsehair in a bronze holder along the ridge."""
    n = 61
    s = np.linspace(0, 1, n)

    def ridge(phi, out):
        return shell.at(np.where(phi < 0, 0, pi), np.abs(phi), out)

    phi = -0.7 + 2.45 * s
    root = ridge(phi, 1.3 + 0 * s)
    away = unit(ridge(phi, 2.3 + 0 * s) - root)
    # Hair leans forward over the brow and falls down the back.
    lean = np.stack([0 * s, -1.5 * ease(0.7, 1, s), 0.6 * ease(0.3, 0, s) - 0.25 * ease(0.4, 0.8, s)], -1)
    way = unit(away + lean)
    strand = np.arange(n) % 4
    ragged = np.sin(12.9898 * np.arange(n)) * 43758.5453 % 1
    length = 3.2 + 1.4 * np.sin(pi * np.clip(s * 1.2, 0, 1)) + 4.2 * ease(0.75, 1, s)
    length = length * (1 + 0.06 * (ragged - 0.5) - 0.025 * (strand == 2))
    v = np.linspace(0, 1, 7)[:, None]
    bulk = np.array([1.0, 0.95, 0.72, 0.62])[strand] * (0.35 + 0.65 * np.sin(pi * np.clip(0.08 + 0.86 * s, 0, 1)) ** 0.5)
    thick = np.array([0.6, 0.95, 1.1, 1.1, 0.95, 0.65, 0.05])[:, None] * bulk
    spine = root + way * (v * length)[..., None] + away * (0.1 * np.sin(pi * v) * length)[..., None]
    side = thick[..., None] * np.array([1.0, 0, 0])
    grid = np.concatenate([spine + side, (spine - side)[:, ::-1]], 1)
    value = np.array([1.12, 1.0, 0.62, 0.8])[strand] * (0.92 + 0.12 * np.sin(7.3 * np.arange(n)))
    shade = np.r_[value, value[::-1]] * np.array([0.5, 0.75, 0.95, 1.05, 1.1, 1.15, 1.2])[:, None]
    dye = {"gilded": "3a3540", "rivets": "7c2430"}.get(kind, "a8242c")
    trim.hair.add(sheet(trim, grid, dye, shade=shade))
    # The holder is a slim keel that grips the roots.
    m = np.linspace(0, 1, 22)
    keel = -0.73 + 2.3 * m
    rows = [(-0.35, 0.95), (1.1, 0.8), (1.9, 0.92), (1.95, 0.5)]
    half = [np.stack([ridge(keel, np.full(22, o)) + [b, 0, 0] for o, b in rows]),
            np.stack([ridge(keel, np.full(22, o)) - [b, 0, 0] for o, b in rows])[:, ::-1]]
    trim.metal.add(sheet(trim, np.concatenate(half, 1), GOLD))


def felt(trim, shell, color, *, rows=12, n=44, top=0.02, warp=None, shade=None):
    a = turns(n)
    phi = shell.rim(a) * np.linspace(1, top, rows)[:, None]
    grid = shell.at(a, phi)
    if warp is not None:
        grid = warp(grid)
    index = sheet(trim, grid, color, shade=shade)
    trim.cloth[index] = 0.62
    return index


def blend(a, b, t):
    return (rgb(a) ** 0.45 * (1 - t) + rgb(b) ** 0.45 * t) ** 2.2


CAPS = {"slate": "soft", "ochre": "skull", "lapis": "tall", "umber": "tower"}


def cap(trim, recipe, hair):
    """A felt pilos: soft, close, tall or curled forward like a Phrygian cap."""
    w, h = recipe["face"][:2]
    kind = "curled" if recipe["hair"] == "knot" else CAPS.get(recipe.get("palette"), "soft")
    dye = {
        "soft": "85714f", "skull": blend(recipe["lining"], "8a6844", 0.6), "tall": "d3c4a4",
        "tower": "7a5c40", "curled": "b0803f",
    }[kind]
    front, side, back = {
        "soft": (1.03, 1.36, 1.74), "skull": (1.12, 1.4, 1.72), "tall": (1.12, 1.4, 1.7),
        "tower": (1.05, 1.36, 1.72), "curled": (1.05, 1.42, 1.95),
    }[kind]
    rise = {"soft": 0.9, "skull": 0.0, "tall": 6.0, "tower": 5.0, "curled": 0.0}[kind]

    def swell(theta, phi):
        fold = np.sin(2 * theta + 7 * phi + 0.6) * np.sin(pi * np.clip(phi / 1.45, 0, 1)) ** 1.5
        soft = {"soft": 0.62, "curled": 0.3, "skull": 0.08}.get(kind, 0.18)
        top = ease(1.25, 0.05, phi) if kind != "tower" else ease(1.15, 0.5, phi)
        return soft * fold + rise * top**1.2 + (1.6 * np.sin(2 * phi) * np.maximum(0, -np.cos(theta)) if kind == "soft" else 0)

    shell = Shell((w, h), np.array([1.35, 1.1, 1.35]), ([0, 1.3, pi], [front, side, back]), swell)
    shell.press(hair, 0.35, 0.42)
    bury(hair, w, h)

    def warp(p):
        p = p.copy()
        up = np.maximum(0, p[..., 1] - 9 * h)
        if kind == "curled":
            # The filled tip rises, then rolls forward over the brow.
            top = p[7:]
            s = np.linspace(0, 1, len(top) + 1)[1:]
            lean = 2.5 * s**1.7
            middle = p[6].mean(0) + np.stack([0 * s, np.cumsum(np.cos(lean)), np.cumsum(np.sin(lean))], -1) * 14.5 / len(s)
            slim = (1 - 0.74 * ease(-0.05, 0.85, s)) * np.sqrt(np.clip((1.004 - s) / 0.16, 0, 1))
            ring = p[6] - p[6].mean(0)
            high = np.stack([0 * s, np.cos(lean), np.sin(lean)], -1)
            ahead = np.stack([0 * s, -np.sin(lean), np.cos(lean)], -1)
            top[:] = middle[:, None] + slim[:, None, None] * (
                ring[None, :, :1] * [1, 0, 0] + ring[None, :, 1:2] * high[:, None] + ring[None, :, 2:] * ahead[:, None])
        elif kind == "soft":
            p[..., 2] -= 0.35 * up
            p[..., 1] -= 0.12 * up
        elif kind == "tall":
            p[..., 2] -= 0.16 * up
        elif kind == "tower":
            p[..., 2] -= 0.22 * up
            p[..., 0] += 0.05 * up
        return p

    felt(trim, shell, dye, warp=warp, rows=24 if kind == "curled" else 16, n=40)
    # The turned edge is a soft roll with a slight ripple.
    tone = dye if not isinstance(dye, str) else rgb(dye)
    cuff = {"soft": 1.25, "skull": 0.7, "tall": 0.8, "tower": 0.65, "curled": 0.8}[kind]
    roll = ribbon(trim, shell, cuff, tone * 0.9, rise=0.7 if kind == "soft" else 0.45,
                  wave=lambda a: 0.18 * np.sin(5 * a + 0.8))
    trim.cloth[roll] = 0.62


def hat(trim, recipe, hair):
    """The petasos: a low felt crown and a wide brim with a gentle wave."""
    w, h = recipe["face"][:2]
    wings = "wings" in recipe["details"]
    wide = 10.5 if recipe.get("palette") == "sea" else 7.6 if wings else 5.4
    dye = {"sea": "a5854f"}.get(recipe.get("palette"), "93683a" if wings else "a87a3a")
    shell = Shell((w, h), np.array([1.5, 0.7, 1.5]), ([0, 1.3, pi], [1.13, 1.25, 1.4]),
                  lambda theta, phi: 0.25 * np.sin(3 * theta + 1) * np.sin(phi) ** 2 * ease(1.2, 0.6, phi)
                  + (1.6 * ease(0.9, 0, phi) if wide < 6 else 0))
    shell.press(hair, 0.35, 0.42)
    bury(hair, w, h)
    n = 52
    a = turns(n)
    low = shell.rim(a)
    crown = shell.at(a, low * np.sin(np.linspace(1.5, 0.015, 11))[:, None])
    base = shell.at(a, low)
    out = outward(a, 0 * a + pi / 2)
    f = np.linspace(1, 0.08, 7)[:, None]
    drop = 0.34 if wide < 6 else 0.13
    wave = 0.95 * np.sin(2 * a + 0.5) + 0.55 * np.sin(3 * a + 2.0)
    brim = base + out * (wide * f)[..., None] + np.stack(
        [0 * f * a, 0.25 - drop * wide * f**1.3 + wide / 10 * wave * f**1.5 + 0 * a, 0 * f * a], -1)
    trim.cloth[sheet(trim, np.concatenate([brim, crown]), dye)] = 0.6
    under = np.concatenate([brim, base[None]]) - [0, 0.32, 0]
    under[0] += [0, 0.3, 0]
    trim.cloth[sheet(trim, under, blend(dye, "3b2a20", 0.35), flip=True)] = 0.6
    loop = np.r_[np.arange(n), 0]
    trim.cord(brim[0][loop], 0.24, blend(dye, "3b2a20", 0.25), n=5)
    band = Shell((w, h), shell.radii - SKULL, ([0, 1.3, pi], [1.03, 1.15, 1.3]), shell.swell)
    trim.cloth[ribbon(trim, band, 0.75, "5a3a26", rise=0.22)] = 0.6
    # The chin cord drops in front of the ears and ties under the jaw.
    x, near = jowl(trim, recipe), jowl(trim, recipe, 0.42, 0.1)
    t = np.linspace(0, 1, 16)
    y = 3.4 - 12.6 * t
    z = 3.4 - 1.0 * np.sin(pi * t) - 0.6 * t**2
    inside = lambda yy, zz: 0.8 * np.exp(-(((zz - np.interp(-yy, -y, z)) / 0.6) ** 2)) * ease(-9, -7, yy)
    tuck(hair + beards(trim), w, h, inside, x)
    for sign in (-1, 1):
        reach = near(y, z) * np.sqrt(np.maximum(0, 1 - ease(0.78, 1.0, t) ** 1.5))
        trim.cord(np.stack([sign * reach, h * y, z], -1), 0.2, "5a3a26", n=5)


def scarf(trim, recipe, hair):
    """A head cloth over the bun, tied at the nape with its ends hanging."""
    w, h = recipe["face"][:2]
    knot = recipe["hair"] == "knot"

    def swell(theta, phi):
        way = outward(theta, phi)
        bun = np.exp(-((way - outward(pi, 1.42)) ** 2).sum(-1) / 0.42)
        turn = np.abs(np.arctan2(np.sin(theta), np.cos(theta)))
        fold = np.cos(9 * phi + 2.2 * turn) * ease(0.5, 1.5, turn)
        return 4.3 * knot * bun + 0.3 * fold * np.sin(phi)

    rim = [0, 0.7, 1.15, 1.6, 2.1, pi], [0.95, 1.1, 1.5, 1.82, 2.15, 2.35]
    shell = Shell((w, h), np.array([1.5, 1.3, 1.5]), rim, swell)
    shell.press(hair, 0.35, 0.3)
    dye = rgb(recipe["lining"])
    index = felt(trim, shell, dye, rows=15, n=52)
    hem = ribbon(trim, shell, 0.8, dye * 0.92, rise=0.4)
    trim.cloth.update({index: 0.62, hem: 0.62})
    tie = shell.at(pi, 2.22, 0.5)
    trim.bead(tie, [1.5, 1.2, 1.1], dye * 0.9, n=10)
    trim.cloth[len(trim.parts) - 1] = 0.62
    for sign, long in ((-1, 9.5), (1, 7.5)):
        tail(trim, tie, sign, long, 1.7, dye * (0.95 + 0.05 * sign), 0.62)


def tail(trim, root, sign, long, wide, color, weight):
    """A loose cloth end that hangs from a knot at the back of the head."""
    t = np.linspace(0, 1, 9)[::-1]
    mid = root + np.stack([sign * (0.5 + 2.2 * t - 0.8 * t**2), -long * t, -0.7 - 1.6 * np.sin(1.6 * t) + 0.5 * np.sin(5 * t)], -1)
    half = wide * (0.35 + 0.65 * ease(0, 0.5, t))
    v = np.linspace(-1, 1, 5)
    grid = mid[:, None] + np.stack([0.75 * half[:, None] * v, 0 * v * t[:, None], 0.65 * sign * half[:, None] * v - 0.3 * np.cos(2.6 * v) * t[:, None]], -1)
    trim.cloth[sheet(trim, grid[:, ::-1], color, closed=False)] = weight


def seat(recipe):
    """The line a band follows: hairline at the brow, under the bun behind."""
    tied = recipe["hair"] in ("knot", "queue", "ringlets")
    front, side, back = (0.98, 1.38, 2.0) if tied else (1.0, 1.28, 1.6)
    rim = [0, 0.6, 1.5, pi], [front, front + 0.06, side, back]
    if recipe["hair"] == "tonsure":
        # A bald head has no hair to fill the gap at the temples.
        return Shell(recipe["face"], np.zeros(3), rim, lambda theta, phi: around(theta, [0, 0.8, 1.6, pi], [0.25, 0.25, -0.35, 0.1]))
    return Shell(recipe["face"], np.array([1.15, 1.0, 0.3]), rim)


def fillet(trim, recipe, hair):
    """A single flat ribbon, knotted at the back."""
    shell = seat(recipe)
    shell.press(hair, 0.25, 0.32, 0.05)
    dye = rgb(recipe["lining"])
    trim.cloth[ribbon(trim, shell, 0.95, dye, rise=0.27)] = 0.62
    if recipe["hair"] == "tonsure":
        return
    tie = shell.at(pi, shell.rim(pi), 0.5)
    trim.bead(tie, [1.0, 0.8, 0.7], dye * 0.88, n=9)
    trim.cloth[len(trim.parts) - 1] = 0.62
    if "veil" not in recipe["details"]:
        for sign, long in ((-1, 7.5), (1, 6)):
            tail(trim, tie, sign, long, 0.75, dye * (0.95 + 0.05 * sign), 0.62)


def diadem(trim, recipe, hair):
    """A fitted gold band with a few low points over the brow."""
    shell = seat(recipe)
    shell.press(hair, 0.25, 0.32, 0.05)
    first = len(trim.parts)
    points = 9
    # Columns fall on every tip and valley, so the points stay crisp.
    a = np.r_[np.linspace(-1.12, 1.12, 2 * points + 1), np.linspace(1.12, 2 * pi - 1.12, 30)[1:-1]]
    k = np.arange(len(a))
    tip = np.where((k < 2 * points + 1) & (k % 2 == 1), 1, 0) * (0.75 + 1.5 * np.exp(-((a / 0.42) ** 2)))
    v = np.array([0.72, 0.6, 0, -0.6, -0.72])[:, None] - np.array([0, 0, 0, 0, 1])[:, None] * tip
    out = np.array([-0.3, 0.36, 0.5, 0.42, 0.3])[:, None]
    sheet(trim, shell.at(a, shell.rim(a) + v / 11.5, out), GOLD)
    loop = np.linspace(-pi, pi, 61)
    for level in (0.62, -0.5):
        trim.cord(shell.at(loop, shell.rim(loop) + level / 11.5, 0.42), 0.13, "f3cb74", n=4)
    trim.metal.update(range(first, len(trim.parts)))
    trim.bead(shell.at(0, shell.rim(0) - 0.02, 0.62), [0.62, 0.78, 0.45], recipe["cloth"], n=9)


def laurel(trim, recipe, hair):
    """Two sprays of overlapping leaves that meet above the brow."""
    shell = seat(recipe)
    shell.press(hair, 0.3, 0.36, 0.05)
    gilt = recipe["hair"] == "knot" and "veil" not in recipe["details"]
    first = len(trim.parts)
    a = np.linspace(-pi, pi, 41)
    trim.cord(shell.at(a, shell.rim(a), 0.35), 0.26, "b98a3e" if gilt else "6b5a30", n=5)
    count = 10
    for sign in (-1, 1):
        for i in range(count):
            t = 0.2 + 2.5 * (1 - (i + 0.5) / count)
            for j in (-1, 1):
                t -= 0.05 * (j > 0)
                b = max(0.05, t - 0.33)
                p = shell.at(sign * t, shell.rim(t), 0.35 + 0.02 * i)
                q = shell.at(sign * b, shell.rim(b) + j * 0.17, 1.0 + 0.03 * i)
                out = unit(shell.at(sign * t, shell.rim(t), 2) - p) + [0, -0.15 * j, 0]
                shade = 1.0 + 0.09 * ((i + (j > 0)) % 3 - 1)
                leaf(trim, p, q, out, 0.9, rgb("d8a548" if gilt else "7f9440") * shade, bow=0.25)
    if gilt:
        trim.metal.update(range(first, len(trim.parts)))


def polos(trim, recipe, hair):
    """The tall fluted crown of the Persian queen."""
    w, h = recipe["face"][:2]
    shell = Shell((w, h), np.array([1.3, 1.0, 1.1]), ([0, pi], [1.02, 1.3]))
    shell.press(hair, 0.4, 0.3)
    n = 72
    a = turns(n)
    flute = 1 + 0.04 * np.where(np.arange(n) % 3 == 0, -1, 0.5)
    rows = [(5.9, 9.7, 1), (7.2, 9.75, 1), (7.2, 9.5, 0), (11.9, 9.6, 0), (11.9, 9.85, 1), (12.8, 9.85, 1), (12.85, 9.0, 1), (12.5, 0.1, 1)]
    grid = np.stack([
        np.stack([w * r * (1 if plain else flute) * np.sin(a), 0 * a + h * y, 1.04 * r * (1 if plain else flute) * np.cos(a) - 1.0], -1)
        for y, r, plain in rows
    ])
    shade = np.array([1.1, 1.1, 0.9, 1.0, 1.1, 1.1, 0.9, 0.8])[:, None] * np.ones(n)
    shade[2:4, ::3] *= 0.62
    trim.metal.add(sheet(trim, grid, GOLD, shade=shade))
    trim.bead([0, 6.6 * h, 9.2], [0.8, 0.95, 0.5], recipe["cloth"], n=9)


def horns(trim):
    f = np.linspace(0, 1, 15)
    for s in (-1, 1):
        a = -0.35 + 2.0 * f
        path = np.stack([s * (5.4 + 6.0 * np.sin(a * 0.95 + 0.33)), 6.3 + 12.4 * f**1.05, 2.5 - 2.4 * np.sin(pi * f) + 1.8 * f**2], -1)
        ring = 1 - 0.05 * (np.arange(15) % 2) * (f < 0.6)
        shade = np.interp(f, [0, 0.35, 0.85, 1], [0.62, 0.95, 1.05, 0.42])
        trim.cord(path, 0.05 + 1.75 * (1 - f) ** 0.7 * ring * ease(-0.06, 0.12, f), np.repeat(shade, 8)[:, None] * rgb("ddd0a6"), n=8)


def wings(trim, recipe):
    """Two short gilded wings spring from the hat band and sweep back."""
    w, h = recipe["face"][:2]
    first = len(trim.parts)
    for s in (-1, 1):
        root = np.array([s * 10.2 * w, 7.0 * h, 3.0])
        for layer, (count, long, wide, dye) in enumerate(((7, 13.0, 1.35, "dcae58"), (5, 7.0, 1.25, "f3d48c"))):
            for i in range(count):
                a = 0.3 + 0.16 * i + 0.1 * layer
                way = unit(np.array([s * (0.3 + 0.04 * i), np.sin(a), -np.cos(a)]))
                start = root + [s * (0.3 + 0.35 * layer), 0.22 * i, 0.5 * layer]
                leaf(trim, start, start + way * long * (1 - 0.075 * i), [s, 0.3, 0.2], wide,
                     rgb(dye) * (0.84 + 0.05 * i), bow=0.7, steps=7, point=0.55)
        trim.bead(root + [s * 0.4, 0.4, 0.6], [0.9, 0.9, 0.9], GOLD, n=8)
    trim.metal.update(range(first, len(trim.parts)))


def hoopoe(trim, recipe):
    """A fan of tawny feathers with dark tips, set along the crown."""
    h = recipe["face"][1]
    n = 9
    for i in range(n):
        f = i / (n - 1)
        a = 0.3 - 1.75 * f
        way = np.array([0.05 * (-1) ** i, np.cos(a), np.sin(a)])
        long = 7.2 + 3.2 * np.sin(pi * (0.15 + 0.75 * f))
        b = 0.4 - 1.4 * f
        root = np.array([0, 1 + 11.8 * np.cos(b), -1.2 + 11 * np.sin(b)]) * [1, h, 1]
        for lift, face in ((0.12, 1), (-0.12, -1)):
            side = [face, 0, 0]
            index = leaf(trim, root + [lift, 0, 0], root + way * long + [lift, 0, 0], side, 1.35, "c9743a", cup=0.12, steps=9, point=0.6)
            p, m, c, faces, bone = trim.parts[index]
            t = np.repeat(np.linspace(0, 1, 9), 3)
            dark = (t > 0.74)[:, None]
            trim.parts[index] = p, m, np.where(dark, rgb("2f2328"), np.where((t > 0.6)[:, None], rgb("e8d3a8") * 0.95, c)), faces, bone


def serpents(trim):
    """Slim snakes rise from the hair and turn their heads out."""
    f = np.linspace(0, 1, 30)
    coils = ((0.35, 7.0, 0.0), (0.95, 8.0, 1.7), (1.55, 7.2, 3.1), (0.62, 4.5, 4.4))
    for s in (-1, 1):
        for k, (theta, long, phase) in enumerate(coils):
            base = outward(s * theta, 0.62 + 0.12 * k)
            start = CENTRE + base * (SKULL + 0.4)
            way = unit(base + [0, 0.15, 0.15])
            side = unit(np.cross(way, [0, 0.4, 1]))
            swing = np.sin(2 * pi * 1.15 * f + phase) * (0.5 + 1.6 * f)
            path = start + np.outer(long * f, way) + np.outer(swing, side) + np.outer(2.6 * f**3, [0, -0.5, 1])
            size = 0.95 * (1 - 0.42 * f) * np.where(f < 0.08, 0.8, 1)
            band = np.where(np.arange(30) % 4 < 2, 1.0, 0.72)
            trim.cord(path, size, np.repeat(band, 6)[:, None] * rgb("77803e"), n=6)
            ahead = unit(path[-1] - path[-3])
            flat = unit(np.cross(ahead, side))
            t = np.linspace(0, 1, 7)
            head = path[-1] + np.outer(2.7 * t - 0.3, ahead)
            trim.cord(head, 0.05 + np.array([0.5, 0.95, 1.12, 1.0, 0.78, 0.5, 0.05]), "8b9348", n=8)
            for e in (-1, 1):
                trim.bead(head[3] + 0.72 * e * unit(np.cross(ahead, flat)) + 0.35 * flat, [0.26] * 3, "17100f", n=5)


def ears(trim, recipe):
    """Long pointed satyr ears, cupped, with a darker hollow."""
    w = recipe["face"][0]
    f = np.linspace(0, 1, 9)
    for s in (-1, 1):
        path = np.stack([s * (7.2 * w + 8.2 * f), -2.2 + 2.2 * f + 2.6 * f**2, 1.2 - 1.4 * f], -1)
        size = 0.06 + 2.1 * np.sin(pi * (0.2 + 0.8 * f)) ** 0.8
        trim.cord(path, size, recipe["skin"], flat=0.35, n=8)
        front = np.array([0.15 * s, 0.1, 1])
        leaf(trim, path[1] + [0, 0, 0.75], path[7] + [0, -0.1, 0.3], front, 1.15, rgb(recipe["skin"]) * [0.75, 0.5, 0.5],
             cup=-0.25, steps=7, edge=1.0)
