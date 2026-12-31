#!/usr/bin/env python3
"""Validate or synchronize cache versions with canonical LF Git blob IDs.
SHA-1 here is a non-security cache identifier, not a signature or integrity check.
"""
from hashlib import sha1
from pathlib import Path
import argparse
import re
import sys

ROOT=Path(__file__).resolve().parents[1]
ASSETS={"analytics.js":"assets/js/analytics.js","download.css":"assets/css/download.css","site.css":"assets/css/site.css","v2.css":"assets/css/v2.css",
        "navigation.js":"assets/js/navigation.js",
        "home.css":"assets/css/home.css","home.js":"assets/js/home.js",
        "product-pages.css":"assets/css/product-pages.css",
        "zachetenot.css":"assets/css/zachetenot.css",
        "support.css":"assets/css/support.css","support.js":"assets/js/support.js",
        "reviews.css":"assets/css/reviews.css",
        "teachers.css":"assets/css/teachers.css",
        "teacher-checked.css":"assets/css/teacher-checked.css",
        "generator.css":"assets/css/generator.css","main.js":"assets/js/generator/main.js"}

def digest(path):
    data=path.read_bytes().replace(b"\r\n",b"\n")
    return sha1(b"blob "+str(len(data)).encode("ascii")+b"\0"+data,usedforsecurity=False).hexdigest()[:12]

def update_versions(names=None, write=False):
    chosen=ASSETS if names is None else {k:ASSETS[k] for k in names}
    versions={name:digest(ROOT/rel) for name,rel in chosen.items()}
    dirty=[]
    for path in sorted(ROOT.rglob("index.html"))+[ROOT/"404.html"]:
        if ".git" in path.parts or "node_modules" in path.parts:
            continue
        source=path.read_text(encoding="utf-8")
        updated=source
        for name,version in versions.items():
            updated=re.sub(re.escape(name)+r"\?v=[\w.-]+",name+"?v="+version,updated)
        if updated!=source:
            dirty.append(str(path.relative_to(ROOT)))
            if write:
                path.write_text(updated,encoding="utf-8")
    print(f"Asset cache versions: {'updated' if write else 'mismatch'} {dirty}")
    return bool(dirty) and not write

if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--write",action="store_true")
    args=parser.parse_args()
    sys.exit(update_versions(write=args.write))
