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

## Not changed without evidence
- Existing CSS cascade and original images: source modules are absent; binary conversion and unused CSS deletion require browser coverage and visual regression checks.
- No CAPTCHA/new service without confirming provider settings, privacy implications, and actual spam need.
- No robots.txt at /enot/ pretending to control the host root.
- No invented app availability, ratings, or search-volume claims.
- No change to main or deployment settings.

## Release gates
Run static validation, JavaScript syntax and browser smoke tests. Confirm accessibility and layout at mobile/tablet/desktop sizes; verify live headers, Lighthouse, Search Console, Web3Forms settings, legal data-processing obligations, APK binary signature/version and external links. The draft PR is not deployment approval.
