"""Exercise the same localhost routes used by the optional gallery."""

import threading
import unittest
from http.client import HTTPConnection
from http.server import HTTPServer

from studio import FILES, Preview, STUDIO, generate


class Gallery(unittest.TestCase):
    def test_local_gallery(self):
        with HTTPServer(("127.0.0.1", 0), Preview) as server:
            worker = threading.Thread(target=server.serve_forever, daemon=True)
            worker.start()
            try:
                def get(path, status=200):
                    conn = HTTPConnection("127.0.0.1", server.server_port, timeout=10)
                    try:
                        conn.request("GET", path)
                        response = conn.getresponse()
                        self.assertEqual(response.status, status)
                        return response.read()
                    finally:
                        conn.close()

                self.assertIn(b"data-live", get(STUDIO))
                self.assertIn(b"travellers.mjs", get(STUDIO))
                self.assertTrue(all(path.exists() for path in FILES.values()))
                self.assertIn(b"shapePortrait", get("/black-pond/face-view.mjs"))
                first = get("/assets/black-pond/guest-0.glb")
                self.assertEqual(first[:4], b"glTF")
                self.assertNotEqual(first, get("/assets/black-pond/guest-9999.glb"))
                before = generate.cache_info().hits
                self.assertEqual(first, get("/assets/black-pond/guest-0.glb"))
                self.assertEqual(generate.cache_info().hits, before + 1)
                for bad in ("guest-10000.glb", "guest--1.glb", "guest-01.glb", "../build.py"):
                    get("/assets/black-pond/" + bad, 404)
            finally:
                server.shutdown()
                worker.join()
                generate.cache_clear()
