<div align="center">

# FoodieLocal

**Neighbourhood kitchens. One connected ordering flow.**

Browse local dishes, place orders across kitchens, and follow each receipt from the kitchen to completion.

[Open FoodieLocal ↗](https://irl-jacob.github.io/FoodieLocal/) · [Browse the menu](https://irl-jacob.github.io/FoodieLocal/#menu) · [API health](https://foodielocal-api.onrender.com/health)

[![Storefront checks](https://github.com/irl-jacob/FoodieLocal/actions/workflows/storefront.yml/badge.svg?branch=main)](https://github.com/irl-jacob/FoodieLocal/actions/workflows/storefront.yml)
![MERN](https://img.shields.io/badge/stack-MERN-47A248?style=flat-square&labelColor=201b16)
![Node](https://img.shields.io/badge/Node.js-22%2B-339933?style=flat-square&labelColor=201b16)

</div>

[![FoodieLocal street-food storefront with a live menu and ordering controls](portfolio/storefront.webp)](https://irl-jacob.github.io/FoodieLocal/)

## Place an order

1. Open the [menu](https://irl-jacob.github.io/FoodieLocal/#menu), choose dishes, and review the per-kitchen receipts.
2. Create a customer account and check out with a fictional address.
3. Open Orders to track, cancel, or reorder.
4. Admin access is provisioned privately. An administrator can advance each kitchen receipt from the order desk.

Orders, accounts, inventory and order history are stored in MongoDB. Payment collection is disabled, courier movement is not tracked, and catalog ratings are seeded values.

## How it works

| Area | What happens |
| --- | --- |
| Customers | Search and filter dishes, manage a bag, create an account, check out, track orders, cancel and reorder. |
| Kitchens | Approved chefs manage dishes and stock, then update the orders assigned to their kitchens. |
| Admins | Review chef applications and move kitchen receipts through fulfillment in a React order desk. |
| Checkout | Express recalculates prices and uses a MongoDB transaction for inventory, split receipts and bag updates. Repeated checkout requests return a conflict rather than creating duplicate orders. |
| Order updates | Customer and admin views refresh status every 15 seconds while open. |

The storefront is HTML, CSS and JavaScript in [`docs/`](docs/). The React order desk is in [`frontend/src/StoreOrders.jsx`](frontend/src/StoreOrders.jsx); its Node/Vite build writes [`docs/admin.js`](docs/admin.js). The Express API routes live in [`backend/routes/store.js`](backend/routes/store.js).

## Run locally

Use Node.js 22 or newer.

```sh
npm ci --prefix backend
npm run preview --prefix backend
```

Open [Customer](http://127.0.0.1:3000/#account) and [Admin](http://127.0.0.1:3000/#admin) in separate tabs. Local role sign-in is available for reviewing customer, chef, and admin flows. The local replica set is cleared when the server stops.

For a persistent local server, create `backend/.env` from [`backend/.env.example`](backend/.env.example), set a transaction-capable MongoDB URI with a dedicated `foodielocal` database path, and generate a fresh `JWT_SECRET`. Keep the storefront-only configuration enabled and preserve the other supplied mode values, then run:

```sh
npm start --prefix backend
```

The server serves the storefront and API on port 5000 by default. Keep `.env` out of Git and never put server secrets in frontend variables.

## Checks

```sh
node menu.test.mjs
npm test --prefix backend -- --runInBand store.test.js
npm ci --prefix frontend
npm run build:store --prefix frontend
npm run test:store --prefix frontend
```

The backend integration test and Playwright flows use a temporary replica set. Playwright needs Chromium; install it with `npx playwright install chromium` from `frontend/` when needed.

## Deployment

| Component | Host | Status |
| --- | --- | --- |
| Static storefront | [GitHub Pages](https://irl-jacob.github.io/FoodieLocal/) | Published from the `gh-pages` branch root. |
| Express API | [Render](https://foodielocal-api.onrender.com/health) | Healthy; `/api/v1/store/menu?area=Indiranagar` returns 12 dishes. |
| Database | MongoDB Atlas | FoodieLocal uses the `foodielocal` database on the PixelFuel cluster. |

### Publish a storefront update

1. Build the frontend with the Render API URL:

   ```sh
   STORE_API_URL=https://foodielocal-api.onrender.com/api/v1 npm run build:store --prefix frontend
   ```

2. Commit and push the source and build changes to `main`.
3. Publish the contents of `docs/` to the root of the existing `gh-pages` branch. Keep the branch history; do not force-push it.
4. Check the live menu, customer checkout, and order tracking after Pages updates.

The Render service is configured with `autoDeployTrigger: off`. After pushing backend changes, open the Render service and use **Manual Deploy → Deploy latest commit**. Set `FRONTEND_URL=https://irl-jacob.github.io` for CORS and `STOREFRONT_URL=https://irl-jacob.github.io/FoodieLocal/` for password reset links. Keep a separate JWT secret and the `/foodielocal` database path. Password reset email needs a configured provider.

For the local walkthrough and administrator provisioning steps, see [`STOREFRONT.md`](STOREFRONT.md). For the interview walkthrough and résumé examples, see [`portfolio/README.md`](portfolio/README.md).
