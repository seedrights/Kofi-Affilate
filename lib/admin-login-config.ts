import type { PortalDatabase } from "./portal-database";

export type AdminLoginConfig = {
  email: string | null;
  signingSecret: string;
  passwordHash?: string;
};

export async function getAdminLoginConfig(
  db: PortalDatabase | undefined,
  envEmail: string | undefined,
  envAccessCode: string | undefined,
): Promise<AdminLoginConfig | null> {
  if (db) {
    const rows = await db.prepare("SELECT key, value FROM portal_settings WHERE key IN ('admin_login_id', 'admin_access_hash')")
      .all<{ key: string; value: string }>();
    const settings = new Map((rows.results ?? []).map((row) => [row.key, row.value]));
    const email = settings.get("admin_login_id");
    const passwordHash = settings.get("admin_access_hash");
    if (email && passwordHash) return { email, passwordHash, signingSecret: passwordHash };
  }

  if (!envAccessCode || envAccessCode.length < 24) return null;
  return { email: envEmail?.toLowerCase() ?? null, signingSecret: envAccessCode };
}
