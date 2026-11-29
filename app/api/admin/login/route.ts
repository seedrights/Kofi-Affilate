import { env } from "cloudflare:workers";
import { createNetlifyAdminCookie } from "../../../../lib/netlify-admin-auth";

export async function POST(request: Request) {
  if (!env.ADMIN_ACCESS_CODE || env.ADMIN_ACCESS_CODE.length < 24) {
    return Response.json({ error: "Admin access is not configured." }, { status: 503 });
  }

  if (request.headers.get("origin") !== new URL(request.url).origin) {
    return Response.json({ error: "Cross-site sign-in is not allowed." }, { status: 403 });
  }

  let body: { accessCode?: unknown };
  try { body = await request.json(); } catch { return Response.json({ error: "Enter the admin access code." }, { status: 400 }); }
  if (typeof body.accessCode !== "string" || body.accessCode !== env.ADMIN_ACCESS_CODE) {
    return Response.json({ error: "That admin access code is not correct." }, { status: 401 });
  }

  return Response.json({ ok: true }, {
    headers: { "Set-Cookie": await createNetlifyAdminCookie(env.ADMIN_ACCESS_CODE), "Cache-Control": "no-store" },
  });
}
