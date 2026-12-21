"""Focused release regression tests; standard library only, no network or deployment."""
import importlib.util
import re
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tools"))
from cache_versions import ASSETS, digest
from build_pages import build, MARKETING, PRODUCTS, PUBLIC_FILES


def fixture(root, newline=b"\n"):
    paths = {Path(name) for name in PUBLIC_FILES}
    paths.add(Path("generator/index.html"))
    for language in ("", "kk"):
        paths.update(Path(language) / page / "index.html" for page in MARKETING)
    for language in ("", "kk", "en"):
        for product in PRODUCTS:
            paths.update(Path(language) / product / doc / "index.html" for doc in ("privacy", "terms"))
    paths.update(map(Path, ("assets/css/site.css", "assets/js/generator/main.js", "assets/fonts/OFL.txt", "assets/icons/favicon.png")))
    for relative in paths:
        p = root / relative
        p.parent.mkdir(parents=True, exist_ok=True)
        data = b"public\ncontent\n".replace(b"\n", newline)
        p.write_bytes(b"\x89PNG\r\n\x1a\nBINARY\r\n" if p.suffix == ".png" else data)


class ReleaseToolsTest(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(prefix="enot-release-test-")
        self.addCleanup(self.temp.cleanup)
        self.base = Path(self.temp.name)

    def test_cache_id_is_independent_of_line_endings(self):
        p = self.base / "runtime.js"
        ids = []
        for data in (b"one\ntwo\nthree\n", b"one\r\ntwo\r\nthree\r\n", b"one\r\ntwo\nthree\r\n"):
            p.write_bytes(data)
            ids.append(digest(p))
        self.assertEqual(len(set(ids)), 1)
        p.write_bytes(b"one\ntwo\nchanged\n")
        self.assertNotEqual(digest(p), ids[0])

    def test_all_existing_runtime_styles_have_cache_ids(self):
        self.assertEqual({p.name for p in (ROOT / "assets/css").glob("*.css")},
                         {name for name in ASSETS if name.endswith(".css")})

    def test_brand_text_contrast_on_light_surfaces(self):
        css = (ROOT / "assets/css/site.css").read_text(encoding="utf-8")
        tokens = dict(re.findall(r"(--color-[\w-]+):\s*([^;]+);", css.split("}", 1)[0]))

        def luminance(name):
            value = tokens[name].strip()
            while value.startswith("var("):
                value = tokens[value[4:-1]].strip()
            hex_rgb = value.removeprefix("#")
            if len(hex_rgb) == 3:
                hex_rgb = "".join(ch * 2 for ch in hex_rgb)
            rgb = [int(hex_rgb[i:i + 2], 16) / 255 for i in (0, 2, 4)]
            rgb = [v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in rgb]
            return sum(v * w for v, w in zip(rgb, (0.2126, 0.7152, 0.0722)))

        for foreground in ("brand-text", "brand-display"):
            for background in ("background", "surface", "surface-blue", "surface-warm"):
                with self.subTest(foreground=foreground, background=background):
                    a, b = sorted(luminance("--color-" + name) for name in (foreground, background))
                    self.assertGreaterEqual((b + 0.05) / (a + 0.05), 4.5)

    def test_css_check_accepts_mixed_checkout_line_endings(self):
        spec = importlib.util.spec_from_file_location("build_css", ROOT / "tools/build-css.py")
        css = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(css)
        src = self.base / "css-src"
        src.mkdir()
        canonical = b""
        for n, name in enumerate(("header.txt", *css.MODULES)):
            data = (name + "\n").encode()
            canonical += data
            (src / name).write_bytes(data.replace(b"\n", b"\r\n") if n % 2 else data)
        output = self.base / "site.css"
        output.write_bytes(canonical)
        with patch.object(css, "SRC", src), patch.object(css, "OUTPUT", output), patch.object(sys, "argv", ["build-css.py"]):
            self.assertFalse(css.main())

    def test_artifact_has_public_routes_assets_and_licenses_only(self):
        source = self.base / "source"
        fixture(source)
        unwanted = ("README.md", "AGENTS.md", ".nojekyll", "REPORT.md", ".github/workflows/test.yml",
                    "tools/check_site.py", "tests/test.py", "schetenot/draft/index.html", "assets/js/debug.log")
        for name in unwanted:
            p = source / name
            p.parent.mkdir(parents=True, exist_ok=True)
            p.write_text("internal", encoding="utf-8")
        output = self.base / "site"
        build(source, output)
        for name in unwanted:
            self.assertFalse((output / name).exists(), name)
        self.assertTrue((output / "assets/fonts/OFL.txt").is_file())
        self.assertTrue((output / "COPYRIGHT.md").is_file())
        self.assertTrue((output / "CNAME").is_file())
        self.assertTrue((output / "googlee2d9c8f83da862e6.html").is_file())
        self.assertEqual(len(list(output.rglob("index.html"))), 37)
        self.assertTrue((output / "404.html").is_file())

    def test_lf_and_crlf_artifacts_are_identical_without_changing_binary_data(self):
        lf, crlf = self.base / "lf", self.base / "crlf"
        fixture(lf)
        fixture(crlf, b"\r\n")
        a, b = self.base / "site-a", self.base / "site-b"
        build(lf, a)
        build(crlf, b)
        snapshot = lambda root: {p.relative_to(root): p.read_bytes() for p in root.rglob("*") if p.is_file()}
        self.assertEqual(snapshot(a), snapshot(b))
        self.assertEqual((a / "assets/icons/favicon.png").read_bytes(), (lf / "assets/icons/favicon.png").read_bytes())

    def test_unsafe_output_and_existing_files_are_never_overwritten(self):
        source = self.base / "source"
        fixture(source)
        occupied = self.base / "occupied"
        occupied.mkdir()
        sentinel = occupied / "keep.txt"
        sentinel.write_text("keep", encoding="utf-8")
        for output in (source, source / "site", self.base, occupied, sentinel):
            with self.subTest(output=output.name), self.assertRaises(ValueError):
                build(source, output)
        self.assertEqual(sentinel.read_text("utf-8"), "keep")
        self.assertFalse((source / "site").exists())

    def test_missing_required_file_fails_before_output_creation(self):
        source = self.base / "source"
        fixture(source)
        (source / "CNAME").unlink()
        output = self.base / "site"
        with self.assertRaises(ValueError):
            build(source, output)
        self.assertFalse(output.exists())

    def test_linked_runtime_assets_are_rejected(self):
        source = self.base / "source"
        fixture(source)
        foreign = self.base / "foreign.js"
        foreign.write_text("private", encoding="utf-8")
        link = source / "assets/js/linked.js"
        try:
            link.symlink_to(foreign)
        except OSError:
            self.skipTest("OS symlink permission unavailable")
        with self.assertRaises(ValueError):
            build(source, self.base / "site")


if __name__ == "__main__":
    unittest.main()
