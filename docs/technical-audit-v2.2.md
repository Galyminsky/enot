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
| 15 | Verify existing pedagogical-review claims; defer the dedicated educator page to a later release | P1 (claims); future (page) |
| 16 | Audit and prepare legally sound documents for the website and all three apps, prioritizing Kazakhstan law; verify dates and revision history | P1 |
| 17 | Research RU/KK search demand and semantics | P2 |
| 18 | Improve concrete, factual product and homepage copy without redesign | P2 |
| 19 | Investigate homepage LCP and optimize only on evidence | P2 |
| 20 | Final static, browser, accessibility, security and performance regression checks | P1 |

Decisions: keep the existing URLs, GitHub Pages, approved design, working feedback form, APK distribution and indexable product pages with explicit pre-release status. No new domain, analytics provider, CAPTCHA or paid service without separate justification and approval. Do not claim features, reviews, app availability or search volumes without evidence. No merge to main before acceptance. For each item: identify root cause, compare alternatives, challenge assumptions, choose the smallest justified fix, implement and verify.

Latest confirmed baseline before these follow-up tasks: CI passed all three jobs, axe-core 52 states with zero detected violations. Mobile lab Lighthouse Performance: home 91, download 97, three product pages 100; Accessibility, Best Practices, SEO all 100 across the five tested pages. Home LCP 3.2 s, download 2.6 s. Main is reported unprotected; no rulesets returned, detailed protection endpoint denied by integration. Root robots.txt is available and points to the correct sitemap. APK signature and SHA-256 verified; internal Android version remains 2.5 (8). PR #5 stays draft.


## Owner clarification — 2026-12-07

- A dedicated educator/contributor page is a separate future feature, outside the current v2.2 implementation scope. Its purpose is to recognize actual pedagogical contributions and provide educators with a public reference useful for their professional reporting. The proposed profile content is photo, brief professional information, experience, years of service and specific contribution to the project. Publication requires verified information and the educator's permission; do not invent credentials, contributions or official endorsement. The future page design, URL, and evidence/reporting format are not yet approved. Existing review claims should be verified independently.
- Expand stage 16 from date/version cleanup into a substantive legal audit of the site, СчётЕнот, ЗадачЕнот and СпикЕнот. Kazakhstan is the primary jurisdiction. Review current official legislation at implementation time, actual data flows and SDKs for each product, children's privacy and consent, hosting/feedback providers, cross-border processing, storage, retention, rights and contact mechanisms. Audit the existing privacy policies and terms of use, prepare missing app-specific documents, and align them with actual functionality and Google Play disclosures. Do not copy one policy across products blindly. Preserve existing legal URLs and RU/KK/EN document language structure where applicable; verify translations against the authoritative text. Add verified effective dates and revision history, not invented dates. Flag unresolved legal questions and require qualified local legal review where appropriate; no unsupported compliance guarantee.
- All other previously agreed follow-up tasks remain in scope. This clarification records scope only; no public site, policy text or educator profile has been changed.


## Non-P0 implementation follow-up — 2026-12-07
- Added restrictive meta CSP to the 23 website pages and tested actual browser enforcement; no privacy/terms wording changed. Inline script and unauthorized network requests were blocked; legitimate form API mock was allowed. Meta CSP cannot enforce frame-ancestors or report-only.
- Pinned all four used GitHub Actions to full commit SHAs resolved from the official repositories. Kept read-only permissions and no credential persistence. Removed duplicate non-gating secret scan, retained the mandatory quality job. Test-only npm advisory scan reported 0 known vulnerabilities; this is not a guarantee of absence of vulnerabilities or a full Python package supply-chain audit.
- Published verified certificate SHA-256 in RU/KK download technical details. APK file, internal version and release unchanged.
- Improved RU/KK homepage principle copy, using existing confirmed functions; completed missing Open Graph and Twitter image alt metadata on six new marketing pages.
- Public search result review confirms terminology clusters around устный счёт / ауызша есептеу (also ойша есептеу), таблица умножения / көбейту кестесі, сравнение чисел / сандарды салыстыру, дроби / жай бөлшектер, уравнения / теңдеулер, текстовые задачи / мәтіндік есептер, англо-русский словарь / ағылшын-орыс сөздігі. This is qualitative relevance, not measured keyword demand. Search Console/Wordstat/Trends volume and ranking data not available. No extra landing pages or unverified claims about classes, offline behavior, curriculum approval or composition-of-number exercises.
- Added expanded offline form tests, diagnostic CSS coverage and local release preflight. No automatic CSS deletion without evidence. A responsive hero preload is being compared experimentally, not included in production HTML without justified results.
- First post-CSP local Lighthouse run reported SEO 92 due to robots.txt fetch/audit; production root robots was independently verified. The lab root is now seeded with the previously verified directives to reproduce the hosting environment. Do not weaken policy merely for a synthetic score.
- P0 items, branch administration, educator page, legal wording, APK rebuild and publishing script changes remain deferred. Main unchanged.

### CSS coverage and cleanup
Chromium observed rule-range coverage: site.css 86.0%, support.css 89.9%, v2.css 90.7% (character-range fraction, not proof of unused CSS). Removed only the obsolete mobile disclosure navigation, desktop-only legacy nav link and old footer-brand rule: 1,377 characters. No references to these classes in the 23 pages or runtime JS; generic design-system utilities retained. Generated CSS and source module kept in lockstep. Centralized four runtime asset cache IDs and added content-version validation to the local preflight.

### Measured performance decision
The six alternating mobile lab runs produced median LCP 3155.78 ms (baseline) vs 3153.30 ms (responsive preload), both Performance 93. Improvement 2.48 ms is insignificant; no preload added. Existing high-priority, discoverable responsive hero retained. LCP experiment remains an optional manual CI diagnostic, not a mandatory six-run cost on every update. No claim of field Core Web Vitals improvement.

Lighthouse's robots audit reports a protocol CSP violation from Network.loadNetworkResource, including when the lab root serves the known valid robots directives. Raw local SEO 92 is reported honestly; the published root robots file independently returned HTTP 200 with the expected sitemap. No production policy relaxation or project-level fake robots file just to raise a lab score. Other SEO checks and indexability remain intact.
