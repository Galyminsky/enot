#!/usr/bin/env python3
"""Reproduce the existing CSS cascade with LF line endings; --write is explicit."""
from pathlib import Path
import argparse
import sys
from cache_versions import update_versions

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "tools/css-src"
OUTPUT = ROOT / "assets/css/site.css"
MODULES = ("tokens.css", "base.css", "layout.css", "components.css", "pages.css", "legal.css", "shell.css")

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--write", action="store_true")
    parser.add_argument("--skip-cache", action="store_true", help="Let prepare_release update versions once at the end")
    args = parser.parse_args()
    result = b"".join((SRC / name).read_bytes().replace(b"\r\n", b"\n") for name in ("header.txt", *MODULES))
    changed = result != OUTPUT.read_bytes().replace(b"\r\n", b"\n")
    if not args.write:
        print("CSS build: " + ("out of date" if changed else "canonical LF match"))
        return changed
    if changed:
        OUTPUT.write_bytes(result)
    if not args.skip_cache:
        update_versions(("site.css",), write=True)
    print("Built site.css")
    return False

if __name__ == "__main__":
    sys.exit(main())
