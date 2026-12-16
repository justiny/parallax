# Public deployment

Parallax serves only the built files from `dist` on the existing Cloudflare Worker. No login or runtime secrets are required. The robots header discourages indexing. Anyone with the URL can open the site.

In Cloudflare Workers & Pages, choose **parallax → Settings → Build → Connect**. Select **justiny/parallax** and set the production branch to **main**. Disable non-production branch builds. Use the repository root, Node.js 22.12 or newer, build command `npm run build`, and deploy command `npx wrangler deploy`.

Run `npm run cf:test` to check anonymous access locally. For a manual deployment, use `npm run cf:deploy` with an authorized Wrangler session.
