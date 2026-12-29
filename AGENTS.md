Instructions for AI coding agents working on FiscalNode: Email Security Checker. Read this file in full before making any change.
1. Honest results. Never exaggerate a problem to win work. Say when something is unknown.
2. Plain English first. A business owner should understand the result without knowing what DNS is. Technical detail is available but tucked away.
3. No sign-up wall. The full result is free and shown without asking for an email address.
4. Close to zero running cost.

## Standing permission

Proceed without asking again for free, reversible work within the owner's requested scope. This includes testing, documentation, GitHub commits and pushes, and tested releases to the existing Cloudflare Pages project when publishing is part of the task. A single request covers all routine steps needed to finish and verify it.

Ask only for unapproved costs (including potential usage charges), destructive or irreversible actions, sensitive security or privacy changes, or confirmation required by a higher-priority rule. Explain the specific reason and reuse existing approval whenever allowed. Continue any independent work while waiting.

Respect the project scope, privacy rules and any active development freeze. Development is paused until the owner resumes it.

## Scope

First version
- Check MX, SPF, DKIM and DMARC for one domain at a time
- An overall result, with a plain explanation and next step for each check
- A copyable or printable report
- A clear, low-pressure link to FiscalNode for help
Later, if the owner asks
- MTA-STS, TLS reporting and BIMI
- Provider-specific fix guides, beginning with Microsoft 365
- Analysis of pasted email headers, processed entirely in the browser
Out of scope
- Changing anyone's DNS
- Sending email, connecting to mail servers or testing mailboxes
- Scanning lists of domains, or collecting contacts for sales outreach
- Storing results or publishing league tables of insecure businesses
- Use the Cloudflare JSON endpoint: GET https://cloudflare-dns.com/dns-query with name and type parameters and the header accept: application/dns-json.
- Keep lookups behind one interface, so the provider can be replaced.
- The JSON format has no formal standard. Validate every response and expect differences between providers.
- Handle TXT values returned in quotes or as several quoted strings. Join split strings without adding spaces.
- Separate these cases. They mean different things to the user: 
  - Domain does not exist (NXDOMAIN)
  - Domain exists but has no such record
  - The lookup failed (SERVFAIL, timeout or blocked)
- A failed lookup is never a failed check. Show "We couldn't check this" and offer a retry.
- Set timeouts, limit parallel lookups and cache repeats in memory for the visit.
- Accept a domain, web address or email address, and extract the domain in the browser.
- Discard the part of an email address before the @. Never send or display it.
- Remove www. only from a pasted web address, and show which domain is being checked.
- Support international domains by converting them to Punycode.
- Reject IP addresses, single-label names and invalid domains with a helpful message.
Implement from the standards, not from blog posts: SPF is RFC 7208, DKIM is RFC 6376, and DMARC is RFC 9989, which replaced RFC 7489 in May 2026.

