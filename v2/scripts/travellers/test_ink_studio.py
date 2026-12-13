import threading
import unittest
from http.client import HTTPConnection
from http.server import ThreadingHTTPServer
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

from studio import FILES, INK, STUDIO, Preview, ink_files


class InkStudio(unittest.TestCase):
    def test_local_only_ink_routes(self):
        with TemporaryDirectory() as tmp, ThreadingHTTPServer(("127.0.0.1", 0), Preview) as server:
            game = Path(tmp)
            folder = game / "black-pond/ink"
            folder.mkdir(parents=True)
            page = folder / "index.html"
            page.write_text("<body>preview</body>")
            for name in ("scene.css", "trace-3d.mjs", "note.txt", "other.html"):
                (folder / name).write_text(name)
            (folder / "linked.mjs").symlink_to(folder / "note.txt")
            (folder / "nested").mkdir()
            (folder / "nested/trace.mjs").write_text("not public")
            files = ink_files(game)
            for url, file in files.items():
                if url.startswith("/assets/"):
                    file.parent.mkdir(parents=True, exist_ok=True)
                    file.write_bytes(b"asset")

            def get(path, status=200, kind=None):
                conn = HTTPConnection("127.0.0.1", server.server_port, timeout=5)
                try:
                    conn.request("GET", path)
                    response = conn.getresponse()
                    self.assertEqual(response.status, status, path)
                    if kind:
                        self.assertEqual(response.headers.get_content_type(), kind)
                    return response.read()
                finally:
                    conn.close()

            with patch.dict(FILES, files):
                thread = threading.Thread(target=server.serve_forever, daemon=True)
                thread.start()
                try:
                    self.assertIn(b'data-residents="3d"', get(INK, kind="text/html"))
                    self.assertNotIn(b"data-residents", page.read_bytes())
                    self.assertNotIn(b"data-residents", get(STUDIO))
                    get("/black-pond/ink/trace-3d.mjs?v=1", kind="text/javascript")
                    get("/black-pond/ink/scene.css", kind="text/css")
                    get("/black-pond/route.mjs", kind="text/javascript")
                    get("/black-pond/sequence.mjs", kind="text/javascript")
                    get("/assets/black-pond/ink-cast.json", kind="application/json")
                    get("/assets/optimized/stage/png/pond.webp", kind="image/webp")
                    get("/assets/attic/attic-lit.webp", kind="image/webp")
                    get("/assets/attic/attic-doused.webp", kind="image/webp")
                    get("/assets/greek-drama/academy-porch.webp", kind="image/webp")
                    get("/assets/greek-drama/academy-porch-night.webp", kind="image/webp")
                    get("/assets/music/pond-1.mp3", kind="audio/mpeg")
                    idle = HTTPConnection("127.0.0.1", server.server_port, timeout=5)
                    try:
                        idle.request("GET", "/")
                        redirect = idle.getresponse()
                        self.assertEqual(redirect.status, 302)
                        self.assertEqual(redirect.read(), b"")
                        self.assertFalse(redirect.will_close)
                        get(INK)
                    finally:
                        idle.close()
                    for route in ("nested/trace.mjs", "linked.mjs", "other.html", "note.txt",
                                  "../route.mjs", "%2e%2e/route.mjs", "missing.mjs"):
                        get("/black-pond/ink/" + route, 404)
                finally:
                    server.shutdown()
                    thread.join()
