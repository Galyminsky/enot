#!/usr/bin/env python3
"""Synchronize the shared support fragment from the three language master pages.

No runtime templates or dependencies. Use --write explicitly; default is read-only.
Keep per-page app selection and update asset version hashes in the generated HTML.
"""
import argparse
from pathlib import Path
import re
import sys
from cache_versions import update_versions

ROOT = Path(__file__).resolve().parents[1]
MASTERS = {
    "ru": "index.html", "kk": "kk/index.html", "en": "en/index.html",
    # Legal documents retain their separately approved fragment.
    "legal-ru": "privacy/index.html", "legal-kk": "kk/privacy/index.html", "legal-en": "en/privacy/index.html",
}
FRAGMENT = re.compile(r"<!-- ENOT Support [^>]*-->[\s\S]*?</dialog>")
APP = re.compile(r'data-default-app="[^"]*"')

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--write", action="store_true")
    parser.add_argument("--skip-cache", action="store_true", help="Let prepare_release update versions once at the end")
    args = parser.parse_args()
    masters = {}
    for lang, name in MASTERS.items():
        found = FRAGMENT.search((ROOT / name).read_text(encoding="utf-8"))
        if not found:
            raise ValueError(f"Missing support fragment in {name}")
        masters[lang] = found.group()
    dirty = []
    for path in sorted(ROOT.rglob("index.html")) + [ROOT / "404.html"]:
        if ".git" in path.parts or "node_modules" in path.parts:
            continue
        source = path.read_text(encoding="utf-8")
        current = FRAGMENT.search(source)
        if not current:
            raise ValueError(f"Missing support fragment in {path}")
        language = path.relative_to(ROOT).parts[0]
        language = language if language in ("kk", "en") else "ru"
        if path.parent.name in ("privacy", "terms"):
            language = "legal-" + language
        app = APP.search(current.group())
        if not app:
            raise ValueError(f"Missing default app in {path}")
        desired = APP.sub(lambda _: app.group(), masters[language], count=1)
        result = source[:current.start()] + desired + source[current.end():]
        if result != source:
            dirty.append(str(path.relative_to(ROOT)))
            if args.write:
                path.write_text(result, encoding="utf-8")
    if args.write and not args.skip_cache:
        update_versions(("support.css","support.js"), write=True)
    print(("Updated" if args.write else "Different support fragments") + ": " + str(dirty))
    return bool(dirty) and not args.write

if __name__ == "__main__":
    sys.exit(main())
