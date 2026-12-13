"""Fit the decorative pieces to every cut without requiring generated variants."""

import json
import unittest

import numpy as np
from build import HERE, POND
from geometry import Trim
from glb import Pattern
from greek_cast import greek_cast
from wardrobe import tailor
from weaves import decorate

POND_RECIPES = json.loads((HERE / "recipes.json").read_text())
GREEK_RECIPES = greek_cast(
    [
        "greek-antigone",
        "greek-creon",
        "greek-theban-guard",
        "greek-story-euripides-cyclops-first",
    ]
)


class Weaves(unittest.TestCase):
    def test_optional(self):
        for recipe in ({}, {"weave": None}):
            decorate(None, None, recipe, None)
        with self.assertRaisesRegex(ValueError, "Unknown weave"):
            decorate(None, None, {"weave": "unlisted"}, None)

    def test_shapes_and_bindings(self):
        for actor, base in {**POND_RECIPES, **GREEK_RECIPES}.items():
            shapes = set()
            for weave in ("reed", "vine", "tide", "sun"):
                with self.subTest(actor=actor, weave=weave):
                    recipe = dict(base, weave=weave)
                    pattern = Pattern(POND / "vale.glb")
                    body, metal, trim = pattern.panel(0), pattern.panel(1), Trim()
                    tags = tailor(body, metal, trim, recipe)
                    count = len(trim.parts)
                    borders = tags.get("borders", {}).values()
                    before = {i: trim.parts[i][2].copy() for i in borders}
                    decorate(body, trim, recipe, tags)
                    for i in borders:
                        self.assertFalse(np.array_equal(before[i], trim.parts[i][2]))
                    pieces = trim.parts[count:]
                    self.assertLessEqual(sum(len(p[3]) for p in pieces), 800)
                    self.assertEqual(
                        {p[-1] for p in pieces}, {"UpperArm.L", "UpperArm.R"}
                    )
                    shapes.add(pieces[0][0].tobytes())
                    for points, n, colors, faces, bone in pieces:
                        self.assertTrue(np.isfinite((points, n, colors)).all())
                        np.testing.assert_allclose(np.linalg.norm(n, axis=1), 1)
                        a, b, c = points[faces].transpose(1, 0, 2)
                        area = np.cross(b - a, c - a)
                        self.assertTrue(
                            (np.sum(area * n[faces].mean(1), axis=1) > 0).all()
                        )
                        ids, weights = body.bind(bone, points)
                        self.assertTrue((ids[:, 0] == pattern.joints.index(bone)).all())
                        self.assertTrue((weights[:, 0] == 1).all())
            self.assertEqual(len(shapes), 4)


if __name__ == "__main__":
    unittest.main()
