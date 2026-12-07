#!/usr/bin/env python3
"""Print Lighthouse lab scores and actionable audits; no assertion about production."""
import json
import os
from pathlib import Path
out = Path(os.environ["AUDIT_DIR"])
for path in sorted(out.glob("lighthouse-*.json")):
    data = json.loads(path.read_text(encoding="utf-8"))
    scores = {k:round(v["score"]*100) if v.get("score") is not None else None
              for k,v in data.get("categories",{}).items()}
    audits = data.get("audits",{})
    metrics = {k:audits.get(k,{}).get("displayValue")
               for k in ("largest-contentful-paint","cumulative-layout-shift","total-blocking-time","first-contentful-paint")}
    print(f"LH {path.stem}: {scores} {metrics}")
    if audits.get("robots-txt",{}).get("score") != 1:
        print("  robots diagnostic:", {k:audits.get("robots-txt",{}).get(k) for k in ("score","explanation","errorMessage","displayValue")})
    for key,v in audits.items():
        if v.get("scoreDisplayMode") in ("numeric","binary") and v.get("score") is not None and v["score"] < .9:
            print(f"  {key}: {v.get('displayValue') or v.get('title')}")

    for key in ("lcp-breakdown-insight","lcp-discovery-insight","render-blocking-insight","image-delivery-insight","network-dependency-tree-insight","largest-contentful-paint-element"):
        audit = audits.get(key,{})
        details = audit.get("details",{})
        if details and path.stem in ("lighthouse-home","lighthouse-download"):
            print(f"  {key} details: {json.dumps(details,ensure_ascii=False)[:3500]}")
