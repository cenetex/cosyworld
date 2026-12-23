"""Test identity, geometry and facial animation on the same standing pattern."""

import json
import tempfile
import unittest
from hashlib import sha256
from pathlib import Path

import numpy as np

from audit_faces import audit, compare, landmarks, portrait
from build import GAME, HERE, POND, compile_model
from character import FRAMES, MOODS
from face_shapes import EYES, HEADS, JAWS, NOSES
from geometry import local, world
from glb import Pattern
from greek_cast import greek_cast
from portrait import face_warp
from residents import resident

RECIPES = json.loads((HERE / "recipes.json").read_text())
GREEKS = {
    name: recipe
    for name, recipe in greek_cast(next(
        p for p in json.loads((GAME / "packs.json").read_text())["packs"] if p["id"] == "greek-drama"
    )["avatars"]).items()
    if "cyclops" not in recipe["details"]
}
MASTER = Pattern(POND / "vale.glb")
BODY = MASTER.panel(0)
PAIRS = [(242, 8638), (3001, 8599)]


def guest(i, version=3):
    return resident(RECIPES, "shore", f"guest-{i}", version)


class Faces(unittest.TestCase):
    def test_named_faces(self):
        points = landmarks(BODY)
        vale = {"face": [1, 1, 1, 1, 0], "lid": 1}
        rows = np.array([portrait(points, r) for r in [vale, *RECIPES.values()]])
        # Compare at 96 px head height without hair, colour or clothing.
        self.assertEqual(compare(rows, 1.5)[0], 0)
        for name, recipe in RECIPES.items():
            with self.subTest(visitor=name):
                self.check_head(Pattern(POND / (name + ".glb")), recipe)

    def test_v3_slots(self):
        rows = [guest(i) for i in range(1000)]
        self.assertEqual(
            sha256(json.dumps(rows[:16], sort_keys=True).encode()).hexdigest(),
            "4fc2b9bdf6637bbf082c4fa5ce3cf964c3da9f927540b505c7c6846b50920a84",
        )
        for i, row in enumerate(rows):
            for key, value in guest(i, 2).items():
                if key not in ("version", "face", "lid"):
                    self.assertEqual(row[key], value, key)
        self.assertEqual(
            len({(r["headFamily"], r["hair"], r["cut"]) for r in rows}), 4 * 4 * 5
        )
        for key in (
            "jawShape",
            "eyeShape",
            "eyeSpacing",
            "browShape",
            "noseShape",
            "mouthShape",
        ):
            self.assertEqual(len({(r["headFamily"], r[key]) for r in rows}), 16, key)

    def test_lookalikes(self):
        points = landmarks(BODY)
        for i, j in PAIRS:
            before, after = [
                np.linalg.norm(
                    portrait(points, guest(i, v)) - portrait(points, guest(j, v))
                )
                for v in (2, 3)
            ]
            self.assertLess(before, 0.5)
            self.assertGreater(after, 3)

    def test_audit_counts_distinct_pairs_across_blocks(self):
        rows = np.arange(260, dtype=float)[:, None]
        rows[-1] = rows[0]
        count, nearest = compare(rows, 0.5)
        self.assertEqual(count, 1)
        self.assertEqual(nearest[0], (0, 259, 0))
        report = audit(RECIPES, "shore", 3, 32, 0.5, [(0, 1)])
        self.assertEqual(json.loads(json.dumps(report))["unique_projected_faces"], 32)

    def test_heads_preserve_pattern_and_morphs(self):
        # Both study pairs and all four families wearing glasses and a straw brim.
        with tempfile.TemporaryDirectory() as folder:
            for i in (242, 8638, 3001, 8599, 104, 7, 58, 247):
                with self.subTest(guest=i):
                    file = Path(folder, f"guest-{i}.glb")
                    recipe = guest(i)
                    compile_model(POND / "vale.glb", file, file.stem, recipe)
                    self.check_head(Pattern(file), recipe)

    def test_stage_planes_and_expression_fit(self):
        anchors = landmarks(BODY)
        with tempfile.TemporaryDirectory() as folder:
            for name, recipe in RECIPES.items():
                with self.subTest(actor=name):
                    file = Path(folder, name + ".glb")
                    compile_model(POND / "vale.glb", file, name, recipe, stage_sculpt=True)
                    model = Pattern(file)
                    self.check_head(model, recipe, stage=True)
                    attrs = model.mesh["primitives"][0]["attributes"]
                    joints = model.array(model.access[attrs["JOINTS_0"]], "B", 4)
                    positions = model.array(model.access[attrs["POSITION"]])
                    hand = positions[joints[:, 0] == model.joints.index("Hand.R")]
                    self.assertLess(hand[:, 1].min(), 0.91)
                    old = face_warp(recipe)(anchors)
                    new = face_warp(dict(recipe, stageSculpt=True))(anchors)
                    np.testing.assert_allclose(old[0], new[0], atol=1e-5)
                    self.assertGreater(new[21, 2] - old[21, 2], 0.12)
                    # The stage adds brow depth only. It cuts no cheek hollow.
                    for cheek, jaw in [(7, 9), (12, 14)]:
                        contour = (new[cheek] - new[jaw]) - (old[cheek] - old[jaw])
                        self.assertLess(contour[2], 0.05)

    def test_soft_planes(self):
        # Anchors: 3 nose tip, 4 lip root, 5 chin, 7 cheekbone, 8 cheek, 9 jaw.
        anchors = landmarks(BODY)
        for family in HEADS:
            for jaw in JAWS:
                for nose in NOSES:
                    recipe = dict(
                        guest(0), headFamily=family, jawShape=jaw, noseShape=nose
                    )
                    for stage in (False, True):
                        q = face_warp(dict(recipe, stageSculpt=stage))(anchors)
                        with self.subTest(family=family, jaw=jaw, nose=nose, stage=stage):
                            # A button nose stands under a centimetre proud.
                            self.assertLess(q[3, 2] - q[4, 2], 0.95)
                            self.assertLess(q[3, 2] - anchors[3, 2], -0.25)
                            # The cheek stays full from the bone down to the jaw.
                            self.assertGreater(q[9, 2] - anchors[9, 2], 0.15)
                            relief = (q[7, 2] - q[9, 2]) - (anchors[7, 2] - anchors[9, 2])
                            self.assertLess(relief, 0.4)
                            # The chin never leads the lip root.
                            self.assertLess(q[5, 2], q[4, 2] - 0.6)

    def test_far_contour(self):
        """Turned away, the cheek peaks once and tapers cleanly to the chin."""
        faces = {"vale": None, **RECIPES, **GREEKS}
        for family in HEADS:
            for jaw in JAWS:
                faces[f"{family}-{jaw}"] = dict(guest(0), headFamily=family, jawShape=jaw)
        skin = local(BODY.p[:1922])
        ears = np.r_[1922:2042, 2180:2300]
        levels = np.linspace(-7.6, 0.2, 14)
        for name, recipe in faces.items():
            head = local(BODY.p[:2438])
            if recipe:
                head = face_warp(dict(recipe, stageSculpt=True))(head, np.arange(2438))
            for degrees in (35, 45):
                for side in (-1, 1):
                    turn = np.radians(degrees)
                    out = head @ [side * np.cos(turn), 0, np.sin(turn)]
                    edge = []
                    for y in levels * (recipe["face"][1] if recipe else 1):
                        band = abs(head[: len(skin), 1] - y) < 0.55
                        edge.append(out[: len(skin)][band].max())
                    edge = np.array(edge)
                    with self.subTest(face=name, degrees=degrees, side=side):
                        peak = 6 + edge[6:].argmax()
                        # The stage cast exaggerates every slot, brows and jaws too.
                        level, dip = (0.02, 0.34) if name in GREEKS else (0, 0.12)
                        self.assertGreater(edge[6:-1].max(), edge[-1] - level)
                        self.assertGreater(np.diff(edge[: peak + 1]).min(), -dip)
                        self.assertLess(out[ears].max(), edge[peak] + 0.35)

    def test_frames_and_moods(self):
        """The same slots read as different people under each frame and mood."""
        rest = local(BODY.p[BODY.section("face")])
        base = dict(guest(0), headFamily="square", noseShape="straight", mouthShape="small", age="adult")

        def shape(**kw):
            return face_warp(dict(base, stageSculpt=True, **kw))(rest)

        plain, woman, lad, man = (shape(), *(shape(frame=f) for f in ("woman", "lad", "man")))
        chin = [q[:1922, 1].min() for q in (woman, lad, man)]
        self.assertGreater(chin[0], chin[1])
        self.assertGreater(chin[1], chin[2])
        brow = [q[3906:3987, 1].mean() for q in (woman, lad, man)]
        self.assertGreater(brow[0], brow[1])
        self.assertGreater(brow[1], brow[2])
        eye = [np.ptp(q[3384:3517], axis=0)[:2] for q in (woman, man)]
        self.assertTrue((eye[1] < eye[0]).all())
        bridge = (abs(rest[:1922, 0]) < 0.6) & (abs(rest[:1922, 1] + 0.6) < 0.8) & (rest[:1922, 2] > 5)
        self.assertGreater(man[:1922][bridge, 2].mean(), woman[:1922][bridge, 2].mean() + 0.2)
        for q in (woman, lad, man):
            self.assertGreater(np.sqrt(((q - plain)[:1922] ** 2).sum(1)).max(), 0.1)
        lips = slice(2600, 2784)
        corner = np.where(rest[lips, 0] > 1.6)[0]
        lift = {m: shape(frame="man", mood=m)[lips][corner, 1].mean() for m in MOODS}
        self.assertGreater(lift["smile"], lift["warm"])
        self.assertGreater(lift["warm"], lift["calm"])
        self.assertGreater(lift["calm"], lift["stern"])
        # Every named role says who it is, and the stage does not share one mouth.
        for name, recipe in {**RECIPES, **GREEKS}.items():
            with self.subTest(face=name):
                self.assertIn(recipe["frame"], FRAMES)
                self.assertIn(recipe["mood"], MOODS)
        moods = [r["mood"] for r in GREEKS.values()]
        self.assertGreater(len(set(moods)), 5)
        self.assertLess(max(moods.count(m) for m in set(moods)), len(moods) / 3)

    def test_nose_reads_as_one_base(self):
        """The nostrils sit in the shadow that is painted below the nose tip."""
        head = local(BODY.p[:2438])
        for name, recipe in {**RECIPES, **GREEKS}.items():
            with self.subTest(face=name):
                q = face_warp(dict(recipe, stageSculpt=True))(head, np.arange(2438))
                marks = np.r_[2042:2055, 2300:2313]
                self.assertLess(abs(q[665, 1] - 0.9 - q[marks, 1].mean()), 0.12)

    def test_far_eye_clears_the_outline(self):
        """Skin always shows beyond the far eye, from the front to 45 degrees."""
        faces = {"vale": None, **RECIPES, **GREEKS}
        for family, (width, height, jaw, _, _) in HEADS.items():
            for lids, (aperture, slope) in EYES.items():
                for spacing in (-0.24, 0.24):
                    faces[f"{family}-{lids}-{spacing}"] = dict(
                        guest(0), headFamily=family, eyeShape=lids, lid=aperture,
                        eyeSpacing=spacing, face=[width, height, jaw, 1, slope],
                    )
        tri = BODY.faces[(BODY.faces < 1922).all(1)].astype(int)
        a, b = np.unique(np.sort(tri[:, [0, 1, 1, 2, 2, 0]].reshape(-1, 2), 1), axis=0).T
        # White, upper lash and loose lashes of each eye.
        eyes = {
            -1: np.r_[2784:2917, 3163:3212, 3269:3303],
            1: np.r_[3384:3517, 3766:3815, 3872:3906],
        }
        rest = local(BODY.p[BODY.section("face")])
        ids = np.arange(len(rest))
        for name, recipe in faces.items():
            for stage in (False, True) if recipe else (False,):
                q = rest
                if recipe:
                    q = face_warp(dict(recipe, stageSculpt=stage))(rest, ids)
                low, high = q[a, 1], q[b, 1]
                for degrees in (0, 15, 30, 45):
                    for side, eye in eyes.items():
                        turn = np.radians(degrees)
                        out = q @ [side * np.cos(turn), 0, np.sin(turn)]
                        y = q[eye, 1][:, None]
                        t = (y - low) / np.where(high == low, 1, high - low)
                        edge = np.where((t >= 0) & (t <= 1), out[a] + t * (out[b] - out[a]), -99)
                        with self.subTest(face=name, stage=stage, degrees=degrees, side=side):
                            self.assertGreater((edge.max(1) - out[eye]).min(), 0.15)

    def test_cheek_has_no_shelf(self):
        """At three quarters the cheek runs on from the eye socket."""
        tri = BODY.faces[(BODY.faces < 1922).all(1)].astype(int)
        a, b = np.unique(np.sort(tri[:, [0, 1, 1, 2, 2, 0]].reshape(-1, 2), 1), axis=0).T
        rest = local(BODY.p[BODY.section("face")])
        turn = np.radians(35)
        for name, recipe in {**RECIPES, **GREEKS}.items():
            q = face_warp(dict(recipe, stageSculpt=name in GREEKS))(rest, np.arange(len(rest)))
            out = q @ [np.cos(turn), 0, np.sin(turn)]
            low, high = q[a, 1], q[b, 1]

            def edge(y):
                t = (y - low) / np.where(high == low, 1, high - low)
                return np.where((t >= 0) & (t <= 1), out[a] + t * (out[b] - out[a]), -99).max()

            with self.subTest(face=name):
                self.assertLess(max(map(edge, range(-5, 0))) - edge(0), 0.75)

    def check_head(self, model, recipe, stage=False):
        face = BODY.section("face")
        extras = model.mesh["extras"]
        self.assertEqual(extras["appearance"], recipe)
        self.assertEqual(extras["targetNames"], MASTER.mesh["extras"]["targetNames"])
        self.assertEqual(len(model.doc["animations"]), 2 if recipe["cut"] == "seated" else 10)
        mesh = model.mesh["primitives"][0]
        warp = face_warp(dict(recipe, stageSculpt=stage))
        rest = model.array(model.access[mesh["attributes"]["POSITION"]])
        np.testing.assert_allclose(
            rest[face], world(warp(local(BODY.p[face]))), atol=1e-7
        )
        self.assertEqual(len(mesh["targets"]), 10)
        for index, target in enumerate(mesh["targets"]):
            self.assertEqual(set(target), {"POSITION", "NORMAL"})
            for attr, accessor in target.items():
                entry = model.access[accessor]["sparse"]
                indices = model.array(entry["indices"], "<H", 1).ravel()
                delta = model.array(entry["values"])
                self.assertTrue(np.isfinite(delta).all())
                old = MASTER.access[BODY.part["targets"][index][attr]]["sparse"]
                original = MASTER.array(old["values"])
                if index == 9:  # Grip stays on the hand after panel remapping.
                    np.testing.assert_array_equal(delta, original)
                    self.assertGreaterEqual(indices.min(), face.stop)
                    continue
                np.testing.assert_array_equal(
                    indices, MASTER.array(old["indices"], "<H", 1).ravel()
                )
                if attr == "POSITION":
                    expected = world(warp(local(BODY.p[indices] + original), indices))
                    np.testing.assert_allclose(
                        rest[indices] + delta, expected, atol=2e-7
                    )


if __name__ == "__main__":
    unittest.main()
