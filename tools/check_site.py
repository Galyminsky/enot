#!/usr/bin/env python3
"""Read-only release checks for the static enot.kids site; no external requests."""
from collections import Counter, defaultdict
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urljoin, urlsplit, unquote
import json
import argparse
import re
import sys
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
ORIGIN = "https://enot.kids"
BASE = ORIGIN + "/"
CSP = "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src https://api.web3forms.com; object-src 'none'; base-uri 'none'; form-action 'none'; frame-src 'none'; worker-src 'none'"
ANALYTICS_CSP = "default-src 'none'; script-src 'self' https://gc.zgo.at/count.v5.js; style-src 'self'; img-src 'self' data: https://galyaminsky.goatcounter.com/count; font-src 'self'; connect-src https://api.web3forms.com https://galyaminsky.goatcounter.com/count; object-src 'none'; base-uri 'none'; form-action 'none'; frame-src 'none'; worker-src 'none'"
ANALYTICS_SRC = "https://gc.zgo.at/count.v5.js"
ANALYTICS_ENDPOINT = "https://galyaminsky.goatcounter.com/count"
ANALYTICS_SRI = "sha384-atnOLvQb9t+jTSipvd75X2yginT4PjVbqDdlJAmxMm+wYElFmeR6EmLP5bYeoRVQ"
errors = []
warnings = []

def fail(path, message):
    errors.append(f"{path}: {message}")

class Page(HTMLParser):
    def __init__(self, path):
        super().__init__(convert_charrefs=True)
        self.path = path
        self.tags = []
        self.ids = []
        self.title = ""
        self.in_title = False
        self.json_buffer = None
        self.schemas = []
        self.feed(path.read_text(encoding="utf-8"))
        self.close()

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        self.tags.append((tag, a))
        if a.get("id"):
            self.ids.append(a["id"])
        if tag == "title":
            self.in_title = True
        if tag == "script" and a.get("type") == "application/ld+json":
            self.json_buffer = ""

    def handle_data(self, data):
        if self.in_title:
            self.title += data
        if self.json_buffer is not None:
            self.json_buffer += data

    def handle_endtag(self, tag):
        if tag == "title":
            self.in_title = False
        if tag == "script" and self.json_buffer is not None:
            try:
                self.schemas.append(json.loads(self.json_buffer))
            except ValueError as e:
                fail(self.path.relative_to(ROOT), f"invalid JSON-LD: {e}")
            self.json_buffer = None

    def select(self, tag, **attrs):
        return [a for t, a in self.tags if t == tag and
                all(a.get(k) == v for k, v in attrs.items())]

def page_url(path):
    return BASE + path.relative_to(ROOT).as_posix().removesuffix("index.html")

def local_target(ref, source_url):
    if not ref:
        return None
    u = urlsplit(urljoin(source_url, ref))
    if u.scheme not in ("http", "https") or u.netloc != "enot.kids":
        return None
    rel = unquote(u.path.lstrip("/"))
    target = (ROOT / rel).resolve()
    if not target.is_relative_to(ROOT):
        return None
    if target.is_dir() or u.path.endswith("/"):
        target = target / "index.html"
    return target, unquote(u.fragment)

def verify_ref(path, ref, source_url, pages):
    result = local_target(ref, source_url)
    if result is None:
        return
    target, fragment = result
    if not target.is_file():
        fail(path.relative_to(ROOT), f"missing local target: {ref}")
    elif fragment and target in pages and fragment not in pages[target].ids:
        fail(path.relative_to(ROOT), f"missing anchor: {ref}")

