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
