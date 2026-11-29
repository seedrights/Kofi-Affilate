declare namespace Cloudflare {
  interface Env {
    DB?: D1Database;
    BUCKET?: R2Bucket;
    ADMIN_EMAIL?: string;
    ADMIN_ACCESS_CODE?: string;
    KOFI_VERIFICATION_TOKEN?: string;
  }
}