def verify_navigation(path, page, lang):
    """Keep the teacher destination and feedback access consistent across layouts."""
    rel = path.relative_to(ROOT)
    target = {"kk":"/kk/teachers/", "en":"/en/teachers/", "ru":"/teachers/"}[lang]
    label = {"ru": "Педагоги", "kk": "Педагогтер", "en": "Teachers"}[lang]
    source = path.read_text(encoding="utf-8")
    regions = {
        "desktop header": r'<nav class="site-nav site-nav--desktop"[^>]*>.*?</nav>',
        "mobile header": r'<nav class="site-nav site-nav--mobile"[^>]*>.*?</nav>',
        "footer": r"<footer\b[^>]*>.*?</footer>",
    }
    for region, pattern in regions.items():
        block = re.search(pattern, source, re.S)
        if not block:
            fail(rel, f"missing {region}")
            continue
        links = re.findall(r'<a\b([^>]*)>(.*?)</a>', block.group(), re.S)
        teacher_links = [(attrs, text) for attrs, text in links
                         if re.search(r'\bhref="' + re.escape(target) + r'"', attrs)]
        if len(teacher_links) != 1 or teacher_links[0][1].strip() != label:
            fail(rel, f"incorrect {region} teacher navigation")
        elif ('aria-current="page"' in teacher_links[0][0]) != (page_url(path) == ORIGIN + target):
            fail(rel, f"incorrect {region} teacher current-page state")
        if any(re.search(r'\bhref="[^"]*#support"', attrs) for attrs, _ in links):
            fail(rel, f"obsolete support navigation in {region}")
    feedback = [a for a in page.select("a") if
                "enot-support-fab" in a.get("class", "").split() and
                "data-enot-support-open" in a and a.get("href", "").startswith("mailto:")]
    if len(feedback) != 1:
        fail(rel, "missing or duplicate feedback trigger with email fallback")


