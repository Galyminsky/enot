#!/usr/bin/env python3
"""Create responsive WebP variants from existing originals, without modifying them."""
from pathlib import Path
from PIL import Image
from hashlib import sha256
from base64 import b64encode
import argparse
import io

ROOT = Path(__file__).resolve().parents[1]

def sources():
    screen = ROOT / "assets/images/screens"
    for prefix in ("speakenot", "zadachenot"):
        for path in sorted(screen.glob(f"{prefix}-*-ru.webp")):
            yield path, 320
    illustrations = ROOT / "assets/images/illustrations"
    for name in ("logo-speakenot.webp","logo-zadachenot.webp"):
        for width in (96,192):
            yield illustrations / name, width

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--write",action="store_true")
    parser.add_argument("--emit",action="store_true",help="Emit only public derivative image bytes for a read-only CI transfer")
    args = parser.parse_args()
    for original,width in sources():
        with Image.open(original) as src:
            assert getattr(src,"n_frames",1)==1
            mode = "RGBA" if "A" in src.getbands() else "RGB"
            img = src.convert(mode)
            assert width < img.width
            resized = img.resize((width,round(img.height*width/img.width)),Image.Resampling.LANCZOS)
        buf = io.BytesIO()
        resized.save(buf,format="WEBP",lossless=True,method=6,exact=True)
        data = buf.getvalue()
        with Image.open(io.BytesIO(data)) as verified:
            assert verified.size == resized.size and verified.convert(mode).tobytes() == resized.tobytes()
        target = original.with_name(f"{original.stem}-{width}w.webp")
        path = target.relative_to(ROOT).as_posix()
        before = original.stat().st_size
        print(f"IMAGE_RESULT {path} {before} {len(data)} {width} {resized.height} {sha256(data).hexdigest()}")
        if len(data) >= before*.85:
            print("IMAGE_SKIP",path)
            continue
        if args.write:
            target.write_bytes(data)
        if args.emit:
            encoded = b64encode(data).decode("ascii")
            chunks = [encoded[i:i+12000] for i in range(0,len(encoded),12000)]
            for i,chunk in enumerate(chunks):
                print(f"IMAGE_DATA {path} {i} {len(chunks)} {chunk}")

if __name__ == "__main__":
    main()
