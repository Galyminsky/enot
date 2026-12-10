#!/usr/bin/env python3
"""Check the published artifact and production HTTP metadata without installing anything."""
from pathlib import Path
from urllib.request import Request, urlopen, build_opener, HTTPRedirectHandler
from concurrent.futures import ThreadPoolExecutor
from html.parser import HTMLParser
from urllib.error import HTTPError, URLError
from urllib.parse import urlsplit
import hashlib
import os
import re
import shutil
import subprocess
import tempfile
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
BASE = "https://enot.kids/"
NS = {"s":"http://www.sitemaps.org/schemas/sitemap/0.9"}

def request(url, method="GET"):
    return urlopen(Request(url, method=method, headers={"User-Agent":"Enot-release-audit/2.2"}), timeout=25)

def inspect_site():
    urls = [el.text for el in ET.parse(ROOT / "sitemap.xml").findall("s:url/s:loc", NS)]
    urls += [BASE + "sitemap.xml", BASE + "nonexistent-audit-route/", "https://enot.kids/robots.txt"]
    for url in urls:
        try:
            with request(url) as r:
                body = r.read(1_000_000)
                headers = {k:r.headers.get(k) for k in (
                    "Content-Type","Cache-Control","Strict-Transport-Security",
                    "Content-Security-Policy","X-Content-Type-Options","X-Frame-Options","Referrer-Policy")}
                print(f"LIVE {r.status} {url} final={r.url} headers={headers}")
                if url.endswith("/robots.txt"):
                    print("  robots directives:", body.decode("utf-8", errors="replace")[:1000])
                if url in urls[:10]:
                    match = re.search(rb'<meta name="enot-site-version" content="([^"]+)"', body)
                    print("  version:", match[1].decode() if match else "not declared")
        except HTTPError as e:
            print(f"LIVE {e.code} {url}")
        except (URLError, TimeoutError, OSError) as e:
            print(f"LIVE UNVERIFIED {url}: {type(e).__name__}")
    for route in ("assets/css/site.css", "assets/css/support.css", "assets/js/support.js", "assets/fonts/nunito-variable.woff2"):
        try:
            with request(BASE + route, "HEAD") as r:
                print(f"RESOURCE {r.status} {route}: length={r.headers.get('Content-Length')} cache={r.headers.get('Cache-Control')} type={r.headers.get('Content-Type')}")
        except (HTTPError, URLError, TimeoutError, OSError) as e:
            print(f"RESOURCE UNVERIFIED {route}: {e}")

def android_tool(name):
    available = shutil.which(name)
    if available:
        return available
    home = os.environ.get("ANDROID_HOME") or os.environ.get("ANDROID_SDK_ROOT")
    if home:
        candidates = sorted(Path(home).glob(f"build-tools/*/{name}"), reverse=True)
        if candidates:
            return str(candidates[0])
    return None

def inspect_apk():
    source = (ROOT / "download/index.html").read_text(encoding="utf-8")
    url = re.search(r'href="(https://github\.com/Galyminsky/enot/releases/download/[^"]+\.apk)"', source)[1]
    digest = re.search(r"SHA-256:\s*<code>([a-f0-9]{64})</code>",source)[1]
    expected_size = int(re.search(r"\(([\d ]+) B\)", source)[1].replace(" ",""))
    with tempfile.TemporaryDirectory() as temp:
        apk = Path(temp) / "app.apk"
        with request(url) as r, apk.open("wb") as f:
            shutil.copyfileobj(r, f)
        size = apk.stat().st_size
        with apk.open("rb") as f:
            actual = hashlib.file_digest(f, "sha256").hexdigest()
        print(f"APK size={size} sha256={actual}")
        if size != expected_size or actual != digest:
            raise RuntimeError("APK size or digest mismatch")
        print("APK bytes match published size and hash.")
        for name,args in (("apksigner",["verify","--verbose","--print-certs"]),("aapt",["dump","badging"])):
            tool = android_tool(name)
            if not tool:
                print(f"APK {name}: unavailable")
                continue
            r = subprocess.run([tool,*args,str(apk)],capture_output=True,text=True,check=True)
            if name == "aapt":
                print("APK manifest:", next(line for line in r.stdout.splitlines() if line.startswith("package:")))
                print("\n".join(line for line in r.stdout.splitlines() if line.startswith(("sdkVersion:","targetSdkVersion:"))))
            else:
                print("APK signature:", r.stdout)


