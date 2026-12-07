#!/usr/bin/env python3
"""Reproduce the existing CSS cascade exactly; --write is explicit."""
from pathlib import Path
import argparse
import sys
from cache_versions import update_versions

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
    update_versions(("site.css",), write=True)
    print("Built site.css")
    return False

if __name__ == "__main__":
    sys.exit(main())
