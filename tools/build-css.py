#!/usr/bin/env python3
"""Reproduce the existing CSS cascade exactly; --write is explicit."""
from hashlib import sha256
from pathlib import Path
import argparse
import re
import sys

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "tools/css-src"
OUTPUT = ROOT / "assets/css/site.css"
MODULES = ("tokens.css", "base.css", "layout.css", "components.css", "pages.css", "legal.css")

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--write", action="store_true")
    args = parser.parse_args()
    result = (SRC / "header.txt").read_bytes() + b"".join((SRC / name).read_bytes() for name in MODULES)
    changed = result != OUTPUT.read_bytes()
    if not args.write:
        print("CSS build: " + ("out of date" if changed else "byte-for-byte match"))
        return changed
    OUTPUT.write_bytes(result)
    digest = sha256(result).hexdigest()[:12]
    for path in sorted(ROOT.rglob("index.html")) + [ROOT / "404.html"]:
        if ".git" in path.parts or "node_modules" in path.parts:
            continue
        text = path.read_text(encoding="utf-8")
        updated = re.sub(r"site\.css\?v=[\w.-]+", "site.css?v=" + digest, text)
        if text != updated:
            path.write_text(updated, encoding="utf-8")
    print("Built site.css; version " + digest)
    return False

if __name__ == "__main__":
    sys.exit(main())
