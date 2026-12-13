"""Optional woven borders and shaped shoulder panels on the existing skin."""

import numpy as np
from geometry import rgb, rings, unit

# Backing, thread and bright edge. Keep part of the garment dye in the backing.
_PALETTES = {
    "reed": ("452b25", "d28b42", "ffe3a3"),
    "tide": ("123452", "2e91a1", "a8f1e9"),
    "vine": ("143f3d", "75a74a", "ece392"),
    "sun": ("721f31", "e69033", "ffed97"),
}


def _border(trim, tags, palette, weave):
    """Use the existing skin weights and fibre guides right through the border."""
    base, thread, edge = palette
    for i, index in enumerate(tags.get("apron", ())):
        colors = trim.parts[index][2]
        if i:
            colors[: len(colors) // 2] = base
            colors[len(colors) // 2 :] = edge
        else:
            colors[: trim.parts[index][3][0, 2] : 2] = thread
    for border, index in tags.get("borders", {}).items():
        _, _, colors, faces, _ = trim.parts[index]
        # Both the closed tubes and the open drapes start with triangle (0,1,n).
        n = faces[0, 2]
        cloth = colors.reshape(-1, n, 3)
        if border == "neck":
            cloth[-3], cloth[-2], cloth[-1] = base, edge, thread
        elif border == "hood":
            cloth[::2] = base
            cloth[:, 2] = edge
        elif border == "rib":
            cloth[0], cloth[1], cloth[2] = base, thread, edge
        elif border in ("cape", "drape"):
            cloth[0], cloth[1] = edge, base
            cloth[1, ::3] = thread
        elif border == "belt":
            cloth[:, ::2], cloth[:, 1::2] = thread, base
        elif border == "sash":
            cloth[0], cloth[-1] = thread, base
        elif border == "bib":
            cloth[-1, ::2] = thread
        if border != "skirt":
            continue
        i = np.arange(n)
        # Alternate stitches across the contrasting band at the foot of each fold.
        cloth[1:6] = base
        cloth[[1, 5]] = edge
        if weave == "reed":
            cloth[2 + i % 3, i] = thread
        elif weave == "tide":
            cloth[3 + np.rint(np.sin(i * np.pi / 4)).astype(int), i] = thread
        elif weave == "vine":
            cloth[2 + 2 * (i % 2), i] = thread
            cloth[3, ::3] = edge
        else:
            cloth[2:5, ::4] = thread
            cloth[3, ::2] = edge


def _badge(trim, bone, centre, outward, weave, palette):
    """Facet raised thread over the upper shoulder at the same pivot as the cloth."""
    base, thread, edge = palette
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
    for sleeve in ("cuffL", "cuffR"):
        body.color[body.section(sleeve)] = base + thread * 0.18


def _shoulder(trim, tags, weave, palette, width, side, pivot):
    """Sweep a fitted cloth panel around the upper arm, in rest-space cm."""
    base, thread, edge = palette
    sign = 1 if side == "L" else -1
    # Start at the bound edge, then climb over the rounded shoulder.
    angle = np.linspace(-2.08, 2.08, 17)
    h = np.array([-7, -6, -5, -3, -1, 2, 5.5, 7.5, 8.2])[:, None]
    radius = np.array([9.0, 9.3, 9.25, 9, 8.9, 8.5, 7, 4.5, 0.65])[:, None] * width
    phase = np.arange(len(angle))
    if weave == "tide":
        lobes = 1 - np.cos(phase * np.pi / 2)
        h = h - np.clip(-h / 5, 0, 1) * lobes * 1.9
    elif weave == "sun":
        ray = (phase % 2 == 1) * np.cos(angle * 0.6)
        radius = radius + np.clip((3 - h) / 7, 0, 1) * ray * 4
        h = h - np.clip(-h / 5, 0, 1) * ray * 5
    elif weave == "vine":
        h = h - np.clip(-h / 5, 0, 1) * np.exp(-((angle - 1.1) ** 2) * 4) * 5
    else:
        h = h + 2
    drift = np.maximum(0, -h)
    points = np.stack(
        np.broadcast_arrays(
            sign * (radius * np.cos(angle) + drift * (0.31 if sign > 0 else 0.18)),
            h,
            radius * np.sin(angle) + drift * 0.16,
        ),
        axis=-1,
    )

    cloth = np.tile(base, (*points.shape[:2], 1))
    cloth[0] = edge
    cloth[2] = thread
    cloth[-2] = thread
    if weave == "sun":
        cloth[2:6, 1::2] = thread
        cloth[3, 1::2] = edge
    elif weave == "tide":
        cloth[4 + np.rint(np.cos(phase * np.pi / 2)).astype(int), phase] = edge
    elif weave == "reed":
        cloth[3 + np.abs(phase % 4 - 2), phase] = edge
    else:
        cloth[4, ::2] = thread
    normals = sign * unit(
        np.cross(np.gradient(points, axis=0), np.gradient(points, axis=1))
    )
    rows, n, _ = points.shape
    faces = rings(n, rows).reshape(-1, n, 2, 3)[:, :-1].reshape(-1, 3)
    if sign > 0:
        faces = faces[:, ::-1]
    tags["fabric"][len(trim.parts)] = 0.76
    bone = "UpperArm." + side
    trim.add(points + pivot, normals, faces, cloth.reshape(-1, 3), bone)
    _badge(trim, bone, points[6, 11] + pivot, normals[6, 11], weave, palette)


def decorate(body, trim, recipe, tags):
    """Add opt-in embroidery after tailor and before the body panel is packed."""
    weave = recipe.get("weave")
    if weave is None:
        return
    if weave not in _PALETTES:
        raise ValueError(f"Unknown weave {weave}")
    base, thread, edge = map(rgb, _PALETTES[weave])
    palette = (base * 0.86 + rgb(recipe.get("lining", "493c45")) * 0.14, thread, edge)
    tags.setdefault("fabric", {})
    _border(trim, tags, palette, weave)
    if not recipe.get("greek"):
        _lapels(body, palette)
    for side, pivot in (("L", [7.7, 140.9, 0]), ("R", [-19.7, 137.1, 0])):
        _shoulder(
            trim,
            tags,
            weave,
            palette,
            recipe.get("build", 1),
            side,
            pivot,
        )
