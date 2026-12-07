#!/usr/bin/env python3
"""Compare an early responsive hero preload with the existing implementation.
The experiment modifies responses on a local-only lab server, never committed HTML.
Three alternating cold Lighthouse runs per variant; report medians, not one lucky score.
"""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from statistics import median
from urllib.parse import urlsplit, parse_qs
import html
import json
import os
import re
import subprocess
import tempfile
import threading

ROOT=Path(__file__).resolve().parents[1]
REPORT=Path(os.environ["AUDIT_DIR"])
LIGHTHOUSE=os.environ["LIGHTHOUSE_BIN"]
PORT=8766

class Handler(SimpleHTTPRequestHandler):
    def log_message(self,*args):
        pass

    def do_GET(self):
        url=urlsplit(self.path)
        variant=parse_qs(url.query).get("variant",["baseline"])[0]
        if url.path=="/enot/":
            text=(ROOT/"index.html").read_text(encoding="utf-8")
            if variant=="preload":
                tag=re.search(r'<img\b[^>]*class="home-hero__mascot"[^>]*>',text)[0]
                src=re.search(r'\bsrc="([^"]+)"',tag)[1]
                srcset=re.search(r'\bsrcset="([^"]+)"',tag)[1]
                sizes=re.search(r'\bsizes="([^"]+)"',tag)[1]
                preload=f'<link rel="preload" as="image" href="{html.escape(src,quote=True)}" imagesrcset="{html.escape(srcset,quote=True)}" imagesizes="{html.escape(sizes,quote=True)}" fetchpriority="high">'
                text=text.replace('<meta content="width=device-width, initial-scale=1" name="viewport"/>','<meta content="width=device-width, initial-scale=1" name="viewport"/>\n'+preload,1)
                assert preload in text
            data=text.encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type","text/html; charset=utf-8")
            self.send_header("Content-Length",str(len(data)))
            self.end_headers()
            self.wfile.write(data)
        else:
            super().do_GET()

def main():
    results={"baseline":[],"preload":[]}
    with tempfile.TemporaryDirectory() as temp:
        root=Path(temp)
        (root/"enot").symlink_to(ROOT,target_is_directory=True)
        (root/"robots.txt").write_text("User-agent: *\nDisallow:\nSitemap: https://galyminsky.github.io/enot/sitemap.xml\n",encoding="utf-8")
        server=ThreadingHTTPServer(("127.0.0.1",PORT),partial(Handler,directory=str(root)))
        worker=threading.Thread(target=server.serve_forever,daemon=True)
        worker.start()
        try:
            for index in range(3):
                for variant in (("baseline","preload") if index%2==0 else ("preload","baseline")):
                    path=REPORT/f"lcp-experiment-{variant}-{index}.json"
                    subprocess.run([LIGHTHOUSE,f"http://127.0.0.1:{PORT}/enot/?variant={variant}",
                        "--chrome-flags=--headless --no-sandbox --disable-dev-shm-usage",
                        "--only-categories=performance","--output=json",f"--output-path={path}","--quiet"],check=True)
                    data=json.loads(path.read_text(encoding="utf-8"))
                    audits=data["audits"]
                    item={k:audits[k]["numericValue"] for k in ("largest-contentful-paint","total-blocking-time","first-contentful-paint")}
                    item["score"]=round(data["categories"]["performance"]["score"]*100)
                    results[variant].append(item)
                    print(f"LCP EXPERIMENT {variant} {index+1}: {item}",flush=True)
        finally:
            server.shutdown()
            server.server_close()
    med={key:{field:round(median(row[field] for row in values),2) for field in values[0]} for key,values in results.items()}
    print(f"LCP EXPERIMENT MEDIANS: {med}")
    (REPORT/"lcp-experiment-summary.json").write_text(json.dumps({"samples":results,"medians":med},indent=2),encoding="utf-8")

if __name__=="__main__":
    main()
