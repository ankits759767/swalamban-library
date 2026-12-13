/**
 * One-command local setup:  npm run setup
 * Asks for the PostgreSQL password, an admin email and an admin password
 * (and, optionally, the Google sign-in keys), creates the database and writes .env. Safe to run again (also resets the admin password).
 */
import { randomBytes } from "node:crypto";
import { copyFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
import bcrypt from "bcryptjs";
import pg from "pg";

const DB_NAME = "app_db";
const WEAK_WORDS = ["password", "123456", "qwerty", "admin123", "crystaldesk", "swalamban", "welcome", "letmein"];

let hidden = false;
const output = new Writable({
  write(chunk, encoding, done) {
    if (!hidden) process.stdout.write(chunk, encoding);
    done();
  },
});
const rl = createInterface({ input: process.stdin, output, terminal: true });
rl.on("SIGINT", () => process.exit(1));

async function ask(question, { secret = false } = {}) {
  const pending = rl.question(question); // prints the question right away
  hidden = secret; // then mute only the echo of what is typed
  const answer = await pending;
  hidden = false;
  if (secret) process.stdout.write("\n");
  return answer.trim();
}

function stop(message) {
  console.error(`\n${message}`);
  process.exit(1);
}

const clientFor = (port, password, database) =>
  new pg.Client({ host: "127.0.0.1", port, user: "postgres", password, database });

/** Rules must stay at least as strict as src/lib/auth/password.ts. */
function passwordProblems(value) {
  const problems = [];
  if (value.length < 12) problems.push("kam se kam 12 characters");
  if (!/[A-Z]/.test(value)) problems.push("ek capital letter (A-Z)");
  if (!/[a-z]/.test(value)) problems.push("ek small letter (a-z)");
  if (!/[0-9]/.test(value)) problems.push("ek number (0-9)");
  if (!/[^A-Za-z0-9]/.test(value)) problems.push("ek symbol (jaise @ # !)");
  if (WEAK_WORDS.some((w) => value.toLowerCase().includes(w))) {
    problems.push("'password' ya '123456' jaise aasan words na hon");
  }
  if (/["$\\]/.test(value)) problems.push('ye characters na ho: " $ \\');
  return problems;
}

async function connectServer() {
  let port = 5432;
  let password = "";
  for (let attempt = 1; attempt <= 5; attempt++) {
    password ||= await ask("1/3  PostgreSQL ka password (user: postgres): ", { secret: true });
    if (!password) continue;
    const client = clientFor(port, password, "postgres");
    try {
      await client.connect();
      return { client, port, password };
    } catch (error) {
      if (error.code === "28P01") {
        password = "";
        console.log("     Password galat hai. Dobara likhiye (jo PostgreSQL install / pgAdmin mein rakha tha).");
      } else if (error.code === "ECONNREFUSED") {
        console.log(`     PostgreSQL port ${port} par chal nahi raha. Windows 'Services' mein postgresql ko Start karein.`);
        const other = await ask("     Agar port alag hai to number likhiye (warna sirf Enter): ");
        if (/^\d+$/.test(other)) port = Number(other);
      } else {
        stop(`Database error: ${error.message}`);
      }
    }
  }
  return stop("Connect nahi ho paya. Upar wala message theek karke dobara 'npm run setup' chalayein.");
}

async function askEmail() {
  for (;;) {
    const email = (await ask("2/3  Admin email (aapka apna asli email): ")).toLowerCase();
    if (/^[^\s@"$\\]+@[^\s@"$\\]+\.[^\s@"$\\]+$/.test(email) && !/^(aapka@|you@)|@example\./.test(email)) {
      return email;
    }
    console.log("     Apna sahi email likhiye (example wala nahi).");
  }
}

async function askAdminPassword() {
  for (;;) {
    const first = await ask("3/3  Naya admin password (12+, capital, small, number, symbol): ", { secret: true });
    const problems = passwordProblems(first);
    if (problems.length) {
      console.log(`     Password mein chahiye: ${problems.join(", ")}`);
      continue;
    }
    if ((await ask("     Wahi password dobara: ", { secret: true })) === first) return first;
    console.log("     Dono password match nahi hue.");
  }
}

/** If the app has already built its tables, set the admin login directly. */
async function updateExistingAdmin(port, dbPassword, email, adminPassword) {
  const client = clientFor(port, dbPassword, DB_NAME);
  await client.connect();
  try {
    const ready = await client.query(
      `SELECT 1 FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = 'users' AND column_name = 'email_verified'`
    );
    if (!ready.rowCount) return; // first run: the app creates the admin from .env
    const hash = await bcrypt.hash(adminPassword, 12);
    const { rows } = await client.query(
      `INSERT INTO users (name, email, password_hash, role, email_verified)
       VALUES ('Library Owner', $1, $2, 'SUPER_ADMIN', NOW())
       ON CONFLICT (email) DO UPDATE SET password_hash = $2, role = 'SUPER_ADMIN', student_id = NULL,
         email_verified = NOW(), failed_login_count = 0, locked_until = NULL
       RETURNING id`,
      [email, hash]
    );
    await client.query("DELETE FROM sessions WHERE user_id = $1", [rows[0].id]);
    await client.query(
      `INSERT INTO audit_log (actor_email, actor_role, action, entity_type, entity_id, after_state)
       VALUES ('system', 'SYSTEM', 'SETUP_SUPER_ADMIN', 'users', $1, $2)`,
      [String(rows[0].id), JSON.stringify({ email, role: "SUPER_ADMIN" })]
    );
  } finally {
    await client.end();
  }
}

/** Optional: Google sign-in keys. Enter keeps what is already in .env (or leaves Google off). */
async function askGoogle(old) {
  const currentId = oldValue(old, "GOOGLE_CLIENT_ID");
  const currentSecret = oldValue(old, "GOOGLE_CLIENT_SECRET");
  console.log("\nGoogle login (optional): README mein 'Google login chalu karna' padhein.");
  if (currentId && currentSecret) console.log("     Pehle se saved hai. Badalna na ho to bas Enter dabayein.");
  else console.log("     Abhi nahi hai to bas Enter dabayein, baad mein dobara 'npm run setup' chala sakte hain.");
  const id = await ask("     Google Client ID: ");
  if (!id) return { id: currentId, secret: currentSecret };
  if (!/^[\w.-]+\.apps\.googleusercontent\.com$/.test(id)) {
    console.log("     Ye Client ID jaisa nahi lagta (aakhir mein .apps.googleusercontent.com hona chahiye). Google chhod diya.");
    return { id: currentId, secret: currentSecret };
  }
  const secret = await ask("     Google Client Secret: ", { secret: true });
  if (!secret || /["$\\\s]/.test(secret)) {
    console.log("     Secret khaali ya galat hai. Google chhod diya.");
    return { id: currentId, secret: currentSecret };
  }
  return { id, secret };
}

function oldValue(env, key) {
  return env.match(new RegExp(`^${key}="?([^"\\r\\n]*)"?`, "m"))?.[1] ?? "";
}

console.log("\nSwalamban Physical Academy setup: bas 3 sawaal. (Password type karte waqt dikhega nahi.)\n");
const { client, port, password: dbPassword } = await connectServer();
const exists = await client.query("SELECT 1 FROM pg_database WHERE datname = $1", [DB_NAME]);
if (!exists.rowCount) await client.query(`CREATE DATABASE ${DB_NAME}`);
await client.end();
console.log(`     OK, database '${DB_NAME}' ${exists.rowCount ? "pehle se hai" : "ban gaya"}.`);

const email = await askEmail();
const adminPassword = await askAdminPassword();
await updateExistingAdmin(port, dbPassword, email, adminPassword);

const old = existsSync(".env") ? readFileSync(".env", "utf8") : "";
const google = await askGoogle(old);
if (old) copyFileSync(".env", ".env.backup");
const secret = oldValue(old, "NEXTAUTH_SECRET");
writeFileSync(
  ".env",
  [
    "# Written by `npm run setup`. Private: do not share or commit this file.",
    `DATABASE_URL="postgresql://postgres:${encodeURIComponent(dbPassword)}@127.0.0.1:${port}/${DB_NAME}"`,
    `NEXTAUTH_SECRET="${secret.length >= 32 ? secret : randomBytes(48).toString("base64")}"`,
    'NEXTAUTH_URL="http://localhost:3000"',
    `GOOGLE_CLIENT_ID="${google.id}"`,
    `GOOGLE_CLIENT_SECRET="${google.secret}"`,
    `INITIAL_SUPER_ADMIN_EMAIL="${email}"`,
    `INITIAL_SUPER_ADMIN_PASSWORD="${adminPassword}"`,
    ...(oldValue(old, "SEED_DEMO_DATA") === "true" ? ['SEED_DEMO_DATA="true"'] : []),
    "",
  ].join("\n")
);
rl.close();
console.log(`\nSetup ho gaya. Ab chalayein:  npm run dev`);
console.log(`Phir http://localhost:3000 par login karein: ${email}\n`);
