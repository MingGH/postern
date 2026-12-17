# Security policy

Waxwing handles file keys and passphrases entirely in the browser. If you
believe you have found a vulnerability, thank you for taking it seriously.

## How to report

Use **GitHub Security → “Report a vulnerability”** on the public repository
for a private report. Please do not open a public issue, discussion or pull
request for an unpatched vulnerability.

Include, as far as you can:

- affected version or commit and browser/OS;
- a minimal reproduction or proof of concept (use generated test keys —
  never send real secrets or personal files);
- the impact you believe it has, and any suggested fix;
- whether you plan to publish your research and on what timeline.

The maintainers will acknowledge a report as soon as practical and coordinate
disclosure. This is a small volunteer project; no response SLA is promised.

## In scope

- The browser crypto pipeline: key handling, `src/lib/crypto.ts`,
  `src/workers/crypto.worker.ts`, and the Worker message protocol.
- Identity/passphrase UI flows that could cause key loss, wrong recipient
  encryption, silent downgrade, or leakage to the page/network.
- The static-site configuration in `public/_headers` (CSP etc.).
- Supply-chain or dependency issues with a realistic path in this app.

Known limitations and non-goals are listed in
[docs/crypto.md](docs/crypto.md) §8 and the README: age does not hide file
metadata, a compromised browser/OS is out of scope, no recovery is possible
after key loss, and this project has not had an independent audit. “Not
constant-time” issues in pure-JavaScript code need a concrete attack path to
be considered in scope.

## What not to include

Never include real passphrases, identity keys, private documents or other
sensitive data in a report. Create a fresh test identity in the app and share
that instead.

## Dependencies

The production cryptography is delegated to the audited
[`age-encryption`](https://github.com/FiloSottile/typage) library and the
noble cryptography packages; Waxwing does not implement a cipher or the age
file-format serializer itself. The exact dependency versions are pinned in
`pnpm-lock.yaml`. Changes to the crypto code should be reviewed by someone
comfortable with the protocol and accompanied by tests.
