import { env } from "cloudflare:workers";
import { getChatGPTUser, chatGPTSignInPath } from "../chatgpt-auth";
import AdminConsole from "./admin-console";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const user = await getChatGPTUser();
  if (!user) {
    return <main className="admin-gate"><section><div className="eyebrow">SEED GARDEN · ADMIN</div><h1>Administrator sign-in</h1><p>Sign in with the Seed Garden owner account to manage affiliates and payment records.</p><a className="button-primary admin-signin" href={chatGPTSignInPath("/admin")} target="_top">Sign in with ChatGPT</a><a className="back-link" href="/">Back to affiliate sign-in</a></section></main>;
  }

  if (!env.ADMIN_EMAIL || user.email.toLowerCase() !== env.ADMIN_EMAIL.toLowerCase()) {
    return <main className="admin-gate"><section><div className="eyebrow">SEED GARDEN · ADMIN</div><h1>Admin access only</h1><p>This ChatGPT account is not configured as the Seed Garden portal administrator.</p><a className="back-link" href="/">Return to the affiliate portal</a></section></main>;
  }

  return <AdminConsole adminName={user.displayName} />;
}
