#!/usr/bin/env python3
"""Keep the static Google Play rating in RU/KK pages synchronized.
Edit the four values below, then run python tools/prepare_release.py --write.
No runtime API calls or scraping.
"""
import argparse
from datetime import date
from html import escape
from pathlib import Path
import re
import sys

ROOT = Path(__file__).resolve().parents[1]
SCORE = "5,0"
COUNT = 41
DOWNLOADS = "500+"
UPDATED = date(2026, 12, 11)

MONTHS_RU = ("января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря")
MONTHS_KK = ("қаңтар", "ақпан", "наурыз", "сәуір", "мамыр", "маусым", "шілде", "тамыз", "қыркүйек", "қазан", "қараша", "желтоқсан")

def count_label():
    if 11 <= COUNT % 100 <= 14:
        return "отзывов"
    if COUNT % 10 == 1:
        return "отзыв"
    if 2 <= COUNT % 10 <= 4:
        return "отзыва"
    return "отзывов"

def fields(kk, en=False):
    if en:
        return {"score": SCORE.replace(",", "."), "count": str(COUNT), "count_label": "review" if COUNT == 1 else "reviews", "downloads": DOWNLOADS, "downloads_label": "downloads", "updated": f"Google Play data as of {UPDATED.strftime('%B')} {UPDATED.day}, {UPDATED.year}."}
    updated = (
        f"Google Play деректері, {UPDATED.year} жылғы {UPDATED.day} {MONTHS_KK[UPDATED.month-1]}"
        if kk else
        f"По данным Google Play на {UPDATED.day} {MONTHS_RU[UPDATED.month-1]} {UPDATED.year} г."
    )
    return {
        "score": SCORE,
        "count": str(COUNT),
        "count_label": "пікір" if kk else count_label(),
        "downloads": DOWNLOADS,
        "downloads_label": "жүктеу" if kk else "скачиваний",
        "updated": updated,
    }

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--write", action="store_true")
    args = parser.parse_args()
    dirty = []
    for rel in ("index.html", "schetenot/index.html", "kk/index.html", "kk/schetenot/index.html", "en/index.html", "en/schetenot/index.html"):
        path = ROOT / rel
        original = path.read_text(encoding="utf-8")
        updated = original
        for key, value in fields(rel.startswith("kk/"), rel.startswith("en/")).items():
            pattern = rf'(<span data-rating-field="{key}">)[^<]*(</span>)'
            updated, count = re.subn(pattern, lambda m: m[1] + escape(value, quote=False) + m[2], updated)
            if count != 1:
                raise ValueError(f"{rel}: expected exactly one field {key}, found {count}")
        if original != updated:
            dirty.append(rel)
            if args.write:
                path.write_text(updated, encoding="utf-8")
    print("Google Play rating:", ("updated " + ", ".join(dirty)) if args.write and dirty else ("outdated " + ", ".join(dirty)) if dirty else "synchronized")
    return int(bool(dirty) and not args.write)

if __name__ == "__main__":
    sys.exit(main())
