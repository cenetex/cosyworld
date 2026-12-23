"""Sculpt the master neck: a slim throat, two long muscles and a soft flare."""

import numpy as np
from face_shapes import bell
from geometry import local, rings, rot, unit, world

SIDES = 24
# Ring heights in body centimetres, close together where the neck shows.
ROWS = np.array([
    161.5, 158.5, 155.8, 153.8, 152.2, 150.8, 149.5, 148.2,
    147.0, 145.9, 144.8, 143.7, 142.3, 140.0, 137.0, 134.0,
])
GRID = SIDES * len(ROWS)


def ease(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def axis(y):
    """Centre of the shell at each height."""
    return np.interp(y, [140, 145, 150], [-5.7, -6.2, -6.9]), np.interp(y, [140, 145, 150], [0.4, 0.5, 0.4])


def columns():
    """Angles from straight ahead. The fourth column a side rides the muscle."""
    low = np.clip((155 - ROWS) / 11, 0, 1)
    ahead = np.radians(25) * (1 - low)
    muscle = np.radians(100 + (15 - 100) * low**0.8)
    gap = np.minimum(np.radians(11), 0.32 * muscle)
    half = [0.34 * muscle, muscle - gap, muscle, muscle + np.radians(9), muscle + np.radians(22)]
    rest = np.linspace(0, 1, 8)[1:-1, None]
    half += list(half[-1] + rest * (np.pi - half[-1]))
    right = np.array(half)
    turn = np.concatenate([0 * right[:1], right, 0 * right[:1] + np.pi, -right[::-1]])
    return (turn + ahead).T


def hits(origin, way, a, b, c):
    """Farthest crossing of each ray with the old shell, and where it fell."""
    e, f = b - a, c - a
    h = np.cross(way[:, None], f[None])
    det = (e * h).sum(-1)
    det = np.where(abs(det) < 1e-9, 1e-9, det)
    s = origin[:, None] - a
    u = (s * h).sum(-1) / det
    k = np.cross(s, e)
    v = (way[:, None] * k).sum(-1) / det
    t = (f * k).sum(-1) / det
    t = np.where((u > -1e-5) & (v > -1e-5) & (u + v < 1 + 1e-5), t, -1)
    best = t.argmax(1)
    row = np.arange(len(t))
    return t[row, best], best, np.stack([1 - u - v, u, v], -1)[row, best]


def soften(grid, times=4):
    """Average each ring vertex with its neighbours."""
    for _ in range(times):
        rows = np.concatenate([grid[:1], grid, grid[-1:]])
        grid = (grid * 2 + np.roll(grid, 1, 1) + np.roll(grid, -1, 1) + rows[:-2] + rows[2:]) / 6
    return grid


def carve(body):
    part = body.section("neck")
    old = body.p[part] * 100
    inside = (body.faces >= part.start) & (body.faces < part.stop)
    tri = body.faces[inside.all(1)].astype(int) - part.start
    angle = columns()
    y = np.repeat(ROWS, SIDES)
    cx, cz = axis(y)
    origin = np.column_stack([cx, y, cz])
    way = np.column_stack([np.sin(angle.ravel()), 0 * y, np.cos(angle.ravel())])
    reach, face, mix = hits(origin, way, *old[tri].transpose(1, 0, 2))
    if reach.min() <= 0:
        raise ValueError("The neck shell must surround its axis")
    corner = tri[face]
    blend = lambda v: (v[corner] * mix[..., None]).sum(1)
    tint = blend(body.color[part])
    nearest = part.start + corner[np.arange(len(corner)), mix.argmax(1)]

    row = np.repeat(np.arange(len(ROWS)), SIDES)
    column = np.tile(np.arange(SIDES), len(ROWS))
    side = np.minimum(column, SIDES - column)
    shown = ease(143, 146.5, y) * ease(157, 154, y)
    crest = shown * np.select([side == 3, side == 4, side == 2], [1, 0.55, -0.5], 0)
    # Slim below the jaw, then run out along the shoulder line.
    slim = 1 - 0.12 * ease(144.5, 149, y) - 0.05 * bell(y - 151.5, 2.5)
    # Fill the old pit between the collarbones, which cast a hard shadow.
    pit = reach.reshape(len(ROWS), SIDES, 1)
    level = np.maximum(pit, soften(pit, 10)).ravel()
    reach = reach + (level - reach) * ease(149, 147, y) * ease(5.5, 3, side)
    flare = 0.9 * bell(y - 147, 2.2) * ease(3.5, 7, side) * ease(12.5, 9, side)
    reach = reach * slim + flare + 0.34 * crest
    p = origin + reach[:, None] * way

    ends = np.array([[axis(h)[0], h + d, axis(h)[1]] for h, d in ((ROWS[0], 0.4), (ROWS[-1], -1.5))])
    faces = rings(SIDES, len(ROWS))
    a = np.arange(SIDES)
    last = SIDES * (len(ROWS) - 1)
    b = (a + 1) % SIDES
    faces = np.concatenate([
        faces,
        np.stack([b, a, 0 * a + GRID], 1),
        np.stack([a + last, b + last, 0 * a + GRID + 1], 1),
    ])
    # Split hidden base triangles so every labelled vertex stays in use.
    p = np.concatenate([p, ends])
    for m in range(len(p), len(old)):
        i, j, k = faces[-1]
        p = np.concatenate([p, p[[[i, j, k]]].mean(1)])
        faces = np.concatenate([[[i, j, m], [j, k, m], [k, i, m]], faces[:-1]])
    q = p[faces]
    flat = np.cross(q[:, 1] - q[:, 0], q[:, 2] - q[:, 0])
    if ((q.mean(1) - [-6, 146, 0.4]) * flat).sum() < 0:
        faces, flat = faces[:, ::-1], -flat
    normal = np.zeros_like(p)
    for k in range(3):
        np.add.at(normal, faces[:, k], flat)

    # The painted light has a hard edge, so the chest needs calm normals.
    normal = unit(normal)
    grid = normal[:GRID].reshape(len(ROWS), SIDES, 3)
    chest = ease(149, 145.5, ROWS)[:, None, None]
    normal[:GRID] = (grid + (unit(soften(grid)) - grid) * chest).reshape(-1, 3)

    # Lines: a soft groove ahead of each muscle.
    groove = shown * np.select([side == 2, side == 3], [1, -0.25], 0)
    dark = 0.30 * groove
    skin = tint.max(0)
    tint = skin * (tint / skin) ** 0.7 * (1 - dark[:, None] * [0.75, 1.1, 1.1])
    base = np.r_[:GRID, 0, [GRID - 1] * (len(old) - GRID - 1)]
    body.p[part] = p * 0.01
    body.normal[part] = unit(normal)
    body.color[part] = tint[base]
    ids = nearest[base]
    body.bones[part], body.weights[part] = body.bones[ids].copy(), body.weights[ids].copy()
    body.faces = np.concatenate([body.faces[~inside.any(1)], faces + part.start]).astype("<H")


def throat(body, strength):
    """Raise the throat and thicken the muscles on a heavier neck."""
    start = body.section("neck").start
    part = slice(start, start + GRID)
    y = np.repeat(ROWS, SIDES)
    column = np.tile(np.arange(SIDES), len(ROWS))
    side = np.minimum(column, SIDES - column)
    cx, cz = axis(y)
    p = body.p[part] * 100
    out = np.column_stack([p[:, 0] - cx, 0 * y, p[:, 2] - cz])
    apple = 0.75 * bell(y - 149.2, 1.5) * np.select([side == 0, side == 1], [1, 0.35], 0)
    broad = 0.45 * ease(145, 148, y) * ease(1, 4, side)
    body.p[part] = (p + strength * (apple + broad)[:, None] * unit(out)) * 0.01
    body.color[part] *= 1 - strength * 0.16 * (bell(y - 147.4, 0.9) * (side == 0))[:, None]
