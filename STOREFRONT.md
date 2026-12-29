# FoodieLocal storefront

## Start a temporary local demo

Use Node 22 or newer. From the project root run:

```sh
cd backend
npm ci
npm run preview
```

Open http://127.0.0.1:3000/. The first launch downloads a MongoDB binary. This command uses a disposable single-node replica set and serves the static docs folder alongside the API. It ignores deployment credentials and disables outbound mail. Press Ctrl+C to discard the temporary database. For a browser-only simulation use `/?demo` or open `docs/index.html` directly. The demo and connected storefront use separate storage keys.

### Reviewer walkthrough

1. In a regular tab choose **Sign in → Customer**. Add the featured dish and open the bag. For a split order, add a dish by another chef as well. Apply the displayed discount and review the total.
2. Place an order with a fictional address. Keep Orders open and note the receipt suffix. The preview stores the order and decrements stock. Only payment and physical fulfilment are simulated.
3. In a fresh second tab open http://127.0.0.1:3000/#admin and choose **Admin**. Find that receipt and advance it. Customer tracking refreshes every 15 seconds when visible, or immediately on reload. Use the same progression for each kitchen.
4. Provision the first administrator from the backend directory with dedicated ADMIN_EMAIL and ADMIN_PASSWORD values supplied privately in the environment. Use a new email and a unique 16–72 byte password including upper and lowercase letters, a digit and a symbol. Run `npm run create:admin` once and remove the variables. The command refuses to promote an existing customer. Open `/#admin`, sign in, and review kitchen applications. Public registration is customer-only. Use fictional references and addresses. Sensitive uploads remain disabled. Password reset requires working outbound mail. Signup, ordering and application review work without email verification.
5. Sign up normally to try cancellation, reorder or a chef application. Email confirmation is disabled. A chef still needs admin approval. Refresh the account after approval.

The preview creates random temporary passwords and uses the ordinary password login and JWT middleware. Its quick sign-ins are limited to a disposable loopback server. Never forward that port publicly. The deployment server has no preview endpoint. On persistent installations sign in at `/#admin` with a provisioned admin account. Do not place an admin password in a public README or browser bundle.

## Persistent setup

1. In Pixel Fuel’s Atlas cluster create a user scoped to `readWrite` on **foodielocal** and allow the Render service's outbound ranges. Use a dedicated URI with the explicit `/foodielocal` path and a transaction-capable cluster. The existing Pixel Fuel user and database are separate. For local persistent use, set the URI and your own random JWT secret in ignored `backend/.env`. Start the server from backend with `npm start`. Keep `DEMO_MODE=true` and `STOREFRONT_ONLY=true`.
2. Import `render.yaml` from the repository root into the Render workspace as a new Blueprint. The build runs in backend and needs the sibling docs folder at runtime. Supply the scoped URI. Use `FRONTEND_URL=https://irl-jacob.github.io` for CORS and `STOREFRONT_URL=https://irl-jacob.github.io/FoodieLocal/` for links. For a Render-only preview set both to the service URL. Use the HTTPS mail provider settings RESEND_API_KEY and EMAIL_FROM with a verified sender, or configure EMAIL_HOST, EMAIL_PORT, EMAIL_USER and EMAIL_PASS where SMTP is available. Free Render services block common SMTP ports. Use a dedicated sender or obtain permission to share the Pixel Fuel mailbox. Enter secrets only in the service dashboard or ignored local environment.
3. Run `npm run seed:store` once from backend with the dedicated database configured. Reruns skip existing seed dishes. It loads 12 dishes, mock ratings and three reserved demo kitchens. For manual fulfilment of seeded orders, provision three approved kitchens first, then set SEED_CHEF_IDS to their three comma-separated chef document IDs in first-appearance order in docs/model.js before initial seeding. Reserved demo chefs cannot sign in.
4. Provision the first administrator from the backend directory with dedicated ADMIN_EMAIL and ADMIN_PASSWORD values supplied privately in the environment. Use a new email and a unique 16–72 byte password including upper and lowercase letters, a digit and a symbol. Run `npm run create:admin` once and remove the variables. The command refuses to promote an existing customer. Open `/#admin`, sign in, and review kitchen applications. Public registration is customer-only. Use fictional references and addresses. Sensitive uploads remain disabled. Password reset requires working outbound mail. Signup, ordering and application review work without email verification.
5. Check `/health`, then `/api/v1/store/menu?area=Indiranagar` on Render. Confirm 12 seeded dishes, test sign-in, order placement, kitchen updates, cancellation and reorder. Each delivery costs ₹30 per chef. Pickup is free. WELCOME10 takes ₹10 off the whole bag. No real payment or delivery is initiated.
6. Build with the public API URL for GitHub Pages: `STORE_API_URL=https://your-render-service.onrender.com/api/v1 npm run build:store --prefix frontend`. The Node build writes this URL to `docs/config.js`; only a public API origin belongs in Pages. Push the ready build to main, record the previous Pages source, then select main and /docs in Settings → Pages. Check the storefront in a fresh browser including password reset links, menu images and CORS. The current source is gh-pages at its root. Restore it if the cutover fails. Do not remove the existing branch. When serving frontend and API on the same origin, omit `STORE_API_URL` and the build uses `/api/v1`.

## Checks

Run `node menu.test.mjs` at the repository root and `npm test -- --runInBand store.test.js` inside backend. Integration tests create a temporary replica set and mock outbound email. No external database is required.


### Rebuild the connected React dashboard and run browser checks

From the repository root:

```sh
npm ci --prefix frontend
npm run build:store --prefix frontend
cd frontend
npx playwright install chromium
npm run test:store
```

The React source lives in `frontend/src/StoreOrders.jsx`. `npm run build:store --prefix frontend` uses Node and Vite to bundle it into `docs/admin.js` and writes the API configuration. Set `STORE_API_URL` to the deployed API URL ending in `/api/v1` for GitHub Pages. Playwright starts its own disposable preview on port 3159. A system Chromium binary can be supplied using CHROMIUM_PATH. The role tests exercise real Express and MongoDB requests.
