import { env } from "cloudflare:workers";
import { headers } from "next/headers";
import { getChatGPTUser } from "../chatgpt-auth";
import { isNetlifyAdminSession } from "../../lib/netlify-admin-auth";
import AdminLogin from "./admin-login";
import AdminConsole from "./admin-console";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const requestHeaders = await headers();
  if (env.ADMIN_ACCESS_CODE) {
    const netlifyAdmin = await isNetlifyAdminSession(requestHeaders, env.ADMIN_ACCESS_CODE);
    return netlifyAdmin ? <AdminConsole adminName="Seed Garden Admin" /> : <AdminLogin />;
  }

  const user = await getChatGPTUser();
  if (!user) return <main className="admin-gate"><section><div className="eyebrow">SEED GARDEN · ADMIN</div><h1>Administrator sign-in</h1><p>Admin sign-in is not configured yet.</p><a className="back-link" href="/">Back to affiliate sign-in</a></section></main>;

  if (!env.ADMIN_EMAIL || user.email.toLowerCase() !== env.ADMIN_EMAIL.toLowerCase()) {
    return <main className="admin-gate"><section><div className="eyebrow">SEED GARDEN · ADMIN</div><h1>Admin access only</h1><p>This ChatGPT account is not configured as the Seed Garden portal administrator.</p><a className="back-link" href="/">Return to the affiliate portal</a></section></main>;
  }

  return <AdminConsole adminName={user.displayName} />;
}
