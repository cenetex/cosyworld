"""Shape woven cloth on the shared rig: folds, fits and clean dye seams, in cm."""

import numpy as np
from drawn import ease
from face_shapes import bell
from geometry import unit

LEGS = {1: ([36, 59, 98], [17.8, 14, 6], [-2.4, -0.3, 0]), -1: ([36, 59, 98], [-9, -8.6, -8], [2.4, 4.5, 0])}
RIGHT = [-19.7, 137.1, 0], [-24, 114.6, 3.1], [-14.7, 93.6, 17.3]
ARMS = {"R": RIGHT, "L": ([7.7, 140.9, 0], [16, 118.6, 4.4], [36.5, 123, 24.3])}
FITS = {"tails": 1.62, "overalls": 1.22, "short": 1.3, "uniform": 0.9, "apron": 0.84}


def crisp(part, limit=0.14):
    """Split vertices where a quad changes dye, so each colour ends at a seam."""
    p, n, color, faces, bone = part
    lead = np.repeat(faces.reshape(-1, 6)[:, 0], 2)
    dye = np.repeat(color[lead][:, None], 3, axis=1)
    far = abs(color[faces] - dye).sum(2) > limit * (color[faces] + dye).sum(2)
    pairs = np.column_stack([faces[far], np.repeat(lead[:, None], 3, axis=1)[far]])
    pairs, spot = np.unique(pairs, axis=0, return_inverse=True)
    faces = faces.copy()
    faces[far] = len(p) + spot.ravel()
    v, q = pairs.T
    return np.vstack([p, p[v]]), np.vstack([n, n[v]]), np.vstack([color, color[q]]), faces, bone


def bend(body, slot, warp):
    """Move a panel through a field and turn its normals along with it."""
    region = body.section(slot)
    q = body.p[region] * 100
    jac = np.stack([(warp(q + d * 0.01) - warp(q - d * 0.01)) / 0.02 for d in np.eye(3)], 1)
    body.normal[region] = unit(np.linalg.solve(jac, body.normal[region][..., None])[..., 0])
    body.p[region] = warp(q) * 0.01


def legs(relief):
    """Push each trouser leg out from its bone by relief(height, angle, radius)."""

    def warp(q):
        x, y, z = q.T
        out = q.copy()
        for side, (heights, xs, zs) in LEGS.items():
            mine = (x - 3.5) * side > 0
            dx, dz = x - np.interp(y, heights, xs), z - np.interp(y, heights, zs)
            r = np.maximum(np.hypot(dx, dz), 1e-3)
            inner = 1 - 0.6 * ease(0, 0.8, -side * dx / r) * ease(50, 66, y)
            push = relief(y, np.arctan2(dz, side * dx), r) * inner / r * mine
            out[:, 0] += dx * push
            out[:, 2] += dz * push
        return out

    return warp


def gather(y, a):
    """Two or three broken folds over the boot, a crease behind the knee and a long drag down the front."""
    boot = bell(y - 48, 7) * (0.75 + 0.45 * np.sin(a - 0.5)) * np.cos(2 * np.pi * y / 7.2 + 0.9 * np.cos(a))
    knee = bell(y - 63, 6) * np.clip(-np.sin(a), 0, 1) ** 1.5 * np.cos(2 * np.pi * y / 6.6)
    drag = 0.35 * np.sin(2 * a + 0.13 * y) * bell(y - 72, 16)
    return 0.8 * boot + 0.6 * knee + drag


def press(body):
    """Iron both trouser legs to one smooth shape below the hip, then lay in a few folds."""
    region = body.section("trousers")
    q = body.p[region] * 100
    x, y, z = q.T
    amount = ease(92, 76, y)
    shape = np.interp(y, [32, 37, 41, 46, 52, 60, 68, 78, 92], [5.3, 5.6, 7.3, 7.9, 7.4, 7.2, 7.5, 8, 8.5])
    for side, (heights, xs, zs) in LEGS.items():
        dx, dz = (x - np.interp(y, heights, xs)) * side, z - np.interp(y, heights, zs)
        r, a = np.maximum(np.hypot(dx, dz), 1e-3), np.arctan2(dz, dx)
        fit = shape + gather(y, a) * ease(37, 43, y) - 0.45 * np.sin(a) * bell(y - 48, 14)
        scale = np.where((x - 3.5) * side > 0, 1 + amount * (fit / r - 1), 1)
        q[:, 0] += side * dx * (scale - 1)
        q[:, 2] += dz * (scale - 1)
    start, end = body.sections["trousers"]
    faces = body.faces[((body.faces >= start) & (body.faces < end)).all(1)] - start
    corners = q[faces]
    flat = np.cross(corners[:, 1] - corners[:, 0], corners[:, 2] - corners[:, 0])
    smooth = np.zeros_like(q)
    for corner in faces.T:
        np.add.at(smooth, corner, flat)
    body.normal[region] = unit(body.normal[region] * (1 - amount[:, None]) + unit(smooth) * amount[:, None])
    body.p[region] = q * 0.01


