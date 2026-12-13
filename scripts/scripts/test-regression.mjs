import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import net from "node:net";
import { randomBytes } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { chromium } from "@playwright/test";
import { drizzle } from "drizzle-orm/node-postgres";
import { sql } from "drizzle-orm";
import pg from "pg";

const base = "http://localhost:3102";
const databaseUrl = process.env.TEST_DATABASE_URL || "postgresql://postgres:postgres@127.0.0.1:5432/swalamban_fixed_test";
const password = "Regression!7294";
const adminEmail = "admin@example.test";
const studentEmail = `student-${Date.now()}@example.test`;
const emails = [];
const results = [];
let server, browser, smtp, pool;
let logs = "";

function check(name, value) { assert.ok(value, name); results.push(name); console.log(`PASS: ${name}`); }
async function waitFor(checkFn, label) { for (let i = 0; i < 100; i++) { if (await checkFn()) return; await new Promise((r) => setTimeout(r, 100)); } throw new Error(`Timeout: ${label}`); }
function jarCookie(res, jar) { for (const value of res.headers.getSetCookie()) { const pair = value.split(";")[0]; jar.set(pair.split("=")[0], pair); } }
async function request(path, { jar = new Map(), method = "GET", body, csrf = false } = {}) {
  const headers = {}; if (jar.size) headers.cookie = [...jar.values()].join("; "); if (body) headers["content-type"] = "application/json"; if (csrf) headers["x-csrf-token"] = jar.get("swalamban_csrf_token")?.split("=")[1] || "";
  const res = await fetch(`${base}${path}`, { method, headers, body: body ? JSON.stringify(body) : undefined, redirect: "manual" }); jarCookie(res, jar); const text = await res.text(); let data; try { data = JSON.parse(text); } catch { data = text; } return { status: res.status, data, headers: res.headers };
}
async function csrf(jar) { const res = await request("/api/auth/csrf", { jar }); assert.equal(res.status, 200); }
async function tokenFor(email, purpose) { await waitFor(() => emails.some((e) => e.to === email && e.text.replace(/=\r?\n/g, "").replace(/=3D/g, "=").includes(`mode=${purpose}`)), `email ${purpose}`); const mail = emails.find((e) => e.to === email && e.text.replace(/=\r?\n/g, "").replace(/=3D/g, "=").includes(`mode=${purpose}`)); const text = mail.text.replace(/=\r?\n/g, "").replace(/=3D/g, "="); return text.match(/token=([a-f0-9]{64})/)?.[1]; }

