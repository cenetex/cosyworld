"""Rank resident lookalikes by projected geometry. This is a screen for artist review.

Run 'python3 -B audit_faces.py shore --pair 242 8638 --pair 3001 8599' to
compare v2 and v3 on guest-0 through guest-9999. The audit samples the actual
rest sculpt before dressing. Hair, colour, perspective, occlusion, expression
and lighting are excluded, so this cannot establish human recognition rates.
"""

import argparse
import json
from collections import Counter

import numpy as np

from build import HERE, POND
from geometry import local
from glb import Pattern
from portrait import face_warp
from residents import resident

# These guides select nearby vertices once on the labelled master head.
# The first two measure crown-to-chin height. The rest sample brow, lid,
# cheek, jaw, nose and lip contours. Both sides have their own mesh vertices.
GUIDES = {
    "complexion": [
        (0, 11, 0),
        (0, -10, 7),
        (0, -1, 10),
        (0, -2.5, 11),
        (0, -3.5, 10),
        (0, -8.6, 8.5),
        *[
            (s * x, y, z)
            for s in (-1, 1)
            for x, y, z in (
                (1.3, -3, 9.5),
                (6, -2.7, 6),
                (6, -4.5, 3.7),
                (4.6, -6.5, 4.5),
                (3, -8.5, 6),
            )
        ],
    ],
    "lips": [(0, -5.2, 9.2), (0, -6.2, 9.2), (-2.2, -5.3, 8), (2.2, -5.3, 8)],
}
for side, s in (("L", 1), ("R", -1)):
    GUIDES["brow" + side] = [(s * 1.5, 2.7, 9), (s * 3.5, 3.3, 8.5), (s * 6, 2.4, 6)]
    GUIDES["liner" + side] = [
        (s * 1.3, -0.3, 8.5),
        (s * 3.5, 1.6, 8),
        (s * 3.5, -1.1, 8),
        (s * 5.7, 0.6, 6),
    ]


def landmarks(body):
    result = []
    for name, guides in GUIDES.items():
        q = local(body.p[body.section(name)])
        nearest = np.argmin(np.linalg.norm(q[:, None] - guides, axis=2), axis=0)
        result.extend(q[nearest])
    return np.array(result)


def portrait(points, recipe):
    q = face_warp(recipe)(points)
    x, y, z = (q[2:] * (96 / (q[0, 1] - q[1, 1]))).T
    # Three orthographic views. Measure RMS Euclidean distance per landmark/view.
    return np.stack([x, y, (x + z) / np.sqrt(2), y, z, y], axis=1).ravel() / np.sqrt(
        3 * len(x)
    )


def compare(rows, threshold):
    """Find exact nearest neighbours in blocks without storing an N x N matrix."""
    norm = np.sum(rows**2, axis=1)
    nearest = []
    pairs = 0
    for start in range(0, len(rows), 256):
        block = rows[start : start + 256]
        idx = np.arange(len(block))
        dist = norm[start + idx, None] + norm - 2 * (block @ rows.T)
        dist[idx, start + idx] = np.inf
        pairs += np.count_nonzero(dist < threshold**2)
        best = dist.argmin(axis=1)
        nearest.extend(zip(start + idx, best, np.sqrt(np.maximum(0, dist[idx, best]))))
    return int(pairs // 2), nearest


def audit(recipes, pack, version, count, threshold, pairs):
    anchors = landmarks(Pattern(POND / "vale.glb").panel(0))
    families = Counter()
    portraits = []
    for i in range(count):
        recipe = resident(recipes, pack, f"guest-{i}", version)
        if version == 4:
            recipe["stageSculpt"] = True
        families[recipe.get("headFamily", f"lid-{recipe['lid']}")] += 1
        portraits.append(portrait(anchors, recipe))
    rows = np.array(portraits)
    flagged, nearest = compare(rows, threshold)
    distances = [d for _, _, d in nearest]
    ranked = sorted(
        {tuple(sorted((int(i), int(j)))) for i, j, _ in nearest},
        key=lambda ij: (np.linalg.norm(rows[ij[0]] - rows[ij[1]]), ij),
    )

    def pair(i, j):
        return {
            "guests": [i, j],
            "rms_px": round(float(np.linalg.norm(rows[i] - rows[j])), 5),
        }

    return {
        "version": version,
        "families_or_lids": dict(sorted(families.items())),
        "unique_projected_faces": len(np.unique(rows, axis=0)),
        "pairs_below_threshold": flagged,
        "guests_below_threshold": int(
            np.count_nonzero(np.array(distances) < threshold)
        ),
        "median_nearest_px": round(float(np.median(distances)), 5),
        "review_neighbours": [pair(i, j) for i, j in ranked[:5]],
        "requested_pairs": [pair(i, j) for i, j in pairs],
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("pack")
    parser.add_argument("--count", type=int, default=10000)
    parser.add_argument("--threshold", type=float, default=0.5)
    parser.add_argument("--pair", type=int, nargs=2, action="append", default=[])
    args = parser.parse_args()
    if args.count < 2 or not 0 < args.threshold < np.inf:
        parser.error("Provide at least two guests and a positive finite threshold")
    if any(not 0 <= i < args.count for pair in args.pair for i in pair):
        parser.error("Each requested index must be in the guest range")
    recipes = json.loads((HERE / "recipes.json").read_text())
    print(
        json.dumps(
            {
                "pack": args.pack,
                "guest_count": args.count,
                "pairs_per_version": args.count * (args.count - 1) // 2,
                "threshold_px": args.threshold,
                "method": "RMS landmark displacement at 96 px head height across 0, 45, 90 degrees. Geometry proxy only. No human recognition test.",
                "results": [
                    audit(recipes, args.pack, v, args.count, args.threshold, args.pair)
                    for v in (2, 3, 4)
                ],
            },
            indent=2,
        )
    )
