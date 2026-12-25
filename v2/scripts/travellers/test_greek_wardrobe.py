import json
import unittest

import numpy as np
from build import HERE, POND
from geometry import Trim
from glb import Pattern
from wardrobe import tailor


class GreekWardrobe(unittest.TestCase):
    def test_cuts_keep_the_standing_rig(self):
        base = json.loads((HERE / "recipes.json").read_text())["rue"]
        for cut in ("chiton", "peplos", "himation", "chlamys"):
            for width in (0.9, 1.15):
                with self.subTest(cut=cut, width=width):
                    recipe = dict(
                        base,
                        greek=True,
                        cut=cut,
                        build=width,
                        trim="c8924a",
                        details=["satyr"] if cut == "chiton" and width > 1 else [],
                    )
                    pattern = Pattern(POND / "vale.glb")
                    body, metal, trim = pattern.panel(0), pattern.panel(1), Trim()
                    tags = tailor(body, metal, trim, recipe)
                    self.assertFalse(any(body.keep[body.section("boots")]))
                    self.assertFalse(any(body.keep[body.section("coat")]))
                    self.assertFalse(tags["apron"])
                    self.assertTrue(
                        {"Foot.L", "Foot.R", "Drape", "Chest"}.issubset(
                            {part[-1] for part in trim.parts}
                        )
                    )
                    cloth = [trim.parts[i] for i in tags["fabric"]]
                    skirt, normals, _, _, _ = next(p for p in cloth if p[-1] == "Drape")
                    self.assertAlmostEqual(
                        skirt[:, 1].min(), 0.15 if cut == "peplos" else 0.66, delta=0.05
                    )
                    self.assertGreater(normals[skirt[:, 2].argmax(), 2], 0)
                    for points, n, colors, faces, _ in trim.parts:
                        self.assertTrue(np.isfinite((points, n, colors)).all())
                        self.assertLess(faces.max(), len(points))
                    # Compaction also checks that no sparse expression frame was cut.
                    triangles = body.build(trim.parts) + metal.build()
                    lamp = pattern.doc["meshes"][1]["primitives"][0]
                    self.assertLess(
                        triangles + pattern.access[lamp["indices"]]["count"] // 3, 40000
                    )
                    self.assertEqual(pattern.joints, Pattern(POND / "vale.glb").joints)
                    weights = pattern.array(body.attrs[4], "f", 4)
                    np.testing.assert_allclose(weights.sum(1), 1, atol=1e-5)


if __name__ == "__main__":
    unittest.main()
