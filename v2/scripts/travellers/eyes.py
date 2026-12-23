"""Draw both eyes and brows as clean curves in the master's labelled ranges."""

import numpy as np
from geometry import local, rgb, rot, unit, world

# Inner and outer corner of the open eye, on the neutral head.
INNER, OUTER = np.array([1.46, -0.2]), np.array([5.44, 0.02])
RISE, FALL = 1.32, 0.98
IRIS, PUPIL = 1.17, 0.55
CENTRE = np.array([3.42, 0.1])
SHUT = 0.62
COLUMNS = 21
# Labelled ranges on the right side. The left copies start 600 or 603 later.
PARTS = {
    "white": (2784, 2917), "iris": (2917, 3029), "pupil": (3029, 3106), "spark": (3106, 3163),
    "lash": (3163, 3212), "rim": (3212, 3231), "crease": (3231, 3250), "spare": (3250, 3303),
    "brow": (3303, 3384), "upper": (3987, 4113), "lower": (4113, 4239),
}
BROW = [1.4, 1.9, 2.6, 3.4, 4.2, 5.0, 5.7, 6.25], [2.72, 2.88, 3.05, 3.2, 3.26, 3.17, 2.92, 2.6]
BROW_HALF = [1.4, 1.52, 1.75, 2.3, 3.0, 4.0, 5.0, 5.8, 6.25], [0.12, 0.24, 0.34, 0.4, 0.4, 0.33, 0.22, 0.11, 0.02]


