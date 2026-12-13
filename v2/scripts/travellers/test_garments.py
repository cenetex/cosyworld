import unittest

import numpy as np
from check_apron import intersect
from garments import drape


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

    def test_strict_triangle_crossings(self):
        apron = np.array([[[0.0, 0, 0], [1, 0, 0], [0, 1, 0]]])
        leg = np.array([[[0.1, 0.1, -1], [0.2, 0.1, 1], [0.1, 0.2, 1]]])
        self.assertTrue(intersect(leg, apron))
        self.assertTrue(intersect(apron, leg))
        self.assertFalse(intersect(apron, leg + [0.7, 0.7, 0]))


if __name__ == "__main__":
    unittest.main()
