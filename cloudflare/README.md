# Private Cloudflare deployment

The Worker handles every request before serving files from the production build. Cloudflare preview URLs are disabled. The default configuration serves a 503 response until the authentication settings are supplied. Keep the standalone HTML file and source zip outside the served directory.

Run `npm ci`, `npm run cf:test` and `npm run cf:check` at the project root. The checks exercise password protection in the local Workers runtime and validate signed test identities against simulated Cloudflare Access keys.

## Deploy

Sign in using `npx wrangler login`. Check the account with `npx wrangler whoami`. Choose an unused Worker name in wrangler.jsonc before the first deployment to avoid overwriting an existing service. Run `npm run cf:deploy`. Set the following values as encrypted Worker secrets with `npx wrangler secret put NAME` or the Cloudflare dashboard. Secret values stay out of the source tree.

### Cloudflare Access with one-time codes

1. In Cloudflare Zero Trust, configure One-time PIN as a login method. Enable Cloudflare Access for the Worker's workers.dev hostname in Workers & Pages under Settings and Domains & Routes. For a custom hostname, protect that entire hostname with a self-hosted Access application and disable workers_dev in wrangler.jsonc.
2. Set an Allow policy for the approved addresses or email domain. Remove broad default policies. Select One-time PIN as the login method for this application.
3. Set ACCESS_TEAM to the team slug from the team domain, ACCESS_AUD to the Access application audience tag, and ALLOWED_EMAILS to the comma-separated approved addresses or @example.org domain. Set AUTH_MODE to access.
4. Verify an anonymous browser gets a login challenge for both / and /maps/alps.png. Confirm a permitted email can complete login, load the scene and navigate to other scales.

### Email username with a shared password

Set ALLOWED_EMAILS to the comma-separated usernames. Set SITE_PASSWORD to a random password of at least 20 characters and AUTH_MODE to password. Use HTTPS. This mode uses the browser's Basic authentication prompt. It checks the shared password and the entered username without verifying mailbox ownership. Use Cloudflare Access when individual identity matters.

Previously downloaded offline copies remain independent of any hosted access rules.
