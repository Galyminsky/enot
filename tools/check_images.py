#!/usr/bin/env python3
"""Check that the prepared responsive variants are exactly the verified bytes."""
from pathlib import Path
from hashlib import sha256
import json
ROOT = Path(__file__).resolve().parents[1]
items = json.loads((ROOT/"tools/image-variants.json").read_text(encoding="utf-8"))
for item in items:
    data = (ROOT/item["path"]).read_bytes()
    assert len(data) == item["bytes"], item["path"]
    assert sha256(data).hexdigest() == item["sha256"], item["path"]
    assert (ROOT/item["source"]).stat().st_size == item["original_bytes"], item["source"]
print(f"Verified {len(items)} responsive image files against their generation manifest.")
