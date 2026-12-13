# Security Audit — Swalamban Library

## Authentication
- NextAuth.js with Google OAuth + credentials provider
- CSRF protection on all state-changing endpoints
- Session cookies: Secure, HttpOnly, SameSite=Lax
- RBAC: SUPER_ADMIN, CO_ADMIN, STUDENT roles

## Authorization
- `requireRole()` middleware on all API routes
- Object-level authorization (IDOR prevention) on receipts and payments
- Students can only access their own data

## Data Protection
- PII masking in public APIs
- Photo URL sanitization
- Audit log on all mutations (immutable append-only)
- Password hashing with bcrypt

## Payment Security
- UTR reference uniqueness check
- Amount validation (₹1–₹1,00,000)
- Receipt/invoice numbering with year prefix
- Manual UPI settlement verification workflow