def inspect_migration():
    """Verify real TLS, exact routes, canonical URLs and redirect chains."""
    routes = sorted({p.relative_to(ROOT).as_posix().removesuffix("index.html")
                     for p in ROOT.rglob("index.html") if ".git" not in p.parts})
    jobs = []
    for route in routes:
        expected = BASE + route
        jobs.extend([
            ("PAGE", expected, expected, False),
            ("OLD", "https://galyminsky.github.io/enot/" + route, expected, True),
            ("HTTP", "http://enot.kids/" + route, expected, True),
            ("WWW", "https://www.enot.kids/" + route, expected, True),
        ])
    for route in ("sitemap.xml", "robots.txt"):
        jobs.append(("OLD", "https://galyminsky.github.io/enot/" + route, BASE + route, True))
    jobs.append(("WWW-HTTP", "http://www.enot.kids/", BASE, True))
    jobs.append(("OLD-QUERY", "https://galyminsky.github.io/enot/schetenot/?utm_source=migration-test",
                 BASE + "schetenot/?utm_source=migration-test", True))

    class Trace(HTTPRedirectHandler):
        def __init__(self):
            self.hops = []

        def redirect_request(self, req, fp, code, msg, headers, newurl):
            self.hops.append((code, req.full_url, newurl))
            return super().redirect_request(req, fp, code, msg, headers, newurl)

    def check(job):
        kind, start, expected, redirected = job
        trace = Trace()
        try:
            opener = build_opener(trace)
            req = Request(start, headers={"User-Agent": "Enot-migration-audit/1.0"})
            with opener.open(req, timeout=15) as response:
                final = response.geturl()
                status = response.status
                body = response.read(1_000_000)
                errors = []
                if status != 200 or final != expected:
                    errors.append("wrong status/final URL")
                if bool(trace.hops) != redirected:
                    errors.append("unexpected redirect chain")
                if redirected and any(code not in (301, 308) for code, _, _ in trace.hops):
                    errors.append("non-permanent redirect")
                if any(urlsplit(dest).scheme != "https" for _, _, dest in trace.hops):
                    errors.append("redirect destination not HTTPS")
                if kind == "PAGE":
                    class CanonicalParser(HTMLParser):
                        def __init__(self):
                            super().__init__()
                            self.urls = []

                        def handle_starttag(self, tag, attrs):
                            attrs = dict(attrs)
                            if tag == "link" and "canonical" in (attrs.get("rel") or "").lower().split():
                                self.urls.append(attrs.get("href"))

                    parser = CanonicalParser()
                    parser.feed(body.decode("utf-8", errors="replace"))
                    if parser.urls != [expected]:
                        errors.append(f"canonical mismatch: {parser.urls}")
                return kind, start, not errors, f"status={status} final={final} hops={trace.hops} errors={errors}"
        except (HTTPError, URLError, TimeoutError, OSError, ValueError) as exc:
            return kind, start, False, f"{type(exc).__name__}: {exc}; hops={trace.hops}"

    totals = {}
    failures = []
    with ThreadPoolExecutor(max_workers=8) as pool:
        for kind, start, ok, detail in pool.map(check, jobs):
            totals.setdefault(kind, [0, 0])[int(not ok)] += 1
            print(f"MIGRATION {'PASS' if ok else 'FAIL'} {kind} {start} {detail}", flush=True)
            if not ok:
                failures.append(start)
    for kind, (passed, failed) in sorted(totals.items()):
        print(f"MIGRATION SUMMARY {kind}: {passed} passed, {failed} failed")
    print(f"MIGRATION TOTAL: {len(jobs) - len(failures)}/{len(jobs)} passed")
    if failures:
        raise RuntimeError(f"{len(failures)} migration checks failed; see MIGRATION FAIL entries")

if __name__ == "__main__":
    inspect_site()
    try:
        inspect_apk()
    except (HTTPError, URLError, TimeoutError, OSError) as e:
        print(f"APK binary inspection unavailable: {e}")
    inspect_migration()
