import { env } from "cloudflare:workers";
import { createNetlifyAdminCookie } from "../../../../lib/netlify-admin-auth";
import { getAdminLoginConfig } from "../../../../lib/admin-login-config";
import { verifyAccessCode } from "../../../../lib/portal-auth";

export async function POST(request: Request) {
  const config = await getAdminLoginConfig(env.DB, env.ADMIN_EMAIL, env.ADMIN_ACCESS_CODE);
  if (!config) {
    return Response.json({ error: "Admin access is not configured." }, { status: 503 });
  }

  if (request.headers.get("origin") !== new URL(request.url).origin) {
    return Response.json({ error: "Cross-site sign-in is not allowed." }, { status: 403 });
  }

  let body: { email?: unknown; password?: unknown; accessCode?: unknown };
  try { body = await request.json(); } catch { return Response.json({ error: "Enter your admin login ID and password." }, { status: 400 }); }
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : body.accessCode;
  const validPassword = typeof password === "string" && (config.passwordHash
    ? await verifyAccessCode(password, config.passwordHash)
    : password === config.signingSecret);
  if ((config.email && email !== config.email) || !validPassword) {
    return Response.json({ error: "The admin login ID or password is not correct." }, { status: 401 });
  }

  return Response.json({ ok: true }, {
    headers: { "Set-Cookie": await createNetlifyAdminCookie(config.signingSecret), "Cache-Control": "no-store" },
  });
}
