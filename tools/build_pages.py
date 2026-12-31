#!/usr/bin/env python3
"""Build only the public static site; prepare_release validates it before and after."""
import argparse
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
MARKETING = ("", "schetenot", "zadachenot", "zachetenot", "speakenot", "download", "teachers")
PRODUCTS = ("", "schetenot", "zadachenot", "zachetenot", "speakenot")
PUBLIC_FILES = ("404.html", "CNAME", "robots.txt", "sitemap.xml", "COPYRIGHT.md",
                "googlee2d9c8f83da862e6.html")
ASSETS = {
    "css": {".css"}, "js": {".js"}, "fonts": {".woff2", ".woff", ".ttf", ".txt", ".md"},
    "icons": {".svg", ".png", ".ico"},
    "images": {".svg", ".webp", ".png", ".jpg", ".jpeg", ".avif", ".gif"},
}
TEXT_TYPES = {".html", ".css", ".js", ".svg", ".txt", ".xml", ".md"}


def public_files(source):
    """Explicit routes and runtime asset types, never arbitrary repository files."""
    source = source.resolve()
    paths = {Path(name) for name in PUBLIC_FILES}
    paths.update([Path("generator/index.html"), Path("en/generator/index.html")])
    for language in ("", "kk", "en"):
        paths.update(Path(language) / page / "index.html" for page in MARKETING)
    for language in ("", "kk", "en"):
        for product in PRODUCTS:
            paths.update(Path(language) / product / document / "index.html" for document in ("privacy", "terms"))
    for directory, suffixes in ASSETS.items():
        base = source / "assets" / directory
        if base.is_symlink() or base.is_junction():
            raise ValueError(f"Linked asset directory is not allowed: assets/{directory}")
        for path in base.rglob("*"):
            if path.is_symlink() or path.is_junction():
                raise ValueError(f"Linked asset is not allowed: {path.relative_to(source)}")
            if path.is_file() and path.suffix.lower() in suffixes and not any(part.startswith(".") for part in path.relative_to(base).parts):
                paths.add(path.relative_to(source))
    for relative in paths:
        path = source / relative
        if not path.is_file() or not path.resolve().is_relative_to(source):
            raise ValueError(f"Missing or unsafe public file: {relative}")
        for part in (path, *path.parents):
            if part == source:
                break
            if part.is_symlink() or part.is_junction():
                raise ValueError(f"Linked public file is not allowed: {relative}")
    return sorted(paths, key=lambda p: p.as_posix())


def build(source, destination):
    source = source.resolve()
    if destination.is_symlink() or destination.is_junction():
        raise ValueError("Output must not be a link")
    destination = destination.resolve()
    if destination.is_relative_to(source) or source.is_relative_to(destination):
        raise ValueError("Output must be outside the source repository and its parent directories")
    if destination.exists() and (not destination.is_dir() or any(destination.iterdir())):
        raise ValueError("Output must be an empty or new directory; existing files are never removed")
    paths = public_files(source)
    destination.mkdir(parents=True, exist_ok=True)
    for relative in paths:
        target = destination / relative
        target.parent.mkdir(parents=True, exist_ok=True)
        data = (source / relative).read_bytes()
        if relative.suffix.lower() in TEXT_TYPES or relative.name == "CNAME":
            data = data.replace(b"\r\n", b"\n")
        target.write_bytes(data)
    return paths


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    try:
        files = build(ROOT, args.output)
    except ValueError as error:
        parser.error(str(error))
    print(f"Pages artifact: {len(files)} public files; canonical LF text, original binary assets.")


if __name__ == "__main__":
    main()
