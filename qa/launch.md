# Stage 6 · Local release checks

The site passed the local checks below. The owner controls deployment. Verify the live address and headers after each release.

## Results

- 41 Node tests passed. Coverage includes parsing, DNS failures, MX, SPF, DKIM, DMARC, scoring, report contents and the static publish directory.
- Edge 159 and Chrome 159 passed the intercepted browser scenarios. Only synthetic inputs and simulated DNS answers were used. The browser tests apply the local Pages headers to intercepted responses. No web server is required.
- The address parser formerly treated some dotted mailbox names containing #, / or ? as website hosts. Regression tests verify extraction, the typed and pasted input paths and the request destinations.
- Keyboard navigation covered validation, submission, result focus, copying, retry and access to expanded record text. The scrollable technical record is now focusable and has a check-specific name. The live status includes the rating and headline.
- axe-core 4.14.1 reported no automated violations for the tested WCAG 2.2 A/AA rules on the initial page, results, expanded mobile results and lookup failure. Gradient contrast required a separate calculation. The lowest measured hero text contrast was 6.33 to 1 and the input outline measured 3.76 to 1 against the darker gradient endpoint.
- No document overflow at widths of 320, 375, 768, 1024 and 1440 CSS pixels. Offline checks also cover the fixed contact URL, browser storage, simulated clipboard rejection, technical details and untrusted text. The local Edge print smoke test uses synthetic records.
- These checks do not certify WCAG compliance. Physical devices, assistive technology, non-Chromium engines and production DNS behaviour remain unverified.

## Approved Design B follow-up

The central form link is fixed to the product identifier, with no checker input or result data. The checker remains a static site with its existing no-submission CSP. Confirm the real central form independently before publishing. Branding uses the supplied local Poppins fonts, exact logo assets, cropped ring motif and dark hero. The checker remains fully functional and always free. Focused Design B verification (2027-01-02): 49 Node tests passed; Chromium 158 and axe-core 4.14.1 offline browser suite passed with no automated violations on initial, result, mobile expanded, failed lookup or help views (manual contrast review still required). Calculated hero copy contrast 8.05:1, white card text 5.66:1, input border 4.14:1. Desktop 1440 and mobile 375 screenshots reviewed; widths 320, 375, 768, 1024 and 1440 had no document overflow. Both local font weights loaded. All DNS and contact traffic intercepted; no live enquiry or lookup submitted.

## Repeat locally

Run from the repository root with Node 24, Edge and Chrome installed. Keep all test-only dependencies under the ignored .local directory. The installation step needs package registry access only if the tools are missing.

```powershell
New-Item -ItemType Directory -Force .local/temp | Out-Null
$env:TEMP = (Resolve-Path .local/temp).Path
$env:TMP = $env:TEMP
$env:TMPDIR = $env:TEMP
$env:npm_config_cache = Join-Path $PWD '.local/npm-cache'
$env:npm_config_prefix = Join-Path $PWD '.local/npm-prefix'
npm install --prefix .local/preview --ignore-scripts --no-audit --no-fund playwright-core@1.66.1 axe-core@4.14.1
node --test
node qa/browser.cjs
node qa/browser.cjs chrome
```

## Before public announcement

1. Check keyboard navigation with a screen reader and test a physical phone, including the manual copy fallback and print preview. Check a non-Chromium browser.
2. At owner deployment, publish only public/ including _headers. Leave analytics and automatic deploys off.
3. On the intended HTTPS hostname, confirm the certificate, response headers, static assets and browser console. Check that no extra scripts or tracking requests were introduced by hosting.
4. Manually try example.com and confirm the browser reaches Cloudflare DNS directly. Verify the result and technical appendix, retry after a lost connection, and confirm the fixed contact link carries no result data.
5. Check the production page has no preview label.
