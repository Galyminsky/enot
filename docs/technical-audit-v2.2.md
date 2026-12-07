# Technical audit v2.2

Baseline: main b1b7156cfb8dce5a1f3f6216220cc62da1aad6a0.

## Changes
- Support validation: whitespace, custom validity reset, stale invalid markers, focus after asynchronous completion.
- Contrast: input boundary and required marker adjusted; duplicate max-height declaration removed.
- Metadata and JSON-LD for newly added product/download pages; no fabricated app ratings.
- Download hero uses existing responsive images. Specific screenshot alt descriptions replace repeated generic labels.
- Legal/404 navigation includes all product routes and download center; document language links retained.
- Support CSS/JS version references synchronized on all 23 pages.

## Release metadata verified
GitHub Release schetenot-v2.6 lists schetenot-2.6.apk, 24,852,572 bytes, SHA-256 5364f1fd4e105b1756fb3b6bc44ec7b98dd11ef5ccda7cec0cfb0a94e7d3b94b. This matches the website. No independent APK binary/signature/version inspection was possible. The published internal version discrepancy (2.5/8) remains until a verified Android build is available.

## Instrumental results before responsive image update
- 23 pages, 10 indexable, 0 static errors/warnings; 115 route/viewport checks; form scenarios passed with mocked API.
- Restored six CSS modules and verified deterministic build; updated text orange tokens after axe found contrast issues. Re-audit: 52 states, zero detected WCAG A/AA violations.
- Lighthouse local mobile: home 93/100/100/100, download 95/100/100/100, all three product pages 100/100/100/100 (performance/accessibility/best practices/SEO). Home LCP 3.2s, download 2.8s, product pages 1.5s. Field metrics not measured.
- 15 responsive image variants generated from original WebP, preserving originals, with verified lossless resized pixel data. One variant rejected for insufficient byte savings. Final browser/Lighthouse regression must pass.
- Production: ten primary routes, sitemap, root robots, CSS/JS/font all 200; unknown route 404; HTTPS/HSTS present, cache max-age 600. Host response does not include CSP, X-Content-Type-Options, X-Frame-Options or Referrer-Policy. Root robots points to the correct sitemap.
- Downloaded APK bytes independently verified: size and SHA-256 match; v2 signature verifies; manifest versionName 2.5, versionCode 8, minSdk 29, targetSdk 36. Version mismatch belongs to the Android build, not the site.
- Gitleaks found one historical public Web3Forms form ID; exact historical fingerprint allowed, no broad rule suppression. Re-scan: no leaks found. Provider anti-spam and legal settings remain account-level checks.

## Not changed without evidence
- Existing CSS cascade: source modules reconstructed; unused CSS removal requires wider state coverage and visual review. Original full-resolution images retained.
- No CAPTCHA/new service without confirming provider settings, privacy implications, and actual spam need.
- No robots.txt at /enot/ pretending to control the host root.
- No invented app availability, ratings, or search-volume claims.
- No change to main or deployment settings.

## Release gates
Run static validation, JavaScript syntax and browser smoke tests. Confirm accessibility and layout at mobile/tablet/desktop sizes; verify live headers, Lighthouse, Search Console, Web3Forms settings, legal data-processing obligations, APK binary signature/version and external links. The draft PR is not deployment approval.


## Approved follow-up scope — 2026-12-07

The owner approved extending the existing v2.2 stabilization cycle after reviewing an independent external audit. Implementation of these additional items is not yet approved for publication.

| Stage | Task | Priority |
|---|---|---|
| 11 | Protect main; verify required checks and compatibility with automated updates | P1 |
| 12 | Evaluate and test a restrictive meta CSP and feasible security controls on GitHub Pages | P1 |
| 13 | Review Web3Forms account-level anti-spam settings and privacy-compatible free options | P1 |
| 14 | Publish the verified APK signing certificate SHA-256 fingerprint separately from the file hash | P1 |
| 15 | Substantiate pedagogical review with verified scope, role and date; obtain consent before naming the reviewer | P1 |
| 16 | Version legal documents and add verified effective/update dates | P1 |
| 17 | Research RU/KK search demand and semantics | P2 |
| 18 | Improve concrete, factual product and homepage copy without redesign | P2 |
| 19 | Investigate homepage LCP and optimize only on evidence | P2 |
| 20 | Final static, browser, accessibility, security and performance regression checks | P1 |

Decisions: keep the existing URLs, GitHub Pages, approved design, working feedback form, APK distribution and indexable product pages with explicit pre-release status. No new domain, analytics provider, CAPTCHA or paid service without separate justification and approval. Do not claim features, reviews, app availability or search volumes without evidence. No merge to main before acceptance. For each item: identify root cause, compare alternatives, challenge assumptions, choose the smallest justified fix, implement and verify.

Latest confirmed baseline before these follow-up tasks: CI passed all three jobs, axe-core 52 states with zero detected violations. Mobile lab Lighthouse Performance: home 91, download 97, three product pages 100; Accessibility, Best Practices, SEO all 100 across the five tested pages. Home LCP 3.2 s, download 2.6 s. Main is reported unprotected; no rulesets returned, detailed protection endpoint denied by integration. Root robots.txt is available and points to the correct sitemap. APK signature and SHA-256 verified; internal Android version remains 2.5 (8). PR #5 stays draft.
