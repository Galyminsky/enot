#!/usr/bin/env python3
"""Offline Chromium smoke tests. All HTTP requests are intercepted; no real mail."""
from pathlib import Path
from urllib.parse import urlsplit, unquote
import mimetypes
import io
import struct
import zipfile
import zlib
import re
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]
BASE = "https://enot.kids/"
PREVIEW = "http://127.0.0.1:8765/"
API = "https://api.web3forms.com/submit"

def assert_png(data):
    assert data.startswith(b"\x89PNG\r\n\x1a\n")
    assert struct.unpack(">II", data[16:24]) == (2480, 3508)
    offset = 8
    while offset < len(data):
        length, kind = struct.unpack_from(">I4s", data, offset)
        if kind == b"pHYs":
            assert struct.unpack_from(">IIB", data, offset + 8) == (11811, 11811, 1)
            return
        offset += 12 + length
    raise AssertionError("PNG is missing 300 DPI metadata")


def png_pixels(data):
    chunks = []
    offset = 8
    while offset < len(data):
        length, kind = struct.unpack_from(">I4s", data, offset)
        if kind == b"IDAT":
            chunks.append(data[offset + 8:offset + 8 + length])
        offset += length + 12
    return zlib.decompress(b"".join(chunks))


def assert_pdf_matches_png(pdf, images):
    a4 = b"/MediaBox [0 0 595.2756 841.8898]"
    assert pdf.count(a4) == len(images)
    streams = list(re.finditer(rb"/Subtype /Image[^\n]+ /Length (\d+) >>\nstream\n", pdf))
    assert len(streams) == len(images)
    for stream, png in zip(streams, images, strict=True):
        start = stream.end()
        assert zlib.decompress(pdf[start:start + int(stream[1])]) == png_pixels(png)


def check_text_preview(page, locale):
    details = page.locator("#gen-text-preview")
    summary = details.locator("summary")
    tasks = details.locator("#gen-text-tasks")
    answer = re.compile(r"Ответ:|Answer:")
    for width in (1440, 360, 320):
        page.set_viewport_size({"width": width, "height": 900})
        mobile_preview = page.locator('.gen-mobile-tabs [data-action="preview"]')
        if mobile_preview.is_visible() and mobile_preview.get_attribute("aria-pressed") == "false":
            mobile_preview.press("Enter")
        page.locator('[data-view="color"]').press("Enter")
        if details.get_attribute("open") is None:
            summary.press("Enter")
        expect(tasks.locator(":scope > li").first).to_be_visible()
        expect(tasks).not_to_contain_text(answer)
        solutions = page.locator('[data-view="solutions"]')
        solutions.press("Enter")
        expect(solutions).to_have_attribute("aria-pressed", "true")
        assert solutions.evaluate("(el) => getComputedStyle(el).textDecorationLine") == "underline"
        expect(solutions).to_be_focused()
        expect(tasks).to_contain_text(answer)
        expect(page.locator("#paper-slot article")).to_have_attribute("aria-hidden", "true")
        assert page.evaluate("document.documentElement.scrollWidth === document.documentElement.clientWidth")
    print(f"Accessible text preview ({locale}): desktop, 360 and 320, keyboard and mode checked.")


def pages():
    for path in sorted(ROOT.rglob("index.html")) + [ROOT / "404.html"]:
        if ".git" not in path.parts and "node_modules" not in path.parts:
            yield BASE + path.relative_to(ROOT).as_posix().removesuffix("index.html")

def overlaps_footer(control):
    return control.evaluate("""(el) => {
        const footer = document.querySelector('.footer-inner');
        if (!footer || getComputedStyle(el).position !== 'fixed') return false;
        const a = el.getBoundingClientRect(), b = footer.getBoundingClientRect();
        return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
    }""")


def support_entry(page):
    """The fixed action yields to footer links and install buttons."""
    fab = page.locator(".enot-support-fab")
    expect(fab).to_have_count(1)
    if fab.is_visible():
        return fab
    expect(fab).to_have_class(re.compile(r"\bfooter-control-covered\b"))
    assert overlaps_footer(fab) or fab.evaluate("""(el) => {
        const a = el.getBoundingClientRect();
        return [...document.querySelectorAll('main a.button:is([data-goatcounter-click^="google-play/"], [data-goatcounter-click^="apk/"])')].some(link => {
            const b = link.getBoundingClientRect();
            return b.width > 0 && b.height > 0 && a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
        });
    }"""), "Support action hidden without overlapping a protected control"
    fallback = page.locator(".site-footer a[data-enot-support-open]")
    expect(fallback).to_be_visible()
    return fallback


