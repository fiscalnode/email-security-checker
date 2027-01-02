# FiscalNode Email Security Checker

Free browser-based [email security checker](https://emailcheck.fiscalnode.co.uk). Open [public/index.html](public/index.html) in a browser. No build, dependencies or account required.

The checker assesses incoming mail routes and sender rules. It gives an overall impersonation assessment. It generates printable and copyable reports without sending email or testing delivery.

## Overall rating

[The scoring module](public/assessment.js) uses ordered categories. They describe published settings, not a measured probability. The first matching rule wins.

1. **Problem** when a broad sender rule can let outsiders pass or the visible sender policy is broken. An aligned SPF pass can satisfy [DMARC](https://www.rfc-editor.org/rfc/rfc9989#section-4.4) despite an enforcement request.
2. **Improve** when the policy is absent or effectively monitoring only.
3. **Unknown** when the policy could not be established. This is an incomplete assessment.
4. **Improve** when enforcement is active but sender or signing records need review. A revoked key may be retired.
5. **Good** when the policy requests quarantine or rejection with no confirmed sender or signing findings. Actual delivery and signing are unverified.

Unknown and inapplicable checks incur no penalty. Delivery findings are separate. A nonexistent domain or inconclusive domain lookup gets no rating.

## What the results mean

- Mail exchange (MX) checks recognise Microsoft 365 and Google Workspace destinations, [explicit refusal of mail](https://www.rfc-editor.org/rfc/rfc7505#section-3) and [fallback to domain addresses](https://www.rfc-editor.org/rfc/rfc5321#section-5.1). A listed destination does not establish that a server is working.
- [Sender Policy Framework (SPF)](https://www.rfc-editor.org/rfc/rfc7208#section-4.6.4) checks inspect the published rule for the return address. A missing rule is an improvement opportunity. Duplicates, broken links, cycles and unrestricted sending are problems. A soft fail is accepted.
- This is a static review. It follows includes and redirects assuming earlier sender-specific matches miss. The ten-term budget counts repeated terms even when DNS responses are cached. Actual senders may match sooner. Macros and sender-dependent reverse lookups can leave the result unknown.
- Empty address responses are counted separately for IPv4 and IPv6. The warning uses the larger count. The review counts the MX query itself and does not expand every mail host into address queries, so the empty lookup count is a lower bound. It does not simulate an individual receiving server.

- [DomainKeys Identified Mail](https://www.rfc-editor.org/rfc/rfc6376#section-3.6) checks selector1, selector2, google and default, or a single supplied selector. Public key inspection uses Web Crypto for RSA and Ed25519. Unsupported formats and missing selectors stay unknown. [RSA sizing](https://www.rfc-editor.org/rfc/rfc8301#section-3) is assessed per published key. An old revoked key may no longer be used.

- [Domain-based Message Authentication, Reporting and Conformance](https://www.rfc-editor.org/rfc/rfc9989#section-4.10) uses the DNS tree walk, with up to eight queries for the exact domain and its ancestors. The check distinguishes existing and nonexistent names, honours public suffix boundaries and shows the effective action after test mode. Duplicate policies are flagged and ignored during discovery. Reporting destinations are never contacted. A reporting request does not establish that reports arrive.

## Reports

Use **Copy report** for plain text or **Print or save as PDF** for the browser’s print dialog. If clipboard access is unavailable, the checker selects the text for manual copying. The report uses the displayed check time in UTC, with the oldest initial lookup as the reference when results are cached. It includes unresolved findings and separates the overall assessment from individual checks.

**Include technical details** adds the same limited record text shown on screen. It starts unchecked for every lookup. Review raw records before sharing because they may contain reporting addresses. Reports are prepared in browser memory. Only share a copy with someone you choose.

## Development

Run `node --test` with Node 24. The tests use fixed responses and make no network requests. For a manual check enter example.com, expand Technical details and retry a failed request after restoring connectivity.

For ambiguous input containing @, the checker treats the part before it as private. Use an explicit https:// or http:// prefix for web addresses containing @ in the path or query.

The browser sends the extracted domain and related names including DKIM selectors and DMARC parent domains to [Cloudflare](https://developers.cloudflare.com/1.1.1.1/privacy/public-dns-resolver/). Results stay in page memory until a reload. Failed lookups are not cached. The results link to [help with fixes](https://emailcheck.fiscalnode.co.uk/#help). The review quote, ongoing support and contact links open the central FiscalNode contact form with the Email Security Checker product preselected. No email client is required. The links carry only the fixed product identifier and no lookup data or report. The static checker has no form submission endpoint; central form validation, spam controls and delivery are managed by the company website. Test that central form before deploying the branded checker.

The homepage includes the four record explanations and common questions in HTML. The canonical link, social previews and sitemap use the public hostname. Only the homepage appears in the sitemap. Keep the public msvalidate.01 meta tag in the homepage head for Bing Webmaster Tools ownership checks. It runs no scripts. When deploying a fork, replace it with your own verification tag or remove it. Missing paths return a 404 page. There are no tracking scripts or saved results pages.

## Launch checks

See [the Stage 6 results and release checklist](qa/launch.md). Run `node qa/browser.cjs` and `node qa/browser.cjs chrome` for offline browser checks with the local test tools installed. The site itself has no dependency on the test tools.

## Hosting plan

See [the owner deployment guide](DEPLOYMENT.md) for the upload procedure, local file inventory, hosted verification and rollback.

The owner controls deployment. For [Cloudflare Pages](https://developers.cloudflare.com/pages/framework-guides/deploy-anything/) use only the contents of public/ including _headers. No build step is required. Keep automatic Git deployments off. Associate emailcheck.fiscalnode.co.uk through [Custom domains](https://developers.cloudflare.com/pages/configuration/custom-domains/) before configuring any required DNS record. Verify the response headers and browser lookup on the hosted site before announcing it.
