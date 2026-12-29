# FoodieLocal · a three-role ordering demo

[Run locally](../STOREFRONT.md) · [React order queue](../frontend/src/StoreOrders.jsx) · [API](../backend/routes/store.js) · [Chromium flows](../frontend/e2e/store.spec.js)

A good interview demo starts with a problem someone can reproduce. **What happens when a customer clicks Place order twice while the kitchen is running low?**

![A real order waiting for an admin update in the local preview](admin.webp)

## A 90-second walkthrough

1. **Customer.** Add dishes from two chefs. Apply the welcome code once. Show the per-kitchen delivery fees, the discount and the total. Register or use Customer. Place the order with a fictional address.
2. **Admin.** In a second tab, open Admin. Match a receipt by its suffix, confirm it and advance preparation. Open the timeline. The metrics reflect only the current page. Delivered value represents a hypothetical total in INR.
3. **Customer.** Reload Orders to show the status persisted. Try opening `#admin` as the customer. Then show the test asserting a direct API request from that role returns HTTP 403.
4. **Chef.** Show the featured kitchen's stock. Cancel an eligible order from the customer tab and refresh the kitchen to see the portions restored.

## Engineering decisions you can explain

- **React within the existing site.** The dashboard owns its search filters, page, loading state, mutation feedback and polling lifecycle. It mounts in the original HTML drawer and unmounts on navigation. The storefront uses browser JavaScript, CSS and the original typography. The older standalone React app is a separate entry point.
- **Trust boundary.** Express verifies the JWT and looks up the current role and account status. Customer signup cannot request an admin role. Server checks cover customer ownership, chef ownership, approval and admin access. There are no hard-coded production login credentials.
- **Checkout consistency.** Money is quoted in integer paise. The server rebuilds the quote and verifies the bag revision, quantity, kitchen and final total. One MongoDB transaction adjusts inventory, writes each kitchen receipt and empties the bag. The concurrency test submits the same two-kitchen checkout twice. One succeeds and the other returns HTTP 409. Two receipts are written in total.
- **Trade-off.** Customers and admins poll every 15 seconds when the relevant panel is visible. Discuss the extra requests and delay compared with a push-based design. Delivery steps require an operator in connected mode. Only the separate offline simulation uses a timer.

## Evidence and limits

- [Storefront integration checks](../backend/test/integration/store.test.js) use Supertest with a temporary MongoDB replica set. They cover checkout conflicts, spoofed prices or payment identifiers, role boundaries, application approval, suspension, order transitions and password recovery.
- [Playwright](../frontend/e2e/store.spec.js) uses Chromium to test the customer, chef and admin views, including reload, blocked access, registration, cancellation and reorder. [Targeted CI](../.github/workflows/storefront.yml) runs the connected storefront checks.
- No charges, live courier GPS, physical food delivery, public admin shortcuts, licence verification or real customer reviews. The local preview's database is disposable. Outbound mail delivery and cloud hosting require separate configuration.

## Resume and interview use

Only include work you can explain and defend. Adapt the following to your own contribution and disclose AI assistance when relevant.

> Integrated a React operations dashboard with a JavaScript storefront and Node.js/Express API, enforcing role-based access for customers, chefs and administrators with JWT and MongoDB.
>
> Implemented transactional checkout across multiple kitchens, with server-side pricing and inventory updates. Tested simultaneous checkout requests and verified one success and one conflict with no duplicate receipts.

For the project link, pin the repository and link this walkthrough. Show the order number in the customer and admin tabs in a short recording. Use the test output as technical evidence, and avoid implying physical deliveries, active users, revenue, sub-second response times or production readiness.

### Research behind the presentation

GitHub advises making highlighted projects easy to explore, with run instructions and an understandable README. Harvard recommends fact-based résumé language and demonstrated results. The bullets above use reproducible test outcomes. [GitHub portfolio guidance](https://docs.github.com/en/account-and-profile/tutorials/using-your-github-profile-to-enhance-your-resume) · [Harvard résumé guidance](https://careerservices.fas.harvard.edu/resources/create-a-strong-resume/)

React supports adding a root to an existing site, OWASP recommends validating access on each request, and Mongoose provides transaction helpers for changes that must succeed or abort together. [React integration guide](https://react.dev/learn/add-react-to-an-existing-project) · [OWASP authorization](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html) · [Mongoose transactions](https://mongoosejs.com/docs/transactions.html)