try {
  await mkdir("artifacts", { recursive: true });
  smtp = net.createServer((socket) => {
    socket.write("220 localhost ESMTP\r\n"); let buffer = "", data = false, body = "", to = "";
    socket.on("data", (chunk) => { buffer += chunk.toString(); let index; while ((index = buffer.indexOf("\r\n")) >= 0) { const line = buffer.slice(0, index); buffer = buffer.slice(index + 2); if (data) { if (line === ".") { data = false; emails.push({ to, text: body }); body = ""; socket.write("250 queued\r\n"); } else body += line + "\r\n"; continue; } if (/^(EHLO|HELO)/i.test(line)) socket.write("250-localhost\r\n250-AUTH PLAIN LOGIN\r\n250 OK\r\n"); else if (/^AUTH/i.test(line)) socket.write("235 authenticated\r\n"); else if (/^MAIL FROM/i.test(line)) socket.write("250 OK\r\n"); else if (/^RCPT TO/i.test(line)) { to = line.match(/<([^>]+)>/)?.[1] || ""; socket.write("250 OK\r\n"); } else if (/^DATA/i.test(line)) { data = true; socket.write("354 end with dot\r\n"); } else if (/^QUIT/i.test(line)) { socket.end("221 bye\r\n"); } else socket.write("250 OK\r\n"); } });
  });
  await new Promise((r) => smtp.listen(2525, "127.0.0.1", r));
  server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", "3102"], { env: { ...process.env, DATABASE_URL: databaseUrl, NEXTAUTH_URL: base, NEXTAUTH_SECRET: randomBytes(48).toString("base64url"), INITIAL_SUPER_ADMIN_EMAIL: adminEmail, INITIAL_SUPER_ADMIN_PASSWORD: password, SMTP_HOST: "127.0.0.1", SMTP_PORT: "2525", SMTP_USER: "test", SMTP_PASS: "test", SMTP_FROM: "Academy <academy@example.test>", SEED_DEMO_DATA: "false", CRON_SECRET: "test-cron-secret" }, stdio: ["ignore", "pipe", "pipe"] });
  server.stdout.on("data", (d) => { logs += d; }); server.stderr.on("data", (d) => { logs += d; });
  await waitFor(async () => { try { return (await fetch(`${base}/api/health`)).ok; } catch { return false; } }, "server start");
  pool = new pg.Pool({ connectionString: databaseUrl }); const db = drizzle(pool);
  const anon = new Map(); const catalog = await request("/api/admissions", { jar: anon }); check("Public catalog loads", catalog.status === 200 && catalog.data.seats.length === 36); check("Public catalog excludes PII", catalog.data.students.length === 0 && catalog.data.payments.length === 0);
  const guestSession = await request("/api/auth/me", { jar: anon }); check("Guest session lookup is clean", guestSession.status === 200 && guestSession.data.user === null);
  const denied = await request("/api/state", { jar: anon }); check("Unauthenticated state denied", denied.status === 401);
  const missingCsrf = await request("/api/admissions", { method: "POST", jar: anon, body: {} }); check("CSRF enforced", missingCsrf.status === 403); await csrf(anon);
  const student = new Map(); await csrf(student); const signup = await request("/api/auth", { jar: student, method: "POST", csrf: true, body: { action: "signup", name: "Regression Student", email: studentEmail, password } }); check("Signup forces VIEWER", signup.status === 201 && signup.data.user.role === "VIEWER"); check("Verification email sent", signup.data.verificationSent === true);
  const verifyToken = await tokenFor(studentEmail, "verify"); check("Verification token delivered", !!verifyToken); const verified = await request("/api/auth/account", { jar: anon, method: "POST", csrf: true, body: { action: "verify", token: verifyToken } }); check("Email verification succeeds", verified.status === 200);
  const admin = new Map(); await csrf(admin); const login = await request("/api/auth", { jar: admin, method: "POST", csrf: true, body: { action: "login", email: adminEmail, password } }); check("Admin login", login.status === 200 && login.data.user.role === "SUPER_ADMIN");
  const viewerState = await request("/api/state", { jar: student }); check("Viewer PII scope", viewerState.status === 200 && viewerState.data.students.length === 0);
  const seat = catalog.data.seats.find((s) => s.status === "Available"); const shift = catalog.data.shifts[0];
  const admission = await request("/api/admissions", { jar: anon, method: "POST", csrf: true, body: { name: "Regression Student", fatherName: "Regression Guardian", mobile: "9876543210", email: studentEmail, address: "Synthetic test address", shiftId: shift.id, seatId: seat.id, paymentStatus: "Paid", idProofUrl: "Aadhaar: 123456789012" } });
  check("Admission pending with 30-minute hold", admission.status === 200 && admission.data.payment.status === "Pending" && admission.data.student.status === "Pending" && admission.data.holdMinutes === 30);
  const held = await request("/api/admissions", { jar: anon }); check("Seat is Reserved, not Occupied", held.data.seats.find((s) => s.id === seat.id).status === "Reserved");
  const duplicate = await request("/api/admissions", { jar: anon, method: "POST", csrf: true, body: { name: "Duplicate", fatherName: "Guardian", mobile: "9876543211", email: "duplicate@example.test", address: "Synthetic", shiftId: shift.id, seatId: seat.id } }); check("Duplicate seat rejected", duplicate.status === 409);
  const role = await request("/api/admin/users/role", { jar: admin, method: "POST", csrf: true, body: { targetUserId: signup.data.user.id, newRole: "STUDENT", adminPassword: password, reason: "Verified email matches admission" } }); check("Verified email student promotion", role.status === 200);
  const studentState = await request("/api/state", { jar: student }); check("Student sees own record only", studentState.status === 200 && studentState.data.students.length === 1 && studentState.data.students[0].id === admission.data.student.id);
  const noUtr = await request("/api/payment/mark-paid", { jar: admin, method: "POST", csrf: true, body: { paymentId: admission.data.payment.id, action: "mark_paid", mode: "UPI" } }); check("Missing UTR rejected", noUtr.status === 400);
  const body = { paymentId: admission.data.payment.id, action: "mark_paid", mode: "UPI", utr: "123456789012" }; const [a, b] = await Promise.all([request("/api/payment/mark-paid", { jar: admin, method: "POST", csrf: true, body }), request("/api/payment/mark-paid", { jar: admin, method: "POST", csrf: true, body })]); check("Concurrent settlement is atomic", (a.status === 200 && b.status === 409) || (b.status === 200 && a.status === 409));
  const receipt = await request(`/api/payment/receipt/${admission.data.payment.id}`, { jar: student }); check("Student receipt masks ID proof", receipt.status === 200 && receipt.data.student.idProofUrl === "REDACTED-XXXX-9012");
  const auditRows = await db.execute(sql`select count(*)::int as count from audit_log where entity_type='payments' and entity_id=${String(admission.data.payment.id)} and action='MARK_PAYMENT_PAID'`); check("One settlement audit entry", auditRows.rows[0].count === 1);
  const resetRequest = await request("/api/auth/account", { jar: anon, method: "POST", csrf: true, body: { action: "reset-request", email: studentEmail } }); check("Password reset email requested", resetRequest.status === 200); const resetToken = await tokenFor(studentEmail, "reset"); const reset = await request("/api/auth/account", { jar: anon, method: "POST", csrf: true, body: { action: "reset", token: resetToken, password: "NewPassword!7294" } }); check("Password reset succeeds", reset.status === 200);
  const secondSeat = held.data.seats.find((s) => s.status === "Available" && s.id !== seat.id);
  const second = await request("/api/admissions", { jar: anon, method: "POST", csrf: true, body: { name: "UTR Test", fatherName: "Guardian", mobile: "9876543213", email: "utr-test@example.test", address: "Synthetic", shiftId: shift.id, seatId: secondSeat.id } });
  const reused = await request("/api/payment/mark-paid", { jar: admin, method: "POST", csrf: true, body: { paymentId: second.data.payment.id, action: "mark_paid", mode: "UPI", utr: "123456789012" } }); check("UTR cannot be reused", reused.status === 409);
  const cancel = await request(`/api/reservations?studentId=${second.data.student.id}`, { jar: admin, method: "DELETE", csrf: true }); check("Staff can cancel pending hold", cancel.status === 200);
  const expiredSeat = held.data.seats.find((s) => s.status === "Available" && s.id !== seat.id && s.id !== secondSeat.id); const expired = await request("/api/admissions", { jar: anon, method: "POST", csrf: true, body: { name: "Expiry Student", fatherName: "Expiry Guardian", mobile: "9876543212", email: "expiry@example.test", address: "Synthetic", shiftId: shift.id, seatId: expiredSeat.id } }); await db.execute(sql`update students set created_at = now() - interval '31 minutes' where id=${expired.data.student.id}`); const cleaned = await request("/api/reservations", { headers: {}, jar: anon }); const cron = await fetch(`${base}/api/reservations`, { headers: { authorization: "Bearer test-cron-secret" } }); check("Expired reservation released", cron.status === 200 && (await cron.json()).released >= 1); const after = await request("/api/admissions", { jar: anon }); check("Expired seat available again", after.data.seats.find((s) => s.id === expiredSeat.id).status === "Available");
  browser = await chromium.launch({ headless: true, args: ["--no-sandbox"] }); const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } }); const errors = []; page.on("pageerror", (e) => errors.push(e.message)); page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); }); await page.goto(base, { waitUntil: "networkidle" }); await page.getByRole("heading", { name: /Study Seats/i }).first().waitFor(); await page.screenshot({ path: "artifacts/fixed-desktop.png", fullPage: true }); check("Public landing is default", (await page.locator("body").innerText()).includes("Swalamban")); await page.getByRole("button", { name: "Online Admission Form", exact: true }).click(); await page.getByText("Online Admission", { exact: false }).first().waitFor(); check("Admission UI opens", true); await page.setViewportSize({ width: 390, height: 844 }); await page.goto(base, { waitUntil: "networkidle" }); await page.screenshot({ path: "artifacts/fixed-mobile.png", fullPage: true }); check("Mobile viewport fits", !(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1))); check("No browser JS errors", errors.length === 0);
  await writeFile("artifacts/regression-results.json", JSON.stringify({ passed: results.length, checks: results, browserErrors: errors }, null, 2)); console.log(`\n${results.length} regression checks passed.`);
} catch (error) { console.error(error); console.error(logs.slice(-6000)); process.exitCode = 1; } finally { if (browser) await browser.close(); if (server) server.kill("SIGTERM"); if (smtp) smtp.close(); if (pool) await pool.end(); }
