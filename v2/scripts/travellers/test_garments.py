import json
import unittest

import numpy as np
from build import HERE, POND
from check_apron import intersect
from garments import drape
from geometry import Trim
from glb import Pattern
from ruby_wardrobe import school_skirt
from void_pack import capelet
from wardrobe import tailor


class Drape(unittest.TestCase):
    def test_anchors_and_clearance(self):
        names = ["Root", "Hips", "Thigh.R", "Thigh.L", "Shin.L", "Shin.R"]
        points = np.array(
            [[0, 1.1, 0], [0.15, 0.52, -0.20], [-0.15, 0.52, -0.20], [0, 0.52, 0.26]]
        )
        joints, weights = drape(names, points)
        self.assertTrue(np.allclose(weights.sum(axis=1), 1))
        self.assertTrue((weights >= 0).all())
        self.assertTrue((joints[weights == 0] == 0).all())
        self.assertEqual(joints[0].max(), names.index("Hips"))
        self.assertAlmostEqual(
            weights[1, joints[1] == names.index("Shin.L")].item(), 0.65
        )
        self.assertAlmostEqual(
            weights[2, joints[2] == names.index("Shin.R")].item(), 0.65
        )
        self.assertEqual(
            set(joints[3]), {0, names.index("Thigh.L"), names.index("Thigh.R")}
        )

    def test_stage_folds_keep_winding_and_topology(self):
        base = json.loads((HERE / "recipes.json").read_text())["rue"]

        def cut_panels(sculpt):
            recipe = dict(base, trim="ead181", stageSculpt=sculpt)
            for cut in ("chiton", "peplos", "chlamys", "himation"):
                pattern, trim = Pattern(POND / "vale.glb"), Trim()
                look = dict(recipe, greek=True, cut=cut)
                tags = tailor(pattern.panel(0), pattern.panel(1), trim, look)
                for name, index in tags["borders"].items():
                    yield name, trim.parts[index]
            trim, tags = Trim(), {"apron": [], "fabric": {}}
            capelet(None, None, trim, recipe, tags)
            yield "capelet", trim.parts[-1]
            for role in ("ruby", "indra", "lyra"):
                school_skirt(trim, dict(recipe, school=role), tags)
                yield "school", trim.parts[-1]

        for (_, old), (name, new) in zip(cut_panels(False), cut_panels(True), strict=True):
            p, n, _, faces, bone = new
            np.testing.assert_array_equal(faces, old[3])
            self.assertEqual(bone, old[4])
            a, b, c = p[faces].transpose(1, 0, 2)
            cross = np.cross(b - a, c - a)
            self.assertTrue(((cross * n[faces].mean(1)).sum(1) > 0).all(), name)
            if name in ("skirt", "school", "cape", "capelet"):
                first = slice(0, faces[0, 2])
                self.assertGreater(np.ptp(p[first, 1]), np.ptp(old[0][first, 1]), name)
            if name == "school":
                self.assertAlmostEqual(np.ptp(p[-64:, 1]), 0)

    def test_strict_triangle_crossings(self):
        apron = np.array([[[0.0, 0, 0], [1, 0, 0], [0, 1, 0]]])
        leg = np.array([[[0.1, 0.1, -1], [0.2, 0.1, 1], [0.1, 0.2, 1]]])
        self.assertTrue(intersect(leg, apron))
        self.assertTrue(intersect(apron, leg))
        self.assertFalse(intersect(apron, leg + [0.7, 0.7, 0]))


if __name__ == "__main__":
    unittest.main()
