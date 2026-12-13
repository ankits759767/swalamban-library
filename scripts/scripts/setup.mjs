import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync, copyFileSync } from "node:fs";
import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
import bcrypt from "bcryptjs";
import pg from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import { sql } from "drizzle-orm";

const dbName = process.env.SETUP_DB_NAME || "app_db";
if (!/^[a-zA-Z0-9_]+$/.test(dbName)) throw new Error("SETUP_DB_NAME must contain only letters, numbers and underscores.");
let hidden = false;
const output = new Writable({ write(chunk, encoding, done) { if (!hidden) process.stdout.write(chunk, encoding); done(); } });
const rl = createInterface({ input: process.stdin, output, terminal: true });
async function ask(question, secret = false) { const pending = rl.question(question); hidden = secret; const value = await pending; hidden = false; if (secret) console.log(); return value.trim(); }
function strong(value) { return value.length >= 12 && /[A-Z]/.test(value) && /[a-z]/.test(value) && /[0-9]/.test(value) && /[^A-Za-z0-9]/.test(value); }
function client(database, password, port) { return new pg.Client({ host: "127.0.0.1", port, user: "postgres", password, database }); }

try {
  console.log("Swalamban setup — PostgreSQL and initial owner account\n");
  const password = await ask("PostgreSQL password (user postgres): ", true);
  const port = Number((await ask("PostgreSQL port [5432]: ")) || 5432);
  const admin = client("postgres", password, port); await admin.connect(); const db = drizzle(admin);
  const exists = await db.execute(sql`select 1 from pg_database where datname=${dbName}`);
  if (!exists.rows.length) await db.execute(sql.raw(`CREATE DATABASE "${dbName.replace(/[^a-zA-Z0-9_]/g, "")}"`));
  await admin.end();
  const email = (await ask("Owner email: ")).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Valid owner email required.");
  let adminPassword = ""; while (!strong(adminPassword)) { adminPassword = await ask("Owner password (12+, upper/lower/digit/symbol): ", true); if (!strong(adminPassword)) console.log("Please use a stronger password."); }
  const appClient = client(dbName, password, port); await appClient.connect(); const app = drizzle(appClient);
  const ready = await app.execute(sql`select 1 from information_schema.columns where table_schema='public' and table_name='users' and column_name='email_verified'`);
  if (ready.rows.length) {
    const hash = await bcrypt.hash(adminPassword, 12);
    const result = await app.execute(sql`insert into users (name,email,password_hash,role,email_verified) values ('Library Owner',${email},${hash},'SUPER_ADMIN',now()) on conflict(email) do update set password_hash=${hash},role='SUPER_ADMIN',student_id=null,email_verified=now(),failed_login_count=0,locked_until=null returning id`);
    await app.execute(sql`delete from sessions where user_id=${result.rows[0].id}`);
  }
  await appClient.end();
  const old = existsSync(".env") ? readFileSync(".env", "utf8") : ""; if (old) copyFileSync(".env", ".env.backup");
  const lines = old.split("\n").filter(Boolean); const values = new Map(lines.filter((line) => !line.startsWith("#") && line.includes("=")).map((line) => { const i = line.indexOf("="); return [line.slice(0, i), line.slice(i + 1).replace(/^"|"$/g, "")]; }));
  values.set("DATABASE_URL", `postgresql://postgres:${encodeURIComponent(password)}@127.0.0.1:${port}/${dbName}`); values.set("NEXTAUTH_URL", values.get("NEXTAUTH_URL") || "http://localhost:3000"); values.set("NEXTAUTH_SECRET", values.get("NEXTAUTH_SECRET") || randomBytes(48).toString("base64")); values.set("INITIAL_SUPER_ADMIN_EMAIL", email); values.set("INITIAL_SUPER_ADMIN_PASSWORD", adminPassword);
  writeFileSync(".env", [...values].map(([key, value]) => `${key}="${value.replace(/"/g, '\\"')}"`).join("\n") + "\n");
  console.log("Setup complete. Run npm run dev and sign in at http://localhost:3000/login.");
} catch (error) { console.error(error instanceof Error ? error.message : error); process.exitCode = 1; } finally { rl.close(); }
