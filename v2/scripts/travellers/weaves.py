"""Optional woven borders and shaped shoulder panels on the existing skin."""

import numpy as np
from cloth import settle
from geometry import rgb, rings, unit

# Backing, thread and bright edge. Keep part of the garment dye in the backing.
_PALETTES = {
    "reed": ("452b25", "d28b42", "ffe3a3"),
    "tide": ("123452", "2e91a1", "a8f1e9"),
    "vine": ("143f3d", "75a74a", "ece392"),
    "sun": ("721f31", "e69033", "ffed97"),
}


def _border(trim, tags, palette):
    """Use the existing skin weights and fibre guides right through the border."""
    base, thread, edge = palette
    for index in tags.get("apron", ()):
        n = trim.parts[index][3][0, 2]
        cloth = trim.parts[index][2].reshape(-1, n, 3)
        cloth[0] *= 0.72
        if index != tags["apron"][0]:
            cloth[1, np.arange(n) % 3 > 0] = thread
    for border, index in tags.get("borders", {}).items():
        _, _, colors, faces, _ = trim.parts[index]
        # Both the closed tubes and the open drapes start with triangle (0,1,n).
        n = faces[0, 2]
        cloth = colors.reshape(-1, n, 3)
        if border == "neck":
            cloth[-2:] = thread
        elif border == "hood":
            cloth[0], cloth[2] = edge, thread
        elif border in ("cape", "drape"):
            cloth[:2] = thread
            if border == "cape":
                cloth[2:4] = base
        elif border == "belt":
            cloth[:], cloth[0], cloth[-2:] = base, thread, thread
        elif border == "sash":
            cloth[0], cloth[-2:] = thread, base
        elif border == "bib":
            cloth[-3:] = cloth[-3:] * 1.25
            cloth[-2, ::2] = thread
        elif border == "skirt":
            cloth[:2], cloth[2:4], cloth[4:6] = edge, base, thread


def _badge(trim, bone, centre, outward, weave, palette, size):
    """Facet raised thread into a small button at the same pivot as the cloth."""
    base, thread, edge = palette
    first = len(trim.parts)
    right = unit(np.cross([0, 1, 0], outward))
    up = np.cross(outward, right)

    def stitch(x, y, offset=(0, 0)):
        n = len(x)
        origin = centre + right * offset[0] + up * offset[1]
        # Roll the outside of each motif down onto the curved shoulder.
        radius = np.array([1, 0.82, 0.63])[:, None]
        uv = x[:, None] * right + y[:, None] * up
        lift = np.array([-0.14, 0.38, 0.52])[:, None] - radius**2 * (x * x + y * y) / 19
        bands = origin + radius[:, :, None] * uv + lift[:, :, None] * outward
        p = np.vstack((bands.reshape(-1, 3), origin + 0.91 * outward))
        normals = unit(outward + (p - origin) * 0.21)
        colors = np.vstack((np.repeat([base, edge, thread], n, axis=0), edge))
        k = np.arange(n)
        cap = np.column_stack([2 * n + k, 2 * n + (k + 1) % n, np.full(n, 3 * n)])
        trim.add(p, normals, np.vstack((rings(n, 3), cap)), colors, bone)

    if weave == "vine":
        for a in (-0.84, 0.84, 0):
            t = np.arange(8) * np.pi / 4
            x, y = 1.18 * np.cos(t), (3.12 if a == 0 else 2.15) * np.sin(t)
            stitch(
                x * np.cos(a) + y * np.sin(a),
                y * np.cos(a) - x * np.sin(a),
                (2.45 * np.sin(a), 2.45 * (np.cos(a) - 1)),
            )
    elif weave == "reed":
        for rise in (-1.5, 1.15):
            stitch(
                np.array([-3, 0, 3, 3, 0, -3]),
                np.array([-0.25, -1.35, -0.25, 1.25, 0.05, 1.25]),
                (0, rise),
            )
    else:
        t = np.arange(24) * np.pi / 12
        if weave == "sun":
            radius = 3.1 + 0.95 * np.cos(t * 8)
            stitch(radius * np.cos(t), radius * np.sin(t))
        else:
            radius = 3 + 0.41 * np.sin(t * 9)
            stitch(radius * np.cos(t) * (1 + 0.32 * np.sin(t)), radius * np.sin(t))
    for p, *_ in trim.parts[first:]:
        p[:] = centre * 0.01 + (p - centre * 0.01) * size