def main():
    global ROOT
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, default=ROOT, help="Validate a prepared artifact instead of the source checkout")
    ROOT = parser.parse_args().root.resolve()
    paths = sorted(ROOT.rglob("index.html")) + [ROOT / "404.html"]
    paths = [p for p in paths if ".git" not in p.parts and "node_modules" not in p.parts]
    pages = {p.resolve(): Page(p.resolve()) for p in paths}
    canonical_pages = {}
    indexable = {}
    versions = defaultdict(set)
    expected_lang = {"kk": "kk", "en": "en"}
    for path, page in pages.items():
        rel = path.relative_to(ROOT)
        lang = expected_lang.get(rel.parts[0], "ru")
        verify_navigation(path, page, lang)
        if len(page.select("html", lang=lang)) != 1:
            fail(rel, f"expected html lang={lang}")
        csp = page.select("meta", **{"http-equiv": "Content-Security-Policy"})
        tracked = path.name == "index.html" and not any(part in ("privacy", "terms") for part in rel.parts)
        expected_csp = ANALYTICS_CSP if tracked else CSP
        analytics = page.select("script", src=ANALYTICS_SRC)
        if tracked:
            try:
                settings = json.loads(analytics[0].get("data-goatcounter-settings", "{}")) if analytics else {}
            except (TypeError, ValueError):
                settings = {}
            expected_path = "/enot/" + rel.as_posix().removesuffix("index.html")
            if (len(analytics) != 1 or analytics[0].get("integrity") != ANALYTICS_SRI or
                    analytics[0].get("crossorigin") != "anonymous" or
                    analytics[0].get("data-goatcounter") != "" or
                    analytics[0].get("data-count-endpoint") != ANALYTICS_ENDPOINT or
                    settings != {"path": expected_path, "no_onload": True} or
                    "defer" not in analytics[0]):
                fail(rel, "missing or invalid pinned GoatCounter script")
            filters = [a for tag, a in page.tags if tag == "script" and
                       re.fullmatch(r"/assets/js/analytics\.js\?v=[0-9a-f]{12}", a.get("src", ""))]
            if (len(filters) != 1 or not analytics or
                    page.tags.index(("script", filters[0])) < page.tags.index(("script", analytics[0]))):
                fail(rel, "missing or misordered analytics filter")
        elif analytics:
            fail(rel, "analytics must be absent from legal and 404 pages")
        if len(csp) != 1 or csp[0].get("content") != expected_csp:
            fail(rel, "missing or inconsistent CSP")
        else:
            pos = page.tags.index(("meta", csp[0]))
            if any(t in ("script", "style", "link", "img", "iframe") for t, _ in page.tags[:pos]):
                fail(rel, "CSP must precede resource loading")
        for tag, attrs in page.tags:
            if any(k == "style" or k.startswith("on") for k in attrs):
                fail(rel, f"inline style or handler in {tag}")
            if tag == "style" or (tag == "script" and
                    attrs.get("type") != "application/ld+json" and
                    not attrs.get("src", "").startswith("/assets/js/support.js?") and
                    not (re.fullmatch(r"/assets/js/navigation\.js\?v=[0-9a-f]{12}", attrs.get("src", ""))
                         and "defer" in attrs) and
                    not (rel.as_posix() in {"index.html", "kk/index.html", "en/index.html"}
                         and re.fullmatch(r"/assets/js/home\.js\?v=[0-9a-f]{12}", attrs.get("src", ""))
                         and "defer" in attrs) and
                    not (tracked and "defer" in attrs and re.fullmatch(r"/assets/js/analytics\.js\?v=[0-9a-f]{12}", attrs.get("src", ""))) and
                    attrs.get("src") != ANALYTICS_SRC and
                    not (rel.as_posix() in {"generator/index.html", "en/generator/index.html"} and attrs.get("type") == "module" and
                         attrs.get("src", "").split("?")[0] == "/assets/js/generator/main.js")):
                fail(rel, "unexpected executable script or inline stylesheet")
            if tag == "a" and attrs.get("target") == "_blank" and "noopener" not in attrs.get("rel", "").split():
                fail(rel, "new-tab link missing noopener")
        if len(page.select("h1")) != 1:
            fail(rel, "expected exactly one H1")
        duplicates = [k for k, n in Counter(page.ids).items() if n > 1]
        if duplicates:
            fail(rel, f"duplicate ids: {duplicates}")
        if not page.title.strip():
            fail(rel, "missing title")
        if not page.select("meta", name="description"):
            fail(rel, "missing description")
        canonical = page.select("link", rel="canonical")
        if path.name != "404.html":
            if len(canonical) != 1 or canonical[0].get("href") != page_url(path):
                fail(rel, "canonical is not the page URL")
            else:
                canonical_pages[page_url(path)] = page
        noindex = any("noindex" in a.get("content", "").lower()
                      for a in page.select("meta", name="robots"))
        if not noindex:
            indexable[page_url(path)] = page
            for name in ("og:title", "og:description", "og:url", "og:image", "og:image:alt", "og:image:type"):
                if not page.select("meta", property=name):
                    fail(rel, f"missing {name}")
            for name in ("twitter:card", "twitter:title", "twitter:description", "twitter:image", "twitter:image:alt"):
                if not page.select("meta", name=name):
                    fail(rel, f"missing {name}")
            if page.select("meta", property="og:url") and page.select("meta", property="og:url")[0].get("content") != page_url(path):
                fail(rel, "og:url differs from canonical")
            if not page.schemas:
                fail(rel, "missing JSON-LD")
        elif path.name != "404.html" and not any(x in rel.parts for x in ("privacy", "terms")):
            warnings.append(f"{rel}: unexpected noindex")
        if path.name == "404.html" and not noindex:
            fail(rel, "404 must have noindex")
        if page.ids.count("enot-support-dialog") != 1 or page.ids.count("enot-support-form") != 1:
            fail(rel, "missing or duplicate support dialog/form")
        for tag, a in page.tags:
            for key in ("href", "src", "poster"):
                if a.get(key):
                    verify_ref(path, a[key], page_url(path), pages)
            if a.get("srcset"):
                for candidate in a["srcset"].split(","):
                    if candidate.strip():
                        verify_ref(path, candidate.strip().split()[0], page_url(path), pages)
            if tag == "img" and "alt" not in a:
                fail(rel, "image without alt attribute")
            if tag == "meta" and (a.get("property") in ("og:image", "og:url") or
                                  a.get("name") == "twitter:image"):
                verify_ref(path, a.get("content", ""), page_url(path), pages)
            for ref in (a.get("href", ""), a.get("src", "")):
                m = re.search(r"/?(support\.(?:css|js)|navigation\.js)\?v=([^&]+)", ref)
                if m:
                    versions[m[1]].add(m[2])
        for resource in ("support.css", "support.js", "navigation.js"):
            if not any(resource + "?v=" in (a.get("href", "") + a.get("src", ""))
                       for _, a in page.tags):
                fail(rel, f"missing versioned {resource}")

    for name in ("support.css", "support.js", "navigation.js"):
        if len(versions[name]) != 1:
            fail(name, f"inconsistent versions: {sorted(versions[name])}")

    for url, page in canonical_pages.items():
        alternates = {a.get("hreflang"): a.get("href")
                      for a in page.select("link", rel="alternate")}
        lang = page.select("html")[0].get("lang")
        # The generator has one real locale; do not advertise a nonexistent kk page.
        expected_alternates = {"ru", "en", "x-default"} if page.path.relative_to(ROOT).as_posix() in {"generator/index.html", "en/generator/index.html"} else {"ru", "kk", "en", "x-default"}
        if url in indexable and (set(alternates) != expected_alternates or alternates.get("x-default") != alternates.get("ru")):
            fail(page.path.relative_to(ROOT), "unexpected marketing hreflang set or x-default")
        if alternates.get(lang) != url:
            fail(page.path.relative_to(ROOT), "missing self hreflang")
        for language, target in alternates.items():
            if target not in canonical_pages:
                fail(page.path.relative_to(ROOT), f"hreflang target missing: {target}")
                continue
            reciprocal = {a.get("hreflang"): a.get("href")
                          for a in canonical_pages[target].select("link", rel="alternate")}
            if language != "x-default" and reciprocal.get(lang) != url:
                fail(page.path.relative_to(ROOT), f"nonreciprocal hreflang: {target}")

    robots = (ROOT / "robots.txt").read_text(encoding="utf-8")
    if f"Sitemap: {BASE}sitemap.xml" not in robots.splitlines():
        fail("robots.txt", "missing current sitemap URL")
    ns = {"s": "http://www.sitemaps.org/schemas/sitemap/0.9"}
    entries = [e.text for e in ET.parse(ROOT / "sitemap.xml").findall("s:url/s:loc", ns)]
    if len(entries) != len(set(entries)) or set(entries) != set(indexable):
        fail("sitemap.xml", f"mismatch: missing={sorted(set(indexable)-set(entries))}; extra={sorted(set(entries)-set(indexable))}")
    for field in ("title", "description"):
        values = []
        for page in indexable.values():
            values.append(page.title if field == "title" else page.select("meta", name="description")[0].get("content", ""))
        if len(values) != len(set(values)):
            fail("SEO", f"duplicate {field} on indexable pages")

    for css in (ROOT / "assets/css").glob("*.css"):
        for m in re.finditer(r"url\(\s*(['\"]?)(.*?)\1\s*\)", css.read_text(encoding="utf-8")):
            ref = m[2]
            if not ref.startswith("data:"):
                verify_ref(css, ref, BASE + css.relative_to(ROOT).as_posix(), pages)
    for warning in warnings:
        print("WARNING:", warning)
    for error in errors:
        print("ERROR:", error)
    print(f"{len(pages)} pages, {len(indexable)} indexable, {len(errors)} errors, {len(warnings)} warnings.")
    return bool(errors)

if __name__ == "__main__":
    sys.exit(main())
