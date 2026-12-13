import unittest

import numpy as np
from geometry import Trim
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
        for jewel in EARRINGS:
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
                    area = np.linalg.norm(np.cross(b - a, c - a), axis=1)
                    self.assertGreater(area.min(), 1e-10)


if __name__ == "__main__":
    unittest.main()
