// Netlify and Vercel both run this portal on Node and use the same Neon database.
export { env } from "../netlify/cloudflare-workers-shim";
