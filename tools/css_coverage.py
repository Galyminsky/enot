#!/usr/bin/env python3
"""Measure observed Chromium CSS rule ranges across routes and interface states.
No rules are removed automatically; unobserved states and non-selector CSS need review.
"""
from collections import defaultdict
from pathlib import Path
import json
import os
import re
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
BASE = "http://127.0.0.1:8765/"
CSS = ROOT / "assets/css"

def main():
    paths = sorted(p for p in ROOT.rglob("index.html") if ".git" not in p.parts and "node_modules" not in p.parts)
    paths += [ROOT / "404.html"]
    all_ranges = defaultdict(set)
    all_selectors = defaultdict(set)
    seen_selectors = defaultdict(set)
    static_classes = set()
    for path in paths:
        for match in re.finditer(r'\bclass=["\x27]([^"\x27]+)["\x27]',path.read_text(encoding="utf-8")):
            static_classes.update(match[1].split())
    js = (ROOT/"assets/js/support.js").read_text(encoding="utf-8")
    with sync_playwright() as p:
        browser = p.chromium.launch()
        ctx = browser.new_context(service_workers="block")
        ctx.route("**/*", lambda route: route.continue_() if route.request.url.startswith(BASE) else route.abort())
        page = ctx.new_page()
        session = ctx.new_cdp_session(page)
        sheets = {}
        session.on("CSS.styleSheetAdded",lambda event:sheets.update({event["header"]["styleSheetId"]:event["header"].get("sourceURL","")}))
        session.send("DOM.enable")
        session.send("CSS.enable")
        for width in (320,390,768,1024,1440):
            page.set_viewport_size({"width":width,"height":900})
            for path in paths:
                rel = path.relative_to(ROOT).as_posix().removesuffix("index.html")
                session.send("CSS.startRuleUsageTracking")
                page.goto(BASE+rel)
                page.evaluate("document.fonts.ready")
                page.evaluate("""() => { for(const d of document.querySelectorAll('details'))d.open=true; window.scrollTo(0,document.documentElement.scrollHeight); }""")
                # The fixed control yields to the footer when their bounds overlap.
                # Exercise the same dialog using the visible footer entry in that state.
                page.evaluate("() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))")
                fab = page.locator(".enot-support-fab")
                entry = fab if fab.is_visible() else page.locator(".site-footer a[data-enot-support-open]")
                entry.click()
                page.keyboard.press("Tab")
                page.evaluate("document.body.getBoundingClientRect()")
                page.keyboard.press("Escape")
                page.emulate_media(reduced_motion="reduce",forced_colors="active")
                page.evaluate("document.body.getBoundingClientRect()")
                page.emulate_media(reduced_motion="no-preference",forced_colors="none")
                data=session.send("CSS.stopRuleUsageTracking")
                for item in data.get("ruleUsage",[]):
                    url=sheets.get(item["styleSheetId"],"")
                    if item.get("used") and "/assets/css/" in url:
                        name=url.split("/")[-1].split("?")[0]
                        all_ranges[name].add((item["startOffset"],item["endOffset"]))
                selectors=page.evaluate("""() => { const out={};function visit(rules,arr){for(const r of rules){if(r.selectorText)arr.push(r.selectorText);if(r.cssRules)visit(r.cssRules,arr);}}for(const s of document.styleSheets){if(!s.href||!s.href.includes('/assets/css/'))continue; const n=s.href.split('/').pop().split('?')[0];out[n]=[];visit(s.cssRules,out[n]);}return out;}""")
                for name,values in selectors.items():
                    all_selectors[name].update(values)
        ctx.close()
        browser.close()
    report={}
    for path in sorted(CSS.glob("*.css")):
        name=path.name
        source=path.read_text(encoding="utf-8")
        # CSS offsets are UTF-16 units, including formatting; @font-face/keyframes etc may not be counted.
        size=len(source.encode("utf-16-le"))//2
        ranges=sorted(all_ranges[name])
        merged=[]
        for start,end in ranges:
            if merged and start<=merged[-1][1]:
                merged[-1][1]=max(merged[-1][1],end)
            else: merged.append([start,end])
        observed=sum(end-start for start,end in merged)
        # Only simple standalone selectors are candidates for manual review. Never treat this as proof of dead code.
        absent=[]
        for sel in sorted(all_selectors[name]):
            if re.fullmatch(r"\.[A-Za-z_][A-Za-z0-9_-]*",sel):
                cls=sel[1:]
                if cls not in static_classes and cls not in js:
                    absent.append(sel)
        report[name]={"observed_rule_ranges":len(ranges),"observed_character_fraction":round(observed/max(size,1),3),
                      "cssom_unique_selectors":len(all_selectors[name]),"standalone_class_candidates":absent}
        print(f"COVERAGE {name}: {report[name]}")
    out=Path(os.environ.get("AUDIT_DIR","."))
    out.mkdir(parents=True,exist_ok=True)
    (out/"css-coverage.json").write_text(json.dumps(report,indent=2),encoding="utf-8")
    print("Coverage diagnostic completed; no deletion based solely on coverage.")

if __name__ == "__main__":
    main()
