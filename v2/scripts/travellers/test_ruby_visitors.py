"""Rebuild both casts and check the skeleton, surface data and stage packets."""

import json
import tempfile
import unittest
from pathlib import Path

import numpy as np
import ruby_pack
import visitors
from glb import Pattern


class IllustratedCasts(unittest.TestCase):
    def test_ruby(self):
        self.check_cast(ruby_pack, 9)

    def test_visitors(self):
        self.check_cast(visitors, 16)

    def check_cast(self, source, count):
        published = json.loads((source.OUTPUT / "cast.json").read_text())
        with tempfile.TemporaryDirectory() as scratch:
            pack, models = Path(scratch, "pack"), Path(scratch, "models")
            source.compile_cast(pack, models)
            cast = json.loads((pack / "cast.json").read_text())
            self.assertEqual(len(cast["actors"]), count)
            self.assertEqual(cast["actors"], published["actors"])
            self.assertEqual(len({item["model"] for item in cast["actors"].values()}), count)
            self.assertEqual(set(cast["models"]), set(cast["actors"]))
            self.assertEqual(set(cast["sizes"]), {"shared", *cast["actors"]})
            for key, actor in cast["actors"].items():
                with self.subTest(actor=key):
                    self.assertTrue((source.OUTPUT / (key + ".bin")).is_file())
                    rig = Pattern(models / (key + ".glb"))
                    appearance = rig.mesh["extras"]["appearance"]
                    for field in ("hair", "face", "cut", "details"):
                        self.assertEqual(actor["appearance"][field], appearance[field])
                    self.check_rig(rig, key, actor["name"])

    def check_rig(self, rig, key, name):
        self.assertEqual(rig.mesh["name"], name)
        self.assertIn("LampSocket", rig.joints)
        self.assertLessEqual(len(rig.joints), 36)
        clips = {a["name"] for a in rig.doc["animations"]}
        self.assertTrue({"Pond Idle", "Ground Idle", "Walk", "Walk Empty"} <= clips)
        self.assertTrue({"Grip.L", "Blink.R", "Blink.L"} <= set(rig.mesh["extras"]["targetNames"]))
        self.assertEqual(
            "Apron.Thigh.L" in rig.joints,
            key in {"ruby-high-lyra", "ruby-high-indra", "ruby-high-ruby"},
        )
        for part in rig.mesh["primitives"]:
            attrs = part["attributes"]
            size = rig.access[attrs["POSITION"]]["count"]
            self.assertTrue(all(rig.access[i]["count"] == size for i in attrs.values()))
            self.assertLess(rig.array(rig.access[part["indices"]], "<H").max(), size)
            joints = rig.array(rig.access[attrs["JOINTS_0"]], "B", 4)
            self.assertLess(joints.max(), len(rig.joints))
            weights = rig.array(rig.access[attrs["WEIGHTS_0"]], "<f", 4)
            np.testing.assert_allclose(weights.sum(1), 1, atol=2e-6)
            for attr in ("POSITION", "NORMAL", "COLOR_0"):
                self.assertTrue(np.isfinite(rig.array(rig.access[attrs[attr]])).all())
        main = rig.mesh["primitives"][0]["attributes"]
        self.assertIn("_FIBER", main)
        p = rig.array(rig.access[main["POSITION"]])
        self.assertLess(abs(p[:, 1].min()), .006)
        self.assertLess(p[:, 1].max(), 1.9)
        # The carton should fit closely even at a full profile angle.
        if key == "boardyai":
            self.assertLess(np.ptp(p[p[:, 1] > 1.55, 2]), .5)


if __name__ == "__main__":
    unittest.main()
