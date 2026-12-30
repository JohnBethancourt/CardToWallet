# CardToWallet

Next.js App Router, TypeScript, Tailwind, Prisma and libSQL. The landing page includes pricing, canonical metadata and FAQ structured data. The business waitlist at `/business` stores normalized, unique email addresses in `Signup`. It sends no email.

## Run locally

Use Node 22.12+ or a newer supported LTS, npm, OpenSSL and unzip. Use the repository root as your working directory. For a fresh clone run `npm ci` once. Skip installation when the dependencies are present. Copy `.env.example` to `.env` only if you do not have one. Keep secrets out of git, client code and build logs.

```sh
test -f .env || cp .env.example .env
export APP_URL=http://127.0.0.1:43179
npx --no-install prisma generate
npx --no-install prisma migrate deploy
npx --no-install prisma migrate status
npm test
npm run lint
NO_WEBPACK_CACHE=1 npm run build
npm run smoke
npm start -- -H 127.0.0.1 -p 43179
```

Open [the editor](http://127.0.0.1:43179/app). Keep the hostname and port identical to APP_URL. Run smoke before starting a persistent server. The smoke runner applies migrations to a temporary SQLite database, runs the production server on loopback port 43179 with fake or disabled providers, checks pages and all seven API routes, then stops it. To include a mobile viewport upload, edit and JSON download check use `MOBILE_TEST=1 npm run smoke` with Google Chrome already installed. No browser is required for the default checks.

The tests use isolated databases, a Stripe test signature and a temporary OpenSSL certificate chain. They cover rejected checkouts, duplicate webhook/return fulfillment, failed debit rollback, concurrent spending, retry ownership, unlimited credits, cached pass encryption, validation, both layouts, four barcode types, manifest hashes and signature verification. The synthetic chain cannot establish Apple trust.

## Configuration

Set variables before building and starting. The landing page canonical URL is built statically. All credentials remain server-side.

| Variable | Purpose |
| --- | --- |
| APP_URL | Exact public origin, no path or trailing slash. Defaults to http://localhost:3000. Use HTTPS in production. Used for origin checks, cookie security, canonical URL and Stripe redirects. |
| DATABASE_URL | Prisma SQLite URL. Use file:./dev.db for prisma/dev.db locally. Leave this SQLite placeholder for Prisma generation on Vercel. |
| TURSO_DATABASE_URL, TURSO_AUTH_TOKEN | Persistent libsql:// database URL and matching write token. Override local SQLite at runtime. Leave both blank locally. |
| TRUST_PROXY | Defaults to false. Enable only when the trusted ingress overwrites the first X-Forwarded-For value. Otherwise each route shares a rate bucket across clients. |
| OPENAI_API_KEY | Optional key for gpt-4o-mini image transcription. Without it a photo is a local reference for manual entry. |
| STRIPE_SECRET_KEY | Server key for hosted Checkout, price lookup and return verification. |
| STRIPE_PUBLISHABLE_KEY | Reserved and unused. Hosted Checkout redirects directly to the Stripe URL. |
| STRIPE_WEBHOOK_SECRET | Signing secret for this endpoint and mode. Local forwarding has a separate secret. |
| STRIPE_PRICE_SINGLE | Active one-time USD price ID for $1.99. |
| STRIPE_PRICE_FIVE_PACK | Active one-time USD price ID for $5.99. |
| STRIPE_PRICE_UNLIMITED | Active one-time USD price ID for $14.99. |
| PASSKIT_CERT_BASE64 | Base64 of the binary Pass Type ID P12 including its private key. |
| PASSKIT_CERT_PASSWORD | P12 export password. Empty only for an unprotected export. |
| PASSKIT_WWDR_BASE64 | Base64 of the matching Apple intermediate in DER or PEM form. |
| PASSKIT_TEAM_ID | Apple Developer team ID matching the certificate OU. |
| PASSKIT_PASS_TYPE_ID | Full registered identifier matching the certificate UID, e.g. pass.com.example.cardtowallet. |
| NO_WEBPACK_CACHE | Set to 1 for a low-disk build. The normal Next.js output is still written. |
| VERCEL | Set automatically by Vercel. When 1, the app requires HTTPS APP_URL and Turso settings. |
| MOBILE_TEST | Set to 1 only for the optional browser smoke test. |

## Five steps

1. Take a photo using the rear-camera hint, choose an image, or type manually. The OS chooses the camera. The browser resizes the image. Automatic scanning sends a JPEG through the server to OpenAI with storage disabled in the request. The app does not write source photos to the database.
2. Correct the transcription, including leading zeros. Verify the actual barcode payload and symbology against the original. Vision transcription can make mistakes. Supported static codes are Code 128 (up to 32 printable ASCII characters), QR, PDF417 and Aztec (up to 256). No NFC, payment cards, dynamic credentials or magnetic stripes.
3. Choose Generic or Store Card, edit field labels, upload a logo and set text/background colors. The preview approximates Wallet. Apple controls truncation and positioning. Expiry is display text.
4. Use existing credits or choose a one-time plan. With missing signing material the app skips payment and offers free JSON. Invalid configured credentials fail signing before checkout or debit. Signing configured without Stripe cannot sell new credits.
5. Prepare the file and download it. Open a signed .pkpass on iPhone and tap Add. JSON is an unsigned preview only. Keep the same tab and browser during checkout. A draft and request ID stay in sessionStorage for retries until cleared, edited or the tab closes. Use Create another pass or Discard draft to clear them.

## Apple signing

Follow [Apple’s Wallet identifier and certificate guide](https://developer.apple.com/help/account/capabilities/create-wallet-identifiers-and-certificates/).

1. In Apple Developer Certificates, Identifiers & Profiles, register a Pass Type ID and record the team ID.
2. On the signing Mac use Keychain Access → Certificate Assistant → Request a Certificate From a Certificate Authority. Save the CSR to disk. Create a Pass Type ID certificate for the registered identifier using that CSR.
3. Import the issued .cer on the same Mac. In My Certificates verify the private key appears beneath the certificate. Export that identity and key as a password-protected .p12. Use a single RSA signing identity.
4. Check the leaf issuer. Download its matching intermediate from [Apple PKI](https://www.apple.com/certificateauthority/). Apple lists Pass Type IDs under [WWDR G4](https://developer.apple.com/help/account/certificates/wwdr-intermediate-certificates/). Verify the actual issuer and expiry before configuring the app.
5. On macOS copy each value separately into the secret manager. These commands copy single-line Base64 to the clipboard. Clear the clipboard after use.

```sh
openssl x509 -inform DER -in pass.cer -noout -subject -issuer -dates
openssl base64 -A -in pass.p12 | pbcopy
openssl base64 -A -in AppleWWDRCAG4.cer | pbcopy
pbcopy < /dev/null
```

Paste each value before running the next command. Store the password separately. Base64 offers no confidentiality. Keep the P12 outside the codebase. Rotate before expiry. The signer checks dates, matching key, intermediate signature, team and identifier. Use a real device to validate Apple trust.

## Stripe and credits

Create the three fixed USD prices in test mode. Use matching test credentials throughout. Register `https://your-domain/api/webhooks/stripe` for `checkout.session.completed`. For local testing with Stripe CLI use `stripe listen --events checkout.session.completed --forward-to http://127.0.0.1:43179/api/webhooks/stripe`. Set the printed signing secret and restart. Use an actual app checkout in test mode so local order metadata exists. The flow accepts card payments only. Keep discounts, currency conversion and added tax amounts disabled unless you update the exact-total verification and test it.

The server pre-signs the draft, checks the selected price, stores an encrypted pass and uses an order-specific Stripe idempotency key. The [webhook](https://docs.stripe.com/webhooks/signature) verifies the signature against raw bytes. The return handler checks the browser owner and retrieves the Checkout Session from Stripe. Both use [the same fulfillment transaction](https://docs.stripe.com/checkout/fulfillment), requiring matching order, session ID, complete paid status, mode, currency and total. A URL flag never grants credits.

Each generated pass spends one credit after signing. A unique request ID and matching owner and draft hash allow free retries. Unlimited uses the sentinel 999999. The anonymous HttpOnly cookie lasts up to one year from session creation. Clearing it, changing browsers or losing it loses access, including unlimited access. No account recovery, refund reconciliation or chargeback automation is implemented. Cached passes are eligible for reuse for 24 hours and cleared opportunistically on subsequent checkout creation. Schedule independent retention cleanup if a hard deletion deadline is needed.

## Persistent production database and Vercel

Use separate Turso databases for preview and production. Local SQLite files cannot provide durable shared balances across functions. Create a database and token using the Turso dashboard or CLI. Apply the SQL once to a new empty database before accepting traffic.

```sh
turso db shell YOUR_DATABASE < prisma/migrations/20261230054946_init/migration.sql
turso db shell YOUR_DATABASE 'SELECT name FROM sqlite_master WHERE type="table"'
```

Confirm Session, Purchase, Redemption, Signup and Bucket. Track applied migrations per environment, back up before changes and apply only new SQL in chronological order. Prisma migrate deploy in the local instructions targets DATABASE_URL. It does not migrate the remote adapter URL.

Configure Vercel as a Next.js project with Node runtime, build command `npm run build`, and environment-specific variables from the table. Use a stable HTTPS domain per environment. Allow enough function execution time for the 25-second vision request plus processing. Check rate limits with your ingress before enabling TRUST_PROXY. Keep Stripe live keys and live price IDs out of preview environments.

## Launch checks

- Run the checks above. Verify remote writes and balances across cold starts and instances, including simultaneous redemptions.
- On iPhone Safari test camera permission denial, uploads, manual entry, transcription corrections, logo, both layouts, each barcode format, download and Add. Scan the installed pass at the intended reader.
- Verify test-mode cancel, successful return, webhook-first and return-first delivery, replay, interrupted download, last credit, five-pack and unlimited. Confirm an invalid certificate blocks checkout. Check the unsigned fallback never charges.
- Verify business signup deduplication, HTTPS cookies, exact origin, request limits, privacy disclosures, draft retention and support for lost cookies. Define refund, abuse, data deletion and backup procedures before enabling sales.
- Check certificate renewal alerts and provider quotas. Replace test keys, prices and webhook secret together only after staging passes. Monitor payment delivery and signing errors without logging card images, pass contents or secrets.
