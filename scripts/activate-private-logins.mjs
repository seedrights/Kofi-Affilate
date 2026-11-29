import { readFile } from "node:fs/promises";
import { randomBytes, pbkdf2Sync } from "node:crypto";
import { fileURLToPath } from "node:url";
import pg from "pg";

const credentialsPath = fileURLToPath(new URL("../credentials.txt", import.meta.url));
const source = await readFile(credentialsPath, "utf8");
const affiliates = [...source.matchAll(/^S([1-4]) — [^\n]+\nTarget login ID: ([^\n]+)\nTarget password: ([^\n]+)/gm)]
  .map((match) => ({ code: `S${match[1]}`, name: match[0].split("\n")[0].split(" — ")[1], email: match[2].trim().toLowerCase(), password: match[3].trim() }));
const adminSection = source.split("ADMIN PORTAL")[1] ?? "";
const adminEmail = adminSection.match(/^Target login ID: ([^\n]+)/m)?.[1].trim().toLowerCase();
const adminPassword = adminSection.match(/^Target password: ([^\n]+)/m)?.[1].trim();

if (affiliates.length !== 4 || affiliates.some((item) => item.password.length < 7) ||
  !adminEmail || !adminPassword || adminPassword.length < 24) {
  throw new Error("The ignored credentials.txt does not contain four affiliates and a strong admin login.");
}

function hashPassword(password) {
  const salt = randomBytes(16);
  const hash = pbkdf2Sync(password, salt, 100_000, 32, "sha256");
  return `${salt.toString("hex")}:${hash.toString("hex")}`;
}

async function readConnectionString() {
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL;
  if (!process.stdin.isTTY) throw new Error("Run in a terminal and paste the Neon connection string when prompted.");
  process.stdout.write("Neon connection string (input hidden): ");
  process.stdin.setRawMode(true);
  let value = "";
  try {
    for await (const chunk of process.stdin) {
      for (const character of chunk.toString()) {
        if (character === "\r" || character === "\n") {
          process.stdout.write("\n");
          return value;
        }
        if (character === "\u0003") throw new Error("Cancelled.");
        value += character;
      }
    }
  } finally {
    process.stdin.setRawMode(false);
  }
  throw new Error("No connection string provided.");
}

const connectionString = await readConnectionString();
let connectionUrl;
try { connectionUrl = new URL(connectionString); } catch { throw new Error("That is not a Neon connection string."); }
if (!['postgres:', 'postgresql:'].includes(connectionUrl.protocol) || !connectionUrl.hostname.endsWith('.neon.tech')) {
  throw new Error("That is not a Neon connection string.");
}
const pool = new pg.Pool({ connectionString, max: 1, connectionTimeoutMillis: 8_000 });
const client = await pool.connect();
try {
  await client.query("BEGIN");
  for (const affiliate of affiliates) {
    const result = await client.query(
      "UPDATE affiliates SET name = $1, email = $2, access_hash = $3, active = 1 WHERE referral_code = $4",
      [affiliate.name, affiliate.email, hashPassword(affiliate.password), affiliate.code],
    );
    if (result.rowCount !== 1) throw new Error(`Affiliate ${affiliate.code} was not found.`);
  }
  await client.query("DELETE FROM affiliate_sessions WHERE affiliate_id IN (SELECT id FROM affiliates WHERE referral_code = ANY($1))", [affiliates.map((item) => item.code)]);
  await client.query("DELETE FROM affiliate_login_attempts WHERE referral_code = ANY($1)", [affiliates.map((item) => item.code)]);
  for (const [key, value] of [["admin_login_id", adminEmail], ["admin_access_hash", hashPassword(adminPassword)]]) {
    await client.query(
      "INSERT INTO portal_settings (key, value, updated_at) VALUES ($1, $2, $3) ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at",
      [key, value, new Date().toISOString()],
    );
  }
  await client.query("COMMIT");
  console.log("Activated S1–S4 and the admin login in the private database.");
} catch (error) {
  await client.query("ROLLBACK");
  throw error;
} finally {
  client.release();
  await pool.end();
}
