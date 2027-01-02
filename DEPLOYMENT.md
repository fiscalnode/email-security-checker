# FiscalNode email checker · Cloudflare Pages

**Target** — https://emailcheck.fiscalnode.co.uk

**Suggested project name** — fiscalnode-emailcheck, subject to availability

**Upload folder** — [public/](public/) only, with index.html at the site root

The owner controls publication. Preparing the folder, running the local checks and pushing to GitHub do not deploy anything. For updates to fiscalnode-emailcheck, use Create deployment → Production and upload the verified release ZIP. Keep the existing custom domain attached. No server code, credentials, environment variables, build command or separate package are needed. The product-specific contact links require the central FiscalNode form at https://fiscalnode.co.uk/contact?product=email-checker#enquiry. Confirm that it renders with the product preselected, supports validation and secured delivery, and is ready before publishing this checker update.

## 1. Check the release locally

From the repository root, run the [local test instructions](qa/launch.md). With the QA tools installed, use these commands in PowerShell.

```powershell
$env:TEMP = (Resolve-Path .local/temp).Path
$env:TMP = $env:TEMP
$env:TMPDIR = $env:TEMP
node --test
node qa/browser.cjs
node qa/browser.cjs chrome
node qa/pages.cjs
```

Check that each command succeeds. The last command checks the public folder against the current Git revision and writes the byte counts and SHA-256 hashes to `.local/release/manifest.json`. Keep the exact verified files for upload. The manifest stays outside the published folder.

## 2. Owner publication

1. In the [Cloudflare dashboard](https://dash.cloudflare.com/), select the account managing fiscalnode.co.uk. Check Workers & Pages for an existing project or custom domain and the DNS dashboard for records at emailcheck. If an existing service is attached, identify its owner and purpose before making any change.
2. Use [Pages Direct Upload](https://developers.cloudflare.com/pages/get-started/direct-upload/) for manual releases. A Direct Upload project cannot be converted to Git integration later. Automatic Git deployments would require a new project. If a suitable project already exists, review its deployment settings before creating another.
3. For a new project, open Workers & Pages → Create application → Pages → drag and drop. Use the suggested name if available. Drop **only the public folder**. Confirm that index.html, 404.html, robots.txt, sitemap.xml, _headers, the stylesheet, approved brand assets (SVG and PNG), local Poppins WOFF2 fonts and licence, and seven JavaScript files are included. Leave analytics, script injection and automatic deployments off.
4. Deploying makes the site publicly reachable on the assigned pages.dev address. Record the actual project name, assigned hostname, production deployment ID and Git revision privately in .local/release/. Check the assigned address before attaching the custom domain. Pause if the site, styles or scripts fail to load.
5. In the project, open [Custom domains](https://developers.cloudflare.com/pages/configuration/custom-domains/) → Set up a custom domain. Enter **emailcheck.fiscalnode.co.uk**. Associate it through Pages first. Review the proposed CNAME for emailcheck against the actual Pages address. With a Cloudflare-managed zone the dashboard can create it on confirmation. Stop if it proposes replacing an existing route or changing anything outside this hostname. Leave the apex, nameservers and email records unchanged.
6. Wait for the domain to become active and for HTTPS to work.

## 3. Verify the published release

Run `node qa/pages.cjs --live` from the same checkout after the hostname is active. This performs read-only HTTPS requests to the fixed target, without redirects or domain searches. It compares the response status, content type, [security headers](https://developers.cloudflare.com/pages/configuration/headers/) and exact asset bytes. The homepage no longer uses mail links or email obfuscation directives; expected contents must match exactly. Cloudflare consumes _headers as configuration. The verifier does not fetch it as a web page. If it reports a difference, check the uploaded revision, response transformations and cache before proceeding.

Complete the [manual launch checklist](qa/launch.md). In particular, check a physical phone, a non-Chromium browser and a screen reader. Try example.com and verify that the browser talks directly to Cloudflare DNS. Confirm that neither the page address nor the enquiry link contains the checked domain. Inspect print and copy output. Confirm the live heading reads EMAIL SECURITY CHECKER.

## 4. Recovery

If the first deployment fails on pages.dev, leave the custom domain unattached. If the first custom-domain activation fails, review the saved pre-change state with the owner before reversing only the new association and its DNS change. A first deployment has no earlier production release to restore.

For a later release, retain the previous working production deployment. In Deployments, use its actions menu to [roll back to that deployment](https://developers.cloudflare.com/pages/configuration/rollbacks/). Preview deployments are ineligible. Repeat the live checks against the restored revision. No Git history rewrite is needed.
