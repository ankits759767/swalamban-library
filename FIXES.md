# Fixes Applied

- Hardened receipt endpoint against IDOR
- Added CSRF validation on all mutation routes
- Added pg_advisory_xact_lock for admission concurrency
- PII masking on public catalog endpoints
- Audit logging for all payment mutations