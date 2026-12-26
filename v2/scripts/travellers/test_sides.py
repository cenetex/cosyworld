"""Each arm and leg dresses on its own, and any part of the body can be metal."""

import json
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory

import numpy as np
from build import HERE, POND, compile_model
from geometry import Trim
from glb import Pattern
from plating import COMPONENTS, METALS, plated
from sides import drop

RECIPES = json.loads((HERE / "recipes.json").read_text())
POND_CUTS = {r["cut"]: {k: v for k, v in r.items() if k != "locks"} for r in RECIPES.values()}
GREEK = dict(RECIPES["rue"], greek=True, cut="chiton", trim="ead181", details=[])
ROBOT = dict(GREEK, greek=False, cut="chassis", hair="bald")
PLAIN = dict(hair="crop", details=[])


def built(recipe):
    with TemporaryDirectory() as folder:
        file = Path(folder, "actor.glb")
        compile_model(POND / "vale.glb", file, "Actor", recipe, stage_sculpt=True)
        return Pattern(file)


def plates(pattern):
    """The strongest joint and the position of every point that is painted as metal plate."""
    attrs = pattern.mesh["primitives"][0]["attributes"]
    read = lambda key, kind, width: pattern.array(pattern.access[attrs[key]], kind, width)
    metal = (read("_FIBER", "b", 4)[:, 2:] == [-127, 0]).all(1)
    names = np.array(pattern.joints)[read("JOINTS_0", "B", 4)[:, 0]]
    return names, metal, read("POSITION", "<f", 3), read("COLOR_0", "<f", 3)


class Sides(unittest.TestCase):
    def test_names_and_order(self):
        self.assertEqual(plated({"cut": "vest"}), {})
        self.assertEqual(set(plated({"cut": "vest", "metal": "robot"})), set(COMPONENTS))
        # The narrower name wins whichever order they are written in.
        for metal in ({"hand.L": "brass", "arm.L": "bronze", "robot": "steel"}, {"robot": "steel", "arm.L": "bronze", "hand.L": "brass"}):
            parts = plated({"cut": "vest", "metal": metal})
            self.assertEqual((parts["hand.L"], parts["forearm.L"], parts["hand.R"]), ("brass", "bronze", "steel"))
        for bad in ("tail", {"arm.L": "tin"}):
            with self.assertRaises(ValueError):
                plated({"cut": "vest", "metal": bad})
        for arms in ({"X": {}}, {"L": {"sleeve": "puffed"}}, {"L": {"ring": "gold"}}):
            with self.assertRaises(ValueError):
                built(dict(GREEK, arms=arms))

    def test_one_arm_leaves_the_other_alone(self):
        for look in (GREEK, dict(POND_CUTS["vest"], **PLAIN)):
            before = plates(built(look))
            for side, other in ("LR", "RL"):
                after = plates(built(dict(look, metal={"arm." + side: "bronze"}, arms={side: {"sleeve": "bare"}})))
                own = [np.char.endswith(names, "." + other) for names, *_ in (before, after)]
                for k in (2, 3):
                    np.testing.assert_array_equal(before[k][own[0]], after[k][own[1]])
                bones = set(after[0][after[1]])
                self.assertTrue(bones and all(bone.endswith("." + side) for bone in bones), bones)
                self.assertLessEqual({f"{b}.{side}" for b in ("UpperArm", "Forearm", "Hand", "Fingers", "Tips", "Thumb")}, bones)

    def test_every_part_on_every_cut(self):
        for name, look in {"greek": GREEK, **{k: dict(v, **PLAIN) for k, v in POND_CUTS.items()}}.items():
            with self.subTest(cut=name):
                parts = [k for k in COMPONENTS if name != "seated" or k.split(".")[0] not in ("thigh", "shin", "foot")]
                _, metal, *_ = plates(built(dict(look, metal=parts)))
                self.assertTrue(metal.any())
        with self.assertRaises(ValueError):
            built(dict(POND_CUTS["seated"], **PLAIN, metal="leg.L"))

    def test_robot_is_metal_from_the_neck_down(self):
        for metal in METALS:
            pattern = built(dict(ROBOT, metal={"robot": metal}))
            names, plate, points, _ = plates(pattern)
            body = np.arange(len(names)) >= 4491
            self.assertTrue(plate[body & (points[:, 1] < 1.45)].mean() > 0.999)
            self.assertLessEqual({"Hips", "Spine", "Chest", "Neck", "Head", "Foot.L", "Tips.R"}, set(names[plate]))
            self.assertLess(points[names == "Foot.L", 1].min(), 0.028)
        # A chassis may keep human limbs.
        names, plate, *_ = plates(built(dict(ROBOT, metal={"arm.R": "brass"})))
        self.assertFalse(plate[names == "Forearm.L"].any())
        self.assertTrue(plate[names == "Chest"].any())

    def test_metal_hand_keeps_the_grip_shape_valid(self):
        pattern = built(dict(GREEK, metal="hand.L"))
        part = pattern.mesh["primitives"][0]
        target = pattern.access[part["targets"][-1]["POSITION"]]["sparse"]
        ids = pattern.array(target["indices"], "<H", 1).ravel()
        self.assertEqual(len(ids), target["count"])
        self.assertTrue((np.diff(ids.astype(int)) > 0).all() and ids.min() >= 4491)
        self.assertFalse(pattern.array(target["values"]).any())

    def test_drop_renumbers_every_tag(self):
        trim = Trim()
        for i in range(6):
            trim.bead([i, 0, 0], [1, 1, 1], "ffffff", "Chest")
        trim.metal, trim.plate, trim.cloth = {5}, {1, 4}, {3: 0.5}
        tags = {"fabric": {2: 0.7, 4: 0.4}, "loose": [(1, "a"), (5, "b")], "apron": [3], "wheels": {"w": [0, 5]}, "borders": {"cape": 1, "hem": 5}}
        drop(trim, tags, [1, 2])
        self.assertEqual((len(trim.parts), trim.metal, trim.plate, trim.cloth), (4, {3}, {2}, {1: 0.5}))
        self.assertEqual(tags, {"fabric": {2: 0.4}, "loose": [(3, "b")], "apron": [1], "wheels": {"w": [0, 3]}, "borders": {"hem": 3}})


if __name__ == "__main__":
    unittest.main()