def main():
    missing = []
    submitted = []
    state = {"fail": False, "mode": "normal", "held": []}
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
            if state["mode"] == "hold":
                state["held"].append(route)
                return
            if state["mode"] == "network":
                route.abort("failed")
                return
            if state["mode"] == "malformed":
                route.fulfill(status=200, headers={"access-control-allow-origin": "*"}, content_type="application/json", body="{invalid")
                return
            if state["mode"] == "negative":
                route.fulfill(status=200, headers={"access-control-allow-origin": "*"}, json={"success": False})
                return
            route.fulfill(status=503 if state["fail"] else 200,
                headers={"access-control-allow-origin": "*"},
                json={"success": not state["fail"]})
            return
        u = urlsplit(req.url)
        if u.netloc not in ("enot.kids", "127.0.0.1:8765"):
            route.abort()
            return
        path = (ROOT / unquote(u.path.lstrip("/"))).resolve()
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
                page.evaluate("() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))")
                if page.evaluate("document.documentElement.scrollWidth > document.documentElement.clientWidth + 1"):
                    layout.append(f"{width}px {url}")
                expect(page.locator("#enot-support-dialog")).to_have_count(1)
                expect(support_entry(page)).to_be_visible()
                assert page.evaluate("window.__cspViolations") == [], f"CSP violation on {url}"
        print(f"Checked {len(routes)} routes at 5 viewport widths.")
        text_overflow = []
        for width in (390, 1440):
            page.set_viewport_size({"width":width,"height":900})
            for url in routes:
                page.goto(url,wait_until="load")
                page.evaluate("""() => {const root=document.documentElement;root.style.fontSize=(parseFloat(getComputedStyle(root).fontSize)*2)+'px';}""")
                page.evaluate("document.fonts.ready")
                if page.evaluate("document.documentElement.scrollWidth > document.documentElement.clientWidth + 1"):
                    text_overflow.append(f"{width}px {url}")
                support_entry(page).click()
                expect(page.locator("#enot-support-dialog")).to_be_visible()
                page.keyboard.press("Escape")
        print(f"TEXT RESIZE: {len(routes)*2} route/viewport states at 200% root text size; overflow: {text_overflow}")
        # Font-only scaling is diagnostic, distinct from physical browser zoom.
        assert not layout, "Horizontal overflow:\n" + "\n".join(layout)
        assert not missing, "Missing resources:\n" + "\n".join(sorted(set(missing)))
        assert not errors, "Page errors:\n" + "\n".join(errors)

        # Final audit regression: fixed support action cannot cover install CTA.
        page.set_viewport_size({"width": 1348, "height": 926})
        page.goto(BASE + "download/", wait_until="load")
        page.evaluate("document.fonts.ready")
        fab = page.locator(".enot-support-fab")
        # The four-card download grid uses two columns; exercise the rightmost
        # Google Play action in the first row (ZadachEnot), as before testing
        # a real overlap with the fixed support control.
        candidate = page.locator('main a.button[data-goatcounter-click="google-play/zadachenot/download/ru/product_card"]')
        candidate.evaluate("""link => {
            const a = link.getBoundingClientRect();
            const b = document.querySelector('.enot-support-fab').getBoundingClientRect();
            window.scrollTo({top: scrollY + a.top - b.top, behavior:'instant'});
        }""")
        expect(fab).to_have_class(re.compile(r"\bfooter-control-covered\b"))
        expect(fab).to_be_hidden()
        expect(candidate).to_be_in_viewport()
        assert candidate.evaluate("""link => {
            const r = link.getBoundingClientRect();
            return link.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2));
        }"""), "Install CTA is obstructed"
        for path in ("generator/", "en/generator/"):
            page.goto(BASE + path, wait_until="load")
            fallback = page.locator(".header-languages [data-language-fallback]")
            expect(fallback).to_have_attribute("href", "/kk/")
            expect(fallback).to_have_attribute("aria-label", re.compile(r"^ҚАЗ"))
            expect(page.locator("#generator-language-note")).to_be_visible()
        print("Final audit: install CTA and generator language fallback passed")

        # Shared shell: back-to-top, navigation states and footer alignment.
        for width in (390, 1440):
            page.set_viewport_size({"width": width, "height": 780})
            page.emulate_media(reduced_motion="reduce")
            back_top_clicks = 0
            for path in ("", "kk/", "generator/", "en/privacy/"):
                page.goto(BASE + path, wait_until="load")
                top = page.locator(".site-back-top")
                expect(top).to_be_hidden()
                page.evaluate("window.scrollTo(0, document.documentElement.scrollHeight)")
                page.wait_for_function("""() => {
                    const el = document.querySelector('.site-back-top');
                    return !el.hidden;
                }""")
                # At the bottom the control must yield when it covers footer content.
                if overlaps_footer(top):
                    expect(top).to_have_class(re.compile(r"\bfooter-control-covered\b"))
                    expect(top).to_be_hidden()
                    page.evaluate("window.scrollTo({top:400,behavior:'instant'})")
                    page.evaluate("() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))")
                # Very short pages can still expose the footer at the minimum
                # scroll threshold. Verify the intentional hidden state instead
                # of requiring an overlapping control to appear.
                if overlaps_footer(top):
                    expect(top).to_have_class(re.compile(r"\bfooter-control-covered\b"))
                    expect(top).to_be_hidden()
                    page.evaluate("window.scrollTo({top:0,behavior:'instant'})")
                else:
                    expect(top).to_be_visible()
                    assert top.evaluate("(el) => el.getBoundingClientRect().left < 30")
                    top.click()
                    back_top_clicks += 1
                    assert page.evaluate("document.activeElement.matches('.site-header .brand-lockup')")
                expect(top).to_be_hidden()
                assert page.evaluate("window.scrollY") == 0
                menu = page.locator(".shell-menu")
                if width < 1024:
                    menu.locator("summary").click()
                nav = page.locator(".site-nav:visible .nav-link--generator")
                expect(nav).to_have_css("background-color", "rgb(255, 242, 220)" if path == "generator/" else "rgb(232, 242, 255)")
                if width < 1024:
                    page.keyboard.press("Escape")
                expect(page.locator(".site-footer .footer-social")).to_have_count(3)
                assert page.locator(".footer-channels").evaluate("""el => {
                    const links = [...el.querySelectorAll('a')];
                    return links.length === 4 && links[0].matches('.footer-store__badge')
                        && links.every(a => Math.abs(a.getBoundingClientRect().top - links[0].getBoundingClientRect().top) < 2);
                }""")
                expect(page.locator(".site-footer .footer-bottom [hreflang]")).to_have_count(0)
                assert page.evaluate("window.__cspViolations") == []
            assert back_top_clicks > 0, f"No usable back-to-top control at {width}px"
            page.emulate_media(reduced_motion="no-preference")
        for path in ("", "kk/"):
            page.goto(BASE + path, wait_until="load")
            expect(page.locator(".home-generator__badge")).to_have_count(2)
            expect(page.locator(".home-generator")).to_have_css("background-color", "rgb(232, 242, 255)")

        # Count actual hero tab changes, not initialization or repeat selection.
        for prefix, lang in (("", "ru"), ("kk/", "kk"), ("en/", "en")):
            page.goto(BASE + prefix, wait_until="load")
            page.evaluate("window.__heroEvents = []; window.goatcounter = {count: event => window.__heroEvents.push(event.path)}")
            apps = page.locator("#hero-tab-apps")
            worksheets = page.locator("#hero-tab-worksheets")
            expect(apps).to_have_attribute("aria-selected", "true")
            assert page.evaluate("window.__heroEvents") == []
            worksheets.click()
            expect(worksheets).to_have_attribute("aria-selected", "true")
            worksheets.click()
            worksheets.press("ArrowLeft")
            expect(apps).to_have_attribute("aria-selected", "true")
            assert page.evaluate("window.__heroEvents") == [
                f"hero-tab/home/{lang}/worksheets", f"hero-tab/home/{lang}/apps"]
            expect(page.locator(f'[data-goatcounter-click="apps-open/home/{lang}/hero_cta"]')).to_have_count(1)
            expect(page.locator(f'[data-goatcounter-click="apps-open/home/{lang}/final_cta"]')).to_have_count(1)

        # Mobile task entry: compact navigation, earlier downloads, and non-floating
        # support on the worksheet workspace. Keep desktop support behavior intact.
        page.set_viewport_size({"width": 390, "height": 900})
        for prefix in ("", "kk/"):
            page.goto(BASE + prefix + "download/", wait_until="load")
            page.evaluate("document.fonts.ready")
            menu = page.locator(".shell-menu")
            toggle = menu.locator("summary")
            expect(page.locator(".site-nav--mobile")).to_be_hidden()
            toggle.focus()
            page.keyboard.press("Enter")
            nav = page.locator(".site-nav--mobile")
            expect(nav).to_be_visible()
            expect(nav.locator(".nav-link")).to_have_count(8)
            assert nav.locator(".nav-link").evaluate_all(
                "(links) => links.every(link => link.getBoundingClientRect().height >= 48)"
            )
            page.keyboard.press("Escape")
            expect(nav).to_be_hidden()
            expect(toggle).to_be_focused()
            assert page.locator(".v2-download-card").first.bounding_box()["y"] < 800
            assert page.locator(".v2-download-mascot").bounding_box()["width"] <= 145
            page.goto(BASE + prefix + "schetenot/", wait_until="load")
            page.evaluate("document.fonts.ready")
            assert page.locator(".product-hero .button-row .button").first.bounding_box()["y"] < 900
        page.goto(BASE + "generator/", wait_until="load")
        fab = page.locator(".enot-support-fab")
        expect(fab).to_have_css("position", "static")
        assert fab.evaluate("(el) => el.getBoundingClientRect().top >= document.querySelector('main').getBoundingClientRect().bottom")
        fab.click()
        expect(page.locator("#enot-support-dialog")).to_be_visible()
        page.keyboard.press("Escape")
        expect(fab).to_be_focused()
        page.set_viewport_size({"width": 1440, "height": 900})
        expect(fab).to_have_css("position", "fixed")
        print("Mobile task entry: navigation, download cards, CTA and support placement passed.")

        # ZachetEnot is discoverable in each language and downloadable.
        for prefix in ("", "kk/", "en/"):
            page.goto(BASE + prefix, wait_until="load")
            product = f"/{prefix}zachetenot/"
            expect(page.locator(f'header .site-nav--desktop a[href="{product}"]')).to_have_count(1)
            expect(page.locator(f'header .site-nav--mobile a[href="{product}"]')).to_have_count(1)
            expect(page.locator(f'footer a[href="{product}"]')).to_have_count(1)
            expect(page.locator(f'main #zachetenot a[href="{product}"]')).to_be_visible()
            expect(page.locator(f'main #zachetenot a[href="/{prefix}download/#zachetenot"]')).to_be_visible()
            page.goto(BASE + prefix + "download/", wait_until="load")
            expect(page.locator('main #zachetenot a[href$="/zachetenot-v1.0/zachetenot-1.0.apk"]')).to_be_visible()
            page.goto(BASE + prefix + "zachetenot/", wait_until="load")
            expect(page.locator("main h1")).to_be_visible()
            for part, color in (("lead", "rgb(255, 125, 0)"), ("end", "rgb(7, 85, 184)")):
                names = page.locator(f".product-related .brand-name__{part}")
                assert names.count() > 0
                for name in names.all():
                    expect(name).to_have_css("color", color)

        # Each product owns its footer destination; APK labels match the unchanged file.
        for prefix, lang, apk_label in (("", "ru", "Скачать APK 1.1"),
                                        ("kk/", "kk", "APK 1.1 жүктеу")):
            for slug, package in (("schetenot", "me.proton.jobforandroid.compositionofnumbers"),
                                  ("zadachenot", "com.galyaminsky.zadachenot"),
                                  ("speakenot", "com.galyaminsky.speakenot")):
                page.goto(BASE + prefix + slug + "/", wait_until="load")
                badge = page.locator("footer .footer-store__badge")
                assert badge.get_attribute("href").split("?", 1)[1].split("&", 1)[0] == f"id={package}"
                expect(badge).to_have_attribute(
                    "data-goatcounter-click", f"google-play/{slug}/{slug}/{lang}/footer_badge")
            page.goto(BASE + prefix, wait_until="load")
            expect(page.locator('main a[href$=".apk"]')).to_have_count(0)
            expect(page.locator(f'header a[href="/{prefix}download/"]')).to_have_count(2)
            page.goto(BASE + prefix + "zadachenot/", wait_until="load")
            expect(page.locator('main a[href$=".apk"]')).to_have_count(0)
            for block in (".product-hero", ".product-install"):
                primary = page.locator(f"{block} .button--hero")
                expect(primary).to_have_attribute("href", re.compile(r"^https://play\.google\.com/store/apps/details\?id=com\.galyaminsky\.zadachenot"))
                secondary = page.locator(f"{block} .button--secondary")
                assert secondary.evaluate("(el) => new URL(el.href).pathname") == f"/{prefix}download/"
            page.goto(BASE + prefix + "download/", wait_until="load")
            buttons = page.locator('main a[href$="/zadachenot-v1.1/zadachenot-1.1.apk"]')
            expect(buttons).to_have_count(1)
            expect(buttons).to_have_text(apk_label)

        # Real generator flows, using the same offline HTTPS routing and the actual CSP.
        g = ctx.new_page()
        g.set_viewport_size({"width": 1440, "height": 1100})
        g.on("pageerror", lambda e: errors.append(str(e)))
        g.goto(BASE + "generator/", wait_until="load")
        expect(g.locator("#paper-slot .gen-sheet-svg")).to_be_visible()
        expect(g.locator("#paper-slot .gen-sheet-svg")).to_have_attribute("aria-label", "Рабочий лист: 6 заданий")

        # Zoom changes CSS dimensions only, keeping the same rendered sheet.
        g.evaluate("window.__sheetBeforeZoom = document.querySelector('#paper-slot svg')")
        g.locator('[data-action="zoom-in"]').click()
        assert g.evaluate("window.__sheetBeforeZoom === document.querySelector('#paper-slot svg')")
        g.locator('[data-action="zoom-reset"]').click()
        assert g.evaluate("window.__sheetBeforeZoom === document.querySelector('#paper-slot svg')")
        g.locator('[data-view="solutions"]').click()
        assert g.evaluate("window.__sheetBeforeZoom !== document.querySelector('#paper-slot svg')")
        g.locator('[data-view="color"]').click()
        expect(g.locator("#paper-slot .gen-sheet-svg")).to_have_attribute("aria-label", "Рабочий лист: 6 заданий")
        g.evaluate("delete window.__sheetBeforeZoom")

        def snapshot():
            return g.evaluate("""() => {
                const active = JSON.parse(localStorage.getItem('enot.generator.active.v1'));
                return JSON.parse(localStorage.getItem('enot.generator.draft.' + active.id));
            }""")

        def add_family(family, word_type=None):
            g.locator('[data-action="add"]').click()
            g.locator(f'#gen-dialog [data-family="{family}"]').click()
            if word_type:
                g.locator('#gen-dialog [name="wordType"]').select_option(word_type)
            g.locator('#gen-dialog [data-action="confirm-block"]').click()
            expect(g.locator("#gen-dialog")).to_be_hidden()

        # The recommendation is specific to worksheets containing actual story problems.
        promo = g.locator("#word-app-link a")
        expect(promo).to_be_hidden()
        add_family("movement", "geometry")
        expect(promo).to_be_visible()
        expect(promo).to_have_attribute("href", "/zadachenot/")
        expect(promo).to_have_attribute(
            "data-goatcounter-click", "generator-to-app/zadachenot/ru/word_preview")
        g.set_viewport_size({"width": 390, "height": 820})
        settings = g.locator('.gen-settings [data-action="settings"]')
        expect(settings).to_have_attribute('aria-expanded','false')
        settings.click()
        expect(settings).to_have_attribute('aria-expanded','true')
        expect(g.locator('#settings-fields')).to_be_visible()
        settings.click()
        expect(g.locator('#settings-fields')).to_be_hidden()
        g.locator('#block-list [data-action="edit"]').first.click()
        expect(g.locator('#gen-dialog [data-family]')).to_have_count(0)
        expect(g.locator('#gen-dialog [name="count"]')).to_be_visible()
        g.keyboard.press('Escape')
        expect(g.locator('#gen-dialog')).to_be_hidden()
        g.locator('.gen-mobile-tabs [data-action="preview"]').click()
        expect(promo).to_be_visible()
        assert g.evaluate("document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1")
        g.set_viewport_size({"width": 1440, "height": 1100})
        g.reload(wait_until="load")
        expect(promo).to_be_visible()
        g.locator('[data-action="menu"]').last.click()
        g.locator('.gen-menu [data-action="remove"]').click()
        expect(promo).to_be_hidden()
        assert {b["type"] for b in snapshot()["blocks"]} == {"arithmetic"}

        # Keyboard focus follows logical controls across card replacement (F-01).
        difficulty = g.locator('#block-list [name="difficulty"]')
        difficulty.focus()
        difficulty.press('ArrowDown')
        expect(difficulty).to_be_focused()
        difficulty.press('Tab')
        expect(g.locator('#block-list [data-action="step"][data-delta="-1"]')).to_be_focused()
        count = g.locator('#block-list [name="count"]')
        count.focus()
        count.fill('7')
        count.dispatch_event('change')
        expect(count).to_be_focused()
        fmt = g.locator('#block-list [name="format"]')
        fmt.focus()
        fmt.select_option('mixed')
        expect(fmt).to_be_focused()

        # Quantity follows the mathematical capacity, with an atomic fallback
        # when a manually entered value is invalid.
        g.locator('#block-list [name="operation"]').select_option('multiplication')
        g.locator('#block-list [name="difficulty"]').select_option('TEST')
        expect(count).to_have_attribute('max', '6')
        expect(count).to_have_value('6')
        expect(g.locator('#block-list [data-delta="1"]')).to_be_disabled()
        valid = snapshot()
        count.fill('999')
        count.dispatch_event('change')
        expect(count).to_have_value('6')
        assert snapshot() == valid
        expect(g.locator('[data-action="pdf"]')).to_be_enabled()
        g.locator('#block-list [name="operation"]').select_option('addition')
        g.locator('#block-list [name="difficulty"]').select_option('EASY')

        for family in ("comparison", "fractions", "equations"):
            add_family(family)
        for word_type in ("movement", "geometry", "shopping", "work"):
            add_family("movement", word_type)
        def accept_generator_adaptive(page, locale, active_key):
            def blocks():
                return page.evaluate("""key => {
                    const active=JSON.parse(localStorage.getItem(key));
                    return JSON.parse(localStorage.getItem('enot.generator.draft.'+active.id)).blocks;
                }""", active_key)
            original=blocks()
            states=0
            for width in (320,390,768,1024,1440):
                page.set_viewport_size({"width":width,"height":900})
                if width<=850:
                    page.locator('.gen-mobile-tabs [data-action="constructor"]').click()
                    expect(page.locator('#block-list')).to_be_visible()
                    page.locator('#block-list [data-action="edit"]').first.click()
                    expect(page.locator('#gen-dialog [name="count"]')).to_be_visible()
                    assert page.locator('#gen-dialog').evaluate("e=>e.scrollWidth<=e.clientWidth+1"), (locale,width,"edit dialog overflow")
                    page.keyboard.press('Escape')
                    page.locator('.gen-mobile-tabs [data-action="preview"]').click()
                for mode in ("color","monochrome","solutions"):
                    page.locator(f'[data-view="{mode}"]').click()
                    expect(page.locator('#paper-slot svg')).to_be_visible()
                    assert page.evaluate("document.documentElement.scrollWidth<=document.documentElement.clientWidth+1"), (locale,width,mode,"page overflow")
                    assert blocks()==original, (locale,width,mode,"changed exercises")
                    states+=1
                if width<=850:
                    page.locator('.gen-mobile-tabs [data-action="constructor"]').click()
            page.set_viewport_size({"width":1440,"height":1100})
            page.locator('[data-view="color"]').click()
            print(f"Generator adaptive acceptance {locale}: {states} states, unchanged exercises.")
        accept_generator_adaptive(g,"ru","enot.generator.active.v1")
        source = snapshot()
        assert len(source["blocks"]) == 8
        assert {b["type"] for b in source["blocks"]} == {
            "arithmetic", "comparison", "fractions", "equations", "movement", "geometry", "shopping", "work"}
        for mode in ("monochrome", "solutions", "color"):
            g.locator(f'[data-view="{mode}"]').click()
            assert snapshot()["blocks"] == source["blocks"], "Preview regenerated math"
        g.locator('#sheet-title').fill('Проверочный лист')
        g.locator('#sheet-title').press('Tab')
        assert snapshot()["blocks"] == source["blocks"], "Title changed math"
        g.locator('[data-action="menu"]').first.click()
        g.locator('.gen-menu [data-action="duplicate"]').click()
        copied = snapshot()
        assert len(copied["blocks"]) == 9
        assert copied["blocks"][0]["id"] != copied["blocks"][1]["id"]
        assert copied["blocks"][0]["generation"]["seed"] != copied["blocks"][1]["generation"]["seed"]
        g.locator('[data-action="menu"]').first.click()
        g.locator('.gen-menu [data-action="down"]').click()
        assert snapshot()["blocks"][0]["id"] == copied["blocks"][1]["id"]
        g.locator('[data-action="menu"]').first.click()
        g.locator('.gen-menu [data-action="remove"]').click()
        assert snapshot()["blocks"] == source["blocks"]
        expect(g.locator('#block-list [data-action="edit"]').first).to_be_focused()
        g.locator('[data-action="variant"]').click()
        variant = snapshot()
        assert variant["id"] != source["id"] and len(variant["blocks"]) == 8
        g.reload(wait_until="load")
        expect(g.locator('#block-count')).to_have_text('8 блоков')
        assert snapshot() == variant
        g.locator('#layout').select_option('single')
        expect(g.locator('#gen-status')).to_contain_text('не помещаются')
        expect(g.locator('[data-action="pdf"]')).to_be_disabled()
        g.locator('#layout').select_option('auto')
        expect(g.locator('[data-action="pdf"]')).to_be_enabled()
        g.set_viewport_size({"width":390,"height":844})
        g.locator('.gen-mobile-tabs [data-action="preview"]').click()
        expect(g.locator('#paper-slot .gen-paper')).to_be_visible()
        check_text_preview(g, "ru")
        g.set_viewport_size({"width": 390, "height": 844})
        g.locator('[data-action="pdf"]').click()
        expect(g.locator('#gen-dialog')).to_be_visible()
        for checked in g.locator('#gen-dialog input:checked').all():
            checked.uncheck()
        expect(g.locator('#gen-dialog [data-action="confirm-print"]')).to_be_disabled()
        g.keyboard.press('Escape')
        g.locator('[data-view="color"]').click()
        expect(g.locator('#paper-slot .gen-sheet-svg text').filter(has_text='Класс')).to_have_count(1)
        g.locator('[data-action="pdf"]').click()
        with g.expect_download(timeout=120000) as downloaded:
            g.locator('#gen-dialog [data-action="confirm-print"]').click()
        pdf = downloaded.value.path().read_bytes()
        assert pdf.startswith(b'%PDF-1.4') and pdf.rstrip().endswith(b'%%EOF')
        assert b'/Width 2480 /Height 3508' in pdf, 'PDF physical resolution changed'
        expect(g.locator('#gen-dialog')).to_be_hidden()
        # Multiple selected versions: all pages must be included in order in one ZIP.
        g.locator('[data-action="pdf"]').click()
        g.locator('#export-format').select_option('png')
        g.locator('#gen-dialog input[value="monochrome"]').check()
        g.locator('#gen-dialog input[value="solutions"]').check()
        expected_pages = sum(int(label.text_content().split()[0])
                             for label in g.locator('#gen-dialog .gen-choice > small').all())
        with g.expect_download(timeout=120000) as downloaded:
            g.locator('#gen-dialog [data-action="confirm-print"]').click()
        assert downloaded.value.suggested_filename.endswith(".zip")
        with zipfile.ZipFile(io.BytesIO(downloaded.value.path().read_bytes())) as archive:
            assert archive.testzip() is None
            assert archive.namelist() == [f"page-{i:03}.png" for i in range(1, expected_pages + 1)]
            images = [archive.read(image) for image in archive.infolist()]
            for image in images:
                assert_png(image)
        expect(g.locator('#gen-dialog')).to_be_hidden()
        g.locator('[data-action="pdf"]').click()
        for version in ("color", "monochrome", "solutions"):
            g.locator(f'#gen-dialog input[value="{version}"]').check()
        with g.expect_download(timeout=120000) as downloaded:
            g.locator('#gen-dialog [data-action="confirm-print"]').click()
        combined_pdf = downloaded.value.path().read_bytes()
        assert_pdf_matches_png(combined_pdf, images)
        print(f"Downloaded A4 PDF and ZIP: {len(images)} pages with identical bitmap data and order.")
        g.locator('.gen-mobile-tabs [data-action="constructor"]').click()
        g.locator('.gen-management [data-action="new"]').click()
        g.locator('#gen-dialog [data-action="confirm-new"]').click()
        expect(g.locator('#block-count')).to_have_text('0 блоков')
        expect(g.locator('[data-action="pdf"]')).to_be_disabled()
        assert g.evaluate("window.__cspViolations") == [], "Generator CSP violation"
        assert not errors, "Generator page errors: " + str(errors)
        # Removing the last card leaves a usable keyboard target (F-01).
        g.locator('[data-action="add"]').click()
        g.locator('#gen-dialog [data-action="confirm-block"]').click()
        g.locator('#block-list [data-action="menu"]').click()
        g.locator('.gen-menu [data-action="remove"]').click()
        expect(g.locator('[data-action="add"]')).to_be_focused()
        checks = g.evaluate("""async () => {
            const { checkPrintExport } = await import('/tools/generator_print_checks.mjs');
            return checkPrintExport();
        }""")
        print("Print/export regression:", checks)
        assert g.evaluate("window.__cspViolations") == [], "Print regression CSP violation"
        g.close()
        print("Generator flows: eight families, immutable preview, blocks, variants, draft restore, overflow, mobile and export selection passed.")

        # English generator uses the same math engine, a separate active draft,
        # and localized worksheet/solution drawing commands for every page.
        g = ctx.new_page()
        g.set_viewport_size({"width": 1440, "height": 1100})
        g.on("pageerror", lambda e: errors.append(str(e)))
        g.goto(BASE + "en/generator/", wait_until="load")
        expect(g.locator("#paper-slot .gen-sheet-svg")).to_be_visible()
        original_ru = g.evaluate("localStorage.getItem('enot.generator.active.v1')")
        g.locator('[data-action="pdf"]').click()
        g.locator('#export-format').select_option('png')
        expect(g.locator('#gen-dialog [data-action="confirm-print"]')).to_have_text("Download PNG")
        with g.expect_download(timeout=120000) as downloaded:
            g.locator('#gen-dialog [data-action="confirm-print"]').click()
        assert downloaded.value.suggested_filename == "Math exercises.png"
        assert_png(downloaded.value.path().read_bytes())
        for family in ("comparison", "fractions", "equations"):
            add_family(family)
        for word_type in ("movement", "geometry", "shopping", "work"):
            add_family("movement", word_type)
        expect(g.locator("#block-count")).to_have_text("8 blocks")
        assert g.evaluate("localStorage.getItem('enot.generator.active.v1')") == original_ru
        accept_generator_adaptive(g,"en","enot.generator.active.en.v1")
        for mode in ("color", "monochrome", "solutions"):
            g.locator(f'[data-view="{mode}"]').click()
            prev = g.locator('[data-action="prev"]')
            nxt = g.locator('[data-action="next"]')
            while prev.is_enabled():
                prev.click()
            while True:
                sheet = g.locator("#paper-slot .gen-sheet-svg")
                expect(sheet).to_be_visible()
                assert not re.search(r"[\u0400-\u04ff]", sheet.text_content()), sheet.text_content()
                if not nxt.is_enabled():
                    break
                nxt.click()
        g.locator('[data-view="color"]').click()
        g.locator('[data-action="pdf"]').click()
        with g.expect_download(timeout=120000) as downloaded:
            g.locator('#gen-dialog [data-action="confirm-print"]').click()
        assert downloaded.value.path().read_bytes().startswith(b"%PDF-1.4")
        assert downloaded.value.suggested_filename == "Math exercises.pdf"
        g.reload(wait_until="load")
        expect(g.locator("#block-count")).to_have_text("8 blocks")
        assert g.evaluate("window.__cspViolations") == [], "English generator CSP violation"
        check_text_preview(g, "en")
        g.locator('.gen-mobile-tabs [data-action="constructor"]').click()
        g.evaluate("localStorage.setItem('unrelated-test-key', 'keep')")
        draft_count = g.evaluate("Object.keys(localStorage).filter(k => k.startsWith('enot.generator.draft.')).length")
        assert draft_count > 2  # includes previous documents as well as the two active drafts
        g.locator('[data-action="clear-drafts"]').press("Enter")
        expect(g.locator('#gen-dialog')).to_be_visible()
        g.keyboard.press("Escape")
        assert g.evaluate("localStorage.getItem('enot.generator.active.en.v1')") is not None
        g.locator('[data-action="clear-drafts"]').press("Enter")
        g.locator('[data-action="confirm-clear-drafts"]').press("Enter")
        expect(g.locator('#draft-status')).to_have_text("Drafts cleared.")
        assert g.evaluate("""() => Object.keys(localStorage).filter(k =>
            k.startsWith('enot.generator.draft.') || k.startsWith('enot.generator.active.'))""") == []
        assert g.evaluate("localStorage.getItem('unrelated-test-key')") == "keep"
        g.reload()
        expect(g.locator("#block-count")).to_have_text("1 block")
        print(f"Draft privacy: {draft_count} current/historical documents cleared; cancel and reload passed.")
        g.close()
        print("English generator: eight families, all page modes, separate draft, PDF and reload passed.")

        for width, path in ((390, ""), (1440, "kk/schetenot/"), (390, "en/privacy/")):
            page.set_viewport_size({"width": width, "height": 780})
            page.goto(BASE + path, wait_until="load")
            fab = support_entry(page)
            fab.click()
            dialog = page.locator("#enot-support-dialog")
            expect(dialog).to_be_visible()
            form = dialog.locator("form")
            msg = form.locator('[name="message"]')
            email = form.locator('[name="email"]')
            submit = form.locator('button[type="submit"]')
            requests_before_validation = len(submitted)
            submit.click()
            expect(email).to_be_focused()
            expect(email).to_have_attribute("aria-invalid", "true")
            expect(email).to_have_css("border-top-color", "rgb(166, 41, 41)")
            expect(email).to_have_css("outline-color", "rgb(7, 85, 184)")
            expect(email).to_have_css("outline-style", "solid")
            assert len(submitted) == requests_before_validation
            if width < 768:
                assert email.evaluate("""(field) => {
                    const header = field.closest('dialog').querySelector('.enot-support-closebar');
                    const labelTop = field.labels[0].getBoundingClientRect().top;
                    return labelTop >= header.getBoundingClientRect().bottom
                        && field.getBoundingClientRect().bottom <= innerHeight;
                }"""), f"Focused invalid field or label obscured on {path or 'RU home'}"
            email.fill("test@example.invalid")
            form.locator('[name="app"]').select_option("СчётЕнот")
            topic = form.locator('[name="topic"]')
            topic.select_option(index=1)
            form.locator('[name="consent"]').check()
            msg.fill("   ")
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

        page.goto(BASE, wait_until="load")
        fab = page.locator(".enot-support-fab")
        fab.focus()
        page.keyboard.press("Enter")
        dialog = page.locator("#enot-support-dialog")
        expect(dialog).to_be_visible()
        for _ in range(12):
            page.keyboard.press("Tab")
            assert page.evaluate("document.activeElement === document.body || document.querySelector('#enot-support-dialog').contains(document.activeElement)"), "Focus escaped to background"
        form = dialog.locator("form")
        submit = form.locator('button[type="submit"]')
        msg = form.locator('[name="message"]')
        email = form.locator('[name="email"]')
        consent = form.locator('[name="consent"]')
        count = len(submitted)
        form.locator('[name="app"]').select_option("СчётЕнот")
        form.locator('[name="topic"]').select_option(index=1)
        msg.fill("Offline edge case")
        email.fill("not-an-email")
        submit.click()
        expect(email).to_have_attribute("aria-invalid","true")
        assert len(submitted) == count
        email.fill("test@example.invalid")
        submit.click()
        expect(consent).to_have_attribute("aria-invalid","true")
        assert len(submitted) == count
        consent.check()
        for mode in ("negative", "malformed", "network"):
            state["mode"] = mode
            submit.click()
            expect(form.locator(".enot-support-status")).to_have_attribute("data-error","true")
            expect(submit).to_be_enabled()
            expect(msg).to_have_value("Offline edge case")
            assert len(submitted) == count + 1
            count += 1
        # A slow request remains pending if the dialog closes. Repeated submission is ignored.
        state["mode"] = "hold"
        submit.click()
        expect(submit).to_be_disabled()
        page.wait_for_function("document.querySelector('#enot-support-form').getAttribute('aria-busy') === 'true'")
        page.wait_for_timeout(100)
        assert len(state["held"]) == 1
        form.evaluate("(f)=>f.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}))")
        assert len(submitted) == count + 1
        page.keyboard.press("Escape")
        expect(dialog).to_be_hidden()
        expect(fab).to_be_focused()
        state["held"].pop().fulfill(status=200,headers={"access-control-allow-origin":"*"},json={"success":True})
        expect(form).to_be_hidden()
        expect(fab).to_be_focused()
        fab.click()
        expect(dialog.locator(".enot-support-confirmation")).to_be_focused()
        dialog.locator("[data-enot-support-reset]").click()
        expect(msg).to_have_value("")
        # Abort after the actual 20-second timeout using the browser's virtual clock.
        page.clock.install()
        email.fill("test@example.invalid")
        form.locator('[name="app"]').select_option("СчётЕнот")
        form.locator('[name="topic"]').select_option(index=1)
        consent.check()
        msg.fill("Offline timeout")
        submit.click()
        expect(submit).to_be_disabled()
        page.wait_for_timeout(100)
        assert len(state["held"]) == 1
        page.clock.fast_forward(21000)
        expect(submit).to_be_enabled(timeout=5000)
        expect(form.locator(".enot-support-status")).to_have_attribute("data-error","true")
        expect(msg).to_have_value("Offline timeout")
        state["held"].clear()
        state["mode"] = "normal"
        assert page.evaluate("window.__cspViolations") == [], "CSP blocked form recovery"
        print("Extended form tests: invalid email/consent, negative API response, malformed JSON, network error, duplicate submit, close while pending, virtual timeout and keyboard navigation passed.")
        # Preview must never send a real request, even with the public form ID.
        before = len(submitted)
        page.goto(PREVIEW, wait_until="load")
        page.locator(".enot-support-fab").click()
        dialog = page.locator("#enot-support-dialog")
        form = dialog.locator("form")
        form.locator('[name="email"]').fill("test@example.invalid")
        form.locator('[name="app"]').select_option("СчётЕнот")
        form.locator('[name="topic"]').select_option(index=1)
        form.locator('[name="consent"]').check()
        form.locator('[name="message"]').fill("Local preview regression test")
        form.locator('button[type="submit"]').click()
        expect(dialog.locator(".enot-support-success")).to_be_visible()
        assert len(submitted) == before, "Preview submitted a real request"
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
