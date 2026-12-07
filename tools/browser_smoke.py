#!/usr/bin/env python3
"""Offline Chromium smoke tests. All HTTP requests are intercepted; no real mail."""
from pathlib import Path
from urllib.parse import urlsplit, unquote
import mimetypes
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]
BASE = "https://galyminsky.github.io/enot/"
API = "https://api.web3forms.com/submit"

def pages():
    for path in sorted(ROOT.rglob("index.html")) + [ROOT / "404.html"]:
        if ".git" not in path.parts and "node_modules" not in path.parts:
            yield BASE + path.relative_to(ROOT).as_posix().removesuffix("index.html")

def main():
    missing = []
    submitted = []
    state = {"fail": False}
    def route_handler(route):
        req = route.request
        if req.url == API:
            if req.method == "OPTIONS":
                route.fulfill(status=204, headers={"access-control-allow-origin": "*",
                    "access-control-allow-methods": "POST, OPTIONS",
                    "access-control-allow-headers": "content-type, accept"})
                return
            data = req.post_data_json
            assert req.method == "POST" and data["email"] == "test@example.invalid"
            submitted.append({"message": data["message"], "app": data["app"]})
            route.fulfill(status=503 if state["fail"] else 200,
                headers={"access-control-allow-origin": "*"},
                json={"success": not state["fail"]})
            return
        u = urlsplit(req.url)
        if u.netloc != "galyminsky.github.io" or not u.path.startswith("/enot/"):
            route.abort()
            return
        path = (ROOT / unquote(u.path[len("/enot/"):])).resolve()
        if not path.is_relative_to(ROOT):
            route.abort()
            return
        if path.is_dir():
            path = path / "index.html"
        if not path.is_file():
            if u.path.endswith("/favicon.ico"):
                route.fulfill(status=404, body="")
                return
            missing.append(req.url)
            route.fulfill(status=404, body="")
            return
        route.fulfill(path=str(path), content_type=mimetypes.guess_type(path.name)[0] or "application/octet-stream")

    with sync_playwright() as p:
        browser = p.chromium.launch()
        ctx = browser.new_context(service_workers="block")
        ctx.route("**/*", route_handler)
        ctx.add_init_script("""window.__cspViolations = []; document.addEventListener("securitypolicyviolation", e => window.__cspViolations.push({directive:e.effectiveDirective, uri:e.blockedURI}));""")
        page = ctx.new_page()
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        layout = []
        routes = list(pages())
        for width in (320, 390, 768, 1024, 1440):
            page.set_viewport_size({"width": width, "height": 900})
            for url in routes:
                page.goto(url, wait_until="load")
                page.evaluate("document.fonts.ready")
                if page.evaluate("document.documentElement.scrollWidth > document.documentElement.clientWidth + 1"):
                    layout.append(f"{width}px {url}")
                expect(page.locator("#enot-support-dialog")).to_have_count(1)
                expect(page.locator(".enot-support-fab")).to_be_visible()
                assert page.evaluate("window.__cspViolations") == [], f"CSP violation on {url}"
        print(f"Checked {len(routes)} routes at 5 viewport widths.")
        assert not layout, "Horizontal overflow:\n" + "\n".join(layout)
        assert not missing, "Missing resources:\n" + "\n".join(sorted(set(missing)))
        assert not errors, "Page errors:\n" + "\n".join(errors)

        for width, path in ((390, ""), (1440, "kk/schetenot/"), (390, "en/privacy/")):
            page.set_viewport_size({"width": width, "height": 780})
            page.goto(BASE + path, wait_until="load")
            fab = page.locator(".enot-support-fab")
            fab.click()
            dialog = page.locator("#enot-support-dialog")
            expect(dialog).to_be_visible()
            form = dialog.locator("form")
            msg = form.locator('[name="message"]')
            form.locator('[name="email"]').fill("test@example.invalid")
            form.locator('[name="app"]').select_option("СчётЕнот")
            topic = form.locator('[name="topic"]')
            topic.select_option(index=1)
            form.locator('[name="consent"]').check()
            msg.fill("   ")
            submit = form.locator('button[type="submit"]')
            submit.click()
            expect(msg).to_have_attribute("aria-invalid", "true")
            assert msg.evaluate("(el) => el.validity.customError")
            msg.fill("Offline regression test")
            expect(msg).not_to_have_attribute("aria-invalid", "true")
            state["fail"] = True
            submit.click()
            expect(form.locator(".enot-support-status")).to_have_attribute("data-error", "true")
            expect(submit).to_be_enabled()
            expect(msg).to_have_value("Offline regression test")
            state["fail"] = False
            submit.click()
            success = dialog.locator(".enot-support-success")
            expect(success).to_be_visible()
            expect(form).to_be_hidden()
            page.keyboard.press("Escape")
            expect(dialog).to_be_hidden()
            expect(fab).to_be_focused()
            fab.click()
            expect(success.locator(".enot-support-confirmation")).to_be_focused()
            dialog.locator("[data-enot-support-reset]").click()
            expect(form).to_be_visible()
            expect(msg).to_have_value("")
            page.keyboard.press("Escape")
            expect(dialog).to_be_hidden()
            print(f"Support success/error/validation/focus: {path or 'RU home'}")
        assert page.evaluate("window.__cspViolations") == [], "Legitimate form request blocked by CSP"
        # Deliberately attempt an inline script and external connection; both must be blocked.
        page.goto(BASE, wait_until="load")
        page.evaluate("""() => { const s=document.createElement('script'); s.textContent='window.__unexpectedScript = true'; document.body.appendChild(s); fetch('https://example.invalid/enot-csp-test').catch(()=>{}); }""")
        page.wait_for_function("window.__cspViolations.some(v=>v.directive==='script-src-elem') && window.__cspViolations.some(v=>v.directive==='connect-src')")
        assert page.evaluate("window.__unexpectedScript !== true")
        print("CSP: blocked inline script and unauthorized network destination; permitted local assets and mocked form.")
        assert len(submitted) == 6, f"Unexpected number of mock submissions: {len(submitted)}"
        assert all(item["message"] == "Offline regression test" for item in submitted)
        ctx.close()
        nojs = browser.new_context(java_script_enabled=False, service_workers="block")
        nojs.route("**/*", route_handler)
        page = nojs.new_page()
        page.goto(BASE)
        expect(page.locator(".enot-support-fab")).to_have_attribute("href", "mailto:galyaminsky@gmail.com")
        expect(page.locator("#enot-support-dialog")).to_be_hidden()
        nojs.close()
        browser.close()
    print("Browser smoke tests passed; no real submissions.")

if __name__ == "__main__":
    main()
