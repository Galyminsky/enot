#!/usr/bin/env python3
"""WCAG A/AA automation on the static site served locally; no real submissions."""
import json
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

BASE = "http://127.0.0.1:8765/enot/"
ROOT = Path(__file__).resolve().parents[1]
AXE = Path(os.environ["AXE_PATH"])

def audit(page, key, results):
    page.evaluate(AXE.read_text(encoding="utf-8"))
    result = page.evaluate("""async () => {
        const r = await axe.run(document, {runOnly: {type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22a','wcag22aa']}});
        return r.violations.map(v=>({id:v.id,impact:v.impact,help:v.help,nodes:v.nodes.map(n=>({target:n.target,summary:n.failureSummary}))}));
    }""")
    results[key] = result
    for violation in result:
        print(f"AXE {key} {violation['id']} ({violation['impact']}) {len(violation['nodes'])} node(s)")
        for node in violation["nodes"][:5]:
            print(f"  {node['target']} {node['summary']}")

def main():
    paths = sorted(p for p in ROOT.rglob("index.html") if ".git" not in p.parts and "node_modules" not in p.parts)
    paths += [ROOT / "404.html"]
    results = {}
    with sync_playwright() as p:
        browser = p.chromium.launch()
        ctx = browser.new_context(service_workers="block")
        ctx.route("**/*", lambda route: route.continue_() if route.request.url.startswith(BASE) else route.abort())
        page = ctx.new_page()
        for width in (390, 1440):
            page.set_viewport_size({"width":width,"height":900})
            for path in paths:
                rel = path.relative_to(ROOT).as_posix().removesuffix("index.html")
                page.goto(BASE + rel)
                page.evaluate("document.fonts.ready")
                audit(page, f"{width}/{rel or 'home'}", results)
            for rel in ("", "kk/schetenot/", "en/privacy/"):
                page.goto(BASE + rel)
                page.locator(".enot-support-fab").click()
                audit(page, f"{width}/{rel or 'home'}#dialog", results)
        ctx.close()
        browser.close()
    out = Path(os.environ.get("AUDIT_DIR", "."))
    out.mkdir(parents=True,exist_ok=True)
    (out / "axe.json").write_text(json.dumps(results, ensure_ascii=False, indent=2), encoding="utf-8")
    failed = sum(bool(v) for v in results.values())
    print(f"AXE SUMMARY: {len(results)} states, {failed} with automated violations.")
    # A diagnostic report; promote to a hard gate only after reviewing the baseline.
if __name__ == "__main__":
    main()
