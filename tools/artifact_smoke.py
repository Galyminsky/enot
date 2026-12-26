#!/usr/bin/env python3
"""Exercise a Pages artifact offline; external requests and real mail are blocked."""
import argparse
import mimetypes
import re
from pathlib import Path
from urllib.parse import urlsplit, unquote
from playwright.sync_api import sync_playwright, expect

BASE = "https://enot.kids/"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("artifact", type=Path)
    root = parser.parse_args().artifact.resolve()
    missing, errors, submitted = [], [], []

    def route_request(route):
        request = route.request
        u = urlsplit(request.url)
        if request.url == "https://api.web3forms.com/submit":
            headers = {"access-control-allow-origin": "*", "access-control-allow-methods": "POST, OPTIONS",
                       "access-control-allow-headers": "content-type, accept"}
            if request.method == "OPTIONS":
                route.fulfill(status=204, headers=headers)
            else:
                assert request.method == "POST" and request.post_data_json["email"] == "test@example.invalid"
                submitted.append(True)
                route.fulfill(status=200, headers=headers, json={"success": True})
            return
        if u.netloc != "enot.kids":
            route.abort()
            return
        path = (root / unquote(u.path.lstrip("/"))).resolve()
        if not path.is_relative_to(root):
            route.abort()
            return
        if path.is_dir():
            path = path / "index.html"
        if not path.is_file():
            if not u.path.endswith("/favicon.ico"):
                missing.append(u.path)
            route.fulfill(status=404, body="")
            return
        route.fulfill(path=str(path), content_type=mimetypes.guess_type(path.name)[0] or "application/octet-stream")

    with sync_playwright() as p:
        browser = p.chromium.launch()
        context = browser.new_context(service_workers="block", viewport={"width": 390, "height": 900})
        context.route("**/*", route_request)
        context.add_init_script("window.__csp=[];document.addEventListener('securitypolicyviolation',e=>window.__csp.push(e.effectiveDirective));")
        page = context.new_page()
        page.on("pageerror", lambda e: errors.append(str(e)))
        paths = sorted(root.rglob("index.html")) + [root / "404.html"]
        for path in paths:
            rel = path.relative_to(root).as_posix().removesuffix("index.html")
            page.goto(BASE + rel)
            page.evaluate("document.fonts.ready")
            expect(page.locator("h1")).to_have_count(1)
            assert page.evaluate("window.__csp") == [], rel
        for rel in ("", "kk/"):
            page.goto(BASE + rel)
            page.locator("a.teacher-checked").first.click()
            expect(page).to_have_url(BASE + ("kk/teachers/" if rel else "teachers/"))
            fab = page.locator(".enot-support-fab")
            if fab.is_visible():
                fab.click()
            else:
                expect(fab).to_have_class(re.compile(r"\bfooter-control-covered\b"))
                page.locator(".site-footer a[data-enot-support-open]").click()
            form = page.locator("#enot-support-form")
            form.locator('[name="email"]').fill("test@example.invalid")
            form.locator('[name="app"]').select_option(index=1)
            form.locator('[name="topic"]').select_option(index=1)
            form.locator('[name="message"]').fill("Offline artifact smoke test")
            form.locator('[name="consent"]').check()
            form.locator('[type="submit"]').click()
            expect(page.locator(".enot-support-success")).to_be_visible()
            assert page.evaluate("window.__csp") == []
        page.goto(BASE + "generator/")
        page.locator('.gen-mobile-tabs [data-action="preview"]').click()
        expect(page.locator("#paper-slot .gen-sheet-svg")).to_be_visible()
        page.locator('[data-action="pdf"]').click()
        with page.expect_download(timeout=120000) as download:
            page.locator('#gen-dialog [data-action="confirm-print"]').click()
        data = download.value.path().read_bytes()
        assert data.startswith(b"%PDF-1.4") and data.rstrip().endswith(b"%%EOF")
        assert page.evaluate("window.__csp") == []
        context.close()
        browser.close()
    assert not missing, sorted(set(missing))
    assert not errors, errors
    assert len(submitted) == 2
    print(f"Artifact smoke: {len(paths)} pages, resources, RU/KK teacher links, 2 mocked forms and PDF download passed.")


if __name__ == "__main__":
    main()
