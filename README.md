# ENOT

Official static website of the Enot educational app series (GitHub Pages, /enot/).

- СчётЕнот — mathematical trainer
- ЗадачЕнот — mathematical problem solving
- СпикЕнот — dictionary and translator

## Maintenance

The published HTML is static. No runtime build framework is required.

- Shared support form master markup: `index.html` (RU), `kk/index.html` (KK), `en/privacy/index.html` (EN).
- After changing a master form or support CSS/JS, run `python tools/sync_support.py --write` to synchronize the form and content-hashed support asset URLs; app-specific defaults are preserved.
- Run `python tools/check_site.py` to validate local links/assets, metadata, sitemap, language reciprocity, JSON-LD, IDs and cache-version consistency.
- Run `node --check assets/js/support.js` to validate JS syntax.
- The CSS modules mentioned in the historical generated CSS header are not present in this repository. Until the original build inputs are restored, keep existing cascade order and verify changes visually. Do not blindly remove selectors.
- Never commit secret credentials. The Web3Forms public form ID is not a server secret. Do not test using real personal data or send test mail without permission.
- A release must be reviewed before merging to main. Verify external links, actual APK signature/version, live HTTP headers and browser performance separately.
