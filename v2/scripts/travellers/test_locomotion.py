"""Check the propulsion baker against the unmodified master skeleton."""

import json
import subprocess
import tempfile
import unittest
from pathlib import Path

import numpy as np
from build import GAME, POND, Pattern, master
from check_apron import SAMPLE
from geometry import Trim
from greek_wardrobe import arms
from locomotion import FRAMES, PALMS, STROKES, prepare
from wardrobe import free_hand


class Locomotion(unittest.TestCase):
    def test_free_hand_clears_the_hip(self):
        with tempfile.TemporaryDirectory() as folder:
            file = Path(folder, "vale.glb")
            master(POND / "vale.glb", file, stage_sculpt=True)
            baked = file.read_bytes()
            master(file, file, stage_sculpt=True)
            self.assertEqual(baked, file.read_bytes())
            poses = json.loads(subprocess.check_output(
                ["node", "--input-type=module", "-e", SAMPLE, file], cwd=GAME
            ))
            hand = Pattern(file).joints.index("Hand.R")
            for name in ("Pond Idle", "Ground Idle", "Walk", "Walk Empty"):
                skin = np.array(poses[name]).reshape(len(poses[name]), -1, 4, 4)
                palm = np.array([*PALMS["R"], 1]) @ skin[:, hand]
                self.assertLess(palm[:, 0].max(), -0.21, name)
                self.assertGreater(palm[:, 0].min(), -0.25, name)

    def test_stage_hand_and_arm_fit(self):
        skin = "ca8654"
        recipe = dict(stageSculpt=True, skin=skin, cut="chiton", cloth="f5e9d5")
        hand = Trim()
        free_hand(hand, recipe)
        self.assertEqual([part[-1] for part in hand.parts], ["Hand.R"] * 6)
        palm = hand.parts[0][0]
        self.assertTrue((palm.min(0) < PALMS["R"]).all())
        self.assertTrue((palm.max(0) > PALMS["R"]).all())
        fingers = [p.reshape(-1, 6, 3).mean(1) for p, *_ in hand.parts[1:5]]
        tips = np.array([p[-1] for p in fingers])
        self.assertTrue((np.diff(tips[:, 0]) > 0.012).all())
        self.assertEqual(tips[:, 1].argsort().tolist(), [2, 1, 3, 0])
        for width in (0.9, 1.15):
            trim = Trim()
            arms(trim, skin, width, "bd894e", recipe)
            for side in ("L", "R"):
                upper, elbow = [p for p, _, _, _, bone in trim.parts
                                if bone == "UpperArm." + side][-2:]
                forearm = next(p for p, _, _, _, bone in trim.parts
                               if bone == "Forearm." + side)
                joint = elbow.mean(0)
                np.testing.assert_allclose(upper[-12:].mean(0), joint, atol=1e-7)
                self.assertLess(np.linalg.norm(forearm[:14].mean(0) - joint), 0.016)
            for points, normals, _, faces, _ in hand.parts + trim.parts:
                self.assertTrue(np.isfinite(points).all())
                np.testing.assert_allclose(np.linalg.norm(normals, axis=1), 1, atol=1e-6)
                a, b, c = points[faces].transpose(1, 0, 2)
                self.assertGreater(np.linalg.norm(np.cross(b - a, c - a), axis=1).min(), 0)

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
