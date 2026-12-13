# Security notes

## Authentication

- Passwords are bcrypt hashed. Signup always assigns VIEWER; roles are server-enforced.
- Email verification and password reset tokens are random 32-byte values, stored only as SHA-256 hashes, expire after 30 minutes and are single-use.
- SMTP delivery uses TLS/STARTTLS and configured credentials. Missing SMTP is reported honestly; no token is exposed through public APIs.
- Staff may verify identity after checking a real ID document; this action requires SUPER_ADMIN password confirmation and is audited.
- STUDENT role requires verified email plus exactly one matching admission record.
- Sessions are database-backed, HttpOnly, SameSite=Strict and Secure in production. Password reset revokes all sessions.

## Payments

- Settlement locks the invoice row within a PostgreSQL transaction. Duplicate requests return 409.
- UPI requires a real 12-digit UTR. No fabricated references are generated. UTR uniqueness is enforced.
- Public admissions are always Pending. Seats/beds are Reserved for 30 minutes, then released.
- Refunds only record a manual refund performed outside this app; no bank transfer is initiated.

## Privacy

- Public catalog excludes student/payment records.
- VIEWER sees no student records. STUDENT sees only own records. CO_ADMIN receives masked ID proof; SUPER_ADMIN receives full data only when authorized.
- Receipt endpoint uses the same masking policy as state endpoint.
- Photo uploads accept PNG/JPEG data URLs under 300 KB. Do not collect unnecessary ID proof data; review retention requirements with the academy.

## Deployment

Use HTTPS, a strong NEXTAUTH_SECRET, restricted database credentials after schema setup, regular backups and restore drills. Configure SMTP and Google OAuth credentials through environment variables. Never commit `.env` or share real credentials in issues/screenshots.

This is not a penetration test or legal certification. Real OAuth, email provider, production hosting and live payment verification require client-owned credentials and a staging acceptance test.
