import json
import struct
import unittest
import zlib

import numpy as np
from build import POND
from greek_pack import OUTPUT


class Accessories(unittest.TestCase):
    def mesh(self, name):
        data = (POND / "cast" / (name + ".glb")).read_bytes()
        magic, version, size, length, tag = struct.unpack_from("<4sIII4s", data)
        self.assertEqual((magic, version, size, tag), (b"glTF", 2, len(data), b"JSON"))
        doc = json.loads(data[20 : 20 + length])
        extras = doc["asset"]["extras"]
        self.assertEqual(extras["units"], "m")
        self.assertEqual(extras["anchor"], "Hand" if name == "walking-staff" else "Head")
        blob = data[28 + length :]
        self.assertEqual(struct.unpack_from("<I4s", data, 20 + length), (len(blob), b"BIN\0"))
        self.assertEqual(doc["buffers"], [{"byteLength": len(blob)}])
        (mesh,) = doc["meshes"]
        (part,) = mesh["primitives"]
        self.assertEqual(part.get("mode", 4), 4)
        attrs = part["attributes"]
        self.assertEqual(set(attrs), {"POSITION", "NORMAL", "COLOR_0", "TEXCOORD_0"})

        def read(index, width):
            accessor = doc["accessors"][index]
            view = doc["bufferViews"][accessor["bufferView"]]
            start = view.get("byteOffset", 0) + accessor.get("byteOffset", 0)
            self.assertEqual(accessor["type"], "SCALAR" if width == 1 else f"VEC{width}")
            self.assertEqual(accessor["componentType"], 5123 if width == 1 else 5126)
            dtype = "<H" if width == 1 else "<f"
            values = np.frombuffer(blob, dtype, accessor["count"] * width, start)
            self.assertEqual(values.nbytes, view["byteLength"])
            self.assertTrue(np.isfinite(values).all())
            return values.reshape(-1, width)

        indices = read(part["indices"], 1)
        self.assertEqual(len(indices) % 3, 0)
        self.assertTrue(0 < len(indices) // 3 < 4000)
        points = read(attrs["POSITION"], 3)
        self.assertLess(indices.max(), len(points))
        for attr in ("NORMAL", "COLOR_0", "TEXCOORD_0"):
            self.assertEqual(len(read(attrs[attr], 2 if attr == "TEXCOORD_0" else 3)), len(points))
        return points

    def test_local_meshes(self):
        for name in ("blindfold", "mouth-wrap"):
            points = self.mesh(name)
            self.assertLess(abs(points).max(), 0.30)
            front = points[points[:, 2] > 0.065, 1]
            self.assertGreater(len(front), 0)
            self.assertEqual(np.median(front) < 0.055, name == "mouth-wrap")
        staff = self.mesh("walking-staff")
        self.assertAlmostEqual(staff[:, 1].min(), -0.982, delta=0.015)
        self.assertGreater(staff[:, 1].max(), 0.1)
        self.assertLess(np.linalg.norm(staff, axis=1).min(), 0.04)

    def test_variants(self):
        cast = json.loads((OUTPUT / "cast.json").read_text())
        self.assertEqual(set(cast["variants"]), {
            "greek-colonus-keeper-exile", "greek-antigone-epic", "greek-ajax-mad", "greek-tiresias-exile"
        })
        for key, (size, digest) in cast["variants"].items():
            self.assertNotIn(key, cast["actors"])
            self.assertNotIn(key, cast["models"])
            self.assertIn(key.rsplit("-", 1)[0], cast["actors"])
            self.assertTrue(0 < size <= 4 * 1024 * 1024)
            self.assertRegex(digest, r"^[0-9a-f]{64}$")
            packet = zlib.decompress((OUTPUT / (key + ".bin")).read_bytes())
            self.assertEqual(len(packet), cast["sizes"][key])