def _lapels(body, palette):
    """Dye the narrow, connected piping around the turned-up coat collar."""
    base, thread, edge = palette
    a, b = body.sections["lapels"]
    if not body.keep[a:b].any():
        return
    faces = body.faces[(body.faces[:, 0] >= a) & (body.faces[:, 0] < b)] - a
    # Each continuous strip occupies a contiguous interval in the master.
    spans = np.zeros(b - a, int)
    np.add.at(spans, faces.min(1), 1)
    np.add.at(spans, faces.max(1), -1)
    start = a
    piping = 0.65 * body.color[a:b].mean()
    for end in a + np.flatnonzero(spans.cumsum() == 0) + 1:
        part = slice(start, end)
        start = end
        y = body.p[part, 1]
        if y.min() > 1.38 and body.color[part].mean() < piping:
            body.color[part] = thread * 0.68 + edge * 0.32


MOTIFS = {
    "reed": lambda r, c: (r + abs(2 * c - 3) // 2) % 3 == 0,
    "tide": lambda r, c: c == np.rint(1.5 + 1.5 * np.sin(r * np.pi / 3)),
    "vine": lambda r, c: (c == 1 + r // 3 % 2) | (r % 3 == 0),
    "sun": lambda r, c: (r + c) % 2 == 0,
}
ENDS = {"reed": (1, 1, 1), "tide": (0.95, 0.8, 0.45), "vine": (0.9, 0.55, 0.1), "sun": (1.1, 1.25, 1.4)}


def _shoulder(trim, tags, weave, palette, side, pivot, cloth, greek, build):
    """Button a narrow tab over the shoulder seam, or pin a Greek sleeve along it."""
    base, thread, edge = palette
    sign = 1 if side == "L" else -1
    along = np.linspace(*((3.6, 8) if greek else (1, 8)), 15) + 14 * (build - 1)
    width = np.full(15, 1.7 if greek else 2.7)
    width[-3:] *= ENDS[weave]
    across = np.array([-1, -1, -0.8, -0.4, 0, 0.4, 0.8, 1, 1])
    x = np.repeat(pivot[0] + sign * along[:, None], 9, axis=1)
    z = pivot[2] + width[:, None] * across
    y = settle(x, z, cloth).max(1)
    on = y > pivot[1] - 7
    y = np.poly1d(np.polyfit(along[on], y[on], 2))(along)[:, None]
    y = y + (0.9 if greek else 0.6) - 0.4 * across**2
    y[:, [0, -1]] -= 0.4 if greek else 1.1
    points = np.stack([x, y, z], axis=-1)
    r, c = np.indices((15, 9))
    dyes = np.where((MOTIFS[weave](r, c - 2) & (c > 1) & (c < 6))[..., None], thread, base)
    dyes[:, [1, 6]] = edge
    dyes[[0, 13]] = edge
    normals = sign * unit(np.cross(np.gradient(points, axis=1), np.gradient(points, axis=0)))
    faces = rings(9, 15).reshape(-1, 9, 2, 3)[:, :-1].reshape(-1, 3)
    if sign < 0:
        faces = faces[:, ::-1]
    bone = "UpperArm." + side
    trim.add(points, normals, faces, dyes.reshape(-1, 3), bone)
    _badge(trim, bone, points[2, 4], normals[2, 4], weave, palette, 0.4 if greek else 0.5)


def decorate(body, trim, recipe, tags):
    """Add opt-in embroidery after tailor and before the body panel is packed."""
    weave = recipe.get("weave") if recipe.get("cut") != "chassis" else None
    if weave is None:
        return
    if weave not in _PALETTES:
        raise ValueError(f"Unknown weave {weave}")
    base, thread, edge = map(rgb, _PALETTES[weave])
    palette = (base * 0.86 + rgb(recipe.get("lining", "493c45")) * 0.14, thread, edge)
    tags.setdefault("fabric", {})
    _border(trim, tags, palette)
    if not recipe.get("greek"):
        _lapels(body, palette)
    worn = [trim.parts[i] for i in tags["fabric"]]
    slots = ("coat", "sleeveL", "sleeveR", "shirt")
    ids = np.concatenate([np.arange(*body.sections[slot]) for slot in slots])
    shell = body.faces[(body.keep & np.isin(np.arange(len(body.p)), ids))[body.faces].all(1)]
    cloth = np.concatenate([body.p[shell], *(p[f] for p, _, _, f, _ in worn)]) * 100
    for side, pivot in (("L", [7.7, 140.9, 0]), ("R", [-19.7, 137.1, 0])):
        _shoulder(trim, tags, weave, palette, side, pivot, cloth, recipe.get("greek"), recipe.get("build", 1))
