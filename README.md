# Seed-Affilate

Seed Garden's private affiliate calendar portal. Affiliates sign in with their two-character referral code (`S1`–`S6`) and individual access code. The portal tracks clicks separately from payment totals and includes only Ko-fi donations with one unambiguous matching referral code.

## Local run

Use Node.js 22.13 or newer.

```sh
npm ci
npm run db:generate
npm run build
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0000_famous_ultimatum.sql
npm start
```

The first local D1 migration creates the portal tables. Local Wrangler state stays in the ignored `.wrangler/` directory. The Site starter simulates ChatGPT sign-in locally as `seedy@sites.test`, which is the local admin email in ignored `.dev.vars`.

Open `/admin` to add affiliates, issue their access codes, and configure Seed Garden's Ko-fi URL. Access codes are shown only when created or reset; send each one privately to its affiliate.

## Ko-fi webhook

Set `KOFI_VERIFICATION_TOKEN` as a secure runtime value before connecting Ko-fi to `/api/webhooks/kofi`. The handler accepts Ko-fi donation events, ignores other event types, stores only public display names, and never stores supporter email addresses. A valid matching referral code is required for automatic attribution; unmatched or ambiguous codes stay unverified. Admins can exclude later refunds or disputes from confirmed totals.

For hosted use, also set `ADMIN_EMAIL` to the Seed Garden owner's sign-in email. Keep webhook tokens out of source files and client code.
