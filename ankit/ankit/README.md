# Swalamban Physical Academy — Library & Hostel Management

Website and admin software for the academy: public website, online admission with UPI QR payment,
study seats and shifts, hostel rooms and beds, fee receipts, attendance by QR, and a student portal.

Built with Next.js, PostgreSQL, Tailwind CSS. Sign in with email and password, or with Google.

---

## 1. Run it on your computer (Windows, PowerShell)

You need **Node.js 20.9 or newer** and **PostgreSQL** installed. Keep the folder outside OneDrive (for example `C:\projects`).

```powershell
cd C:\projects\library-hostel-system-v2
npm install
npm run setup     # 3 questions: PostgreSQL password, your email, a new admin password
npm run dev       # open http://localhost:3000
```

Sign in with the email and admin password you gave in `npm run setup`.
Forgot the admin password? Run `npm run setup` again.

## 2. First-time checklist for the owner

Do these once after the first sign-in (all are in the admin dashboard):

1. **Payment Settings** — enter your own **UPI ID**, account name, address and phone.
   Until you do, the app shows `set-your-upi@bank` and no real payment QR can be paid.
   The website footer and receipts show only the details you enter here.
2. **Seats & Shifts** — the app starts with a sample layout (3 halls, 36 seats, 5 shifts, a few hostel rooms).
   Change names, timings and prices, or delete what you do not need.
3. **Users** (Super Admin only) — promote staff to Co-Admin. People who sign up start as Viewer (view only).
4. **Confirming admissions** — when someone submits the online admission form, their fee is saved as
   **Pending**. Check the money in your UPI app (the form can capture the 12-digit transaction ID) and
   then mark the payment **Paid** in Fees. Nobody can mark their own fee as paid.

## 3. Roles

| Role | What they can do |
|---|---|
| Super Admin | Everything, including payment settings and changing roles |
| Co-Admin | Daily work: seats, fees, hostel, attendance. Cannot delete halls or rooms, change payment settings, or change roles |
| Viewer | View only (default for new sign-ups) |
| Student | Own ID card, fees and attendance |

There are no demo accounts. Only a Super Admin can change roles, and every change is recorded in the activity history.

## 4. Turn on Google sign-in

Google sign-in needs a **Client ID** and **Client Secret** that only the academy's Google account can create.
Until they are added, the Google button is greyed out and email sign-in keeps working.

1. Open <https://console.cloud.google.com/> and create a project (for example "Swalamban Academy").
2. **APIs & Services → OAuth consent screen**: choose **External**, enter the app name
   "Swalamban Physical Academy", your support email and developer email, save.
   While the app is in **Testing**, add every Gmail address that should be able to sign in under **Test users**.
3. **APIs & Services → Credentials → Create credentials → OAuth client ID → Web application**.
   Add these under **Authorized redirect URIs** (use your real website address in the second one):
   - `http://localhost:3000/api/auth/callback/google`
   - `https://YOUR-DOMAIN/api/auth/callback/google`
4. Copy the Client ID and Client Secret. Run `npm run setup` again and paste them when asked
   (or put them in `.env` as `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`), then restart `npm run dev`.
5. To let **anyone** sign in with Google (not just test users), click **Publish app** on the consent screen.
   Google may ask for a privacy-policy link; the site publishes one at `/privacy`.

Common messages: `redirect_uri_mismatch` means the address in step 3 is not exactly the one in the browser;
`Access blocked: app has not completed verification` means the Gmail is not in **Test users** yet.

## 5. Sample data (optional)

A fresh install has **no students or payments**. To see the screens filled with sample students for a demo,
add `SEED_DEMO_DATA="true"` to `.env` **before the very first start** (on an empty database).

## 6. Put it online (production)

1. Use a managed or self-hosted PostgreSQL and set `DATABASE_URL`.
2. Set `NEXTAUTH_URL` to the public address (must be `https://`), a long random `NEXTAUTH_SECRET`
   (`openssl rand -base64 32`), and the Google keys if you use Google sign-in.
3. `npm ci && npm run build && npm start`.
4. Put the app behind HTTPS. Behind a reverse proxy (Nginx, Cloudflare, Vercel), make sure it
   **overwrites** the `X-Forwarded-For` header, because rate limits use the visitor's address.
5. Rate limits are kept in memory, so run a single instance (or add a shared limiter before scaling out).
6. Back up the database regularly (see `docs/OPERATIONS.md`).

## 7. Useful commands

| Command | What it does |
|---|---|
| `npm run setup` | Creates the database and `.env`, sets the admin login |
| `npm run dev` | Development server |
| `npm run build` / `npm start` | Production build and server |
| `npm run typecheck` | TypeScript check |

More: `SECURITY.md` (how sign-in and permissions work), `docs/OPERATIONS.md` (backup, password rotation).
