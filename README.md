# ENOT

Official static website of the Enot educational app series (GitHub Pages, https://enot.kids/).

- СчётЕнот — mathematical trainer
- ЗадачЕнот — mathematical problem solving
- СпикЕнот — dictionary and translator

## Copyright and usage

This repository is public for transparency; it is not open-source licensed. See [COPYRIGHT.md](COPYRIGHT.md) for the rights notice and third-party license exceptions.

## Maintenance

The published HTML is static. No runtime build framework is required.

- Shared support form master markup: `index.html` (RU), `kk/index.html` (KK), `en/privacy/index.html` (EN).
- After changing a master form or support CSS/JS, run `python tools/sync_support.py --write` to synchronize the form and content-hashed support asset URLs; app-specific defaults are preserved.
- Run `python tools/check_site.py` to validate local links/assets, metadata, sitemap, language reciprocity, JSON-LD, IDs and cache-version consistency.
- Run `node --check assets/js/support.js` to validate JS syntax.
- The six CSS source modules have been reconstructed from the published CSS in `tools/css-src/`, in the original cascade order (the final legal module includes the historical late overrides). `python tools/build-css.py` verifies byte-for-byte reproduction; `--write` builds and updates versioned references. Keep `v2.css` and `support.css` scoped separately; do not blindly delete selectors.
- Never commit secret credentials. The Web3Forms public form ID is not a server secret. Do not test using real personal data or send test mail without permission.
- A release must be reviewed before merging to main. Verify external links, actual APK signature/version, live HTTP headers and browser performance separately.

- Responsive image variants: `python -m pip install Pillow==13.0.0`, then `python tools/prepare_images.py --write` when updating originals. Regenerate the image manifest intentionally; `python tools/check_images.py` checks committed bytes. Keep full-resolution originals for high-DPI displays.

- One-command local preflight: `python tools/prepare_release.py` (read-only). Use `--write` to regenerate CSS/form and update their cache references, followed by static QA. No automatic push/deployment. Existing Windows publishing script is maintained outside this repository; integration still needs verification before release.
- Browser smoke now tests malformed/error API responses, retries, duplicate submissions, pending dialog closure, timeout, keyboard navigation and actual CSP enforcement without sending mail. CSS coverage is diagnostic and does not authorize automatic deletion.

- Runtime CSS/JS cache URLs are now checked against actual Git blob IDs by `tools/cache_versions.py`. The release preflight `--write` updates all four assets consistently; normal preflight rejects stale versions. These IDs are only cache identifiers, not security hashes.

- The optional Lighthouse preload experiment can be selected on manual workflow dispatch. It is disabled for routine CI to avoid six redundant lab runs. The raw SEO score may show a robots diagnostic caused by restrictive CSP in Chromium's devtools fetch; verify the actual root robots separately rather than weakening CSP for a score.