def ease(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def part(name, left=False):
    a, b = PARTS[name]
    shift = 0 if not left else 252 if a >= 3987 else 603 if a >= 3106 else 600
    return slice(a + shift, b + shift)


def arc(s, peak, a, b):
    """A rounded profile with one peak and its own fullness on each side."""
    t = np.where(s < peak, (peak - s) / peak, (s - peak) / (1 - peak))
    p, q = np.where(s < peak, a[0], b[0]), np.where(s < peak, a[1], b[1])
    return np.maximum(0, 1 - np.clip(t, 0, 1) ** p) ** q


def chord(s):
    return INNER[1] + (OUTER[1] - INNER[1]) * s


def across(s):
    return INNER[0] + (OUTER[0] - INNER[0]) * s


def along(x):
    return np.clip((np.asarray(x) - INNER[0]) / (OUTER[0] - INNER[0]), 0, 1)


def top(s):
    return chord(s) + RISE * arc(s, 0.46, (2.3, 0.62), (2.1, 0.72))


def bottom(s):
    return chord(s) - FALL * arc(s, 0.52, (2.2, 0.72), (2.2, 0.8))


def shut(s):
    return chord(s) - SHUT * arc(s, 0.5, (2, 1), (2, 1)) - 0.06


def strip(columns, rows):
    i, j = np.meshgrid(np.arange(columns - 1), np.arange(rows - 1), indexing="ij")
    a = (i * rows + j).ravel()
    return np.concatenate([np.stack([a, a + rows, a + 1], 1), np.stack([a + 1, a + rows, a + rows + 1], 1)])


def tapered(n):
    """Two edges that meet in one point."""
    return np.concatenate([strip(n, 2), [[2 * n - 2, 2 * n, 2 * n - 1]]])


def disc(rings):
    n = rings[1]
    i = np.arange(n)
    j = (i + 1) % n
    faces = [np.stack([0 * i, 1 + i, 1 + j], 1)]
    for k in range(rings[0] - 1):
        a = 1 + k * n
        faces += [np.stack([a + i, a + n + i, a + j], 1), np.stack([a + j, a + n + i, a + n + j], 1)]
    return np.concatenate(faces)


def round_points(centre, radii, rings):
    t = np.arange(rings[1]) * 2 * np.pi / rings[1]
    circle = np.column_stack([np.cos(t), np.sin(t)]) * radii
    return np.concatenate([[centre], *(centre + circle * (k + 1) / rings[0] for k in range(rings[0]))])


def depth(points):
    """A smooth ball that carries the lids over the socket."""
    def terms(x, y):
        x = x - 3.5
        return np.stack([1 + 0 * x, x, y, x * x, x * y, y * y, x**3, x * x * y], -1)

    fit = np.linalg.lstsq(terms(abs(points[:, 0]), points[:, 1]), points[:, 2], rcond=None)[0]
    return lambda x, y: terms(x, y) @ fit


def surface(points, faces):
    a, b, c = points[faces].transpose(1, 0, 2)
    u, v = (b - a)[:, :2], (c - a)[:, :2]
    den = u[:, 0] * v[:, 1] - u[:, 1] * v[:, 0]
    good = (abs(den) > 1e-9) & (a[:, 2] > 3)
    a, b, c, u, v, den = (k[good] for k in (a, b, c, u, v, den))

    def height(x, y):
        dx, dy = np.asarray(x)[:, None] - a[:, 0], np.asarray(y)[:, None] - a[:, 1]
        s, t = (dx * v[:, 1] - dy * v[:, 0]) / den, (dy * u[:, 0] - dx * u[:, 1]) / den
        hit = (s >= -1e-6) & (t >= -1e-6) & (s + t <= 1 + 1e-6)
        z = a[:, 2] + s * (b - a)[:, 2] + t * (c - a)[:, 2]
        return np.where(hit, z, -99).max(1)

    return height


def clear(points, faces, ball):
    """Lower the skin just enough to stay behind the open eye."""
    s, v = (k.ravel() for k in np.meshgrid(np.linspace(-0.02, 1.02, 60), np.linspace(-1.04, 1.04, 28)))
    x, y = across(s), (top(s) + bottom(s)) / 2 + v * (np.maximum(0.1, top(s) - bottom(s)) / 2)
    limit = ball(x, y) - 0.46
    near = faces[(points[faces][:, :, 2] > 3).all(1) & (abs(points[faces][:, :, 0] - 3.4) < 4).all(1)]
    a, b, c = points[near, :2].transpose(1, 0, 2)
    u, w = b - a, c - a
    den = u[:, 0] * w[:, 1] - u[:, 1] * w[:, 0]
    dx, dy = x[:, None] - a[:, 0], y[:, None] - a[:, 1]
    with np.errstate(divide="ignore", invalid="ignore"):
        p = (dx * w[:, 1] - dy * w[:, 0]) / den
        r = (dy * u[:, 0] - dx * u[:, 1]) / den
    at, tri = np.nonzero((p >= 0) & (r >= 0) & (p + r <= 1))
    share = np.stack([1 - p[at, tri] - r[at, tri], p[at, tri], r[at, tri]], 1)
    for _ in range(200):
        over = (share * points[near[tri], 2]).sum(1) - limit[at]
        if over.max() < 0.01:
            break
        push = np.maximum(0, over)[:, None] * share / (share**2).sum(1)[:, None]
        drop = np.zeros(len(points))
        np.maximum.at(drop, near[tri], push)
        points[:, 2] -= 0.7 * drop


def draw(ball, skin):
    """Every piece of one eye at |x|, as points, faces and blink movement."""
    out = {}

    def add(name, xy, lift, faces, move=(0, 0, -0.32)):
        x, y = np.asarray(xy, float).T
        out[name] = np.column_stack([x, y, ball(x, y) + lift]), faces, np.broadcast_to(move, (len(x), 3)).astype(float)

    s = np.linspace(0, 1, 19)
    v = np.linspace(-0.12, 1.12, 7)
    middle = (top(s) + bottom(s)) / 2
    y = middle[:, None] + np.maximum(0.04, (top(s) - bottom(s)) / 2)[:, None] * (2 * v - 1)
    add("white", np.stack([np.repeat(across(s), 7), y.ravel()], 1), -0.34, strip(19, 7))
    for name, size, rings, lift in (("iris", (IRIS, IRIS), (3, 37), -0.18), ("pupil", (PUPIL, PUPIL * 1.1), (2, 38), -0.13)):
        add(name, round_points(CENTRE, size, rings), lift, disc(rings))

    s = np.linspace(0, 1, COLUMNS)
    x, close = across(s), shut(s)
    middle = np.sin(np.pi * s) ** 0.6
    for name, edge, reach in (("upper", top(s), 0.01 + 0.83 * middle), ("lower", bottom(s), -0.01 - 0.64 * middle)):
        spread = np.sign(s - 0.5) * abs(2 * s - 1) ** 3 * 0.5
        k = np.linspace(0, 1, 6)[None]
        rim = edge + reach
        px = x[:, None] + spread[:, None] * k
        py = edge[:, None] + (rim - edge)[:, None] * k
        pz = ball(px, py)
        outer = skin(px[:, -1], py[:, -1]) + 0.05
        pz += (outer - pz[:, -1])[:, None] * k**1.5
        pz = np.maximum(pz, skin(px.ravel(), py.ravel()).reshape(pz.shape) + 0.07)
        cy = close[:, None] + (rim - close)[:, None] * k
        cz = ball(px, cy) + 0.12 * (1 - k)
        cz += (outer - ball(px[:, -1], rim))[:, None] * k**1.5
        cz[:, -1] = pz[:, -1]
        q = np.stack([px, py, pz], -1).reshape(-1, 3)
        out[name] = q, strip(COLUMNS, 6), np.stack([px, cy, cz], -1).reshape(-1, 3) - q

    s = np.linspace(0.015, 0.96, 24)
    weight = 0.16 + 0.48 * ease(0.02, 0.6, s) - 0.36 * ease(0.7, 1, s)
    edge = np.column_stack([across(s), top(s) - 0.05])
    slope = np.gradient(edge, axis=0)
    slope = slope * ease(-0.1, 0.25, s)[:, None] + np.array([1, 0]) * 0.02
    side = unit(np.column_stack([-slope[:, 1], slope[:, 0]]))
    side = side * [0.55, 1]
    over = edge + side * weight[:, None]
    tip = OUTER + [0.36, 0.2]
    low = np.column_stack([across(s), shut(s) - 0.07])
    high = low + [0, 1] * weight[:, None] * 0.8
    pair = lambda a, b, end: np.concatenate([np.stack([a, b], 1).reshape(-1, 2), [end]])
    add("lash", pair(edge, over, tip), 0.1, tapered(24))
    q = out["lash"][0]
    q[:, 2] = np.maximum(q[:, 2], skin(q[:, 0], q[:, 1]) + 0.14)
    closed = pair(low, high, tip - [0, 0.22])
    goal = np.column_stack([closed, ball(*closed.T) + 0.24])
    out["lash"] = q, tapered(24), goal - q

    s = np.linspace(0.3, 0.98, 9)
    thin = 0.075 * np.sin(np.pi * np.linspace(0.08, 0.95, 9))
    line = np.column_stack([across(s), bottom(s) + 0.02])
    add("rim", pair(line, line - [0, 1] * thin[:, None], line[-1] + [0.06, 0.02]), 0.06, tapered(9))
    q = out["rim"][0]
    out["rim"] = q, tapered(9), np.column_stack([0 * q[:, 0], shut(along(q[:, 0])) - q[:, 1], 0 * q[:, 0] - 0.5])

    s = np.linspace(0.1, 0.93, 9)
    thin = 0.05 * np.sin(np.pi * np.linspace(0.1, 0.9, 9))
    line = np.column_stack([across(s) + 0.12 * (s - 0.3), top(s) + 0.3 + 0.1 * np.sin(np.pi * s)])
    add("crease", pair(line, line + [0, 1] * thin[:, None], line[-1] + [0.1, -0.05]), 0.1, tapered(9), (0, -0.3, -0.9))
    a = np.arange(53)
    a = a[np.isin(a, (17, 18, 34, 35, 51, 52), invert=True)]
    around = np.arange(53)[:, None] * 2.4 + [0, np.pi / 2]
    add("spare", CENTRE + 0.1 * np.cos(around), -2.2, a[:, None] + [0, 1, 2], (0, 0, 0))

    x = np.linspace(BROW[0][0], BROW[0][-1], 27)
    half = np.interp(x, *BROW_HALF)
    line = np.interp(x, *BROW)
    line = np.convolve(np.pad(line, 2, mode="reflect", reflect_type="odd"), np.ones(5) / 5, "valid")
    grid = np.stack([np.stack([x, line + half * k], 1) for k in (-1, 0, 1)], 1).reshape(-1, 2)
    z = skin(*grid.T).reshape(27, 3).max(1)
    z = np.convolve(np.pad(z, 1, mode="edge"), np.ones(3) / 3, "valid")
    out["brow"] = np.column_stack([grid, np.repeat(z + 0.12, 3)]), strip(27, 3), np.zeros((81, 3))
    return out


def replace_target(pattern, target, changed, move):
    """Swap the movement of the redrawn vertices and leave the rest alone."""
    for attr, i in target.items():
        entry = pattern.access[i]
        sparse = entry["sparse"]
        ids = pattern.array(sparse["indices"], {5121: "B", 5123: "<H"}[sparse["indices"]["componentType"]], 1).ravel()
        full = np.zeros((len(changed), 3), "<f4")
        full[ids] = pattern.array(sparse["values"])
        full[changed] = move[changed] if attr == "POSITION" else 0
        used = np.zeros(len(changed), bool)
        used[ids] = True
        used[changed] = abs(move[changed]).max(1) > 1e-7
        ids = np.flatnonzero(used).astype("<H")
        sparse["count"] = len(ids)
        sparse["indices"]["componentType"] = 5123
        pattern.replace(sparse["indices"], ids)
        pattern.replace(sparse["values"], full[ids])
        if attr == "POSITION":
            entry.update(min=np.minimum(full.min(0), 0).tolist(), max=np.maximum(full.max(0), 0).tolist())


def rebuild(pattern, body, skin_tone):
    q = local(body.p[body.section("face")])
    lids = q[body.section("eyelids")]
    names = pattern.mesh["extras"]["targetNames"]
    faces = body.faces.astype(int)
    changed = np.zeros(len(body.p), bool)
    changed[2784:4491] = True
    moves = {name: np.zeros((len(body.p), 3)) for name in names}
    lift = {}
    for name in ("Brow.R", "Brow.L"):
        sparse = pattern.access[body.part["targets"][names.index(name)]["POSITION"]]["sparse"]
        ids = pattern.array(sparse["indices"], "<H", 1).ravel()
        brow = part("brow", name[-1] == "L")
        i = (ids >= brow.start) & (ids < brow.stop)
        old = local(body.p[ids[i]])
        delta = local(body.p[ids[i]] + pattern.array(sparse["values"])[i]) - old
        lift[name] = np.polyfit(abs(old[:, 0]), delta, 3)
    keep = body.faces[~changed[faces].any(1)]
    added = []
    front = (faces < 1922).all(1)
    base = rgb(skin_tone)
    tint = {
        "white": [0.93, 0.87, 0.8], "spark": [1, 1, 1], "lash": [0.05, 0.03, 0.06], "pupil": [0.05, 0.03, 0.05],
        "rim": base * [0.42, 0.22, 0.2], "crease": base * [0.62, 0.36, 0.33], "spare": base,
        "upper": base * [1.0, 0.96, 0.93], "lower": base,
    }
    for left in (False, True):
        sign = 1 if left else -1
        mine = (np.sign(lids[:, 0]) == sign)
        ball = depth(lids[mine])
        flip = np.array([sign, 1, 1])
        skin = q * flip
        clear(skin, faces[front], ball)
        q[:1922] = (skin * flip)[:1922]
        body.p[:1922] = world(q[:1922])
        pieces = draw(ball, surface(skin, faces[front]))
        shine = CENTRE + [-0.27 * sign, 0.36]
        xy = round_points(shine, (0.23, 0.28), (2, 28))
        pieces["spark"] = np.column_stack([xy, ball(*xy.T) - 0.08]), disc((2, 28)), np.tile([0, 0, -0.32], (57, 1)).astype(float)
        for name, (points, tri, blink) in pieces.items():
            at = part(name, left)
            points = points * flip
            p = world(points)
            body.p[at] = p
            egg = unit(points / np.array([8.6, 11.5, 9.5]) ** 2)
            body.normal[at] = egg @ rot.T
            body.bones[at], body.weights[at] = body.bones[at.start], body.weights[at.start]
            body.color[at] = tint.get(name, body.color[at].mean(0))
            a, b, c = points[tri].transpose(1, 0, 2)
            if np.cross(b - a, c - a)[:, 2].sum() < 0:
                tri = tri[:, ::-1]
            added.append(tri + at.start)
            moves["Blink." + "RL"[left]][at] = world(points + blink * flip) - p
            if name in ("iris", "pupil", "spark"):
                x = points[:, 0] - 0.93
                slide = np.column_stack([0 * x - 0.93, 0 * x - 0.06, ball(abs(x), points[:, 1]) - ball(abs(points[:, 0]), points[:, 1])])
                moves["SideEye"][at] = world(points + slide) - p
            if name in ("lower", "rim"):
                s = along(abs(points[:, 0]))
                near = np.tile(np.linspace(1, 0, 6), COLUMNS) if name == "lower" else 1
                rise = np.column_stack([0 * s, 0.75 * np.sin(np.pi * s) * near, 0 * s])
                moves["CheekLift"][at] = world(points + rise) - p
            if name == "brow":
                key = "Brow." + "RL"[left]
                x = abs(points[:, 0])
                moves[key][at] = world(points + np.stack([np.polyval(k, x) for k in lift[key].T], 1)) - p
        if left:
            # Three spare points follow the left pupil in the labelled order.
            body.p[3706:3709] = body.p[3629]
            for key in ("Blink.L", "SideEye"):
                moves[key][3706:3709] = moves[key][3629]
            added.append(np.array([[3706, 3707, 3708]]))
    body.faces = np.concatenate([keep, *added]).astype("<H")
    for name, target in zip(names, body.part["targets"]):
        if name != "Grip.L":
            replace_target(pattern, target, changed, moves[name])
