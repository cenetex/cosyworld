"""Check the propulsion baker against the unmodified master skeleton."""

import unittest

import numpy as np
from build import POND, Pattern
from locomotion import FRAMES, STROKES, prepare


class Locomotion(unittest.TestCase):
    def test_wheel_rig_and_cyclic_tracks(self):
        pattern = Pattern(POND / "vale.glb")
        pattern.seated(0.40)
        # One tagged vertex per wheel isolates the new skinning assignments
        # from changes in how many spokes the wardrobe generator creates.
        labels = ["rear.L", "front.L", "rear.R", "front.R"]
        wheels = {name: [i] for i, name in enumerate(labels)}
        parts = [(np.zeros((1, 3)),) for name in labels]
        skin = pattern.doc["skins"][0]
        count = len(skin["joints"])
        prepare(pattern, parts, {"cut": "seated"}, {"wheels": wheels})
        self.assertEqual(pattern.joints[count:], ["Wheel." + key for key in labels])
        attr = pattern.mesh["primitives"][0]["attributes"]["JOINTS_0"]
        indices = pattern.array(pattern.access[attr], "B", 4)
        np.testing.assert_array_equal(indices[-4:, 0], np.arange(count, count + 4))
        clip = pattern.doc["animations"][-1]
        self.assertEqual(clip["name"], "Roll")
        for channel in clip["channels"]:
            out = clip["samplers"][channel["sampler"]]["output"]
            width = {"rotation": 4, "weights": 10, "translation": 3}[
                channel["target"]["path"]
            ]
            frames = pattern.array(pattern.access[out], "<f", width)
            self.assertEqual(len(frames), FRAMES * STROKES + 1)
            self.assertTrue(np.isfinite(frames).all())
            if width == 4:
                np.testing.assert_allclose(np.linalg.norm(frames, axis=1), 1, atol=1e-6)
                self.assertAlmostEqual(abs(frames[0] @ frames[-1]), 1, places=5)
                self.assertTrue((np.sum(frames[1:] * frames[:-1], axis=1) > 0.9).all())
            else:
                np.testing.assert_allclose(frames[0], frames[-1], atol=1e-6)


if __name__ == "__main__":
    unittest.main()
