<div align="center">

# FoodieLocal

**Local food. Real orders. A full stack portfolio demo.**

Browse neighbourhood kitchens, place a split order, and follow it through the kitchen and admin views.

[Local preview](STOREFRONT.md) · [Deployment guide](#deployment) · [Walkthrough and résumé notes](portfolio/README.md)

[![Storefront checks](https://github.com/irl-jacob/FoodieLocal/actions/workflows/storefront.yml/badge.svg?branch=main)](https://github.com/irl-jacob/FoodieLocal/actions/workflows/storefront.yml)
![MERN](https://img.shields.io/badge/stack-MERN-47A248?style=flat-square&labelColor=201b16)
![Node](https://img.shields.io/badge/Node.js-22%2B-339933?style=flat-square&labelColor=201b16)

</div>

## Try an order

Start the disposable local app. It uses a temporary MongoDB replica set and seeds 12 demo dishes.

```sh
npm ci --prefix backend
npm run preview --prefix backend
```

Open [Customer](http://127.0.0.1:3000/#account) and [Admin](http://127.0.0.1:3000/#admin) in separate tabs. Use the local role buttons to sign in, place an order, and advance it from the admin desk. Stop the server with Ctrl+C to discard its data. The local preview does not use Atlas or deployment credentials.

## How it works

| Area | What happens |
| --- | --- |
| Customers | Search and filter dishes, manage a bag, register without email verification, check out, track, cancel and reorder. |
| Kitchens | Approved chefs manage dishes and stock, then update their own orders. |
| Admins | Review chef applications and move orders through fulfillment in a React dashboard. |
| Checkout | Express recalculates prices and uses a MongoDB transaction for inventory, split receipts and bag updates. Repeated checkout requests return a conflict instead of duplicating the order. |
| Simulation | Payment, courier movement and ratings are not real. Orders, accounts, stock and status changes persist in MongoDB when connected to Atlas. |

The public storefront is HTML, CSS and JavaScript in [`docs/`](docs/). The order desk is React in [`frontend/src/StoreOrders.jsx`](frontend/src/StoreOrders.jsx); its Node/Vite build writes [`docs/admin.js`](docs/admin.js). Express routes live in [`backend/routes/store.js`](backend/routes/store.js). Customer and admin views refresh order status by polling every 15 seconds while open.

## Local setup

Use Node.js 22 or newer. For the temporary preview, the two commands above are enough. To connect the persistent server to your own database:

```sh
npm ci --prefix backend
cp backend/.env.example backend/.env
```

Set `MONGODB_URI` to a transaction-capable MongoDB replica set and give it a dedicated `foodielocal` database path. Set a fresh `JWT_SECRET`, then keep `DEMO_MODE=true` and `STOREFRONT_ONLY=true`. Start the app with `npm start --prefix backend`; it serves both the storefront and API on port 5000 by default. Never commit `.env` or put server secrets in frontend variables.

## Checks

```sh
node menu.test.mjs
npm test --prefix backend -- --runInBand store.test.js
npm ci --prefix frontend
npm run build:store --prefix frontend
npm run test:store --prefix frontend
```

The backend integration test and Playwright flows use a disposable MongoDB replica set. Playwright needs Chromium; install it with `npx playwright install chromium` from `frontend/` when needed.

## Deployment

The current Pages URL still serves the previous storefront. The new site is **not deployed yet**. GitHub Pages hosts static files, so deploy the Express API separately and point the Pages build at it.

| Component | Host | Setup |
| --- | --- | --- |
| Static storefront | GitHub Pages | Publish the `docs/` directory from `main`. |
| Express API | Render Web Service | Import [`render.yaml`](render.yaml) as a new service in the Render workspace. |
| Data | MongoDB Atlas | Reuse the PixelFuel cluster if desired, with a dedicated `foodielocal` database and user permissions. |

### What to do next

1. **Create the API service.** In Render, import this repository's Blueprint as a new service in the same workspace as PixelFuel. Set `MONGODB_URI` to the Atlas URI with `/foodielocal` in its path. Keep the Blueprint's separately generated `JWT_SECRET`. PixelFuel's Blueprint has no shared environment group, so this service will need its own values. Do not point both apps at the same database or reuse their JWT secret.
2. **Set the public URLs.** Set `FRONTEND_URL=https://irl-jacob.github.io` for CORS and `STOREFRONT_URL=https://irl-jacob.github.io/FoodieLocal/` for password reset links. Add a mail provider if password recovery should send email. Email verification is disabled.
3. **Seed the demo menu.** With the dedicated Atlas URI and `DEMO_MODE=true`, run `npm run seed:store --prefix backend` once. It adds the sample kitchens and 12 dishes. Check the Render `/health` endpoint and `/api/v1/store/menu?area=Indiranagar` before switching Pages.
4. **Build Pages against the API.** Replace the service host below with the URL Render gives the new service:

   ```sh
   STORE_API_URL=https://foodielocal-api.onrender.com/api/v1 npm run build:store --prefix frontend
   ```

   This writes the public API URL to `docs/config.js`. It contains no credentials.

5. **Review, then switch Pages.** Test registration, checkout, admin login, order updates, cancellation and reorder against Render. Then push the build to `main` and change GitHub Pages to `main` / `docs` in repository Settings → Pages. Keep the existing `gh-pages` branch until the new site is verified.

Render’s environment groups can share identical settings between services. PixelFuel’s current Blueprint does not define one, and database path, JWT secret, CORS origin and storefront URL are app-specific. [Render environment groups](https://render.com/docs/configure-environment-variables) · [Render Blueprint reference](https://render.com/docs/blueprint-spec)

For the detailed local walkthrough, admin setup and deployment notes, see [`STOREFRONT.md`](STOREFRONT.md). For the interview walkthrough and résumé examples, see [`portfolio/README.md`](portfolio/README.md).
