#!/usr/bin/env python3
"""One-command local release preparation. Never pushes or deploys the website."""
import argparse
from pathlib import Path
import subprocess
import sys
ROOT=Path(__file__).resolve().parents[1]

def run(*args):
    subprocess.run([sys.executable,*args],cwd=ROOT,check=True)

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--write",action="store_true",help="Regenerate CSS and shared form markup/cache references")
    args=parser.parse_args()
    flag=["--write"] if args.write else []
    run("tools/build-css.py",*flag)
    run("tools/sync_support.py",*flag)
    run("tools/sync_rating.py",*flag)
    run("tools/cache_versions.py",*flag)
    run("tools/check_site.py")
    run("tools/check_images.py")
    print("Local release preparation passed. No push, merge or deployment performed.")

if __name__=="__main__":
    main()
