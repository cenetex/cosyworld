"""Rebuild the cast and check the skin and motion contracts used by Shore."""

import json
import tempfile
import unittest
from pathlib import Path

import numpy as np
import solar_pack
from fate_pack import OUTPUT, compile_cast
from glb import Pattern


class WingedCast(unittest.TestCase):
    def check_cast(self, output, compiler, expected, winged):
        with tempfile.TemporaryDirectory() as folder:
            folder = Path(folder)
            compiler(folder, folder)
            catalog = json.loads((folder / "cast.json").read_text())
            self.assertEqual(set(catalog["actors"]), expected)
            for name in ("cast.json", *(k + ".bin" for k in catalog["sizes"])):
                self.assertEqual((folder / name).read_bytes(), (output / name).read_bytes(), name)
            for key in catalog["actors"]:
                with self.subTest(actor=key):
                    model = Pattern(folder / (key + ".glb"))
                    self.assertLessEqual(len(model.joints), 36)
                    self.assertIn("LampSocket", model.joints)
                    self.assertEqual(
                        model.mesh["extras"]["appearance"], catalog["actors"][key]["appearance"]
                    )
                    attrs = model.mesh["primitives"][0]["attributes"]
                    bones = model.array(model.access[attrs["JOINTS_0"]], "B", 4)
                    self.assertLess(bones.max(), len(model.joints))
                    weights = model.array(model.access[attrs["WEIGHTS_0"]], "f", 4)
                    np.testing.assert_allclose(weights.sum(axis=1), 1, atol=1e-5)
                    points = model.array(model.access[attrs["POSITION"]])
                    self.assertTrue(np.isfinite(points).all())
                    self.assertEqual(len(points), model.access[attrs["_FIBER"]]["count"])
                    clips = {c["name"]: c for c in model.doc["animations"]}
                    self.assertTrue(
                        {"Ground Idle", "Walk Empty", "Walk", "Pond Idle"} <= clips.keys()
                    )
                    for side in ("Wing.L", "Wing.R"):
                        self.assertEqual(side in model.joints, key in winged)
                        if key not in winged:
                            continue
                        wing = points[bones[:, 0] == model.joints.index(side)]
                        self.assertGreater(np.ptp(wing[:, 0]), 0.27)
                        node = model.doc["skins"][0]["joints"][model.joints.index(side)]
                        for clip in clips.values():
                            i = next(
                                c["sampler"]
                                for c in clip["channels"]
                                if c["target"]["node"] == node
                            )
                            track = model.array(model.access[clip["samplers"][i]["output"]], "f", 4)
                            np.testing.assert_allclose(track[0], track[-1], atol=1e-6)
                            self.assertGreater(np.ptp(track[:, 1]), 0.07)
                            np.testing.assert_allclose(np.linalg.norm(track, axis=1), 1, atol=1e-6)

    def test_solar(self):
        divine = {"solar-" + k for k in ("samael", "chamuel", "jophiel", "flit")}
        mortal = {"solar-" + k for k in ("hermia", "demetrius", "lysander", "helen")}
        self.check_cast(solar_pack.OUTPUT, solar_pack.compile_cast, divine | mortal, divine)

    def test_fates(self):
        expected = {"fate-" + k for k in ("blind", "death", "exile", "mute", "mad", "raving")}
        self.check_cast(OUTPUT, compile_cast, expected, expected)


if __name__ == "__main__":
    unittest.main()
