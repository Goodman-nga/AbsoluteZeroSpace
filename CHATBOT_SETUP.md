# Run the space chatbot for free

The website stays on GitHub Pages. Its AI backend runs as a Cloudflare Worker using Workers AI, so there is no OpenAI API key or paid model account.

Cloudflare's Workers Free plan includes 10,000 AI Neurons per day. Requests stop with an error when the free daily allowance is used; it resets at 00:00 UTC. Usage above that allowance requires deliberately upgrading the account to the Workers Paid plan. Keep the account on Workers Free and do not enable paid billing to keep this at $0. The model used here, Google's Gemma 4, is available on the free plan. These limits are shared with any other Workers AI usage on the same Cloudflare account.

## Deploy the backend

1. Create a free Cloudflare account and install Node.js if it is not already installed.
2. Open PowerShell in this project folder:

   ```powershell
   cd "C:\Users\pc\Documents\ChatGPT\AbsoluteZeroSpace"
   ```

3. Sign Wrangler in to your Cloudflare account. It opens a browser for account authorization:

   ```powershell
   npx wrangler login
   ```

4. Deploy the included `worker.js` and `wrangler.jsonc`:

   ```powershell
   npx wrangler deploy
   ```

   Cloudflare prints a URL like `https://absolute-zero-space-chat.YOUR-SUBDOMAIN.workers.dev`. Open that URL; it should show a small JSON health response.

## Connect it to the public site

1. In `space-chat.js`, set `endpoint` to the Worker URL Wrangler printed, keeping the quotes. For example:

   ```js
   var endpoint = 'https://absolute-zero-space-chat.absolutezerospace.workers.dev';
   ```

2. Publish the updated `space-chat.js` to the same GitHub Pages repository as `index.html`.

The endpoint is public because the static website must call it from visitors' browsers. The chatbot settings button is removed from the interface, but anyone can still inspect the request in browser developer tools. No AI API key is stored in the website; Cloudflare keeps the AI binding on the Worker.

The Worker only accepts browser requests from `https://goodman-nga.github.io`. If you later move the website to another domain, add its origin to the `SPACE_CHAT_ALLOWED_ORIGINS` value in `wrangler.jsonc` and deploy the Worker again.

The model and prompts stay on Cloudflare's servers. The Worker limits message size, answer length, and rapid repeat requests. Free daily capacity can still be used up, in which case visitors can try again after the reset.
