# Fix report

## Scope

Corrected source from `ankits759767/swalamban-library`, commit `72362640837b8dbcdcc28c5a83dde6c3f194b6f6`. The original repository was not modified or pushed.

## Findings addressed

| ID | Issue | Fix |
|---|---|---|
| F01 | Concurrent settlement | Row lock inside PostgreSQL transaction; duplicate status/UTR checks; one audit entry |
| F02 | Email-only student access | SMTP verification tokens, password reset, staff identity verification, verified-email role linking |
| F03 | Permanent unpaid seat holds | 30-minute Pending reservations; automatic expiry; staff cancellation; duplicate email/mobile rejection |
| F04 | Misleading gateway claims | Manual UPI/refund copy; gateway key UI removed; no false auto-reconciliation claims |
| F05 | Fake UTR / numbering | Real 12-digit UTR required; no sample autofill; unique UTR; ID-based invoice/receipt numbering |
| F06 | ID masking inconsistency | Shared masking in state/receipt; photo MIME/size validation; privacy documentation |
| F07 | Lint / tests | React effect fixes, Next Image, regression tests and CI workflow |
| F08 | Deployment structure | Root-level source, corrected README, env template, dependency overrides, ZIP packaging |
| F09 | Login-first public site | Public landing default; /login, /admission, /dashboard and sitemap |
| F10 | Manual-only QR claims | ZXing camera scanner plus explicit manual entry fallback; honest notification copy |

## External configuration still required

Real SMTP credentials, Google OAuth credentials, UPI account details, HTTPS/domain, production database and backup restore verification are client-specific. No real payment or external email delivery is claimed to have been tested. The regression suite uses a local SMTP capture server and synthetic data.

## Verification commands

- `npm ci`
- `npm audit`
- `npx next typegen`
- `npm exec tsc -- --noEmit --pretty false`
- `npm run lint`
- `npm run build`
- `npm test`

The ZIP contains source, package lock, tests, CI, setup documentation and the original public assets. It excludes secrets, node_modules, build output and test artifacts.
