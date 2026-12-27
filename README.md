# FiscalNode Email Security Checker

Free browser-based lookup preview for emailcheck.fiscalnode.co.uk. Open [public/index.html](public/index.html) in a browser. No build, dependencies or account required.

The preview retrieves mail exchange (MX) and text (TXT) records only. It does not evaluate authentication, score domains or generate reports. A record count alone is not a security assessment.

## Development

Run `node --test` with Node 24. The tests use fixed responses and make no network requests. For a manual check enter example.com, expand Technical details and retry a failed request after restoring connectivity.

The browser sends the extracted domain to [Cloudflare](https://developers.cloudflare.com/1.1.1.1/privacy/public-dns-resolver/). Results stay in page memory until a reload. Failed lookups are not cached. The contact link carries no search information.

## Hosting plan

The owner controls deployment. For [Cloudflare Pages](https://developers.cloudflare.com/pages/framework-guides/deploy-anything/) use only the contents of public/ including _headers. No build step is required. Keep automatic Git deployments off. Associate emailcheck.fiscalnode.co.uk through [Custom domains](https://developers.cloudflare.com/pages/configuration/custom-domains/) before configuring any required DNS record. Verify the response headers and browser lookup on the hosted site before announcing it.
