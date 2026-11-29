const ADMIN_COOKIE = "sg_admin_session";
const SESSION_SECONDS = 60 * 60 * 12;

function toBase64Url(bytes: Uint8Array) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

function fromBase64Url(value: string) {
  const padded = value.replaceAll("-", "+").replaceAll("_", "/").padEnd(Math.ceil(value.length / 4) * 4, "=");
  return Uint8Array.from(atob(padded), (character) => character.charCodeAt(0));
}

async function sign(expiry: string, accessCode: string) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(accessCode),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  return toBase64Url(new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(expiry))));
}

export async function createNetlifyAdminCookie(accessCode: string) {
  const expiry = String(Math.floor(Date.now() / 1000) + SESSION_SECONDS);
  const signature = await sign(expiry, accessCode);
  return `${ADMIN_COOKIE}=${expiry}.${signature}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${SESSION_SECONDS}`;
}

export function clearNetlifyAdminCookie() {
  return `${ADMIN_COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0`;
}

export async function isNetlifyAdminSession(headers: Headers, accessCode?: string) {
  if (!accessCode || accessCode.length < 24) return false;
  const entry = (headers.get("cookie") ?? "").split(";").map((part) => part.trim()).find((part) => part.startsWith(`${ADMIN_COOKIE}=`));
  const token = entry?.slice(ADMIN_COOKIE.length + 1);
  if (!token) return false;
  const [expiry, signature, extra] = token.split(".");
  if (!expiry || !signature || extra || !/^\d+$/.test(expiry) || Number(expiry) <= Math.floor(Date.now() / 1000)) return false;
  const expected = await sign(expiry, accessCode);
  const actualBytes = fromBase64Url(signature);
  const expectedBytes = fromBase64Url(expected);
  if (actualBytes.length !== expectedBytes.length) return false;
  let mismatch = 0;
  for (let index = 0; index < actualBytes.length; index += 1) mismatch |= actualBytes[index] ^ expectedBytes[index];
  return mismatch === 0;
}
