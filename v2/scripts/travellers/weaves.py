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
    for index in tags["fabric"]:
        _, _, colors, faces, bone = trim.parts[index]
        if bone != "Drape":
            continue
        # The pleated skirt and apron are closed rings. Garden pockets are beads.
        n = faces[0, 2]
        if n < 32:
            continue
        cloth = colors.reshape(-1, n, 3)
        i = np.arange(n)
        if index in tags.get("apron", ()):
            if len(cloth) == 2:
                cloth[0], cloth[1] = base, edge
            else:
                cloth[0, ::2] = thread
            continue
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
    trim.add(points + pivot, normals, faces, cloth.reshape(-1, 3), "UpperArm." + side)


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
    for side, pivot in (("L", [7.7, 140.9, 0]), ("R", [-19.7, 137.1, 0])):
        if not recipe.get("greek"):
            # Keep the original, fully weighted cuffs so poses remain unchanged.
            cuff = body.section("cuff" + side)
            body.color[cuff] = palette[0] + thread * 0.18
        _shoulder(
            trim,
            tags,
            weave,
            palette,
            recipe.get("build", 1),
            side,
            pivot,
        )
