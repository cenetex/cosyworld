import csv
import json
import unittest

import numpy as np
from build import HERE, POND
from geometry import Trim, local
from glb import Pattern
from greek_cast import greek_cast
from portrait import face_warp
from regalia import EARRINGS, HEADPIECES, adorn, compatible


class Regalia(unittest.TestCase):
    def test_optional_and_excluded(self):
        trim = Trim()
        for recipe in (None, {}, {"jewel": None}):
            adorn(trim, recipe)
        for jewel in EARRINGS:
            for detail in ("studs", "hoops", "satyr", "veil"):
                recipe = {"details": [detail], "jewel": jewel}
                self.assertFalse(compatible(recipe, jewel))
                adorn(trim, recipe)
        for jewel in HEADPIECES:
            for hair in ("tonsure", "bald"):
                adorn(trim, {"hair": hair, "jewel": jewel})
            for detail in ("helm", "diadem", "rosette", "straw", "laurel", "veil"):
                adorn(trim, {"details": [detail], "jewel": jewel})
        self.assertFalse(trim.parts)
        with self.assertRaisesRegex(ValueError, "Unknown jewel"):
            adorn(trim, {"jewel": "missing"})

    def test_head_bound_geometry(self):
        for jewel in EARRINGS + HEADPIECES:
            with self.subTest(jewel=jewel):
                trim = Trim()
                adorn(trim, {"face": [1, 1], "jewel": jewel})
                self.assertTrue(trim.parts)
                self.assertLessEqual(sum(len(part[3]) for part in trim.parts), 550)
                for points, normals, colors, faces, joint in trim.parts:
                    self.assertEqual(joint, "Head")
                    self.assertTrue(np.isfinite((points, normals, colors)).all())
                    self.assertGreaterEqual(faces.min(), 0)
                    self.assertLess(faces.max(), len(points))
                    np.testing.assert_allclose(np.linalg.norm(normals, axis=1), 1)
                    a, b, c = points[faces].transpose(1, 0, 2)
                    area = np.cross(b - a, c - a)
                    oriented = (area * normals[faces].mean(axis=1)).sum(axis=1)
                    self.assertGreater(oriented.min(), 1e-10)

    def test_posts_touch_the_sculpted_earlobes(self):
        body = Pattern(POND / "vale.glb").panel(0)
        skin = local(body.p[body.section("complexion")])
        with (HERE / "greek_looks.csv").open() as source:
            recipes = greek_cast(row["actor"] for row in csv.DictReader(source))
        recipes.update(json.loads((HERE / "recipes.json").read_text()))
        for actor, recipe in recipes.items():
            if not compatible(recipe, "amber"):
                continue
            with self.subTest(actor=actor):
                trim = Trim()
                adorn(trim, dict(recipe, jewel="amber"))
                warped = face_warp(recipe)(skin)
                # Two settings and two stones. Each setting touches the lobe.
                self.assertEqual(len(trim.parts), 4)
                for side, part in zip((-1, 1), trim.parts[::2], strict=True):
                    center = local(part[0]).mean(axis=0)
                    self.assertGreater(side * center[0], 7)
                    distance = np.linalg.norm(warped - center, axis=1)
                    self.assertLess(distance.min(), 0.38)

    def test_band_follows_the_outer_hair_and_leaves_the_locks_alone(self):
        recipe = {"jewel": "astrolabe", "face": [1, 1]}
        trim = Trim()
        trim.bead([0, 5.7, 10], [2, 2, 3], "332d29")
        before = trim.parts[0][0].copy()
        adorn(trim, recipe)
        np.testing.assert_array_equal(trim.parts[0][0], before)
        for band in trim.parts[1:3]:
            self.assertGreater(local(band[0])[:, 2].max(), 12.5)
        pattern = Pattern(POND / "vale.glb")
        body = pattern.panel(0)
        body.build(trim.parts[1:])
        weights = pattern.array(body.attrs[4], "f", 4)
        joints = pattern.array(body.attrs[3], "B", 4)
        count = sum(len(part[0]) for part in trim.parts[1:])
        self.assertTrue((joints[-count:, 0] == pattern.joints.index("Head")).all())
        self.assertTrue((weights[-count:, 0] == 1).all())


if __name__ == "__main__":
    unittest.main()
