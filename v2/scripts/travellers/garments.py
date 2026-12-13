"""Skinning for the shared garments. Positions are in glTF metres."""

import numpy as np


def drape(joints, p):
    """Anchor the waist, follow the stride and lift the back over a bent knee."""
    x, y, z = p.T
    left = np.clip((x + 0.076) / 0.146, 0, 1)
    legs = np.clip((1.014 - y) / 0.22, 0, 1)
    shin = 0.65 * np.clip((0.76 - y) / 0.18, 0, 1) * np.clip((0.02 - z) / 0.19, 0, 1)
    # The hips and shins never overlap. Reuse the last two influences at the hem.
    thigh = legs - shin
    weights = np.column_stack(
        [thigh * left, thigh * (1 - left), 1 - legs + shin * left, shin * (1 - left)]
    )
    ids = np.tile(
        [joints.index(name) for name in ("Thigh.L", "Thigh.R", "Hips", "Shin.R")],
        (len(p), 1),
    )
    ids[shin > 0, 2] = joints.index("Shin.L")
    return np.where(weights > 0, ids, 0), weights
