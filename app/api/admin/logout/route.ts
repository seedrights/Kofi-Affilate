import { clearNetlifyAdminCookie } from "../../../../lib/netlify-admin-auth";

export async function POST(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin) {
    return Response.json({ error: "Cross-site sign-out is not allowed." }, { status: 403 });
  }
  return Response.json({ ok: true }, { headers: { "Set-Cookie": clearNetlifyAdminCookie(), "Cache-Control": "no-store" } });
}
