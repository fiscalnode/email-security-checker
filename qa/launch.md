# Stage 6 · Local release checks

The static preview passed the local checks below. The owner controls deployment. The production address and its actual headers have not been verified.

## Results

- 41 Node tests passed. Coverage includes parsing, DNS failures, MX, SPF, DKIM, DMARC, scoring, report contents and the static publish directory.
- Edge 159 and Chrome 159 passed the intercepted browser scenarios. Only synthetic inputs and simulated DNS answers were used. The browser tests apply the local Pages headers to intercepted responses. No web server is required.
- The address parser formerly treated some dotted mailbox names containing #, / or ? as website hosts. Regression tests verify extraction, the typed and pasted input paths and the request destinations.
- Keyboard navigation covered validation, submission, result focus, copying, retry and access to expanded record text. The scrollable technical record is now focusable and has a check-specific name. The live status includes the rating and headline.
- axe-core 4.14.1 reported no automated violations for the tested WCAG 2.2 A/AA rules on the initial page, results, expanded mobile results and lookup failure. Gradient contrast required a separate calculation. The lowest measured hero text contrast was 6.33 to 1 and the input outline measured 3.76 to 1 against the darker gradient endpoint.
- No document overflow at widths of 320, 375, 768, 1024 and 1440 CSS pixels. Offline checks also cover the fixed contact URL, browser storage, simulated clipboard rejection, technical details and untrusted text. The local Edge print smoke test uses synthetic records.
- These checks do not certify WCAG compliance. Physical devices, assistive technology, non-Chromium engines and production DNS behaviour remain unverified.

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
2. At owner deployment, publish only public/ including _headers. Leave analytics and automatic deploys off. The page still displays the preview label.
3. On the intended HTTPS hostname, confirm the certificate, response headers, static assets and browser console. Check that no extra scripts or tracking requests were introduced by hosting.
4. Manually try example.com and confirm the browser reaches Cloudflare DNS directly. Verify the result and technical appendix, retry after a lost connection, and confirm the fixed contact link carries no result data.
5. Keep the preview label until the live checks pass and the owner approves public release.
