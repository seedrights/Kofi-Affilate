// Netlify has no Cloudflare Worker bindings. The database and secrets are
// intentionally unset until the portal's Netlify data store is configured;
// API handlers already return a clear 503 response when these are missing.
export const env = {
  DB: undefined as D1Database | undefined,
  ADMIN_EMAIL: process.env.ADMIN_EMAIL,
  KOFI_VERIFICATION_TOKEN: process.env.KOFI_VERIFICATION_TOKEN,
};
