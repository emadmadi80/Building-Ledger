Building Ledger — GitHub Pages package
Application version: 2026.12.12-01
Package prepared: 2026-12-12

GitHub Pages:
1. Extract this ZIP.
2. Upload the CONTENTS of this folder to the repository root.
3. Keep index.html, manifest.webmanifest, sw.js, styles.css, JavaScript files, vendor/, and images in the same root structure.
4. Do not upload the ZIP itself as the website root.
5. Open the GitHub Pages URL and refresh once after deployment.

Apps Script:
- The current source is in apps-script/Code.gs.
- Upload/copy Code.gs into a separate Google Apps Script project.
- Set Script property SCRIPT_AUTH_TOKEN.
- Deploy as Web app and use the /exec URL in Building Ledger.
- Run installArchiveTrigger() once from the Apps Script editor to install the daily archive trigger.
- Do not publish secrets or the value of SCRIPT_AUTH_TOKEN in GitHub.

This package contains no user data, OAuth client secret, or Apps Script token.
