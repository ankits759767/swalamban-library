# Changes in this version

## Branding and look
- Renamed to **Swalamban Physical Academy** everywhere (pages, receipts, ID cards, QR labels, file names, documents).
- New original logo in Indian Army colours (olive green, gold star, khaki chevrons) and favicon.
- Whole site now has a light pink background with olive-green buttons and accents.
- Fixed unreadable white-on-white text on computers using a dark operating-system theme.
- Removed technical wording from every screen (sign-in, loading screen, header, error messages).

## Safer for real customers
- Public admission can no longer mark itself **Paid**. It is always saved as Pending and staff confirm it. The form can capture the UPI transaction ID.
- Seats, beds and prices are checked on the server, so two people cannot take the same seat.
- The public payment QR now pays the UPI ID saved in Payment Settings (it was fixed to a sample ID before).
- Removed made-up address, phone, GSTIN, website, bank and gateway values, and unproven facility claims (Wi-Fi speed, CCTV, 24x7).
- Removed the pre-filled sample ID number and stock photos from the admission form, and the "Razorpay" option that was not connected to anything.
- Sign-in limits were too strict for a shared Wi-Fi (5 sign-ins per 15 minutes for the whole building). They are now per person and much higher, and the public admission form is limited to 20 per hour per address.
- Receipt, invoice and period labels follow today's date instead of 2025.

## Setup
- A fresh install has no sample students or payments (`SEED_DEMO_DATA="true"` brings them back for demos).
- Google sign-in: a clear greyed-out button instead of Google's "client_id" error page when keys are missing; `npm run setup` can store the Google keys.
- Databases from older versions are cleaned automatically at start-up (old sample name and placeholders replaced; anything you typed yourself is kept).
- New `/privacy` page, `robots.txt`, rewritten README, SECURITY.md and docs/OPERATIONS.md.

Existing users will be signed out once because the session cookie was renamed.