def arm(side, relief):
    """Push a sleeve out from its bone by relief(distance past the elbow, angle, radius)."""
    s, e, w = map(np.array, ARMS[side])

    def warp(q):
        gaps, roots, along = [], [], []
        for a, b, low, high in ((s, e, -0.5, 1), (e, w, 0, 9)):
            t = np.clip((q - a) @ (b - a) / ((b - a) @ (b - a)), low, high)[:, None]
            roots.append(q - a - t * (b - a))
            gaps.append(np.linalg.norm(roots[-1], axis=1))
            along.append((t[:, 0] - high % 9) * np.linalg.norm(b - a))
        near = gaps[1] < gaps[0]
        away, r = np.where(near[:, None], *roots[::-1]), np.maximum(np.minimum(*gaps), 1e-3)
        flat = ease(-0.2, 0.9, (roots[0] * roots[1]).sum(1) / np.maximum(gaps[0] * gaps[1], 1e-3))
        push = flat * relief(np.where(near, *along[::-1]), np.arctan2(away[:, 2], away[:, 0]), r)
        return q + away * (push / r)[:, None]

    return warp


def swing(q):
    """Drop both front corners of the coat to a point and swing the hem out."""
    x, y, z = q.T
    fall = np.maximum(0, 78 - y) / 33
    turn = np.arctan2(x + 3.5, z)
    drop = 11 * fall**1.3 * bell(abs(turn) - 0.85, 0.65)
    return q + np.column_stack([2 * fall * np.sin(turn), -drop, fall * np.cos(turn)])


def drape_master(body, brass):
    """Give the shared pattern its folds. Every fitted outfit inherits them."""
    for panel, slot in ((body, "coat"), (body, "piping"), (brass, "brooch")):
        bend(panel, slot, swing)
    press(body)


def fit(body, recipe):
    """Cut the trousers and cuffs to the outfit: full, wide, heavy or slim."""
    full = recipe.get("line", {}).get("legs", FITS.get(recipe["cut"], 1)) - 1
    hem = 48 if recipe["cut"] == "short" else 42
    bend(body, "trousers", legs(lambda y, a, r: full * r * ease(98, 72, y) * ease(hem - 5, hem + 8, y)))
    if recipe["cut"] == "tails":
        for side in "LR":
            bend(body, "cuff" + side, arm(side, lambda d, a, r: 0.16 * r))


def skirt(line):
    """Recut a coat below the waist: trim its points, then keep part of its length and flare."""
    waist = 104

    def warp(q):
        x, y, z = q.T
        y = y + 0.95 * np.maximum(0, line["trim"] - y)
        fall = np.maximum(0, waist - y)
        axis = np.interp(y, [36, 98], [4.4, -1.5])
        back = ease(0.35, -0.75, z / np.maximum(np.hypot(x - axis, z), 1e-3))
        long = line["front"] + (line["back"] - line["front"]) * back
        slim = ease(0, line.get("ease", 45), fall)
        wide = 1 - (1 - line["wide"]) * slim
        deep = 1 - (1 - line["deep"]) * slim
        return np.column_stack([axis + (x - axis) * wide, y + fall * (1 - long), z * deep])

    return warp


def recut(body, brass, recipe):
    """Give one traveller a coat outline of their own on the shared pattern."""
    line = recipe.get("line")
    if line:
        for panel, slots in ((body, ("coat", "lapels", "pocket")), (brass, ("pocket", "lapels"))):
            for slot in slots:
                bend(panel, slot, skirt(line))
        lining = body.section("lining")
        gap = 0.012 * ease(1.0, 0.8, body.p[lining, 1:2])
        body.p[lining] += gap * body.normal[lining]


def settle(x, z, cloth):
    """Height of the highest triangle under each point."""
    a, b, c = cloth.transpose(1, 0, 2)
    u, v = b - a, c - a
    area = u[:, 0] * v[:, 2] - u[:, 2] * v[:, 0]
    area = np.where(abs(area) < 1e-9, np.inf, area)
    dx, dz = x[..., None] - a[:, 0], z[..., None] - a[:, 2]
    s = (dx * v[:, 2] - dz * v[:, 0]) / area
    t = (dz * u[:, 0] - dx * u[:, 2]) / area
    inside = (s >= 0) & (t >= 0) & (s + t <= 1) & np.isfinite(area)
    return np.where(inside, a[:, 1] + s * u[:, 1] + t * v[:, 1], -np.inf).max(-1)