Every check returns one of: good, improve, problem, unknown, not applicable.
- Detect whether the domain accepts email, and recognise common providers.
- Recognise a null MX (0 .) as a deliberate "does not accept email".
- A domain without MX can still be spoofed, so still check SPF and DMARC.
- Exactly one TXT record must begin v=spf1. More than one is a problem.
- Follow include and redirect, detect loops, and count the mechanisms that need a DNS lookup. More than 10 is an error under the standard.
- Report more than two lookups that return nothing.
- +all is a problem. ?all, or no ending rule at all, is improve.
- Do not mark ~all as a failure. It is a normal choice alongside enforced DMARC.
- Mark records that use macros as unknown if they cannot be evaluated fully.
- A selector is needed to find a DKIM key, and DNS cannot list them. "Not found" does not mean "not set up". Return unknown, never problem, when no known selector matches.
- Try a short list of common provider selectors, and let the user enter their own.
- Microsoft 365 uses selector1 and selector2. Accept CNAME targets ending in either onmicrosoft.com or dkim.mail.microsoft.
- With Microsoft 365, only one selector is active at a time. The other having no key yet is not a fault by itself.
- Never construct or suggest a Microsoft 365 CNAME target. Tell the user to copy the exact values from their own tenant.
- A published key shows that DKIM is available, not that email is being signed. Say so.
- An empty p= means the key has been revoked. Flag RSA keys under 1024 bits as a problem and 1024-bit keys as improve.
- Look up _dmarc.<domain>. If nothing is found, follow the DNS Tree Walk in RFC 9989 to find the policy that applies. Do not use a Public Suffix List instead.
- More than one DMARC record at the same name is a problem.
- p=none monitors but does not block. Mark it improve, not good.
- p=quarantine and p=reject are enforcement.
- Support the np, psd and t tags. Account for t=y when describing how strongly the policy is applied.
- pct, rf and ri were removed in RFC 9989. Older receivers may still use them, so describe them as outdated rather than broken.
- Show whether reports are requested through rua.
- Never tell a user to jump straight to p=reject. It can block their genuine email. Advise finding all legitimate senders and reviewing reports first.
- Lead with the answer to "Can someone easily pretend to be us?"
- DMARC enforcement carries the most weight.
- unknown never lowers the result. Show it as something to confirm.
- Keep the scoring in one documented module, with the reason for every outcome.
- Never say a domain is "secure", "safe" or "fully protected". These checks do not stop lookalike domains or hacked mailboxes.
- Give each result three parts: what we found, why it matters and what to do next.
- Explain each abbreviation the first time it appears.
- Use calm wording. No countdowns, scare tactics or invented statistics.
- Do not say or imply that the business has been hacked.
- Provide the raw record under "Technical details".
- Do not generate a ready-to-paste SPF or DMARC record unless every sender has been confirmed. A wrong record can stop email being delivered.
- State the date and time of the check, and that DNS changes can take time to appear.
Example:
Your domain is being monitored, but not protected. You have a DMARC policy, but it tells other email systems to take no action when someone sends fake email in your name. The next step is to confirm which services send email for you, then tighten the policy in stages.
- Do not store the domains people check, on a server or in analytics.
- Lookups go directly from the visitor's browser to the DNS provider. Say this beside the form, name the provider and link to its privacy policy. Do not claim that the domain never leaves the browser.
- Do not put the checked domain in the page address or in the contact link. If the user wants to send their result to FiscalNode, make it a clear, separate choice.
- Treat DNS records as untrusted input. Anyone can put HTML or script in a TXT record. Insert them as text only, never as HTML, and limit their length.
- Set a strict Content Security Policy that allows only the app's own files and the DNS provider.
- No third-party scripts, trackers or advert tags.
Commit and push every major change. A major change is any of:
- A feature, or a self-contained part of one, that works
- A bug fix
- A change to check rules, scoring or advice wording
- A dependency or configuration change
- A refactor that touches several files
Rules:
- One logical change per commit. Do not mix unrelated work.
- Run the tests first. Do not commit broken code to main.
- Use the form type: summary, with feat, fix, refactor, docs, test, chore or security. Example: fix: join split TXT records without spaces.
- Write every commit as if it is already public. Never commit secrets or customer details.
- Never force-push, rewrite shared history or delete a branch without approval.
- Before the repository goes public, scan its full history for secrets and get the owner's approval.
Build a package when requested or needed for an in-scope deployment.
- Name it emailchecker_upgrade.zip, and overwrite that file on each rebuild.
- Make it cumulative: it must bring any earlier version fully up to date.
- Make it flat: files sit at the root of the zip, with no wrapper folder.
- Exclude secrets, .git, local configuration and test data.
- Pushing to GitHub does not deploy. Use manual Cloudflare Pages uploads for releases.
Fill these in when the project is first set up, and keep them correct.
Use saved DNS responses for automated tests, so they do not depend on live domains. Use reserved names such as example.com in examples. Never use a real business as an example of poor security.

Always cover:
- No records, one record and duplicate records for SPF and DMARC
- SPF at exactly 10 and 11 lookups, nested includes, redirects and loops
- Split, quoted, mixed-case and malformed TXT records
- DKIM found, revoked, weak and not found
- Both Microsoft 365 CNAME formats
- DMARC inherited by a subdomain, and domains under .co.uk
- DMARC records with old tags, new tags and both
- Domains that do not send or receive email
- NXDOMAIN, SERVFAIL, timeouts and no internet connection
- HTML and script inside a TXT record
- Email addresses, web addresses and international domains as input
1. Read this file and the code you are about to change.
2. Explain any problem you find before proposing the fix.
3. Check the relevant standard before changing a check rule.
4. Make the smallest change that solves the task.
5. Add or update tests, then run them.
6. Update the documentation, including this file if a rule or decision changed.
7. Commit and push, following section 8.
8. Report what changed, what was tested and what was not.

## Completion checklist

- [ ] It works, and the tests pass
- [ ] Unknown and failed lookups are never shown as problems
- [ ] A non-technical reader can follow the result and next step
- [ ] DNS content is only ever displayed as text
- [ ] No checked domain is stored, logged or sent to FiscalNode
- [ ] It is keyboard accessible, does not rely on colour alone and works on a phone
- [ ] Documentation is up to date
- [ ] Changes are committed and pushed to GitHub

## Agreed project setup

Match the FiscalNode homepage. Offer a free public check and optional help with fixes and ongoing IT support through the main contact page. Never gate results.
Target Cloudflare Pages at emailcheck.fiscalnode.co.uk. Publish only public/ after testing. Keep automatic deployment disabled.
Stage 4 uses the ordered impersonation ratings in public/assessment.js, documented in README.md. Keep delivery advice separate and list unknown checks without penalty.
Open public/index.html to preview. Run node --test with Node 24 before committing.

## Local file boundaries

Keep project files inside this repository. Use .local/ for machine-specific tooling, generated samples, screenshots, logs, caches and temporary work. Keep it out of Git and public/. Do not use other project folders, shared temp folders or cloud storage as work areas. Set process-local TEMP, TMP and tool cache paths under .local/ when running preview tools. Never change global settings for this.
